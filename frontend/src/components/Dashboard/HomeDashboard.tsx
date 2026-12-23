import React, { useState } from 'react';
import {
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

interface HomeDashboardProps {
  projects: StudioProject[];
  userRole: UserRole;
  favoriteTemplateIds: string[];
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
  const [projectTab, setProjectTab] = useState<'active' | 'favorites' | 'templates' | 'trash'>('active');
  const [folders, setFolders] = useState<string[]>(['Campaigns', 'Social']);
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'status'>('updated');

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
      if (projectTab === 'active' && selectedFolder !== 'All' && (p.folder || '') !== selectedFolder) {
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
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', background: 'var(--bg-app)' }}>
      {/* Studio Left Sidebar */}
      <aside
        style={{
          width: 224,
          borderRight: '1px solid var(--border)',
          background: 'var(--bg-panel)',
          display: 'flex',
          flexDirection: 'column',
          padding: '16px 12px',
          gap: 18,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px' }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#090B0F',
              fontWeight: 900,
              fontSize: 16,
              boxShadow: '0 4px 14px rgba(154, 242, 193, 0.22)',
            }}
          >
            C
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, letterSpacing: '-0.02em' }}>
              CutTool Studio
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Creative Suite</div>
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', padding: '9px 12px' }}
          onClick={() => onOpenCreateNew('template')}
        >
          <Plus size={16} />
          Create new
        </button>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <button
            className="btn"
            onClick={() => setProjectTab('active')}
            style={{
              justifyContent: 'flex-start',
              background: projectTab === 'active' ? 'var(--accent-soft)' : 'transparent',
              color: projectTab === 'active' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Home size={15} /> Home &amp; Projects
            <span className="badge" style={{ marginLeft: 'auto' }}>{activeProjects.length}</span>
          </button>

          <button
            className="btn"
            onClick={() => setProjectTab('favorites')}
            style={{
              justifyContent: 'flex-start',
              background: projectTab === 'favorites' ? 'rgba(244, 197, 107, 0.14)' : 'transparent',
              color: projectTab === 'favorites' ? 'var(--warning)' : 'var(--text-secondary)',
            }}
          >
            <Star size={15} /> Favorites
            <span className="badge" style={{ marginLeft: 'auto' }}>{favoriteProjects.length}</span>
          </button>

          <button
            className="btn"
            onClick={() => setProjectTab('templates')}
            style={{
              justifyContent: 'flex-start',
              background: projectTab === 'templates' ? 'rgba(188, 166, 255, 0.14)' : 'transparent',
              color: projectTab === 'templates' ? 'var(--accent-secondary)' : 'var(--text-secondary)',
            }}
          >
            <Bookmark size={15} /> My Templates
            <span className="badge" style={{ marginLeft: 'auto' }}>{savedTemplateProjects.length}</span>
          </button>

          <button
            className="btn btn-ghost"
            onClick={onOpenGallery}
            style={{ justifyContent: 'flex-start' }}
          >
            <Layers size={15} /> Template Gallery
          </button>

          <button
            className="btn btn-ghost"
            onClick={() => onOpenCreateNew('import')}
            style={{ justifyContent: 'flex-start' }}
          >
            <FolderOpen size={15} /> Import Design
          </button>

          <button
            className="btn"
            onClick={() => setProjectTab('trash')}
            style={{
              justifyContent: 'flex-start',
              background: projectTab === 'trash' ? 'rgba(243, 140, 140, 0.14)' : 'transparent',
              color: projectTab === 'trash' ? 'var(--danger)' : 'var(--text-secondary)',
            }}
          >
            <Trash2 size={15} /> Trash
            {trashedProjects.length > 0 && (
              <span className="badge" style={{ marginLeft: 'auto', color: 'var(--danger)' }}>
                {trashedProjects.length}
              </span>
            )}
          </button>

          <div style={{ height: 1, background: 'var(--border)', margin: '6px 4px' }} />

          <button
            className="btn btn-ai"
            onClick={onOpenAdmin}
            style={{ justifyContent: 'flex-start' }}
          >
            <Shield size={15} color="var(--accent)" /> Admin Dashboard
            <span className="badge" style={{ marginLeft: 'auto', color: 'var(--accent)', fontSize: 9.5 }}>
              PG
            </span>
          </button>
        </nav>

        <div
          style={{
            marginTop: 'auto',
            padding: 11,
            borderRadius: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            fontSize: 11,
            color: 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Workspace Role</span>
            <span className="badge" style={{ color: rolePerms.badgeColor, fontSize: 10 }}>
              {rolePerms.label}
            </span>
          </div>
          <select
            className="input"
            aria-label="Active workspace role"
            value={userRole}
            onChange={(e) => onChangeRole(e.target.value as UserRole)}
            style={{ padding: '4px 8px', fontSize: 11.5 }}
          >
            {(Object.keys(ROLE_MATRIX) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_MATRIX[r].label}
              </option>
            ))}
          </select>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
            {rolePerms.description}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Top Bar */}
        <header
          style={{
            height: 60,
            borderBottom: '1px solid var(--border)',
            background: 'rgba(16, 20, 27, 0.85)',
            backdropFilter: 'blur(10px)',
            padding: '0 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexShrink: 0,
          }}
        >
          <div style={{ position: 'relative', flex: '0 1 440px', width: '100%' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects, formats, or templates..."
              aria-label="Search projects"
              style={{ paddingLeft: 36, background: 'var(--bg-surface)', borderRadius: 999 }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
            <button
              className="btn btn-ghost"
              onClick={() => setShowHelp((v) => !v)}
              title="Help & shortcuts"
              aria-label="Help"
            >
              <HelpCircle size={17} />
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => setShowNotifs((v) => !v)}
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell size={17} />
            </button>
            <div
              title="Studio Profile"
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, rgba(154,242,193,0.2), rgba(188,166,255,0.2))',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-primary)',
                marginLeft: 4,
              }}
            >
              <User size={15} />
            </div>

            {showNotifs && (
              <div
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 36,
                  width: 290,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: 14,
                  boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
                  zIndex: 50,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8 }}>Notifications</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  • Autosave is enabled locally for all projects.<br />
                  • Configure your Gemini API key in <code>backend/.env</code> for live AI generation.
                </div>
              </div>
            )}

            {showHelp && (
              <div
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 84,
                  width: 310,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: 14,
                  boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
                  zIndex: 50,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Quick Tips</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  • Start from a template or a blank canvas.<br />
                  • Double-click text on the canvas to edit inline.<br />
                  • Select any image and click <strong>Edit image</strong> for Face, Product, or Background edits.<br />
                  • Switch between <strong>Design</strong> and <strong>Video</strong> modes anytime in the editor.
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main Scroll Area */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '26px 32px 52px' }}>
          <div style={{ maxWidth: 1220, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 30 }}>
            {/* Studio Hero Banner */}
            <section
              style={{
                borderRadius: 16,
                padding: '22px 24px',
                border: '1px solid var(--border)',
                background:
                  'radial-gradient(circle at 0% 0%, rgba(154, 242, 193, 0.12), transparent 45%), radial-gradient(circle at 100% 100%, rgba(188, 166, 255, 0.12), transparent 45%), var(--bg-panel)',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.025em' }}>
                    Create designs your way.
                  </h1>
                  <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
                    Start with a template or a blank canvas. Edit layers, audio, and captions in one studio.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-secondary" onClick={onOpenGallery}>
                    <Layers size={15} />
                    Browse templates
                  </button>
                  <button className="btn btn-primary" onClick={() => onOpenCreateNew('blank')}>
                    <FilePlus2 size={15} />
                    Create blank design
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                  gap: 10,
                }}
              >
                {[
                  {
                    id: 'design' as const,
                    title: 'Create a design',
                    desc: 'Product cards, flyers & ads',
                    icon: <Layers size={17} color="#9AF2C1" />,
                    tint: 'rgba(154, 242, 193, 0.13)',
                  },
                  {
                    id: 'product' as const,
                    title: 'Edit a product image',
                    desc: 'Isolate & clean up shots',
                    icon: <ImageIcon size={17} color="#8DE9B8" />,
                    tint: 'rgba(141, 233, 184, 0.13)',
                  },
                  {
                    id: 'face' as const,
                    title: 'Retouch a face',
                    desc: 'Guided portrait & masks',
                    icon: <Wand2 size={17} color="#BCA6FF" />,
                    tint: 'rgba(188, 166, 255, 0.14)',
                  },
                  {
                    id: 'background' as const,
                    title: 'Change a background',
                    desc: 'Replace studio scenes',
                    icon: <Sparkles size={17} color="#F4C56B" />,
                    tint: 'rgba(244, 197, 107, 0.14)',
                  },
                  {
                    id: 'video' as const,
                    title: 'Edit a video',
                    desc: 'Timeline, audio & captions',
                    icon: <Film size={17} color="#60A5FA" />,
                    tint: 'rgba(96, 165, 250, 0.14)',
                  },
                ].map((task) => (
                  <button
                    key={task.id}
                    className="studio-card"
                    onClick={() => onQuickTask(task.id)}
                    style={{
                      textAlign: 'left',
                      padding: '13px 14px',
                      background: 'rgba(22, 28, 36, 0.82)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        background: task.tint,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {task.icon}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{task.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{task.desc}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Projects / Trash */}
            <section>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
                  gap: 10,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {projectTab === 'trash'
                    ? `Trash (${trashedProjects.length})`
                    : projectTab === 'favorites'
                      ? `Favorite projects (${filteredProjects.length})`
                      : projectTab === 'templates'
                        ? `My saved templates (${filteredProjects.length})`
                        : `Recent projects (${filteredProjects.length})`}
                </h2>

                {projectTab === 'active' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {['All', ...folders].map((f) => (
                      <button
                        key={f}
                        className={selectedFolder === f ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ padding: '4px 10px', fontSize: 11.5 }}
                        onClick={() => setSelectedFolder(f)}
                      >
                        {f}
                      </button>
                    ))}
                    <button
                      className="btn btn-ghost"
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      onClick={() => {
                        const name = window.prompt('New folder name:');
                        if (name && name.trim() && !folders.includes(name.trim())) {
                          setFolders((prev) => [...prev, name.trim()]);
                        }
                      }}
                    >
                      + Folder
                    </button>
                    <select
                      className="input"
                      aria-label="Sort projects"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'status')}
                      style={{ width: 136, padding: '4px 8px', fontSize: 11.5 }}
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
                    border: '1px dashed var(--border-strong)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '44px 24px',
                    textAlign: 'center',
                    background: 'var(--bg-panel)',
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
                    {projectTab === 'trash'
                      ? 'Trash is empty'
                      : projects.length === 0
                        ? 'Create designs your way.'
                        : 'No matching projects'}
                  </div>
                  <p style={{ color: 'var(--text-secondary)', maxWidth: 440, margin: '0 auto 18px' }}>
                    {projectTab === 'trash'
                      ? 'Deleted projects appear here so you can restore them anytime.'
                      : 'Start with a template or a blank canvas. Customize every detail and save your work for next time.'}
                  </p>
                  {projectTab === 'active' && (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                      <button className="btn btn-secondary" onClick={onOpenGallery}>
                        Browse templates
                      </button>
                      <button className="btn btn-primary" onClick={() => onOpenCreateNew('blank')}>
                        Create blank design
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                    gap: 16,
                  }}
                >
                  {filteredProjects.map((project) => {
                    const firstPage = project.pages[0];
                    const firstImg = firstPage?.layers.find((l) => l.type === 'image' && l.src);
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
                        <button
                          onClick={() => onOpenProject(project.id)}
                          style={{
                            height: 152,
                            width: '100%',
                            background: firstPage?.background || '#1E2530',
                            borderTopLeftRadius: 'var(--radius-md)',
                            borderTopRightRadius: 'var(--radius-md)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                            position: 'relative',
                            padding: 14,
                          }}
                        >
                          {firstImg?.src ? (
                            <img
                              src={firstImg.src}
                              alt={project.name}
                              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 6 }}
                            />
                          ) : (
                            <div style={{ color: '#64748b', fontSize: 12 }}>
                              {project.pages[0]?.layers.length || 0} layers • {project.formatLabel}
                            </div>
                          )}
                          <span
                            className="badge"
                            style={{
                              position: 'absolute',
                              top: 8,
                              left: 8,
                              background: 'rgba(9, 11, 15, 0.8)',
                              color: '#F4F6F8',
                            }}
                          >
                            {project.mode === 'video'
                              ? 'Video'
                              : project.mode === 'audio'
                                ? 'Audio'
                                : 'Design'}
                          </span>
                          <span
                            className="badge"
                            style={{
                              position: 'absolute',
                              top: 8,
                              right: 8,
                              background: 'rgba(9, 11, 15, 0.85)',
                              color: STATUS_META[project.status || 'draft'].color,
                            }}
                          >
                            {STATUS_META[project.status || 'draft'].label}
                          </span>
                        </button>

                        {projectTab !== 'trash' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoriteProject(project.id);
                            }}
                            title={project.isFavorite ? 'Remove favorite' : 'Add to favorites'}
                            aria-label={`Favorite ${project.name}`}
                            style={{
                              position: 'absolute',
                              top: 118,
                              right: 8,
                              width: 26,
                              height: 26,
                              borderRadius: '50%',
                              background: 'rgba(9, 11, 15, 0.78)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: project.isFavorite ? '#F4C56B' : '#CBD5E1',
                            }}
                          >
                            <Star size={13} fill={project.isFavorite ? '#F4C56B' : 'none'} />
                          </button>
                        )}

                        {projectTab === 'trash' && (
                          <div style={{ display: 'flex', gap: 6, padding: '8px 12px 0' }}>
                            <button
                              className="btn btn-primary"
                              style={{ flex: 1, fontSize: 11, padding: '5px 8px' }}
                              onClick={() => onRestoreProject(project.id)}
                            >
                              Restore
                            </button>
                            <button
                              className="btn btn-danger"
                              style={{ flex: 1, fontSize: 11, padding: '5px 8px' }}
                              onClick={() => onPermanentDeleteProject(project.id)}
                            >
                              Delete forever
                            </button>
                          </div>
                        )}

                        <div
                          style={{
                            padding: '11px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => onOpenProject(project.id)}>
                            <div
                              style={{
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {project.name}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                              Edited {formatRelativeTime(project.updatedAt)} • {project.pages.length}p •{' '}
                              {project.exportHistory?.length || 0} exp
                            </div>
                          </div>

                          <div style={{ position: 'relative' }}>
                            <button
                              className="btn btn-ghost"
                              style={{ padding: 5 }}
                              aria-label={`Actions for ${project.name}`}
                              onClick={() =>
                                setMenuOpenId((prev) => (prev === project.id ? null : project.id))
                              }
                            >
                              <MoreVertical size={15} />
                            </button>

                            {menuOpenId === project.id && (
                              <div
                                style={{
                                  position: 'absolute',
                                  right: 0,
                                  bottom: 34,
                                  width: 168,
                                  background: 'var(--bg-elevated)',
                                  border: '1px solid var(--border-strong)',
                                  borderRadius: 10,
                                  padding: 4,
                                  zIndex: 40,
                                  boxShadow: '0 14px 32px rgba(0,0,0,0.55)',
                                }}
                              >
                                <button
                                  className="btn btn-ghost"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onOpenProject(project.id);
                                  }}
                                >
                                  <Download size={14} /> Open in editor
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    const next = window.prompt('Rename project:', project.name);
                                    if (next && next.trim()) onRenameProject(project.id, next.trim());
                                  }}
                                >
                                  <FilePlus2 size={14} /> Rename
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onDuplicateProject(project.id);
                                  }}
                                >
                                  <Copy size={14} /> Duplicate
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    const targetFolder = window.prompt(
                                      `Move "${project.name}" to folder (${folders.join(', ')}):`,
                                      project.folder || folders[0] || ''
                                    );
                                    if (targetFolder !== null) {
                                      const trimmed = targetFolder.trim();
                                      if (trimmed && !folders.includes(trimmed)) {
                                        setFolders((prev) => [...prev, trimmed]);
                                      }
                                      onMoveProjectToFolder(project.id, trimmed);
                                    }
                                  }}
                                >
                                  <FolderOpen size={14} /> Move to folder
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ width: '100%', justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onSaveAsTemplate(project.id);
                                  }}
                                >
                                  <Bookmark size={14} /> Save as template
                                </button>
                                <button
                                  className="btn btn-ghost"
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
                  marginBottom: 14,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Featured templates</h2>
                <button className="btn btn-ghost" onClick={onOpenGallery}>
                  View full template gallery →
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))',
                  gap: 16,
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
                        style={{
                          height: 152,
                          background: tpl.pages[0]?.background || '#f8fafc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          position: 'relative',
                          padding: 14,
                        }}
                      >
                        {firstImg?.src && (
                          <img
                            src={firstImg.src}
                            alt={tpl.name}
                            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                          />
                        )}
                        <button
                          onClick={() => onToggleFavoriteTemplate(tpl.id)}
                          title={isFav ? 'Remove from favorites' : 'Save template'}
                          style={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'rgba(9, 11, 15, 0.78)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: isFav ? '#F4C56B' : '#F4F6F8',
                          }}
                        >
                          <Star size={14} fill={isFav ? '#F4C56B' : 'none'} />
                        </button>
                      </div>
                      <div style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <div style={{ fontWeight: 600 }}>{tpl.name}</div>
                          <span className="badge">{tpl.category}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>
                          {tpl.description}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tpl.formatLabel}</span>
                          <button
                            className="btn btn-primary"
                            style={{ padding: '5px 11px', fontSize: 12 }}
                            onClick={() => onUseTemplate(tpl)}
                          >
                            Use template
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
    </div>
  );
};
