import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bookmark,
  Copy,
  Download,
  FilePlus2,
  Film,
  FolderOpen,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  MoreVertical,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
  User,
  Wand2,
} from 'lucide-react';
import type { StudioProject, TemplateItem, UserRole } from '../../types/studio';
import { TEMPLATE_GALLERY } from '../../data/presets';
import { formatRelativeTime } from '../../utils/canvasHelpers';
import { STATUS_META } from '../../services/lifecycleService';
import { getRolePermissions, ROLE_MATRIX } from '../../services/roleService';
import { StudioDialogModal, type StudioDialogConfig } from '../Modals/StudioDialogModal';

interface HomeDashboardProps {
  projects: StudioProject[];
  userRole: UserRole;
  favoriteTemplateIds: string[];
  activeTab?: 'active' | 'favorites' | 'templates' | 'trash';
  onChangeTab?: (tab: 'active' | 'favorites' | 'templates' | 'trash') => void;
  onChangeRole: (role: UserRole) => void;
  onOpenCreateNew: (initialTab?: 'template' | 'blank' | 'import' | 'campaign') => void;
  onOpenGallery: () => void;
  onOpenAdmin: () => void;
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRestoreProject: (projectId: string) => void;
  onPermanentDeleteProject: (projectId: string) => void;
  onMoveProjectToFolder: (projectId: string, folder: string) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onToggleFavoriteProject: (projectId: string) => void;
  onSaveAsTemplate: (projectId: string) => void;
  onUseTemplate: (template: TemplateItem) => void;
  onToggleFavoriteTemplate: (templateId: string) => void;
  onQuickTask: (task: 'photo' | 'face' | 'background' | 'product' | 'design' | 'video') => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  projects,
  userRole,
  favoriteTemplateIds,
  activeTab,
  onChangeTab,
  onChangeRole,
  onOpenCreateNew,
  onOpenGallery,
  onOpenAdmin,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onRestoreProject,
  onPermanentDeleteProject,
  onMoveProjectToFolder,
  onRenameProject,
  onToggleFavoriteProject,
  onSaveAsTemplate,
  onUseTemplate,
  onToggleFavoriteTemplate,
  onQuickTask,
}) => {
  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [internalTab, setInternalTab] = useState<'active' | 'favorites' | 'templates' | 'trash'>(
    activeTab || 'active'
  );
  const projectTab = activeTab ?? internalTab;
  const setProjectTab = (next: 'active' | 'favorites' | 'templates' | 'trash') => {
    setInternalTab(next);
    onChangeTab?.(next);
  };
  const [folders, setFolders] = useState<string[]>(['Campaigns', 'Social']);
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'status'>('updated');
  const [dialog, setDialog] = useState<StudioDialogConfig | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Ctrl+K / Cmd+K focuses Dashboard Search immediately
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        setMenuOpenId(null);
        setShowHelp(false);
        setShowNotifs(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const rolePerms = getRolePermissions(userRole);
  const activeProjects = projects.filter((p) => p.status !== 'deleted');
  const favoriteProjects = activeProjects.filter((p) => p.isFavorite);
  const savedTemplateProjects = activeProjects.filter((p) => p.isTemplate);
  const trashedProjects = projects.filter((p) => p.status === 'deleted');
  const sourceList =
    projectTab === 'trash'
      ? trashedProjects
      : projectTab === 'favorites'
        ? favoriteProjects
        : projectTab === 'templates'
          ? savedTemplateProjects
          : activeProjects;

  const filteredProjects = sourceList
    .filter((p) => {
      if (
        projectTab === 'active' &&
        selectedFolder !== 'All' &&
        (p.folder || '') !== selectedFolder
      ) {
        return false;
      }
      return (
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase())
      );
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'status') return (a.status || 'draft').localeCompare(b.status || 'draft');
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const featuredTemplates = TEMPLATE_GALLERY.slice(0, 4);

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        overflow: 'hidden',
        background:
          'radial-gradient(900px circle at 85% -10%, rgba(188, 166, 255, 0.06), transparent 55%), radial-gradient(800px circle at 15% 110%, rgba(154, 242, 193, 0.05), transparent 55%), var(--bg-app)',
      }}
    >
      {/* Flagship Studio Sidebar */}
      <aside
        className="dashboard-sidebar"
        style={{
          width: 244,
          borderRight: '1px solid var(--border)',
          background: 'linear-gradient(180deg, rgba(14, 18, 28, 0.98) 0%, rgba(10, 13, 21, 0.99) 100%)',
          display: 'flex',
          flexDirection: 'column',
          padding: '18px 14px 14px',
          gap: 16,
          flexShrink: 0,
        }}
      >
        {/* Brand Wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '2px 4px' }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: 'linear-gradient(135deg, #9AF2C1 0%, #5EEAD4 48%, #BCA6FF 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#06110B',
              fontFamily: 'var(--display)',
              fontWeight: 800,
              fontSize: 18,
              boxShadow:
                '0 6px 20px rgba(154, 242, 193, 0.28), inset 0 1px 0 rgba(255,255,255,0.55)',
            }}
          >
            C
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              className="display-title"
              style={{
                fontWeight: 800,
                fontSize: 15.5,
                lineHeight: 1.15,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>CutTool</span>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  padding: '2px 5px',
                  borderRadius: 5,
                  background: 'linear-gradient(135deg, rgba(154,242,193,0.18), rgba(188,166,255,0.22))',
                  border: '1px solid rgba(154,242,193,0.32)',
                  color: 'var(--accent)',
                }}
              >
                STUDIO
              </span>
            </div>
            <div className="subtext-meta" style={{ fontSize: 11, marginTop: 2 }}>
              Design · AI Cutout · Video
            </div>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          className="btn btn-primary"
          style={{ width: '100%', padding: '10px 14px', borderRadius: 11, fontSize: 13.5 }}
          onClick={() => onOpenCreateNew('template')}
        >
          <Plus size={16} strokeWidth={2.5} />
          Create New
        </button>

        {/* Navigation Groups */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, overflowY: 'auto' }}>
          <div className="nav-section-label">Workspace</div>

          <button
            className={`nav-item${projectTab === 'active' ? ' active' : ''}`}
            onClick={() => setProjectTab('active')}
          >
            <Home size={15} color={projectTab === 'active' ? 'var(--accent)' : undefined} />
            <span>Home &amp; Projects</span>
            <span className="badge" style={{ marginLeft: 'auto', fontFamily: 'var(--mono)' }}>
              {activeProjects.length}
            </span>
          </button>

          <button
            className={`nav-item${projectTab === 'favorites' ? ' active' : ''}`}
            onClick={() => setProjectTab('favorites')}
          >
            <Star
              size={15}
              color={projectTab === 'favorites' ? 'var(--warning)' : undefined}
              fill={projectTab === 'favorites' ? 'var(--warning)' : 'none'}
            />
            <span>Favorites</span>
            <span className="badge" style={{ marginLeft: 'auto', fontFamily: 'var(--mono)' }}>
              {favoriteProjects.length}
            </span>
          </button>

          <button
            className={`nav-item${projectTab === 'templates' ? ' active' : ''}`}
            onClick={() => setProjectTab('templates')}
          >
            <Bookmark
              size={15}
              color={projectTab === 'templates' ? 'var(--accent-secondary)' : undefined}
            />
            <span>My Templates</span>
            <span className="badge" style={{ marginLeft: 'auto', fontFamily: 'var(--mono)' }}>
              {savedTemplateProjects.length}
            </span>
          </button>

          <div className="nav-section-label" style={{ marginTop: 8 }}>
            Library
          </div>

          <button className="nav-item" onClick={onOpenGallery}>
            <Layers size={15} />
            <span>Template Gallery</span>
          </button>

          <button className="nav-item" onClick={() => onOpenCreateNew('import')}>
            <FolderOpen size={15} />
            <span>Import Design</span>
          </button>

          <button
            className={`nav-item${projectTab === 'trash' ? ' active-danger' : ''}`}
            onClick={() => setProjectTab('trash')}
          >
            <Trash2 size={15} />
            <span>Trash</span>
            {trashedProjects.length > 0 && (
              <span
                className="badge"
                style={{ marginLeft: 'auto', color: 'var(--danger)', fontFamily: 'var(--mono)' }}
              >
                {trashedProjects.length}
              </span>
            )}
          </button>

          <div className="nav-section-label" style={{ marginTop: 8 }}>
            System
          </div>

          <button
            className="btn btn-ai"
            onClick={onOpenAdmin}
            style={{ justifyContent: 'flex-start', padding: '9px 11px', borderRadius: 11 }}
          >
            <Shield size={15} color="var(--accent)" />
            <span>Admin Dashboard</span>
            <span
              className="badge"
              style={{
                marginLeft: 'auto',
                color: 'var(--accent)',
                fontSize: 9.5,
                fontFamily: 'var(--mono)',
                gap: 5,
              }}
            >
              <span className="pulse-dot" style={{ width: 5, height: 5, color: 'var(--accent)' }} />
              PG
            </span>
          </button>
        </nav>

        {/* Sleek Compact Role Switcher */}
        <div
          style={{
            padding: '10px 11px',
            borderRadius: 12,
            background: 'linear-gradient(180deg, rgba(22, 29, 43, 0.85), rgba(14, 19, 30, 0.95))',
            border: '1px solid var(--border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--text-muted)',
              }}
            >
              Access Role
            </span>
            <span
              className="badge"
              style={{
                color: rolePerms.badgeColor,
                borderColor: `${rolePerms.badgeColor}44`,
                fontSize: 10,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: rolePerms.badgeColor,
                }}
              />
              {rolePerms.label}
            </span>
          </div>
          <select
            className="input"
            aria-label="Active workspace role"
            value={userRole}
            onChange={(e) => onChangeRole(e.target.value as UserRole)}
            style={{ padding: '5px 9px', fontSize: 12, fontWeight: 600 }}
          >
            {(Object.keys(ROLE_MATRIX) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_MATRIX[r].label} Mode
              </option>
            ))}
          </select>
        </div>
      </aside>

      {/* Main Content Area */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Frosted Top Navigation */}
        <header
          style={{
            height: 64,
            borderBottom: '1px solid var(--border)',
            background: 'rgba(10, 13, 21, 0.78)',
            backdropFilter: 'blur(16px)',
            padding: '0 32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexShrink: 0,
            zIndex: 20,
          }}
        >
          <div style={{ position: 'relative', flex: '0 1 460px', width: '100%' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              ref={searchInputRef}
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects, templates, or formats..."
              aria-label="Search projects"
              style={{
                paddingLeft: 38,
                paddingRight: 54,
                background: 'rgba(18, 24, 37, 0.85)',
                borderRadius: 999,
                height: 38,
              }}
            />
            <span
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 10,
                fontFamily: 'var(--mono)',
                color: 'var(--text-muted)',
                padding: '2px 6px',
                borderRadius: 6,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border)',
                pointerEvents: 'none',
              }}
            >
              Ctrl+K
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
            <button
              className="icon-btn"
              onClick={() => {
                setShowHelp((v) => !v);
                setShowNotifs(false);
              }}
              title="Help & studio shortcuts"
              aria-label="Help"
            >
              <HelpCircle size={17} />
            </button>
            <button
              className="icon-btn"
              style={{ position: 'relative' }}
              onClick={() => {
                setShowNotifs((v) => !v);
                setShowHelp(false);
              }}
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell size={17} />
              <span
                style={{
                  position: 'absolute',
                  top: 7,
                  right: 7,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  boxShadow: '0 0 8px var(--accent)',
                }}
              />
            </button>
            <div
              title={`Signed in (${rolePerms.label})`}
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background:
                  'linear-gradient(135deg, rgba(154,242,193,0.28), rgba(188,166,255,0.32))',
                border: '1.5px solid rgba(154,242,193,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                marginLeft: 6,
                boxShadow: '0 4px 14px rgba(154,242,193,0.16)',
              }}
            >
              <User size={15} />
            </div>

            {showNotifs && (
              <div
                className="dropdown-menu"
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 36,
                  width: 300,
                  padding: 14,
                }}
              >
                <div className="display-title" style={{ fontWeight: 700, marginBottom: 8 }}>
                  Studio Status
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  • PostgreSQL sync &amp; local autosave are active.<br />
                  • AI Neural HD Cutout &amp; Draw Brush are ready in Editor.<br />
                  • Add your Gemini key in <code>backend/.env</code> for live AI generation.
                </div>
              </div>
            )}

            {showHelp && (
              <div
                className="dropdown-menu"
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 80,
                  width: 320,
                  padding: 14,
                }}
              >
                <div className="display-title" style={{ fontWeight: 700, marginBottom: 8 }}>
                  Studio Pro Shortcuts
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                  • <strong>Ctrl + Scroll</strong> to zoom 10%–500%, <strong>Shift + 2</strong> to focus selection.<br />
                  • Click <strong>Draw Cutout</strong> on any image to erase/keep with brush or lasso.<br />
                  • Use <strong>Layout</strong> in the editor to swap, resize, or float panels.<br />
                  • Press <strong>?</strong> inside the editor for the complete shortcut map.
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main Scroll Workspace */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '28px 34px 56px' }}>
          <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 34 }}>
            {/* Flagship Aurora Hero */}
            <section className="hero-aurora">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 18,
                  marginBottom: 22,
                }}
              >
                <div style={{ maxWidth: 640 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '4px 11px',
                      borderRadius: 999,
                      background: 'rgba(154, 242, 193, 0.1)',
                      border: '1px solid rgba(154, 242, 193, 0.28)',
                      color: 'var(--accent)',
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.03em',
                      marginBottom: 12,
                    }}
                  >
                    <Sparkles size={12} />
                    ALL-IN-ONE CREATIVE SUITE
                  </div>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: 34,
                      fontWeight: 800,
                      lineHeight: 1.12,
                      letterSpacing: '-0.035em',
                    }}
                  >
                    Create anything.{' '}
                    <span className="gradient-text">Edit everything.</span>
                  </h1>
                  <p className="subtext-hero" style={{ margin: '10px 0 0', maxWidth: 560 }}>
                    Craft product cards, AI cutouts, short videos, audio mixes, and reusable templates in one calm, focused studio.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '10px 16px', borderRadius: 11 }}
                    onClick={onOpenGallery}
                  >
                    <Layers size={15} />
                    Browse Templates
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{ padding: '10px 18px', borderRadius: 11 }}
                    onClick={() => onOpenCreateNew('blank')}
                  >
                    <FilePlus2 size={15} />
                    Start Blank Canvas
                  </button>
                </div>
              </div>

              {/* Bento Quick-Launch Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                  gap: 12,
                }}
              >
                {[
                  {
                    id: 'design' as const,
                    title: 'Graphic Design',
                    desc: 'Product cards, flyers & ads',
                    icon: <Layers size={18} color="#9AF2C1" />,
                    glow: 'rgba(154, 242, 193, 0.16)',
                    ring: 'rgba(154, 242, 193, 0.3)',
                  },
                  {
                    id: 'product' as const,
                    title: 'Product Shot',
                    desc: 'Isolate & polish catalog items',
                    icon: <ImageIcon size={18} color="#5EEAD4" />,
                    glow: 'rgba(94, 234, 212, 0.16)',
                    ring: 'rgba(94, 234, 212, 0.3)',
                  },
                  {
                    id: 'face' as const,
                    title: 'Portrait & Retouch',
                    desc: 'Guided masks & lighting',
                    icon: <Wand2 size={18} color="#BCA6FF" />,
                    glow: 'rgba(188, 166, 255, 0.18)',
                    ring: 'rgba(188, 166, 255, 0.32)',
                  },
                  {
                    id: 'background' as const,
                    title: 'AI Remove BG',
                    desc: 'Neural HD & draw-to-erase',
                    icon: <Sparkles size={18} color="#F4C56B" />,
                    glow: 'rgba(244, 197, 107, 0.16)',
                    ring: 'rgba(244, 197, 107, 0.3)',
                  },
                  {
                    id: 'video' as const,
                    title: 'Video & Audio',
                    desc: 'Multi-track timeline & captions',
                    icon: <Film size={18} color="#60A5FA" />,
                    glow: 'rgba(96, 165, 250, 0.16)',
                    ring: 'rgba(96, 165, 250, 0.3)',
                  },
                ].map((task) => (
                  <button
                    key={task.id}
                    className="quick-tile"
                    onClick={() => onQuickTask(task.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          background: task.glow,
                          border: `1px solid ${task.ring}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {task.icon}
                      </div>
                      <ArrowRight size={15} className="quick-arrow" />
                    </div>
                    <div>
                      <div
                        className="display-title"
                        style={{ fontWeight: 700, fontSize: 14, color: '#F8FAFC' }}
                      >
                        {task.title}
                      </div>
                      <div className="subtext-card" style={{ marginTop: 3 }}>
                        {task.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Projects / Favorites / Saved Templates / Trash */}
            <section>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 16,
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
                    {projectTab === 'trash'
                      ? 'Trash'
                      : projectTab === 'favorites'
                        ? 'Favorite Projects'
                        : projectTab === 'templates'
                          ? 'My Saved Templates'
                          : 'Recent Projects'}
                  </h2>
                  <span
                    className="badge"
                    style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}
                  >
                    {filteredProjects.length}
                  </span>
                </div>

                {projectTab === 'active' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {['All', ...folders].map((f) => (
                      <button
                        key={f}
                        className={selectedFolder === f ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ borderRadius: 999, padding: '5px 12px' }}
                        onClick={() => setSelectedFolder(f)}
                      >
                        {f}
                      </button>
                    ))}
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ borderRadius: 999 }}
                      onClick={() =>
                        setDialog({
                          kind: 'prompt',
                          title: 'Create New Folder',
                          message: 'Organize projects into folders on your dashboard.',
                          placeholder: 'e.g. Q4 Campaigns',
                          confirmLabel: 'Create Folder',
                          onConfirm: (val) => {
                            if (val && !folders.includes(val)) {
                              setFolders((prev) => [...prev, val]);
                              setSelectedFolder(val);
                            }
                          },
                        })
                      }
                    >
                      + Folder
                    </button>
                    <select
                      className="input"
                      aria-label="Sort projects"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'status')}
                      style={{ width: 152, padding: '5px 10px', fontSize: 12, borderRadius: 999 }}
                    >
                      <option value="updated">Sort: Last edited</option>
                      <option value="name">Sort: Name (A–Z)</option>
                      <option value="status">Sort: Status</option>
                    </select>
                  </div>
                )}
              </div>

              {filteredProjects.length === 0 ? (
                <div
                  style={{
                    border: '1px dashed rgba(154, 242, 193, 0.22)',
                    borderRadius: 18,
                    padding: '48px 24px',
                    textAlign: 'center',
                    background: 'rgba(15, 20, 31, 0.65)',
                  }}
                >
                  <div className="display-title" style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                    {projectTab === 'trash'
                      ? 'Trash is empty'
                      : projectTab === 'favorites'
                        ? 'No favorite projects yet'
                        : projectTab === 'templates'
                          ? 'No saved templates yet'
                          : projects.length === 0
                            ? 'Create designs your way.'
                            : 'No matching projects'}
                  </div>
                  <p style={{ color: 'var(--text-secondary)', maxWidth: 440, margin: '0 auto 18px' }}>
                    {projectTab === 'trash'
                      ? 'Deleted projects appear here so you can restore them anytime.'
                      : projectTab === 'favorites'
                        ? 'Click the star icon on any project card to pin it here.'
                        : 'Start with a studio template or a blank canvas and customize every pixel.'}
                  </p>
                  {projectTab === 'active' && (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                      <button className="btn btn-secondary" onClick={onOpenGallery}>
                        Browse Templates
                      </button>
                      <button className="btn btn-primary" onClick={() => onOpenCreateNew('blank')}>
                        Create Blank Design
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(264px, 1fr))',
                    gap: 18,
                  }}
                >
                  {filteredProjects.map((project) => {
                    const firstPage = project.pages[0];
                    const firstImg = firstPage?.layers.find((l) => l.type === 'image' && l.src);
                    const statusColor = STATUS_META[project.status || 'draft'].color;
                    return (
                      <div
                        key={project.id}
                        className="studio-card"
                        style={{
                          overflow: 'visible',
                          position: 'relative',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        {/* Gallery-Framed Thumbnail Stage */}
                        <button
                          onClick={() => onOpenProject(project.id)}
                          className="project-thumb-wrap"
                          style={{
                            height: 168,
                            width: '100%',
                            background:
                              'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.06), transparent 70%), #0A0E16',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 14,
                          }}
                        >
                          {/* Floating Mini Artboard inside Dark Mat */}
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              borderRadius: 10,
                              background:
                                firstPage?.background === 'transparent'
                                  ? 'repeating-conic-gradient(#1f2735 0% 25%, #131924 0% 50%) 50% / 14px 14px'
                                  : firstPage?.background || '#1E2530',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                              padding: 10,
                              boxShadow:
                                '0 10px 26px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.08)',
                            }}
                          >
                            {firstImg?.src ? (
                              <img
                                src={firstImg.src}
                                alt={project.name}
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '100%',
                                  objectFit: 'contain',
                                  borderRadius: 6,
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  color: '#64748b',
                                  fontSize: 12,
                                  fontFamily: 'var(--mono)',
                                }}
                              >
                                {project.pages[0]?.layers.length || 0} layers
                              </div>
                            )}
                          </div>

                          {/* Frosted Hover Overlay */}
                          <div className="project-open-overlay">
                            <span
                              className="glass-pill"
                              style={{
                                borderColor: 'rgba(154, 242, 193, 0.48)',
                                color: 'var(--accent)',
                                padding: '5px 12px',
                              }}
                            >
                              Open in Studio <ArrowRight size={12} />
                            </span>
                          </div>

                          <span
                            className="glass-pill"
                            style={{ position: 'absolute', top: 10, left: 10 }}
                          >
                            {project.mode === 'video'
                              ? 'Video'
                              : project.mode === 'audio'
                                ? 'Audio'
                                : 'Design'}
                          </span>
                          <span
                            className="glass-pill"
                            style={{ position: 'absolute', top: 10, right: 10, color: statusColor }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: statusColor,
                              }}
                            />
                            {STATUS_META[project.status || 'draft'].label}
                          </span>
                        </button>

                        {projectTab !== 'trash' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoriteProject(project.id);
                            }}
                            title={project.isFavorite ? 'Remove favorite' : 'Pin to favorites'}
                            aria-label={`Favorite ${project.name}`}
                            style={{
                              position: 'absolute',
                              top: 132,
                              right: 12,
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'rgba(7, 10, 16, 0.78)',
                              backdropFilter: 'blur(8px)',
                              border: '1px solid rgba(255,255,255,0.14)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: project.isFavorite ? '#F4C56B' : '#CBD5E1',
                              zIndex: 5,
                            }}
                          >
                            <Star size={13} fill={project.isFavorite ? '#F4C56B' : 'none'} />
                          </button>
                        )}

                        {projectTab === 'trash' && (
                          <div style={{ display: 'flex', gap: 6, padding: '10px 14px 0' }}>
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ flex: 1 }}
                              onClick={() => onRestoreProject(project.id)}
                            >
                              Restore
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ flex: 1 }}
                              onClick={() => onPermanentDeleteProject(project.id)}
                            >
                              Delete forever
                            </button>
                          </div>
                        )}

                        <div
                          style={{
                            padding: '13px 14px 14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div
                            style={{ minWidth: 0, cursor: 'pointer' }}
                            onClick={() => onOpenProject(project.id)}
                          >
                            <div
                              className="display-title"
                              style={{
                                fontWeight: 700,
                                fontSize: 14.5,
                                color: '#F8FAFC',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {project.name}
                            </div>
                            <div
                              className="subtext-meta"
                              style={{
                                marginTop: 4,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              <span>{formatRelativeTime(project.updatedAt)}</span>
                              <span style={{ opacity: 0.45 }}>·</span>
                              <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                                {project.width}×{project.height}
                              </span>
                              <span style={{ opacity: 0.45 }}>·</span>
                              <span>
                                {project.pages.length}{' '}
                                {project.pages.length === 1 ? 'page' : 'pages'}
                              </span>
                            </div>
                          </div>

                          <div style={{ position: 'relative' }}>
                            <button
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              aria-label={`Actions for ${project.name}`}
                              onClick={() =>
                                setMenuOpenId((prev) => (prev === project.id ? null : project.id))
                              }
                            >
                              <MoreVertical size={15} />
                            </button>

                            {menuOpenId === project.id && (
                              <div
                                className="dropdown-menu"
                                style={{
                                  position: 'absolute',
                                  right: 0,
                                  bottom: 36,
                                  width: 184,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 2,
                                }}
                              >
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onOpenProject(project.id);
                                  }}
                                >
                                  <Download size={14} /> Open in Studio
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    setDialog({
                                      kind: 'prompt',
                                      title: 'Rename Project',
                                      defaultValue: project.name,
                                      placeholder: 'Enter project name…',
                                      confirmLabel: 'Rename',
                                      onConfirm: (next) => {
                                        if (next) onRenameProject(project.id, next);
                                      },
                                    });
                                  }}
                                >
                                  <FilePlus2 size={14} /> Rename
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onDuplicateProject(project.id);
                                  }}
                                >
                                  <Copy size={14} /> Duplicate
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    setDialog({
                                      kind: 'prompt',
                                      title: `Move "${project.name}"`,
                                      message: 'Pick an existing folder below or type a new folder name (leave empty to remove from folders).',
                                      defaultValue: project.folder || folders[0] || '',
                                      placeholder: 'Folder name…',
                                      suggestions: folders,
                                      confirmLabel: 'Move Project',
                                      onConfirm: (trimmed = '') => {
                                        if (trimmed && !folders.includes(trimmed)) {
                                          setFolders((prev) => [...prev, trimmed]);
                                        }
                                        onMoveProjectToFolder(project.id, trimmed);
                                      },
                                    });
                                  }}
                                >
                                  <FolderOpen size={14} /> Move to Folder
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onSaveAsTemplate(project.id);
                                  }}
                                >
                                  <Bookmark size={14} /> Save as Template
                                </button>
                                <div style={{ height: 1, background: 'var(--border)', margin: '2px 4px' }} />
                                <button
                                  className="btn btn-ghost btn-sm"
                                  disabled={!rolePerms.canDeleteProject}
                                  style={{
                                    width: '100%',
                                    justifyContent: 'flex-start',
                                    color: 'var(--danger)',
                                    opacity: rolePerms.canDeleteProject ? 1 : 0.45,
                                  }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onDeleteProject(project.id);
                                  }}
                                >
                                  <Trash2 size={14} /> Move to Trash
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Featured Templates */}
            <section>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Featured Templates</h2>
                  <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
                    Ready to customize
                  </span>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={onOpenGallery}>
                  View full gallery <ArrowRight size={14} />
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(264px, 1fr))',
                  gap: 18,
                }}
              >
                {featuredTemplates.map((tpl) => {
                  const isFav = favoriteTemplateIds.includes(tpl.id);
                  const firstImg = tpl.pages[0]?.layers.find((l) => l.type === 'image' && l.src);
                  return (
                    <div
                      key={tpl.id}
                      className="studio-card"
                      style={{
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      <div
                        className="project-thumb-wrap"
                        style={{
                          height: 164,
                          background:
                            'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.06), transparent 70%), #0A0E16',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 14,
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            borderRadius: 10,
                            background: tpl.pages[0]?.background || '#f8fafc',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 10,
                            boxShadow: '0 10px 26px rgba(0,0,0,0.42)',
                          }}
                        >
                          {firstImg?.src && (
                            <img
                              src={firstImg.src}
                              alt={tpl.name}
                              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                            />
                          )}
                        </div>
                        <button
                          onClick={() => onToggleFavoriteTemplate(tpl.id)}
                          title={isFav ? 'Remove from favorites' : 'Save template'}
                          style={{
                            position: 'absolute',
                            top: 10,
                            right: 10,
                            width: 30,
                            height: 30,
                            borderRadius: '50%',
                            background: 'rgba(7, 10, 16, 0.78)',
                            backdropFilter: 'blur(8px)',
                            border: '1px solid rgba(255,255,255,0.14)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: isFav ? '#F4C56B' : '#F4F6F8',
                          }}
                        >
                          <Star size={14} fill={isFav ? '#F4C56B' : 'none'} />
                        </button>
                      </div>
                      <div
                        style={{
                          padding: '14px 15px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          flex: 1,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <div className="display-title" style={{ fontWeight: 700, fontSize: 14.5 }}>
                            {tpl.name}
                          </div>
                          <span className="badge">{tpl.category}</span>
                        </div>
                        <div className="subtext-card" style={{ flex: 1 }}>
                          {tpl.description}
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginTop: 6,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              color: 'var(--text-muted)',
                              fontFamily: 'var(--mono)',
                            }}
                          >
                            {tpl.formatLabel}
                          </span>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => onUseTemplate(tpl)}
                          >
                            Use Template
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </main>
      </div>

      {dialog && <StudioDialogModal config={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
};
