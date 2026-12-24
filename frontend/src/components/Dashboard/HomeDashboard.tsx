import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderOpen,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  MoreHorizontal,
  Music,
  Palette,
  PenTool,
  Plus,
  Presentation,
  RotateCcw,
  Scaling,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type { StudioProject, TemplateItem, UserRole } from '../../types/studio';
import { DEFAULT_BRAND_KIT, TEMPLATE_GALLERY, createBlankProject } from '../../data/presets';
import {
  createAiGeneratedDesignProject,
  createPhotoStudioProject,
  createQuickFormatProject,
  type QuickFormatId,
} from '../../data/quickStartPresets';
import { formatRelativeTime } from '../../utils/canvasHelpers';
import { getRolePermissions, ROLE_MATRIX } from '../../services/roleService';
import {
  STUDIO_TEMPLATES_UPDATED_EVENT,
  apiPost,
  fetchStudioTemplates,
  persistMediaFile,
  searchStudioAssets,
  searchStudioSongs,
  type StudioAdminTemplate,
  type StudioLibraryAsset,
  type StudioSongItem,
} from '../../services/apiClient';
import { adminTemplateToGalleryItem } from '../../utils/adminTemplateHelpers';
import { StudioDialogModal, type StudioDialogConfig } from '../Modals/StudioDialogModal';
import { VideoLoadingPopup } from '../Modals/VideoLoadingPopup';
import {
  createVideoLoadingState,
  formatMediaFileSize,
  formatTransferProgress,
  formatVideoDurationBadge,
  mapUploadProgressToStage,
  type VideoLoadingState,
} from '../../utils/videoLoadingProcess';
import { ProjectMiniPreview } from './ProjectMiniPreview';
import { CutToolLogo } from '../Brand/CutToolLogo';
import { AISlideGeneratorModal } from '../Modals/AISlideGeneratorModal';

type HomeRailSection = 'home' | 'projects' | 'templates' | 'brand' | 'magic';

interface HomeDashboardProps {
  projects: StudioProject[];
  userRole: UserRole;
  favoriteTemplateIds: string[];
  activeTab?: 'active' | 'favorites' | 'templates' | 'trash';
  onChangeTab?: (tab: 'active' | 'favorites' | 'templates' | 'trash') => void;
  onChangeRole: (role: UserRole) => void;
  onOpenCreateNew: (initialTab?: 'template' | 'blank' | 'import' | 'campaign') => void;
  onCreateProject: (project: StudioProject) => void;
  onOpenGallery: () => void;
  onOpenKhmerDrama?: () => void;
  onOpenAdmin: (initialTab?: 'projects' | 'templates') => void;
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

function getFormatMeta(proj: StudioProject): { label: string; color: string; bg: string } {
  if (proj.mode === 'video') return { label: 'Video', color: '#F472B6', bg: 'rgba(236, 72, 153, 0.18)' };
  if (proj.mode === 'audio') return { label: 'Audio', color: '#34D399', bg: 'rgba(16, 185, 129, 0.18)' };
  const cat = (proj.category || '').toLowerCase();
  if (cat.includes('business')) return { label: 'Card', color: '#818CF8', bg: 'rgba(99, 102, 241, 0.2)' };
  if (cat.includes('doc') || cat.includes('resume')) return { label: 'Doc', color: '#2DD4BF', bg: 'rgba(20, 184, 166, 0.2)' };
  if (cat.includes('presentation')) return { label: 'Slides', color: '#FB923C', bg: 'rgba(234, 88, 12, 0.2)' };
  if (cat.includes('poster') || cat.includes('flyer')) return { label: 'Poster', color: '#C084FC', bg: 'rgba(168, 85, 247, 0.2)' };
  if (cat.includes('whiteboard')) return { label: 'Board', color: '#4ADE80', bg: 'rgba(34, 197, 94, 0.2)' };
  if (cat.includes('photo') || cat.includes('magic')) return { label: 'Photo', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.2)' };
  return { label: proj.category || 'Design', color: '#9AF2C1', bg: 'rgba(154, 242, 193, 0.16)' };
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  projects,
  userRole,
  favoriteTemplateIds,
  activeTab,
  onChangeTab,
  onChangeRole,
  onOpenCreateNew,
  onCreateProject,
  onOpenKhmerDrama,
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
  const [railSection, setRailSection] = useState<HomeRailSection>(() =>
    activeTab && activeTab !== 'active' ? 'projects' : 'home'
  );
  const [internalTab, setInternalTab] = useState<'active' | 'favorites' | 'templates' | 'trash'>(
    activeTab || 'active'
  );
  const projectTab = activeTab ?? internalTab;
  const setProjectTab = (next: 'active' | 'favorites' | 'templates' | 'trash') => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  const [search, setSearch] = useState('');
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [folders, setFolders] = useState<string[]>(['Campaigns', 'Social', 'Documents']);
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'status'>('updated');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [showMoreRail, setShowMoreRail] = useState(false);
  const [showMoreFormats, setShowMoreFormats] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [videoUploadPopup, setVideoUploadPopup] = useState<VideoLoadingState | null>(null);
  const videoUploadAbortRef = useRef<AbortController | null>(null);
  const [dialog, setDialog] = useState<StudioDialogConfig | null>(null);

  // CutTool AI Studio Modal state
  const [showAiModal, setShowAiModal] = useState(false);
  const [showAiSlideGen, setShowAiSlideGen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState('');
  const [aiError, setAiError] = useState('');

  // Brand Kit live PostgreSQL assets & songs
  const [brandAssets, setBrandAssets] = useState<StudioLibraryAsset[]>([]);
  const [brandSongs, setBrandSongs] = useState<StudioSongItem[]>([]);
  const [brandLoaded, setBrandLoaded] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const catStripRef = useRef<HTMLDivElement | null>(null);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);
  const magicUploadRef = useRef<HTMLInputElement | null>(null);
  const universalUploadRef = useRef<HTMLInputElement | null>(null);

  const rolePerms = getRolePermissions(userRole);

  // Ctrl+K focuses Hero Search; Escape closes popovers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        setMenuOpenId(null);
        setShowMoreRail(false);
        setShowMoreFormats(false);
        setShowNotifs(false);
        setShowProfileMenu(false);
        setShowHelpModal(false);
        setShowAiModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load Brand Assets & Songs from PostgreSQL when Brand tab opens
  useEffect(() => {
    if (railSection !== 'brand' || brandLoaded) return;
    let active = true;
    void Promise.all([
      searchStudioAssets('', 'all').catch(() => ({ assets: [] as StudioLibraryAsset[] })),
      searchStudioSongs('', 'all').catch(() => ({ songs: [] as StudioSongItem[] })),
    ]).then(([assetRes, songRes]) => {
      if (!active) return;
      setBrandAssets(assetRes.assets || []);
      setBrandSongs(songRes.songs || []);
      setBrandLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [railSection, brandLoaded]);

  const activeProjects = projects.filter((p) => p.status !== 'deleted');
  const favoriteProjects = activeProjects.filter((p) => p.isFavorite);
  const savedTemplateProjects = activeProjects.filter((p) => p.isTemplate);
  const trashedProjects = projects.filter((p) => p.status === 'deleted');

  const sourceList =
    railSection === 'home'
      ? activeProjects
      : projectTab === 'trash'
        ? trashedProjects
        : projectTab === 'favorites'
          ? favoriteProjects
          : projectTab === 'templates'
            ? savedTemplateProjects
            : activeProjects;

  const q = search.trim().toLowerCase();

  const filteredProjects = sourceList
    .filter((p) => {
      if (
        railSection === 'projects' &&
        projectTab === 'active' &&
        selectedFolder !== 'All' &&
        (p.folder || '') !== selectedFolder
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.formatLabel || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'status') return (a.status || 'draft').localeCompare(b.status || 'draft');
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  // Load Admin-published templates from PostgreSQL so they appear live on Home & Templates tab
  const [adminTemplates, setAdminTemplates] = useState<StudioAdminTemplate[]>([]);
  useEffect(() => {
    let active = true;
    const loadTemplates = () => {
      void fetchStudioTemplates('', 'all', 'all')
        .then((res) => {
          if (active) setAdminTemplates(res.templates || []);
        })
        .catch(() => {});
    };
    loadTemplates();
    window.addEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, loadTemplates);
    return () => {
      active = false;
      window.removeEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, loadTemplates);
    };
  }, []);

  const allStudioTemplates: TemplateItem[] = [
    ...adminTemplates
      .filter((t) => Array.isArray(t.pages) && t.pages.length > 0)
      .map((t) => adminTemplateToGalleryItem(t)),
    ...TEMPLATE_GALLERY,
  ];

  const filteredTemplates = allStudioTemplates.filter((t) => {
    if (templateCat === 'Favorites' && !favoriteTemplateIds.includes(t.id)) return false;
    if (templateCat !== 'All' && templateCat !== 'Favorites' && t.category !== templateCat) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  });

  const handleQuickFormatLaunch = (formatId: QuickFormatId) => {
    const proj = createQuickFormatProject(formatId);
    onCreateProject(proj);
  };

  const handlePhotoFilePicked = (file: File, category: 'Photo Editor' | 'Magic Layers') => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const proj = createPhotoStudioProject({
          name: file.name,
          dataUrl,
          width: img.naturalWidth || 1080,
          height: img.naturalHeight || 1080,
          category,
        });
        onCreateProject(proj);
      };
      img.onerror = () => {
        const proj = createPhotoStudioProject({
          name: file.name,
          dataUrl,
          width: 1080,
          height: 1080,
          category,
        });
        onCreateProject(proj);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleUniversalUpload = (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '')) as StudioProject;
          if (parsed && Array.isArray(parsed.pages) && parsed.width) {
            onCreateProject({
              ...parsed,
              id: `proj-import-${Date.now()}`,
              updatedAt: new Date().toISOString(),
            });
            return;
          }
        } catch {
          // ignore
        }
        onOpenCreateNew('import');
      };
      reader.readAsText(file);
      return;
    }

