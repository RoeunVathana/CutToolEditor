import { useEffect, useState } from 'react';
import type { StudioProject, TemplateItem, UserRole } from './types/studio';
import { getRolePermissions } from './services/roleService';
import {
  TEMPLATE_GALLERY,
  createBlankProject,
  createProjectFromTemplate,
} from './data/presets';
import { HomeDashboard } from './components/Dashboard/HomeDashboard';
import { TemplateGallery } from './components/Dashboard/TemplateGallery';
import { AdminDashboard } from './components/Dashboard/AdminDashboard';
import { CreateNewModal } from './components/Modals/CreateNewModal';
import { OnboardingWizard } from './components/Modals/OnboardingWizard';
import { StudioDialogModal, type StudioDialogConfig } from './components/Modals/StudioDialogModal';
import { EditorWorkspace } from './components/Editor/EditorWorkspace';
import {
  deleteProjectInDb,
  fetchProjectsFromDb,
  restoreProjectInDb,
  syncProjectToDb,
} from './services/apiClient';

const STORAGE_PROJECTS_KEY = 'cuttool_studio_projects_v1';
const STORAGE_FAVS_KEY = 'cuttool_studio_favs_v1';
const STORAGE_ONBOARDED_KEY = 'cuttool_onboarded_v1';
const STORAGE_ROLE_KEY = 'cuttool_user_role_v1';

function loadInitialProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore corrupt storage
  }
  return [
    createProjectFromTemplate(TEMPLATE_GALLERY[0], 'AeroPulse Product Card'),
    createProjectFromTemplate(TEMPLATE_GALLERY[2], 'Spring Portrait Lookbook'),
  ];
}

