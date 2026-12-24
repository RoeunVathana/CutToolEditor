import { useEffect, useRef, useState } from 'react';
import type { StudioProject, TemplateItem, UserRole } from './types/studio';
import { getRolePermissions } from './services/roleService';
import {
  DEFAULT_STUDIO_ROUTE,
  loadInitialRoute,
  parseStudioHash,
  persistStudioRoute,
  type AppView,
  type DashboardTab,
  type StudioEditorMode,
} from './utils/routeHelpers';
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
import { StudioAlertToast } from './components/Modals/StudioAlertToast';
import { StudioLoadingScreen } from './components/Modals/StudioLoadingScreen';
import { EditorWorkspace } from './components/Editor/EditorWorkspace';
import { KhmerDramaStudio } from './components/KhmerDrama/KhmerDramaStudio';
import {
  deleteProjectInDb,
  fetchProjectsFromDb,
  restoreProjectInDb,
  syncProjectToDb,
} from './services/apiClient';
import { ProjectSyncQueue, type SyncStatus } from './utils/projectSyncEngine';
import { createDebouncedTask } from './utils/smoothMotion';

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
  const [initialRoute] = useState(loadInitialRoute);
  const [view, setView] = useState<AppView>(initialRoute.view);
  const [adminInitialTab, setAdminInitialTab] = useState<'projects' | 'templates' | 'mcp' | 'assets' | 'songs' | 'exports' | 'database'>('projects');
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(initialRoute.dashboardTab);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialRoute.projectId);
  const [activeEditorPageId, setActiveEditorPageId] = useState<string | null>(
    initialRoute.pageId ?? null
  );
  const [pendingUrlMode, setPendingUrlMode] = useState<StudioEditorMode | null>(
    initialRoute.editorMode ?? null
  );
  const [dbLoaded, setDbLoaded] = useState(false);
  const [bootPhase, setBootPhase] = useState<'loading' | 'exiting' | 'done'>('loading');
  const [pageLoader, setPageLoader] = useState<{
    title: string;
    subtitle: string;
    badge: string;
    steps: string[];
    exiting: boolean;
  } | null>(null);
  const pageLoaderTimersRef = useRef<number[]>([]);

  const triggerPageLoader = (opts: {
    title: string;
    subtitle: string;
    badge: string;
    steps: string[];
    holdMs?: number;
  }) => {
    pageLoaderTimersRef.current.forEach((id) => window.clearTimeout(id));
    pageLoaderTimersRef.current = [];
    setPageLoader({
      title: opts.title,
      subtitle: opts.subtitle,
      badge: opts.badge,
      steps: opts.steps,
      exiting: false,
    });
    const hold = opts.holdMs ?? 420;
    const t1 = window.setTimeout(() => {
      setPageLoader((prev) => (prev ? { ...prev, exiting: true } : null));
    }, hold);
    const t2 = window.setTimeout(() => {
      setPageLoader(null);
    }, hold + 380);
    pageLoaderTimersRef.current = [t1, t2];
  };

  useEffect(() => {
    if (!dbLoaded) return;
    const t1 = window.setTimeout(() => setBootPhase('exiting'), 680);
    const t2 = window.setTimeout(() => setBootPhase('done'), 1080);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [dbLoaded]);

  useEffect(() => {
    return () => {
      pageLoaderTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');
  const [syncQueue] = useState(
    () =>
      new ProjectSyncQueue({
        debounceMs: 450,
        maxRetries: 1,
        retryDelayMs: 900,
        transport: syncProjectToDb,
        onStatusChange: (status) => setSyncStatus(status),
      })
  );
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
  const appToastTimerRef = useRef<number | null>(null);
  const showAppToast = (msg: string) => {
    setAppToast(msg);
    if (appToastTimerRef.current) window.clearTimeout(appToastTimerRef.current);
    appToastTimerRef.current = window.setTimeout(() => setAppToast(null), 3200);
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
    void fetchProjectsFromDb()
      .then((dbProjects) => {
        if (!active || !dbProjects) return;
        if (dbProjects.length > 0) {
          const currentHash = parseStudioHash(window.location.hash);
          const merged = dbProjects.map((p) =>
            currentHash?.view === 'editor' &&
            currentHash.projectId === p.id &&
            currentHash.editorMode &&
            p.mode !== currentHash.editorMode
              ? { ...p, mode: currentHash.editorMode }
              : p
          );
          setProjects(merged);
        } else {
          // Seed initial projects into PostgreSQL so pgAdmin immediately shows rows
          projects.forEach((p) => void syncProjectToDb(p));
        }
      })
      .finally(() => {
        if (active) setDbLoaded(true);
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

  const latestProjectsForStorageRef = useRef(projects);
  const projectStorageSaverRef = useRef<ReturnType<typeof createDebouncedTask> | null>(null);

  useEffect(() => {
    const saver = createDebouncedTask(() => {
      try {
        localStorage.setItem(
          STORAGE_PROJECTS_KEY,
          JSON.stringify(latestProjectsForStorageRef.current)
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 350);
    projectStorageSaverRef.current = saver;
    const flushStorage = () => saver.flushNow();
    window.addEventListener('beforeunload', flushStorage);
    window.addEventListener('pagehide', flushStorage);
    return () => {
      window.removeEventListener('beforeunload', flushStorage);
      window.removeEventListener('pagehide', flushStorage);
      saver.flushNow();
    };
  }, []);

  useEffect(() => {
    latestProjectsForStorageRef.current = projects;
    projectStorageSaverRef.current?.schedule();
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(favoriteTemplateIds));
    } catch {
      // Ignore
    }
  }, [favoriteTemplateIds]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;
  const effectiveActiveProject =
    activeProject && pendingUrlMode && activeProject.mode !== pendingUrlMode
      ? { ...activeProject, mode: pendingUrlMode }
      : activeProject;
  const activeProjectMode = effectiveActiveProject?.mode;
  const isMissingEditorProject =
    dbLoaded && view === 'editor' && Boolean(activeProjectId) && !activeProject;
  const effectiveView: AppView = isMissingEditorProject ? 'dashboard' : view;

  // Keep URL hash & sessionStorage synchronized so F5 refresh stays on the exact current page
  const prevTopNavRef = useRef<string>(`${initialRoute.view}:${initialRoute.projectId ?? ''}`);
  useEffect(() => {
    // Do not overwrite an editor URL while waiting for PostgreSQL projects to load
    if (view === 'editor' && activeProjectId && !activeProject && !dbLoaded) return;

    const topNavKey = `${effectiveView}:${effectiveView === 'editor' ? (activeProjectId ?? '') : ''}`;
    const shouldPush = prevTopNavRef.current !== topNavKey;
    prevTopNavRef.current = topNavKey;

    persistStudioRoute(
      {
        view: effectiveView,
        dashboardTab,
        projectId: effectiveView === 'editor' ? activeProjectId : null,
        editorMode:
          effectiveView === 'editor' ? activeProjectMode || pendingUrlMode || 'design' : undefined,
        pageId: effectiveView === 'editor' ? activeEditorPageId : null,
      },
      shouldPush
    );
  }, [
    view,
    effectiveView,
    dashboardTab,
    activeProjectId,
    activeProject,
    activeProjectMode,
    activeEditorPageId,
    pendingUrlMode,
    dbLoaded,
  ]);

  // Support browser Back / Forward buttons cleanly via hashchange / popstate
  useEffect(() => {
    const syncFromBrowserHash = () => {
      const parsed = parseStudioHash(window.location.hash) ?? DEFAULT_STUDIO_ROUTE;
      prevTopNavRef.current = `${parsed.view}:${parsed.projectId ?? ''}`;
      setView(parsed.view);
      setDashboardTab(parsed.dashboardTab);
      setActiveProjectId(parsed.projectId);
      setActiveEditorPageId(parsed.pageId ?? null);
      setPendingUrlMode(parsed.editorMode ?? null);
    };
    window.addEventListener('popstate', syncFromBrowserHash);
    window.addEventListener('hashchange', syncFromBrowserHash);
    return () => {
      window.removeEventListener('popstate', syncFromBrowserHash);
      window.removeEventListener('hashchange', syncFromBrowserHash);
    };
  }, []);

  // Flush any queued offline/failed project syncs automatically when returning online
  useEffect(() => {
    const onOnline = () => {
      if (syncQueue.getPendingCount() > 0) {
        void syncQueue.flushNow().then((ok) => {
          if (ok) showAppToast('Back online — synced pending projects to PostgreSQL.');
        });
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncQueue]);

  const openProject = (proj: StudioProject) => {
    triggerPageLoader({
      title: proj.name || 'CutTool Studio',
      subtitle: `Launching ${proj.mode === 'video' ? 'Video & Audio' : 'Design'} workspace…`,
      badge: proj.mode === 'video' ? 'VIDEO STUDIO' : 'DESIGN STUDIO',
      steps: ['Loading Layers', 'Syncing Media', 'Ready to Edit'],
    });
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === proj.id);
      return exists ? prev : [proj, ...prev];
    });
    syncQueue.enqueue(proj);
    setActiveProjectId(proj.id);
    setActiveEditorPageId(proj.pages[0]?.id || null);
    setPendingUrlMode(null);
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
    syncQueue.enqueue(copy);
    showAppToast(`Duplicated "${source.name}" successfully.`);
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
    syncQueue.enqueue(savedCopy);
    showAppToast(`Saved "${savedCopy.name}" to My Templates.`);
  };

  const handleMoveProjectToFolder = (projectId: string, folder: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = { ...p, folder: folder || undefined, updatedAt: new Date().toISOString() };
        syncQueue.enqueue(next);
        return next;
      })
    );
    showAppToast(folder ? `Moved project to "${folder}".` : 'Removed project from folder.');
  };

  const handleRenameProject = (projectId: string, newName: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = { ...p, name: newName, updatedAt: new Date().toISOString() };
        syncQueue.enqueue(next);
        return next;
      })
    );
    showAppToast(`Renamed project to "${newName}".`);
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

  const renderGlobalLoaders = () => (
    <>
      {bootPhase !== 'done' && (
        <StudioLoadingScreen
          title="CutTool Studio"
          subtitle="Initializing Design Canvas, Video Cut Engine & PostgreSQL Sync…"
          badge="CREATIVE SUITE"
          exiting={bootPhase === 'exiting'}
          steps={['Canvas Engine', 'Video & Cut FX', 'Audio Synth', 'PostgreSQL Sync']}
        />
      )}
      {bootPhase === 'done' && pageLoader && (
        <StudioLoadingScreen
          title={pageLoader.title}
          subtitle={pageLoader.subtitle}
          badge={pageLoader.badge}
          steps={pageLoader.steps}
          exiting={pageLoader.exiting}
        />
      )}
    </>
  );

  if (view === 'editor' && activeProjectId && !activeProject && !dbLoaded) {
    return (
      <StudioLoadingScreen
        title="CutTool Studio"
        subtitle="Restoring your studio workspace from PostgreSQL…"
        badge="SESSION RESTORE"
        steps={['Locating Project', 'Restoring Layers', 'Syncing Timeline']}
      />
    );
  }

  if (effectiveView === 'editor' && effectiveActiveProject) {
    return (
      <>
        <EditorWorkspace
          key={effectiveActiveProject.id}
          project={effectiveActiveProject}
          userRole={userRole}
          favoriteTemplateIds={favoriteTemplateIds}
          initialShowTour={showTourOnOpen}
          initialPageId={activeEditorPageId}
          syncStatus={syncStatus}
          onFlushSync={() => syncQueue.flushNow(effectiveActiveProject.id)}
          onActivePageChange={(pageId) => setActiveEditorPageId(pageId)}
          onTourClosed={() => setShowTourOnOpen(false)}
          onUpdateProject={(updated) => {
            setPendingUrlMode(null);
            setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            syncQueue.enqueue(updated);
          }}
          onBackToDashboard={() => {
            void syncQueue.flushNow(effectiveActiveProject.id);
            setActiveProjectId(null);
            setActiveEditorPageId(null);
            setPendingUrlMode(null);
            setView('dashboard');
          }}
          onSaveAsTemplate={handleSaveProjectAsTemplate}
          onToggleFavoriteTemplate={handleToggleFav}
          onUseTemplateInNewProject={(tpl) => handleUseTemplate(tpl)}
          onOpenAdminTemplates={() => {
            if (!getRolePermissions(userRole).canAccessAdmin) {
              showAppToast('Admin Templates requires Owner role.');
              return;
            }
            void syncQueue.flushNow(effectiveActiveProject.id);
            setAdminInitialTab('templates');
            setView('admin');
          }}
          onCreateBulkProjects={(newProjects) => {
            setProjects((prev) => [...newProjects, ...prev]);
            newProjects.forEach((p) => syncQueue.enqueue(p));
          }}
        />
        {renderGlobalLoaders()}
      </>
    );
  }

  if (effectiveView === 'admin') {
    return (
      <>
        <AdminDashboard
          localProjects={projects}
          initialTab={adminInitialTab}
          onBack={() => setView('dashboard')}
          onOpenProject={(id) => {
            const target = projects.find((p) => p.id === id);
            triggerPageLoader({
              title: target?.name || 'Studio Project',
              subtitle: 'Opening project from Admin Command Center…',
              badge: 'OPENING PROJECT',
              steps: ['Loading Pages', 'Loading Media', 'Ready'],
            });
            setActiveProjectId(id);
            setActiveEditorPageId(target?.pages[0]?.id || null);
            setPendingUrlMode(null);
            setView('editor');
          }}
          onRestoreProject={handleRestoreProject}
          onPermanentDeleteProject={handlePermanentDeleteProject}
        />
        {appDialog && (
          <StudioDialogModal config={appDialog} onClose={() => setAppDialog(null)} />
        )}
        {appToast && (
          <StudioAlertToast
            message={appToast}
            position="top-right"
            durationMs={3200}
            onDismiss={() => setAppToast(null)}
          />
        )}
        {renderGlobalLoaders()}
      </>
    );
  }

  return (
    <>
      {effectiveView === 'drama' ? (
        <KhmerDramaStudio
          onBack={() => setView('dashboard')}
          onSendToVideoEditor={({ title, clips, aspectRatio }) => {
            const dims =
              aspectRatio === '9:16'
                ? { width: 1080, height: 1920 }
                : aspectRatio === '1:1'
                  ? { width: 1080, height: 1080 }
                  : aspectRatio === '4:5'
                    ? { width: 1080, height: 1350 }
                    : { width: 1920, height: 1080 };
            const base = createBlankProject({
              name: `${title} (Khmer Recap)`,
              width: dims.width,
              height: dims.height,
              unit: 'px',
              mode: 'video',
              formatLabel: `${dims.width} × ${dims.height} px · ${aspectRatio}`,
            });
            openProject({ ...base, videoClips: clips });
          }}
        />
      ) : effectiveView === 'gallery' ? (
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
          activeTab={dashboardTab}
          onChangeTab={(nextTab) => setDashboardTab(nextTab)}
          onChangeRole={handleChangeRole}
          onOpenCreateNew={(tab = 'template') => setCreateModalTab(tab)}
          onCreateProject={(proj) => openProject(proj)}
          onOpenGallery={() => setView('gallery')}
          onOpenKhmerDrama={() => setView('drama')}
          onOpenAdmin={(nextAdminTab = 'projects') => {
            if (!getRolePermissions(userRole).canAccessAdmin) {
              showAppToast('Admin Dashboard requires Owner role. Switch to Owner in the left sidebar.');
              return;
            }
            triggerPageLoader({
              title: 'CutTool Admin',
              subtitle: 'Connecting to PostgreSQL 18 Command Center…',
              badge: 'ADMIN CONSOLE',
              steps: ['PostgreSQL Check', 'Loading Telemetry', 'Studio Assets'],
            });
            setAdminInitialTab(nextAdminTab);
            setView('admin');
          }}
          onOpenProject={(id) => {
            const target = projects.find((p) => p.id === id);
            triggerPageLoader({
              title: target?.name || 'CutTool Studio',
              subtitle: `Opening ${target?.mode === 'video' ? 'Video & Audio' : 'Design'} project…`,
              badge: target?.mode === 'video' ? 'VIDEO EDITOR' : 'DESIGN CANVAS',
              steps: ['Loading Artboards', 'Restoring Layers', 'Syncing Timeline'],
            });
            setActiveProjectId(id);
            setActiveEditorPageId(target?.pages[0]?.id || null);
            setPendingUrlMode(null);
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
        <StudioAlertToast
          message={appToast}
          position="top-right"
          durationMs={3200}
          onDismiss={() => setAppToast(null)}
        />
      )}
      {renderGlobalLoaders()}
    </>
  );
}

export default App;