    if (file.type.startsWith('image/')) {
      handlePhotoFilePicked(file, 'Photo Editor');
      return;
    }

    if (file.type.startsWith('video/') || file.type.startsWith('audio/')) {
      const isAudio = file.type.startsWith('audio/');
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      const abortController = new AbortController();
      videoUploadAbortRef.current = abortController;
      setVideoUploadPopup(
        createVideoLoadingState('import-media', {
          title: `Opening "${cleanName}"`,
          subtitle: isAudio
            ? 'Saving audio permanently & preparing Audio Studio…'
            : 'Saving HD video permanently & decoding frame preview…',
          fileName: file.name,
          fileSizeLabel: formatMediaFileSize(file.size),
          transferLabel: `0 B / ${formatMediaFileSize(file.size)}`,
          progress: 12,
          activeStepIndex: 0,
          cancellable: true,
        })
      );
      void (async () => {
        try {
          const persisted = await persistMediaFile(file, {
            signal: abortController.signal,
            onProgress: ({ percent, loadedBytes, totalBytes }) => {
              setVideoUploadPopup((prev) =>
                prev
                  ? {
                      ...prev,
                      progress: mapUploadProgressToStage(percent),
                      activeStepIndex: 1,
                      transferLabel: formatTransferProgress(loadedBytes, totalBytes),
                    }
                  : prev
              );
            },
          });

          setVideoUploadPopup((prev) =>
            prev
              ? {
                  ...prev,
                  subtitle: isAudio
                    ? 'Analyzing audio duration & creating project…'
                    : 'Decoding video duration, resolution & thumbnail…',
                  progress: 78,
                  activeStepIndex: 2,
                }
              : prev
          );

          let durationSec = 8;
          let thumbnailSrc: string | undefined;
          let vidW = 1280;
          let vidH = 720;

          if (!isAudio) {
            const probed = await new Promise<{
              durationSec: number;
              thumbnailSrc?: string;
              width?: number;
              height?: number;
            }>((resolve) => {
              const v = document.createElement('video');
              v.crossOrigin = 'anonymous';
              v.preload = 'auto';
              v.muted = true;
              v.playsInline = true;
              let done = false;
              const finish = (d: number, thumb?: string, w?: number, h?: number) => {
                if (done) return;
                done = true;
                resolve({
                  durationSec: Number.isFinite(d) && d > 0.3 ? Number(d.toFixed(1)) : 8,
                  thumbnailSrc: thumb,
                  width: w && w > 0 ? w : undefined,
                  height: h && h > 0 ? h : undefined,
                });
              };
              const snap = () => {
                try {
                  const c = document.createElement('canvas');
                  c.width = 280;
                  c.height = Math.max(150, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 280));
                  const ctx = c.getContext('2d');
                  if (ctx && v.videoWidth > 0) {
                    ctx.drawImage(v, 0, 0, c.width, c.height);
                    finish(v.duration, c.toDataURL('image/jpeg', 0.78), v.videoWidth, v.videoHeight);
                    return;
                  }
                } catch {
                  // ignore
                }
                finish(v.duration, undefined, v.videoWidth, v.videoHeight);
              };
              v.onloadeddata = () => {
                const seekTo = Number.isFinite(v.duration) && v.duration > 1.2 ? Math.min(1, v.duration * 0.12) : 0;
                if (seekTo > 0.08) {
                  v.onseeked = snap;
                  try {
                    v.currentTime = seekTo;
                    return;
                  } catch {
                    // fall through
                  }
                }
                snap();
              };
              v.onerror = () => finish(8);
              v.src = persisted.playbackUrl;
              window.setTimeout(() => snap(), 2800);
            });
            durationSec = probed.durationSec;
            thumbnailSrc = probed.thumbnailSrc;
            if (probed.width && probed.height) {
              vidW = probed.width;
              vidH = probed.height;
            }
          }

          setVideoUploadPopup((prev) =>
            prev
              ? {
                  ...prev,
                  thumbnailSrc: thumbnailSrc || prev.thumbnailSrc,
                  durationLabel: formatVideoDurationBadge(durationSec),
                  resolutionLabel: !isAudio ? `${vidW} × ${vidH}` : undefined,
                  subtitle: 'Launching Video Studio…',
                  progress: 100,
                  activeStepIndex: 3,
                  cancellable: false,
                }
              : prev
          );

          await new Promise((r) => window.setTimeout(r, 240));
          setVideoUploadPopup(null);

          const base = createBlankProject({
            name: cleanName,
            width: vidW,
            height: vidH,
            unit: 'px',
            mode: isAudio ? 'audio' : 'video',
            formatLabel: isAudio ? 'Audio Studio' : `${vidW} × ${vidH} px · Video`,
          });
          base.videoClips = [
            {
              id: `clip-upload-${Date.now()}`,
              name: file.name,
              track: isAudio ? 'audio' : 'video',
              startSec: 0,
              durationSec,
              sourceDurationSec: durationSec,
              color: isAudio ? '#10b981' : '#6366f1',
              label: cleanName,
              mediaUrl: persisted.persistentUrl,
              thumbnailSrc,
              speed: 1,
              volume: 100,
            },
          ];
          onCreateProject(base);
        } catch {
          setVideoUploadPopup(null);
        } finally {
          if (videoUploadAbortRef.current === abortController) {
            videoUploadAbortRef.current = null;
          }
        }
      })();
      return;
    }

    onOpenCreateNew('import');
  };

  const handleRunCutToolAi = async (promptOverride?: string) => {
    const cleanPrompt = (promptOverride ?? aiPrompt).trim();
    if (!cleanPrompt) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await apiPost<{ text?: string }>('/api/ai/generate', {
        prompt: cleanPrompt,
        action: 'headline',
      });
      if (res.text) {
        setAiOutput(res.text);
      } else {
        setAiOutput(`${cleanPrompt}\nCrafted for high-impact visual storytelling with CutTool Studio.`);
      }
    } catch {
      setAiOutput(
        `${cleanPrompt.charAt(0).toUpperCase()}${cleanPrompt.slice(1)}\n• Bold visual hierarchy built for social, print, or video.\n• Customize colors, typography, and cutouts in one click.`
      );
      setAiError('Offline creative preview generated — configure your server AI key in backend/.env for live Gemini output.');
    } finally {
      setAiLoading(false);
    }
  };

  const scrollCategoryStrip = (dir: 'left' | 'right') => {
    const el = catStripRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'right' ? 380 : -380, behavior: 'smooth' });
  };

  const handleCategoryAction = (id: string) => {
    switch (id) {
      case 'templates':
        setRailSection('templates');
        break;
      case 'business-card':
      case 'doc':
      case 'presentation':
      case 'resume':
      case 'poster':
      case 'document-a4':
      case 'instagram-post':
      case 'landscape-video':
      case 'flyer':
      case 'whiteboard':
        handleQuickFormatLaunch(id);
        break;
      case 'photo-editor':
        photoUploadRef.current?.click();
        break;
      case 'magic-layers':
        magicUploadRef.current?.click();
        break;
      case 'custom-size':
        onOpenCreateNew('blank');
        break;
      case 'upload':
        universalUploadRef.current?.click();
        break;
      case 'more':
        setShowMoreFormats((v) => !v);
        break;
    }
  };

  const handleMagicCardAction = (toolId: 'cutout' | 'photo' | 'video' | 'ai') => {
    if (toolId === 'cutout') magicUploadRef.current?.click();
    else if (toolId === 'photo') photoUploadRef.current?.click();
    else if (toolId === 'video') handleQuickFormatLaunch('landscape-video');
    else setShowAiModal(true);
  };

  const categoryItems: Array<{
    id: string;
    label: string;
    bg: string;
    color: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'templates',
      label: 'Templates',
      bg: 'rgba(188, 166, 255, 0.14)',
      color: '#BCA6FF',
      icon: <LayoutTemplate size={24} strokeWidth={2.1} />,
    },
    {
      id: 'business-card',
      label: 'Business Card',
      bg: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 100%)',
      color: '#FFFFFF',
      icon: <CreditCard size={24} strokeWidth={2} />,
    },
    {
      id: 'doc',
      label: 'Doc',
      bg: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 100%)',
      color: '#FFFFFF',
      icon: <FileText size={24} strokeWidth={2} />,
    },
    {
      id: 'presentation',
      label: 'Presentation',
      bg: 'linear-gradient(135deg, #FB923C 0%, #EA580C 100%)',
      color: '#FFFFFF',
      icon: <Presentation size={24} strokeWidth={2} />,
    },
    {
      id: 'resume',
      label: 'Resume',
      bg: 'linear-gradient(135deg, #6366F1 0%, #3730A3 100%)',
      color: '#FFFFFF',
      icon: <FileSpreadsheet size={24} strokeWidth={2} />,
    },
    {
      id: 'poster',
      label: 'Poster',
      bg: 'linear-gradient(135deg, #C026D3 0%, #7E22CE 100%)',
      color: '#FFFFFF',
      icon: <Sparkles size={24} strokeWidth={2} />,
    },
    {
      id: 'document-a4',
      label: 'Document',
      bg: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
      color: '#FFFFFF',
      icon: (
        <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>
          A4
        </span>
      ),
    },
    {
      id: 'instagram-post',
      label: 'Instagram Post',
      bg: 'linear-gradient(135deg, #F43F5E 0%, #EC4899 50%, #F59E0B 100%)',
      color: '#FFFFFF',
      icon: <Camera size={24} strokeWidth={2} />,
    },
    {
      id: 'landscape-video',
      label: 'Landscape Video',
      bg: 'linear-gradient(135deg, #EC4899 0%, #9333EA 100%)',
      color: '#FFFFFF',
      icon: <Video size={24} strokeWidth={2} />,
    },
    {
      id: 'flyer',
      label: 'Flyer',
      bg: 'linear-gradient(135deg, #A855F7 0%, #6D28D9 100%)',
      color: '#FFFFFF',
      icon: <LayoutGrid size={24} strokeWidth={2} />,
    },
    {
      id: 'whiteboard',
      label: 'Whiteboard',
      bg: 'linear-gradient(135deg, #22C55E 0%, #15803D 100%)',
      color: '#FFFFFF',
      icon: <PenTool size={23} strokeWidth={2} />,
    },
    {
      id: 'photo-editor',
      label: 'Photo editor',
      bg: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 100%)',
      color: '#FFFFFF',
      icon: <ImageIcon size={24} strokeWidth={2} />,
    },
    {
      id: 'magic-layers',
      label: 'Magic Layers',
      bg: 'linear-gradient(135deg, #60A5FA 0%, #4F46E5 100%)',
      color: '#FFFFFF',
      icon: <Layers size={24} strokeWidth={2} />,
    },
    {
      id: 'custom-size',
      label: 'Custom size',
      bg: 'rgba(154, 242, 193, 0.13)',
      color: '#9AF2C1',
      icon: <Scaling size={22} strokeWidth={2.2} />,
    },
    {
      id: 'upload',
      label: 'Upload',
      bg: 'rgba(94, 234, 212, 0.13)',
      color: '#5EEAD4',
      icon: <Upload size={22} strokeWidth={2.2} />,
    },
    {
      id: 'more',
      label: 'More',
      bg: 'rgba(255, 255, 255, 0.08)',
      color: '#CBD5E1',
      icon: <MoreHorizontal size={24} strokeWidth={2.3} />,
    },
  ];

  const renderProjectCard = (proj: StudioProject) => {
    const meta = getFormatMeta(proj);
    const isMenuOpen = menuOpenId === proj.id;
    const isDeleted = proj.status === 'deleted';

    return (
      <div
        key={proj.id}
        className="ct-doc-card"
        onClick={() => {
          if (!isDeleted) onOpenProject(proj.id);
        }}
      >
        <div className="ct-doc-well">
          <ProjectMiniPreview width={proj.width} height={proj.height} page={proj.pages[0]} />

          {!isDeleted && (
            <button
              type="button"
              className={`ct-doc-hover-btn${proj.isFavorite ? ' always-show' : ''}`}
              style={{ left: 9 }}
              title={proj.isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavoriteProject(proj.id);
              }}
            >
              <Star
                size={14}
                color={proj.isFavorite ? '#F4C56B' : '#94A3B8'}
                fill={proj.isFavorite ? '#F4C56B' : 'none'}
              />
            </button>
          )}

          <button
            type="button"
            className="ct-doc-hover-btn"
            style={{ right: 9 }}
            title="Project actions"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpenId(isMenuOpen ? null : proj.id);
            }}
          >
            <MoreHorizontal size={15} />
          </button>

          {proj.mode === 'video' && (
            <span
              style={{
                position: 'absolute',
                left: 10,
                bottom: 10,
                padding: '2px 7px',
                borderRadius: 6,
                background: 'rgba(15, 23, 42, 0.78)',
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Film size={10} /> Video
            </span>
          )}
        </div>

        {/* Clean Title + Subtitle */}
        <div style={{ padding: '0 2px', minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: '#F8FAFC',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title={proj.name}
          >
            {proj.name}
          </div>
          <div
            style={{
              marginTop: 2,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11.5,
              color: '#8494AE',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            <span
              style={{
                width: 15,
                height: 15,
                borderRadius: 4,
                background: meta.bg,
                color: meta.color,
                display: 'inline-grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              {proj.mode === 'video' ? (
                <Film size={10} />
              ) : proj.mode === 'audio' ? (
                <Music size={10} />
              ) : (
                <FileText size={10} />
              )}
            </span>
            <span>
              {meta.label} · Edited {formatRelativeTime(proj.updatedAt)}
            </span>
          </div>
        </div>

        {/* Clean Light Context Menu */}
        {isMenuOpen && (
          <div
            className="ct-light-popover"
            style={{ position: 'absolute', top: 42, right: 8, width: 196 }}
            onClick={(e) => e.stopPropagation()}
          >
            {isDeleted ? (
              <>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    onRestoreProject(proj.id);
                    setMenuOpenId(null);
                  }}
                >
                  <RotateCcw size={14} color="#059669" /> Restore project
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn danger"
                  onClick={() => {
                    onPermanentDeleteProject(proj.id);
                    setMenuOpenId(null);
                  }}
                >
                  <Trash2 size={14} /> Delete forever
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    onOpenProject(proj.id);
                  }}
                >
                  <FolderOpen size={14} /> Open in Editor
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    setDialog({
                      kind: 'prompt',
                      title: 'Rename Project',
                      message: 'Enter a new title for this design:',
                      defaultValue: proj.name,
                      confirmLabel: 'Save Name',
                      onConfirm: (val) => {
                        const clean = (val || '').trim();
                        if (clean) onRenameProject(proj.id, clean);
                      },
                    });
                  }}
                >
                  <PenTool size={14} /> Rename
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    onDuplicateProject(proj.id);
                  }}
                >
                  <Copy size={14} /> Make a copy
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    onSaveAsTemplate(proj.id);
                  }}
                >
                  <Bookmark size={14} /> Save as template
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    setDialog({
                      kind: 'prompt',
                      title: 'Move to Folder',
                      message: `Choose or type a folder name (${folders.join(', ')}):`,
                      defaultValue: proj.folder || folders[0] || '',
                      confirmLabel: 'Move',
                      onConfirm: (val) => {
                        const clean = (val || '').trim();
                        if (clean && !folders.includes(clean)) {
                          setFolders((prev) => [...prev, clean]);
                        }
                        onMoveProjectToFolder(proj.id, clean);
                      },
                    });
                  }}
                >
                  <Folder size={14} /> Move to folder
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setMenuOpenId(null);
                    const blob = new Blob([JSON.stringify(proj, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${proj.name.replace(/\s+/g, '-').toLowerCase()}.cuttool.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download size={14} /> Download JSON
                </button>
                <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '4px 6px' }} />
                <button
                  type="button"
                  className="ct-light-menu-btn danger"
                  onClick={() => {
                    setMenuOpenId(null);
                    onDeleteProject(proj.id);
                  }}
                >
                  <Trash2 size={14} /> Move to trash
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="ct-home-shell"
      onClick={() => {
        if (menuOpenId) setMenuOpenId(null);
        if (showMoreRail) setShowMoreRail(false);
        if (showMoreFormats) setShowMoreFormats(false);
        if (showNotifs) setShowNotifs(false);
        if (showProfileMenu) setShowProfileMenu(false);
      }}
    >
      {/* Hidden Direct File Inputs for Photo Editor, Magic Layers & Universal Upload */}
      <input
        ref={photoUploadRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePhotoFilePicked(f, 'Photo Editor');
          e.target.value = '';
        }}
      />
      <input
        ref={magicUploadRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePhotoFilePicked(f, 'Magic Layers');
          e.target.value = '';
        }}
      />
      <input
        ref={universalUploadRef}
        type="file"
        accept="image/*,video/*,audio/*,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUniversalUpload(f);
          e.target.value = '';
        }}
      />

      {/* ==================== LEFT VERTICAL ICON RAIL (Desktop) / BOTTOM TAB BAR (Mobile) ==================== */}
      <aside className="ct-home-rail" aria-label="Primary studio navigation">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, marginBottom: 4 }}>
          <button
            type="button"
            className="ct-rail-create"
            onClick={() => onOpenCreateNew('template')}
            title="Create a design (Ctrl+N)"
            aria-label="Create new design"
          >
            <Plus size={22} strokeWidth={2.6} />
          </button>
          <span className="ct-rail-desktop-only" style={{ fontSize: 10.5, fontWeight: 700, color: '#94A3B8' }}>Create</span>
        </div>

        <button
          type="button"
          className={`ct-rail-item${showAiModal ? ' active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setShowAiModal(true);
          }}
          title="CutTool AI — Generate headlines, layouts & scripts"
        >
          <span className="ct-rail-new-pill">New</span>
          <span className="ct-rail-icon-box">
            <Sparkles size={19} color="#BCA6FF" />
          </span>
          <span>CutTool AI</span>
        </button>

        <button
          type="button"
          className={`ct-rail-item${railSection === 'home' ? ' active' : ''}`}
          onClick={() => {
            setRailSection('home');
            setProjectTab('active');
          }}
        >
          <span className="ct-rail-icon-box">
            <Home size={19} />
          </span>
          <span>Home</span>
        </button>

        <button
          type="button"
          className={`ct-rail-item${railSection === 'projects' ? ' active' : ''}`}
          onClick={() => {
            setRailSection('projects');
            setProjectTab('active');
          }}
        >
          <span className="ct-rail-icon-box">
            <Folder size={19} />
          </span>
          <span>Projects</span>
        </button>

        <button
          type="button"
          className={`ct-rail-item${railSection === 'templates' ? ' active' : ''}`}
          onClick={() => setRailSection('templates')}
        >
          <span className="ct-rail-icon-box">
            <LayoutTemplate size={19} />
          </span>
          <span>Templates</span>
        </button>

        <button
          type="button"
          className={`ct-rail-item ct-rail-desktop-only${railSection === 'brand' ? ' active' : ''}`}
          onClick={() => setRailSection('brand')}
        >
          <span className="ct-rail-icon-box">
            <Palette size={19} />
          </span>
          <span>Brand</span>
        </button>

        <button
          type="button"
          className={`ct-rail-item ct-rail-desktop-only${railSection === 'magic' ? ' active' : ''}`}
          onClick={() => setRailSection('magic')}
        >
          <span className="ct-rail-icon-box">
            <Wand2 size={19} />
          </span>
          <span>Magic Lab</span>
        </button>

        {onOpenKhmerDrama && (
          <button
            type="button"
            className="ct-rail-item"
            onClick={onOpenKhmerDrama}
            title="KhmerDrama AI Studio — Chinese Drama Recap, Dubbing & Subtitles"
          >
            <span className="ct-rail-new-pill">AI</span>
            <span className="ct-rail-icon-box">
              <Film size={19} color="#9AF2C1" />
            </span>
            <span>Drama AI</span>
          </button>
        )}

        <div className="ct-rail-desktop-only" style={{ position: 'relative' }}>
          <button
            type="button"
            className={`ct-rail-item${showMoreRail ? ' active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setShowMoreRail((v) => !v);
            }}
          >
            <span className="ct-rail-icon-box">
              <MoreHorizontal size={19} />
            </span>
            <span>More</span>
          </button>

          {showMoreRail && (
            <div
              className="ct-light-popover"
              style={{ position: 'absolute', left: 66, top: 0, width: 224 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ padding: '4px 10px 6px', fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Studio Workspace
              </div>
              <button
                type="button"
                className="ct-light-menu-btn"
                onClick={() => {
                  setShowMoreRail(false);
                  onOpenAdmin();
                }}
              >
                <Shield size={15} color="#7C3AED" /> Admin Console (PostgreSQL)
              </button>
              <button
                type="button"
                className="ct-light-menu-btn"
                onClick={() => {
                  setShowMoreRail(false);
                  setRailSection('projects');
                  setProjectTab('favorites');
                }}
              >
                <Star size={15} color="#F59E0B" /> Favorites ({favoriteProjects.length})
              </button>
              <button
                type="button"
                className="ct-light-menu-btn"
                onClick={() => {
                  setShowMoreRail(false);
                  setRailSection('projects');
                  setProjectTab('templates');
                }}
              >
                <Bookmark size={15} color="#6366F1" /> My Templates ({savedTemplateProjects.length})
              </button>
              <button
                type="button"
                className="ct-light-menu-btn"
                onClick={() => {
                  setShowMoreRail(false);
                  universalUploadRef.current?.click();
                }}
              >
                <Upload size={15} color="#0D9488" /> Import File / JSON
              </button>
              <button
                type="button"
                className="ct-light-menu-btn danger"
                onClick={() => {
                  setShowMoreRail(false);
                  setRailSection('projects');
                  setProjectTab('trash');
                }}
              >
                <Trash2 size={15} /> Trash ({trashedProjects.length})
              </button>
            </div>
          )}
        </div>

        {/* Mobile-friendly Admin shortcut (hidden on desktop where bottom utility bar renders it) */}
        <button
          type="button"
          className="ct-rail-item ct-rail-mobile-only"
          onClick={() => onOpenAdmin('projects')}
          title="Admin PostgreSQL Command Center"
        >
          <span className="ct-rail-icon-box">
            <Shield size={18} color="#9AF2C1" />
          </span>
          <span>Admin</span>
        </button>

        {/* Bottom Utility Icons (Desktop Rail) */}
        <div
          className="ct-rail-desktop-only"
          style={{
            marginTop: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            position: 'relative',
          }}
        >
          <button
            type="button"
            className="ct-rail-item"
            style={{ padding: 4 }}
            onClick={() => onOpenAdmin('projects')}
            title="Admin PostgreSQL Command Center"
          >
            <span className="ct-rail-icon-box" style={{ height: 34 }}>
              <Shield size={18} color="#9AF2C1" />
            </span>
          </button>

          <button
            type="button"
            className="ct-rail-item"
            style={{ padding: 4 }}
            onClick={(e) => {
              e.stopPropagation();
              setShowNotifs((v) => !v);
              setShowProfileMenu(false);
            }}
            title="Studio notifications"
          >
            <span className="ct-rail-icon-box" style={{ height: 34, position: 'relative' }}>
              <Bell size={18} />
              <span
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 7,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#9AF2C1',
                  border: '1.5px solid #0B0F18',
                }}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowProfileMenu((v) => !v);
              setShowNotifs(false);
            }}
            title={`Account & Role (${rolePerms.label})`}
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(154,242,193,0.28), rgba(188,166,255,0.34))',
              border: '1.5px solid rgba(154, 242, 193, 0.45)',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 800,
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 4px 14px rgba(154, 242, 193, 0.2)',
            }}
          >
            CT
          </button>

          {showNotifs && (
            <div
              className="ct-light-popover"
              style={{ position: 'absolute', left: 66, bottom: 44, width: 290, padding: 14 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 8, color: '#F8FAFC' }}>Studio Live Status</div>
              <div style={{ fontSize: 12, color: '#B6C3D8', lineHeight: 1.65 }}>
                • PostgreSQL 18 autosave is connected.<br />
                • AI Neural HD Background Cutout is ready.<br />
                • CapCut-style Multi-Track Video Engine ready.
              </div>
            </div>
          )}

          {showProfileMenu && (
            <div
              className="ct-light-popover"
              style={{ position: 'absolute', left: 66, bottom: 4, width: 248, padding: 12 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <CutToolLogo size={30} glow={false} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>CutTool Studio</div>
                  <div style={{ fontSize: 11, color: '#8494AE' }}>{rolePerms.label} Workspace</div>
                </div>
              </div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#94A3B8', marginBottom: 5 }}>
                Access Role
              </label>
              <select
                className="ct-light-input"
                aria-label="Active workspace role"
                value={userRole}
                onChange={(e) => onChangeRole(e.target.value as UserRole)}
                style={{ padding: '7px 10px', fontSize: 12.5, marginBottom: 8 }}
              >
                {(Object.keys(ROLE_MATRIX) as UserRole[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_MATRIX[r].label} Mode
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ct-btn-violet"
                style={{ width: '100%', padding: '8px 12px', fontSize: 12 }}
                onClick={() => {
                  setShowProfileMenu(false);
                  onOpenAdmin();
                }}
              >
                <Shield size={14} /> Open Admin Console
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ==================== BRIGHT ROUNDED MAIN WORKSPACE SHEET ==================== */}
      <div className="ct-home-sheet">
        {/* Pastel Aurora Hero Header (Shown on Home & Templates) */}
        {(railSection === 'home' || railSection === 'templates') && (
          <section className="ct-hero-banner">
            <button
              type="button"
              className="ct-hero-pro-pill"
              onClick={() => onOpenAdmin('projects')}
              title="Open CutTool Pro Admin & PostgreSQL Assets"
            >
              <Crown size={15} color="#F59E0B" fill="#F59E0B" />
              <span>CutTool Pro Studio</span>
            </button>

            <h1 className="ct-hero-title">
              What will you <span className="ct-hero-script">CutTool</span> today?
            </h1>

            <div className="ct-hero-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={railSection === 'home'}
                className={`ct-hero-tab${railSection === 'home' ? ' active' : ''}`}
                onClick={() => setRailSection('home')}
              >
                <Home size={14} /> Home
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={railSection === 'templates'}
                className={`ct-hero-tab${railSection === 'templates' ? ' active' : ''}`}
                onClick={() => setRailSection('templates')}
              >
                <LayoutTemplate size={14} /> Templates
              </button>
              <button
                type="button"
                className="ct-hero-tab"
                style={{
                  background: 'linear-gradient(135deg, rgba(154,242,193,0.18), rgba(188,166,255,0.22))',
                  borderColor: 'rgba(154,242,193,0.38)',
                  color: '#9AF2C1',
                }}
                onClick={() => setShowAiSlideGen(true)}
                title="Type any prompt and let AI auto-generate a full multi-slide presentation"
              >
                <Wand2 size={14} /> AI Auto Slides
              </button>
            </div>

            <div className="ct-hero-search-wrap">
              <Search
                size={18}
                color="#8494AE"
                style={{
                  position: 'absolute',
                  left: 18,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                }}
              />
              <input
                ref={searchInputRef}
                className="ct-hero-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search anything — designs, videos, templates, or press Ctrl+K"
                aria-label="Search designs and templates"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  style={{
                    position: 'absolute',
                    right: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 26,
                    height: 26,
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.08)',
                    color: '#CBD5E1',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </section>
        )}

        {/* ==================== HORIZONTAL COLORFUL CATEGORY STRIP ==================== */}
        {railSection === 'home' && (
          <div className="ct-cat-strip-wrap">
            <button
              type="button"
              className="ct-cat-scroll-btn"
              style={{ left: -12 }}
              onClick={() => scrollCategoryStrip('left')}
              aria-label="Scroll formats left"
            >
              <ChevronLeft size={18} />
            </button>

            <div ref={catStripRef} className="ct-cat-strip">
              {categoryItems.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="ct-cat-item"
                  onClick={(e) => {
                    if (cat.id === 'more') e.stopPropagation();
                    handleCategoryAction(cat.id);
                  }}
                >
                  <span
                    className="ct-cat-squircle"
                    style={{
                      background: cat.bg,
                      color: cat.color,
                      boxShadow: cat.bg.startsWith('linear')
                        ? '0 10px 22px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255,255,255,0.22)'
                        : 'inset 0 0 0 1px rgba(255, 255, 255, 0.12), 0 8px 18px rgba(0, 0, 0, 0.34)',
                    }}
                  >
                    {cat.icon}
                  </span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="ct-cat-scroll-btn"
              style={{ right: -12 }}
              onClick={() => scrollCategoryStrip('right')}
              aria-label="Scroll formats right"
            >
              <ChevronRight size={18} />
            </button>

            {showMoreFormats && (
              <div
                className="ct-light-popover"
                style={{ position: 'absolute', right: 20, top: 72, width: 224 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ padding: '4px 10px 6px', fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                  More Formats
                </div>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setShowMoreFormats(false);
                    onQuickTask('video');
                  }}
                >
                  <Film size={15} color="#EC4899" /> TikTok 9:16 Video
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setShowMoreFormats(false);
                    onQuickTask('product');
                  }}
                >
                  <LayoutGrid size={15} color="#6366F1" /> Product Card (800×800)
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setShowMoreFormats(false);
                    onCreateProject(
                      createBlankProject({
                        name: 'Audio & Captions Studio',
                        width: 1080,
                        height: 1080,
                        unit: 'px',
                        mode: 'audio',
                        formatLabel: 'Audio & Captions',
                      })
                    );
                  }}
                >
                  <Music size={15} color="#10B981" /> Audio &amp; Captions Studio
                </button>
                <button
                  type="button"
                  className="ct-light-menu-btn"
                  onClick={() => {
                    setShowMoreFormats(false);
                    setShowAiModal(true);
                  }}
                >
                  <Sparkles size={15} color="#7C3AED" /> CutTool AI Generator
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== MAIN DYNAMIC BODY ==================== */}
        <div className="ct-section-body">
          {/* ---------- HOME VIEW: RECENTLY OPENED + EXPLORE TEMPLATES ---------- */}
          {railSection === 'home' && (
            <>
              <section>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: '#F8FAFC', letterSpacing: '-0.02em' }}>
                    Recently opened
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setRailSection('projects');
                      setProjectTab('active');
                    }}
                    style={{
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: '#9AF2C1',
                      padding: '5px 10px',
                      borderRadius: 8,
                    }}
                  >
                    See all
                  </button>
                </div>

                {filteredProjects.length === 0 ? (
                  <div
                    style={{
                      padding: '44px 20px',
                      borderRadius: 18,
                      background: 'rgba(18, 24, 38, 0.65)',
                      border: '1.5px dashed rgba(255,255,255,0.14)',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15, color: '#F8FAFC' }}>
                      {q ? `No designs match "${search}"` : 'No recent designs yet'}
                    </div>
                    <div style={{ fontSize: 13, color: '#8494AE', marginTop: 4, marginBottom: 16 }}>
                      Click any format icon above or create a blank canvas to start designing.
                    </div>
                    <button
                      type="button"
                      className="ct-btn-violet"
                      onClick={() => onOpenCreateNew('template')}
                    >
                      <Plus size={15} /> Create your first design
                    </button>
                  </div>
                ) : (
                  <div className="ct-recent-grid">
                    {filteredProjects.slice(0, 12).map(renderProjectCard)}
                  </div>
                )}
              </section>

              {/* Curated Templates Row */}
              <section>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#F8FAFC', letterSpacing: '-0.02em' }}>
                    Start from a studio template
                  </h2>
                  <button
                    type="button"
                    onClick={() => setRailSection('templates')}
                    style={{ fontSize: 13.5, fontWeight: 700, color: '#9AF2C1', padding: '5px 10px' }}
                  >
                    Browse all templates →
                  </button>
                </div>
                <div className="ct-recent-grid">
                  {allStudioTemplates.slice(0, 6).map((tpl) => {
                    const isFav = favoriteTemplateIds.includes(tpl.id);
                    const isAdminTpl = tpl.id.startsWith('tpl-admin-');
                    return (
                      <div
                        key={tpl.id}
                        className="ct-doc-card"
                        onClick={() => onUseTemplate(tpl)}
                      >
                        <div className="ct-doc-well">
                          <ProjectMiniPreview
                            width={tpl.width}
                            height={tpl.height}
                            page={tpl.pages[0]}
                          />
                          {isAdminTpl && (
                            <span className="slide-tpl-hot-pill is-admin">ADMIN</span>
                          )}
                          <button
                            type="button"
                            className={`ct-doc-hover-btn${isFav ? ' always-show' : ''}`}
                            style={{ right: 9 }}
                            title="Favorite template"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoriteTemplate(tpl.id);
                            }}
                          >
                            <Star
                              size={14}
                              color={isFav ? '#F4C56B' : '#94A3B8'}
                              fill={isFav ? '#F4C56B' : 'none'}
                            />
                          </button>
                        </div>
                        <div style={{ padding: '0 2px' }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {tpl.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#8494AE', marginTop: 2 }}>
                            {tpl.category} · {tpl.formatLabel}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* ---------- TEMPLATES VIEW ---------- */}
          {railSection === 'templates' && (
            <section>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 18,
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {['All', 'Favorites', 'Catalog', 'Product Card', 'Social Post', 'Flyer', 'Ad Banner', 'Video Ad'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`ct-light-chip${templateCat === cat ? ' active' : ''}`}
                      onClick={() => setTemplateCat(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: '#8494AE' }}>
                    {filteredTemplates.length} templates ready to copy
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenAdmin('templates')}
                  >
                    <Shield size={13} color="var(--accent)" /> Admin Add Template
                  </button>
                </div>
              </div>

              <div className="ct-recent-grid">
                {filteredTemplates.map((tpl) => {
                  const isFav = favoriteTemplateIds.includes(tpl.id);
                  const isAdminTpl = tpl.id.startsWith('tpl-admin-');
                  return (
                    <div
                      key={tpl.id}
                      className="ct-doc-card"
                      onClick={() => onUseTemplate(tpl)}
                    >
                      <div className="ct-doc-well">
                        <ProjectMiniPreview width={tpl.width} height={tpl.height} page={tpl.pages[0]} />
                        {isAdminTpl && (
                          <span className="slide-tpl-hot-pill is-admin">ADMIN</span>
                        )}
                        <button
                          type="button"
                          className={`ct-doc-hover-btn${isFav ? ' always-show' : ''}`}
                          style={{ right: 9 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavoriteTemplate(tpl.id);
                          }}
                        >
                          <Star
                            size={14}
                            color={isFav ? '#F59E0B' : '#94A3B8'}
                            fill={isFav ? '#F59E0B' : 'none'}
                          />
                        </button>
                      </div>
                      <div style={{ padding: '0 2px' }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#F8FAFC' }}>{tpl.name}</div>
                        <div style={{ fontSize: 11.5, color: '#8494AE', marginTop: 2 }}>
                          {tpl.category} · {tpl.formatLabel}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ---------- PROJECTS MANAGER VIEW ---------- */}
          {railSection === 'projects' && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  paddingTop: 8,
                }}
              >
                <div>
                  <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#F8FAFC' }}>
                    Your Projects
                  </h1>
                  <div style={{ fontSize: 13, color: '#8494AE', marginTop: 2 }}>
                    All designs, videos, saved templates, folders &amp; PostgreSQL synced drafts.
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ct-btn-light"
                    onClick={() => universalUploadRef.current?.click()}
                  >
                    <Upload size={14} /> Upload
                  </button>
                  <button
                    type="button"
                    className="ct-btn-violet"
                    onClick={() => onOpenCreateNew('blank')}
                  >
                    <Plus size={15} /> New Design
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['active', `All (${activeProjects.length})`],
                      ['favorites', `Favorites (${favoriteProjects.length})`],
                      ['templates', `My Templates (${savedTemplateProjects.length})`],
                      ['trash', `Trash (${trashedProjects.length})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`ct-light-chip${projectTab === id ? ' active' : ''}`}
                      onClick={() => setProjectTab(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', width: 220 }}>
                    <Search
                      size={14}
                      color="#64748B"
                      style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
                    />
                    <input
                      className="ct-light-input"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter projects..."
                      style={{ padding: '7px 10px 7px 32px', fontSize: 12.5, borderRadius: 999 }}
                    />
                  </div>
                  <select
                    className="ct-light-input"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'status')}
                    style={{ width: 150, padding: '7px 12px', fontSize: 12.5, borderRadius: 999 }}
                    aria-label="Sort projects"
                  >
                    <option value="updated">Last modified</option>
                    <option value="name">Name (A–Z)</option>
                    <option value="status">Project status</option>
                  </select>
                </div>
              </div>

              {projectTab === 'active' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {['All', ...folders].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`ct-light-chip${selectedFolder === f ? ' active' : ''}`}
                      style={{ padding: '4px 12px', fontSize: 12 }}
                      onClick={() => setSelectedFolder(f)}
                    >
                      <Folder size={12} /> {f}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="ct-btn-light"
                    style={{ padding: '4px 11px', fontSize: 12, borderRadius: 999 }}
                    onClick={() =>
                      setDialog({
                        kind: 'prompt',
                        title: 'New Folder',
                        message: 'Create a folder to organize your studio projects:',
                        placeholder: 'e.g. Client Campaigns',
                        confirmLabel: 'Create Folder',
                        onConfirm: (val) => {
                          const clean = (val || '').trim();
                          if (clean && !folders.includes(clean)) {
                            setFolders((prev) => [...prev, clean]);
                            setSelectedFolder(clean);
                          }
                        },
                      })
                    }
                  >
                    + New Folder
                  </button>
                </div>
              )}

              {filteredProjects.length === 0 ? (
                <div
                  style={{
                    padding: '48px 20px',
                    borderRadius: 18,
                    background: 'rgba(18, 24, 38, 0.65)',
                    border: '1.5px dashed rgba(255,255,255,0.14)',
                    textAlign: 'center',
                    color: '#8494AE',
                  }}
                >
                  {projectTab === 'trash'
                    ? 'Trash is empty.'
                    : 'No projects found matching your filter.'}
                </div>
              ) : (
                <div className="ct-recent-grid">{filteredProjects.map(renderProjectCard)}</div>
              )}
            </section>
          )}

          {/* ---------- BRAND KIT & LIVE POSTGRESQL ASSETS VIEW ---------- */}
          {railSection === 'brand' && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingTop: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#F8FAFC' }}>
                    Brand Hub &amp; Studio Assets
                  </h1>
                  <div style={{ fontSize: 13, color: '#8494AE', marginTop: 2 }}>
                    Brand colors, typography, and live PostgreSQL Admin Icons &amp; Audio tracks.
                  </div>
                </div>
                <button type="button" className="ct-btn-violet" onClick={() => onOpenAdmin('projects')}>
                  <Shield size={15} /> Manage Assets in Admin
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
                <div className="panel-section" style={{ padding: 20 }}>
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#F8FAFC', marginBottom: 6 }}>Brand Colors</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {DEFAULT_BRAND_KIT.colors.map((c) => (
                      <div key={c} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 12,
                            background: c,
                            border: '1px solid rgba(255, 255, 255, 0.2)',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                          }}
                        />
                        <span style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: '#94A3B8' }}>{c}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel-section" style={{ padding: 20 }}>
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#F8FAFC', marginBottom: 4 }}>Brand Typography</div>
                  <div style={{ fontFamily: 'var(--display)', fontSize: 24, fontWeight: 800, color: '#9AF2C1' }}>
                    Space Grotesk · Khmer OS
                  </div>
                  <div style={{ fontSize: 13, color: '#B6C3D8', marginTop: 4 }}>
                    Ready across English &amp; Khmer headings, body copy, and video subtitles.
                  </div>
                </div>
              </div>

              <div>
                <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 800, color: '#F8FAFC' }}>
                  Admin PostgreSQL Icons &amp; Graphics ({brandAssets.length})
                </h2>
                {brandAssets.length === 0 ? (
                  <div className="panel-section" style={{ padding: 24, color: '#8494AE', fontSize: 13 }}>
                    Upload logos, icons, or stickers in Admin Console to make them searchable across all designs.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 12 }}>
                    {brandAssets.slice(0, 12).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="asset-tile"
                        style={{ padding: 12 }}
                        onClick={() =>
                          onCreateProject(
                            createPhotoStudioProject({
                              name: a.name,
                              dataUrl: a.dataUrl,
                              width: 1080,
                              height: 1080,
                              category: 'Brand Asset',
                            })
                          )
                        }
                      >
                        <img src={a.dataUrl} alt={a.name} style={{ width: 56, height: 56, objectFit: 'contain' }} />
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#E2E8F0', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {a.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 800, color: '#F8FAFC' }}>
                  Studio Audio &amp; Music Library ({brandSongs.length})
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                  {brandSongs.slice(0, 8).map((s) => (
                    <div key={s.id} className="capcut-song-row">
                      <span
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          background: 'linear-gradient(135deg,#6366F1,#EC4899)',
                          color: '#FFFFFF',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        {s.coverUrl ? (
                          <img src={s.coverUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <Music size={16} />
                        )}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {s.title}
                        </div>
                        <div style={{ fontSize: 11, color: '#8494AE' }}>
                          {s.artist} · {s.category}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ---------- MAGIC LAB VIEW ---------- */}
          {railSection === 'magic' && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 22, paddingTop: 8 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#F8FAFC' }}>
                  Magic Lab Studio
                </h1>
                <div style={{ fontSize: 13.5, color: '#8494AE', marginTop: 3 }}>
                  One-click AI Background Cutout, Photo Studio, Multi-Track Video Cutter, and CutTool AI Generator.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                {(
                  [
                    {
                      id: 'cutout' as const,
                      title: 'AI Remove Background',
                      desc: 'Upload any portrait or product photo for Neural HD cutout, hair halo cleanup, ID photo colors & scenes.',
                      icon: <Scissors size={24} />,
                      grad: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
                      cta: 'Upload Photo to Cutout',
                    },
                    {
                      id: 'photo' as const,
                      title: 'Photo Studio & Filters',
                      desc: 'Upload any photo to crop, mask into shapes, retouch faces, and apply cinematic color grades.',
                      icon: <ImageIcon size={24} />,
                      grad: 'linear-gradient(135deg, #0EA5E9, #2563EB)',
                      cta: 'Open Photo Editor',
                    },
                    {
                      id: 'video' as const,
                      title: 'CapCut-Style Video Editor',
                      desc: 'Razor cut, trim, keyframe scale, 14 animated transitions, credits roll & synced captions.',
                      icon: <Film size={24} />,
                      grad: 'linear-gradient(135deg, #EC4899, #9333EA)',
                      cta: 'Launch Video Studio',
                    },
                    {
                      id: 'ai' as const,
                      title: 'CutTool AI Concept Builder',
                      desc: 'Describe your poster, campaign, or caption idea and generate an editable layout instantly.',
                      icon: <Sparkles size={24} />,
                      grad: 'linear-gradient(135deg, #10B981, #0D9488)',
                      cta: 'Open CutTool AI',
                    },
                  ] as const
                ).map((tool) => (
                  <div
                    key={tool.id}
                    className="panel-section"
                    style={{
                      padding: 22,
                      borderRadius: 20,
                      gap: 12,
                    }}
                  >
                    <span
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 14,
                        background: tool.grad,
                        color: '#FFFFFF',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      {tool.icon}
                    </span>
                    <div style={{ fontWeight: 800, fontSize: 16, color: '#F8FAFC' }}>{tool.title}</div>
                    <div style={{ fontSize: 13, color: '#B6C3D8', lineHeight: 1.55, flex: 1 }}>{tool.desc}</div>
                    <button
                      type="button"
                      className="ct-btn-violet"
                      onClick={() => handleMagicCardAction(tool.id)}
                    >
                      {tool.cta}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Floating Bottom-Right Help Circle */}
      <button
        type="button"
        className="ct-help-fab"
        onClick={() => setShowHelpModal(true)}
        title="Studio Quick Guide & Keyboard Shortcuts"
        aria-label="Open Studio Help"
      >
        <HelpCircle size={22} />
      </button>

      {/* ==================== CUTTOOL AI GENERATOR MODAL ==================== */}
      {showAiModal && (
        <div className="modal-backdrop" onClick={() => setShowAiModal(false)}>
          <div
            className="ct-light-modal"
            style={{ width: 'min(580px, 94vw)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '18px 22px',
                borderBottom: '1px solid rgba(255,255,255,0.09)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'linear-gradient(95deg, rgba(154,242,193,0.12) 0%, rgba(188,166,255,0.14) 100%)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #9AF2C1, #BCA6FF)',
                    color: '#061015',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <Sparkles size={17} />
                </span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15.5, color: '#F8FAFC' }}>CutTool AI Studio</div>
                  <div style={{ fontSize: 11.5, color: '#94A3B8' }}>
                    Describe a design, campaign, or video headline — turn it into an editable project.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                style={{ width: 30, height: 30, borderRadius: 999, background: 'rgba(255,255,255,0.08)', color: '#CBD5E1', display: 'grid', placeItems: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  'Modern sneaker launch promo poster',
                  'School admissions campaign headline',
                  'Coffee shop weekend 30% discount flyer',
                  'Khmer & English TikTok promo script',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    className="ct-light-chip"
                    style={{ fontSize: 11.5 }}
                    onClick={() => {
                      setAiPrompt(sample);
                      void handleRunCutToolAi(sample);
                    }}
                  >
                    ✦ {sample}
                  </button>
                ))}
              </div>

              <textarea
                className="ct-light-input"
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe what you want to create today..."
                style={{ resize: 'vertical' }}
              />

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ct-btn-violet"
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={() => void handleRunCutToolAi()}
                >
                  {aiLoading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={15} />}
                  {aiLoading ? 'Generating…' : 'Generate with CutTool AI'}
                </button>
                {aiOutput && (
                  <button
                    type="button"
                    className="ct-btn-light"
                    onClick={() => {
                      const proj = createAiGeneratedDesignProject(aiPrompt, aiOutput);
                      setShowAiModal(false);
                      onCreateProject(proj);
                    }}
                  >
                    Create Editable Design →
                  </button>
                )}
              </div>

              {aiOutput && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    fontSize: 13,
                    color: '#E2E8F0',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                  }}
                >
                  {aiOutput}
                </div>
              )}

              {aiError && <div style={{ fontSize: 11.5, color: '#94A3B8' }}>{aiError}</div>}
            </div>
          </div>
        </div>
      )}

      {/* ==================== HELP & SHORTCUTS MODAL ==================== */}
      {showHelpModal && (
        <div className="modal-backdrop" onClick={() => setShowHelpModal(false)}>
          <div
            className="ct-light-modal"
            style={{ width: 'min(480px, 92vw)', padding: 22, gap: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontWeight: 800, fontSize: 17, color: '#F8FAFC' }}>CutTool Studio Quick Guide</div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                style={{ width: 28, height: 28, borderRadius: 999, background: 'rgba(255,255,255,0.08)', color: '#CBD5E1', display: 'grid', placeItems: 'center' }}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: '#B6C3D8', lineHeight: 1.7 }}>
              • Click any colorful icon (<strong>Business Card</strong>, <strong>Doc</strong>, <strong>Presentation</strong>, <strong>Resume</strong>, <strong>Poster</strong>, <strong>Video</strong>) to instantly open an editable starter project.<br />
              • Click <strong>Photo editor</strong> or <strong>Magic Layers</strong> to upload any photo for AI Background Cutout &amp; filters.<br />
              • Press <strong>Ctrl + K</strong> anytime to search designs or templates.<br />
              • Inside the editor: <strong>Ctrl+Z / Ctrl+Shift+Z</strong> Undo/Redo, <strong>B</strong> Razor Cut, <strong>S</strong> Split, <strong>Shift+K</strong> Keyframe Scale, <strong>Alt+↑/↓</strong> Scale smoothly.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ct-btn-violet" onClick={() => setShowHelpModal(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {showAiSlideGen && (
        <AISlideGeneratorModal
          mode="dashboard"
          onClose={() => setShowAiSlideGen(false)}
          onCreateNewDeckProject={(proj) => onCreateProject(proj)}
        />
      )}

      {dialog && <StudioDialogModal config={dialog} onClose={() => setDialog(null)} />}

      <VideoLoadingPopup
        state={videoUploadPopup}
        onCancel={() => {
          videoUploadAbortRef.current?.abort();
          videoUploadAbortRef.current = null;
          setVideoUploadPopup(null);
        }}
        onDismiss={() => setVideoUploadPopup(null)}
      />
    </div>
  );
};