export function App() {
  const [projects, setProjects] = useState<StudioProject[]>(loadInitialProjects);
  const [favoriteTemplateIds, setFavoriteTemplateIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVS_KEY);
      return raw ? JSON.parse(raw) : ['tpl-sneaker-card'];
    } catch {
      return [];
    }
  });
  const [view, setView] = useState<'dashboard' | 'gallery' | 'editor' | 'admin'>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [createModalTab, setCreateModalTab] = useState<'template' | 'blank' | 'import' | 'campaign' | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(STORAGE_ONBOARDED_KEY);
    } catch {
      return false;
    }
  });
  const [showTourOnOpen, setShowTourOnOpen] = useState(false);
  const [appDialog, setAppDialog] = useState<StudioDialogConfig | null>(null);
  const [appToast, setAppToast] = useState<string | null>(null);
  const showAppToast = (msg: string) => {
    setAppToast(msg);
    setTimeout(() => setAppToast(null), 3000);
  };
  const [userRole, setUserRole] = useState<UserRole>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ROLE_KEY) as UserRole | null;
      if (saved === 'owner' || saved === 'editor' || saved === 'reviewer' || saved === 'viewer') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'owner';
  });

  const handleChangeRole = (nextRole: UserRole) => {
    setUserRole(nextRole);
    try {
      localStorage.setItem(STORAGE_ROLE_KEY, nextRole);
    } catch {
      // ignore
    }
  };

  // Load projects from PostgreSQL on startup if backend DB is connected
  useEffect(() => {
    let active = true;
    void fetchProjectsFromDb().then((dbProjects) => {
      if (!active || !dbProjects) return;
      if (dbProjects.length > 0) {
        setProjects(dbProjects);
      } else {
        // Seed initial projects into PostgreSQL so pgAdmin immediately shows rows
        projects.forEach((p) => void syncProjectToDb(p));
      }
    });
    return () => {
      active = false;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const completeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(STORAGE_ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(favoriteTemplateIds));
    } catch {
      // Ignore
    }
  }, [favoriteTemplateIds]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  const openProject = (proj: StudioProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === proj.id);
      return exists ? prev : [proj, ...prev];
    });
    void syncProjectToDb(proj);
    setActiveProjectId(proj.id);
    setView('editor');
    setCreateModalTab(null);
  };

  const handleUseTemplate = (template: TemplateItem, customName?: string) => {
    const newProj = createProjectFromTemplate(template, customName);
    openProject(newProj);
  };

  const handleCreateBlank = (opts: Parameters<typeof createBlankProject>[0]) => {
    const newProj = createBlankProject(opts);
    openProject(newProj);
  };

  const handleDuplicateProject = (projectId: string) => {
    const source = projects.find((p) => p.id === projectId);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: StudioProject = {
      ...JSON.parse(JSON.stringify(source)),
      id: `proj-${Date.now()}`,
      name: `${source.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [copy, ...prev]);
    void syncProjectToDb(copy);
  };

  const handleDeleteProject = (projectId: string) => {
    if (!getRolePermissions(userRole).canDeleteProject) {
      showAppToast(`Role "${userRole}" cannot delete projects. Switch to Owner in the left sidebar.`);
      return;
    }
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    setAppDialog({
      kind: 'confirm',
      title: 'Move project to Trash?',
      message: `"${target.name}" will be moved to Trash. You can restore it anytime.`,
      confirmLabel: 'Move to Trash',
      danger: true,
      onConfirm: () => {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? { ...p, status: 'deleted', deletedAt: new Date().toISOString() }
              : p
          )
        );
        void deleteProjectInDb(projectId, false);
        if (activeProjectId === projectId) {
          setActiveProjectId(null);
          setView('dashboard');
        }
        showAppToast(`Moved "${target.name}" to Trash.`);
      },
    });
  };

  const handleRestoreProject = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, status: 'draft', deletedAt: undefined, updatedAt: new Date().toISOString() }
          : p
      )
    );
    void restoreProjectInDb(projectId);
    showAppToast('Project restored from Trash.');
  };

  const handlePermanentDeleteProject = (projectId: string) => {
    if (!getRolePermissions(userRole).canDeleteProject) {
      showAppToast(`Role "${userRole}" cannot permanently delete projects.`);
      return;
    }
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    setAppDialog({
      kind: 'confirm',
      title: 'Delete project permanently?',
      message: `Permanently delete "${target.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete forever',
      danger: true,
      onConfirm: () => {
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
        void deleteProjectInDb(projectId, true);
        showAppToast(`Deleted "${target.name}" permanently.`);
      },
    });
  };

  const handleToggleFavoriteProject = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = { ...p, isFavorite: !p.isFavorite, updatedAt: new Date().toISOString() };
        void syncProjectToDb(next);
        return next;
      })
    );
  };

  const handleSaveProjectAsTemplate = (proj: StudioProject) => {
    const now = new Date().toISOString();
    const savedCopy: StudioProject = {
      ...JSON.parse(JSON.stringify(proj)),
      id: `tpl-saved-${Date.now()}`,
      name: proj.name.includes('(Template)') ? proj.name : `${proj.name} (Template)`,
      isTemplate: true,
      updatedAt: now,
    };
    setProjects((prev) => [savedCopy, ...prev]);
    void syncProjectToDb(savedCopy);
  };

  const handleMoveProjectToFolder = (projectId: string, folder: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = { ...p, folder: folder || undefined, updatedAt: new Date().toISOString() };
        void syncProjectToDb(next);
        return next;
      })
    );
  };

  const handleRenameProject = (projectId: string, newName: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = { ...p, name: newName, updatedAt: new Date().toISOString() };
        void syncProjectToDb(next);
        return next;
      })
    );
  };

  const handleToggleFav = (templateId: string) => {
    setFavoriteTemplateIds((prev) =>
      prev.includes(templateId) ? prev.filter((id) => id !== templateId) : [...prev, templateId]
    );
  };

  const handleQuickTask = (task: 'photo' | 'face' | 'background' | 'product' | 'design' | 'video') => {
    if (task === 'video') {
      handleUseTemplate(TEMPLATE_GALLERY[4]);
    } else if (task === 'face' || task === 'background') {
      handleUseTemplate(TEMPLATE_GALLERY[2]);
    } else if (task === 'product') {
      handleUseTemplate(TEMPLATE_GALLERY[0]);
    } else {
      setCreateModalTab('template');
    }
  };

  if (view === 'editor' && activeProject) {
    return (
      <EditorWorkspace
        project={activeProject}
        userRole={userRole}
        favoriteTemplateIds={favoriteTemplateIds}
        initialShowTour={showTourOnOpen}
        onTourClosed={() => setShowTourOnOpen(false)}
        onUpdateProject={(updated) => {
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          void syncProjectToDb(updated);
        }}
        onBackToDashboard={() => setView('dashboard')}
        onSaveAsTemplate={handleSaveProjectAsTemplate}
        onToggleFavoriteTemplate={handleToggleFav}
        onUseTemplateInNewProject={(tpl) => handleUseTemplate(tpl)}
        onCreateBulkProjects={(newProjects) => setProjects((prev) => [...newProjects, ...prev])}
      />
    );
  }

  if (view === 'admin') {
    return (
      <>
        <AdminDashboard
          localProjects={projects}
          onBack={() => setView('dashboard')}
          onOpenProject={(id) => {
            setActiveProjectId(id);
            setView('editor');
          }}
          onRestoreProject={handleRestoreProject}
          onPermanentDeleteProject={handlePermanentDeleteProject}
        />
        {appDialog && (
          <StudioDialogModal config={appDialog} onClose={() => setAppDialog(null)} />
        )}
        {appToast && (
          <div
            style={{
              position: 'fixed',
              bottom: 24,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(18, 24, 36, 0.96)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(154, 242, 193, 0.45)',
              color: '#F8FAFC',
              padding: '9px 18px',
              borderRadius: 999,
              boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
              zIndex: 130,
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            {appToast}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {view === 'gallery' ? (
        <TemplateGallery
          favoriteTemplateIds={favoriteTemplateIds}
          onBack={() => setView('dashboard')}
          onUseTemplate={(tpl) => handleUseTemplate(tpl)}
          onToggleFavorite={handleToggleFav}
        />
      ) : (
        <HomeDashboard
          projects={projects}
          userRole={userRole}
          favoriteTemplateIds={favoriteTemplateIds}
          onChangeRole={handleChangeRole}
          onOpenCreateNew={(tab = 'template') => setCreateModalTab(tab)}
          onOpenGallery={() => setView('gallery')}
          onOpenAdmin={() => {
            if (!getRolePermissions(userRole).canAccessAdmin) {
              showAppToast('Admin Dashboard requires Owner role. Switch to Owner in the left sidebar.');
              return;
            }
            setView('admin');
          }}
          onOpenProject={(id) => {
            setActiveProjectId(id);
            setView('editor');
          }}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onRestoreProject={handleRestoreProject}
          onPermanentDeleteProject={handlePermanentDeleteProject}
          onMoveProjectToFolder={handleMoveProjectToFolder}
          onRenameProject={handleRenameProject}
          onToggleFavoriteProject={handleToggleFavoriteProject}
          onSaveAsTemplate={(projectId) => {
            const found = projects.find((p) => p.id === projectId);
            if (found) handleSaveProjectAsTemplate(found);
          }}
          onUseTemplate={(tpl) => handleUseTemplate(tpl)}
          onToggleFavoriteTemplate={handleToggleFav}
          onQuickTask={handleQuickTask}
        />
      )}

      {createModalTab && (
        <CreateNewModal
          initialTab={createModalTab}
          onClose={() => setCreateModalTab(null)}
          onCreateBlank={handleCreateBlank}
          onUseTemplate={handleUseTemplate}
          onImportJson={(jsonText) => {
            const parsed = JSON.parse(jsonText) as StudioProject;
            if (!parsed.pages || !parsed.width) throw new Error('Invalid');
            openProject({
              ...parsed,
              id: `proj-import-${Date.now()}`,
              updatedAt: new Date().toISOString(),
            });
          }}
        />
      )}

      {showOnboarding && (
        <OnboardingWizard
          onSkip={completeOnboarding}
          onStartBlank={(name, mode) => {
            completeOnboarding();
            setShowTourOnOpen(true);
            handleCreateBlank({
              name,
              width: mode === 'video' ? 540 : 800,
              height: mode === 'video' ? 960 : 800,
              unit: 'px',
              mode,
              formatLabel: mode === 'video' ? '540 × 960 px' : '800 × 800 px',
            });
          }}
          onUseTemplate={(tpl, customName) => {
            completeOnboarding();
            setShowTourOnOpen(true);
            handleUseTemplate(tpl, customName);
          }}
        />
      )}

      {appDialog && (
        <StudioDialogModal config={appDialog} onClose={() => setAppDialog(null)} />
      )}

      {appToast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(18, 24, 36, 0.96)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(154, 242, 193, 0.45)',
            color: '#F8FAFC',
            padding: '9px 18px',
            borderRadius: 999,
            boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
            zIndex: 130,
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          {appToast}
        </div>
      )}
    </>
  );
}

export default App;
