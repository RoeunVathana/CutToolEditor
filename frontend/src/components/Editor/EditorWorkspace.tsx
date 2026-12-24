import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Command,
  Download,
  Eye,
  Film,
  Grid,
  GripHorizontal,
  Hand,
  History,
  Image as ImageIcon,
  Keyboard,
  Layers,
  LayoutTemplate,
  Maximize2,
  MessageSquare,
  MousePointer2,
  Music,
  Palette,
  PanelLeft,
  PanelRight,
  PenTool,
  PictureInPicture2,
  Presentation,
  Redo2,
  RotateCcw,
  Ruler,
  ScanSearch,
  Search,
  Share2,
  Sliders,
  Sparkles,
  Square,
  Star,
  Table,
  Type,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CanvasLayer,
  DesignPage,
  MediaAsset,
  ObjectEditRecord,
  ProjectMode,
  StudioProject,
  TemplateItem,
  ToolId,
  UserRole,
  VideoClip,
} from '../../types/studio';
import { DEFAULT_FILTERS, SAMPLE_SNEAKER_SVG, TEMPLATE_GALLERY } from '../../data/presets';
import { runPreflight } from '../../utils/canvasHelpers';
import { removeImageBackground, removeImageBackgroundAI } from '../../utils/removeBackground';
import { applyFrameResize, computeFitZoom, type FrameResizeMode } from '../../utils/resizeFrame';
import {
  clampZoom,
  computeFitToViewport,
  computeZoomToSelection,
  MAX_ZOOM,
  MIN_ZOOM,
  stepZoom,
  ZOOM_PRESETS,
} from '../../utils/zoomHelpers';
import {
  applyStyleThemeToPage,
  buildSmartDesignBlock,
  type DesignStyleTheme,
  type SmartBlockKind,
} from '../../utils/studioProTools';
import {
  clampPanelWidth,
  DEFAULT_WORKSPACE_LAYOUT,
  distributeLayers,
  moveLayersByDelta,
  reorderById,
  type WorkspaceLayoutConfig,
} from '../../utils/layoutHelpers';
import { createDebouncedTask, createRafCoalescer } from '../../utils/smoothMotion';
import {
  clampResponsiveDrawerWidth,
  shouldUseCompactDrawers,
} from '../../utils/responsiveLayout';
import {
  applyStyleToLayer,
  buildAutoFixPatch,
  extractLayerStyle,
  getGroupMemberIds,
  groupSelectedLayers,
  STARTER_COMPONENTS,
  ungroupSelectedLayers,
  type LayerStylePayload,
  type ReusableComponentItem,
} from '../../utils/processHelpers';
import { isTextInputTarget } from '../../utils/keyboardHelpers';
import { persistMediaFile, syncProjectToDb } from '../../services/apiClient';
import { STATUS_META, validateStatusTransition } from '../../services/lifecycleService';
import { getRolePermissions } from '../../services/roleService';
import { createImmutableExportSnapshot } from '../../services/exportService';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../../types/editor';
import type { ProjectStatus } from '../../types/studio';
import { StudioCanvas } from '../Canvas/StudioCanvas';
import { LayersPanel } from './LayersPanel';
import { MediaLibraryPanel } from './MediaLibraryPanel';
import { CutToolLogo } from '../Brand/CutToolLogo';
import { PropertiesPanel } from './PropertiesPanel';
import { ObjectImageEditorModal } from './ObjectImageEditorModal';
import { VideoTimeline } from '../Timeline/VideoTimeline';
import { ExportShareModal, type VideoExportStageContext } from '../Modals/ExportShareModal';
import { SlideDeckFilmstrip } from './SlideDeckFilmstrip';
import {
  STUDIO_TEMPLATES_UPDATED_EVENT,
  fetchStudioTemplates,
  type StudioAdminTemplate,
} from '../../services/apiClient';
import { adminTemplateToGalleryItem } from '../../utils/adminTemplateHelpers';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';
import { SlideTemplatesDrawer } from './SlideTemplatesDrawer';
import { SlidePresenterModal } from '../Modals/SlidePresenterModal';
import {
  applySlideTransitionToAll,
  buildSlideQuickBlockLayers,
  cloneSlideDeckPages,
  createSlideFromLayout,
  type QuickSlideLayoutId,
  type SlideDeckTemplate,
  type SlideQuickBlockId,
} from '../../data/slideDeckTemplates';
import { CommandPalette, type CommandItem } from '../Modals/CommandPalette';
import { AIToolsModal } from '../Modals/AIToolsModal';
import { AISlideGeneratorModal } from '../Modals/AISlideGeneratorModal';
import { ResizeFrameModal } from '../Modals/ResizeFrameModal';
import { ImageCropModal } from '../Modals/ImageCropModal';
import { MagicResizeModal } from '../Modals/MagicResizeModal';
import { StudioDialogModal, type StudioDialogConfig } from '../Modals/StudioDialogModal';
import { StudioAlertToast } from '../Modals/StudioAlertToast';
import { GuidedTourOverlay } from './GuidedTourOverlay';
import type { SyncStatus } from '../../utils/projectSyncEngine';
import { renderDesignPageToDataUrl } from '../../utils/renderPageSnapshot';
import {
  applyHarmonicThemeToPage,
  reflowPageForFormat,
  type HarmonicTheme,
  type MagicFormatPreset,
} from '../../utils/designerToolkit';

interface EditorWorkspaceProps {
  project: StudioProject;
  userRole?: UserRole;
  favoriteTemplateIds?: string[];
  initialShowTour?: boolean;
  initialPageId?: string | null;
  syncStatus?: SyncStatus;
  onFlushSync?: () => Promise<boolean>;
  onActivePageChange?: (pageId: string) => void;
  onTourClosed?: () => void;
  onUpdateProject: (updated: StudioProject) => void;
  onBackToDashboard: () => void;
  onSaveAsTemplate: (project: StudioProject) => void;
  onToggleFavoriteTemplate?: (templateId: string) => void;
  onUseTemplateInNewProject?: (template: TemplateItem) => void;
  onOpenAdminTemplates?: () => void;
  onCreateBulkProjects: (newProjects: StudioProject[]) => void;
}

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  project,
  userRole = 'owner',
  favoriteTemplateIds = [],
  initialShowTour = false,
  initialPageId = null,
  syncStatus = 'saved',
  onFlushSync,
  onActivePageChange,
  onTourClosed,
  onUpdateProject,
  onBackToDashboard,
  onSaveAsTemplate,
  onToggleFavoriteTemplate,
  onUseTemplateInNewProject,
  onOpenAdminTemplates,
  onCreateBulkProjects,
}) => {
  const rolePerms = getRolePermissions(userRole);
  const latestProjectRef = useRef(project);
  useEffect(() => {
    latestProjectRef.current = project;
  }, [project]);
  const updateLatestProject = (patch: Partial<StudioProject>) => {
    const next: StudioProject = {
      ...latestProjectRef.current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    latestProjectRef.current = next;
    onUpdateProject(next);
  };
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [adminStudioTemplates, setAdminStudioTemplates] = useState<StudioAdminTemplate[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchStudioTemplates('', 'all', 'all')
        .then((res) => {
          if (active) setAdminStudioTemplates(res.templates || []);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, load);
    };
  }, []);

  const allModeTemplates = useMemo<TemplateItem[]>(
    () => [
      ...adminStudioTemplates
        .filter((t) => Array.isArray(t.pages) && t.pages.length > 0)
        .map((t) => adminTemplateToGalleryItem(t)),
      ...TEMPLATE_GALLERY,
    ],
    [adminStudioTemplates]
  );
  const [activePageId, setActivePageId] = useState(() => {
    if (initialPageId && project.pages.some((p) => p.id === initialPageId)) {
      return initialPageId;
    }
    return project.pages[0]?.id || 'page-1';
  });
  const onActivePageChangeRef = useRef(onActivePageChange);
  useEffect(() => {
    onActivePageChangeRef.current = onActivePageChange;
  }, [onActivePageChange]);
  useEffect(() => {
    onActivePageChangeRef.current?.(activePageId);
  }, [activePageId]);

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(() => {
    const startPage =
      (initialPageId && project.pages.find((p) => p.id === initialPageId)) || project.pages[0];
    return startPage?.layers[0]?.id || null;
  });
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [leftPanelTab, setLeftPanelTab] = useState<'layers' | 'slides' | 'media'>(() =>
    project.pages.length > 1 || project.width >= 1200 ? 'slides' : 'layers'
  );
  const [showPresenterMode, setShowPresenterMode] = useState(false);
  const [showAiSlideGen, setShowAiSlideGen] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [zoom, setZoom] = useState(() =>
    computeFitToViewport(project.width, project.height, 900, 620)
  );
  const [zoomDirection, setZoomDirection] = useState<'in' | 'out'>('in');
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [penColor, setPenColor] = useState('#9AF2C1');
  const [penStrokeWidth, setPenStrokeWidth] = useState(6);
  const [viewportSize, setViewportSize] = useState({ w: 920, h: 680 });
  const [showGrid, setShowGrid] = useState(false);
  const [showRulers, setShowRulers] = useState(false);
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo stacks for pages
  const [historyPast, setHistoryPast] = useState<DesignPage[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<DesignPage[][]>([]);

  // Modals
  const [objectEditorLayerId, setObjectEditorLayerId] = useState<string | null>(null);
  const [cropLayerId, setCropLayerId] = useState<string | null>(null);
  const [objectEditorTarget, setObjectEditorTarget] = useState<'person' | 'product' | 'background' | 'logo'>('person');
  const [objectEditorCutoutEngine, setObjectEditorCutoutEngine] = useState<'studio' | 'ai-neural' | 'manual-draw'>('studio');
  const [exportShareMode, setExportShareMode] = useState<'export' | 'share' | null>(null);
  const [videoExportCtx, setVideoExportCtx] = useState<VideoExportStageContext | undefined>(undefined);
  const [exportInitialTab, setExportInitialTab] = useState<'video' | 'audio' | 'design' | 'json' | undefined>(undefined);
  const [showPreflight, setShowPreflight] = useState(false);
  const [showBrandKit, setShowBrandKit] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showAITools, setShowAITools] = useState(false);
  const [showTour, setShowTour] = useState(initialShowTour);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showExitGuard, setShowExitGuard] = useState(false);
  const [clipboardLayer, setClipboardLayer] = useState<CanvasLayer | null>(null);
  const [styleClipboard, setStyleClipboard] = useState<LayerStylePayload | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [showResizeModal, setShowResizeModal] = useState(false);
  const [showMagicResize, setShowMagicResize] = useState(false);
  const [editorDialog, setEditorDialog] = useState<StudioDialogConfig | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [customComponents, setCustomComponents] = useState<ReusableComponentItem[]>(() => {
    try {
      const raw = localStorage.getItem('cuttool_components_v1');
      return raw ? (JSON.parse(raw) as ReusableComponentItem[]) : [];
    } catch {
      return [];
    }
  });

  const allComponents = useMemo(
    () => [...customComponents, ...STARTER_COMPONENTS],
    [customComponents]
  );

  const saveCustomComponents = (next: ReusableComponentItem[]) => {
    setCustomComponents(next);
    try {
      localStorage.setItem('cuttool_components_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void syncProjectToDb(project);
      setToast('Back online — synced project to PostgreSQL.');
      setTimeout(() => setToast(null), 2800);
    };
    const onOffline = () => {
      setIsOnline(false);
      setToast('Offline mode — changes are safely saved locally.');
      setTimeout(() => setToast(null), 2800);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [project]);

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [compactDrawer, setCompactDrawer] = useState<'none' | 'left' | 'right'>('none');
  const isCompactViewport = shouldUseCompactDrawers(viewportWidth);

  useEffect(() => {
    const raf = createRafCoalescer<number>((w) => {
      setViewportWidth(w);
      if (!shouldUseCompactDrawers(w)) {
        setCompactDrawer('none');
      }
    });
    const onResize = () => raf.schedule(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      raf.cancel();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayoutConfig>(() => {
    try {
      const raw = localStorage.getItem('cuttool_workspace_layout_v1');
      if (raw) return { ...DEFAULT_WORKSPACE_LAYOUT, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_WORKSPACE_LAYOUT;
  });

  const updateLayout = (patch: Partial<WorkspaceLayoutConfig>) => {
    setWorkspaceLayout((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('cuttool_workspace_layout_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const startPanelResize = (
    e: React.MouseEvent,
    panel: 'left' | 'right',
    invertDelta: boolean
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panel === 'left' ? workspaceLayout.leftWidth : workspaceLayout.rightWidth;
    const raf = createRafCoalescer<number>((nextW) => {
      updateLayout(panel === 'left' ? { leftWidth: nextW } : { rightWidth: nextW });
    });
    const onMove = (ev: MouseEvent) => {
      const rawDx = ev.clientX - startX;
      const dx = invertDelta ? -rawDx : rawDx;
      const nextW = clampPanelWidth(
        startWidth + dx,
        panel === 'left' ? 190 : 250,
        panel === 'left' ? 420 : 460
      );
      raf.schedule(nextW);
    };
    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startFloatingDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = workspaceLayout.floatingPos;
    const raf = createRafCoalescer<{ x: number; y: number }>((pos) => {
      updateLayout({ floatingPos: pos });
    });
    const onMove = (ev: MouseEvent) => {
      const nextX = Math.max(12, Math.min(window.innerWidth - 320, orig.x + (ev.clientX - startX)));
      const nextY = Math.max(64, Math.min(window.innerHeight - 160, orig.y + (ev.clientY - startY)));
      raf.schedule({ x: Math.round(nextX), y: Math.round(nextY) });
    };
    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const crashDraftKey = `cuttool_crash_draft_${project.id}`;
  const pendingCrashDraftRef = useRef<DesignPage[] | null>(null);
  const crashDraftKeyRef = useRef(crashDraftKey);
  useEffect(() => {
    crashDraftKeyRef.current = crashDraftKey;
  }, [crashDraftKey]);

  const crashDraftSaverRef = useRef<ReturnType<typeof createDebouncedTask> | null>(null);
  const saveIndicatorTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const saver = createDebouncedTask(() => {
      const pages = pendingCrashDraftRef.current;
      if (!pages) return;
      try {
        localStorage.setItem(crashDraftKeyRef.current, JSON.stringify(pages));
      } catch {
        // ignore quota errors
      }
    }, 450);
    crashDraftSaverRef.current = saver;
    const flushDraft = () => saver.flushNow();
    window.addEventListener('beforeunload', flushDraft);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      window.removeEventListener('beforeunload', flushDraft);
      window.removeEventListener('pagehide', flushDraft);
      saver.flushNow();
      if (saveIndicatorTimerRef.current) window.clearTimeout(saveIndicatorTimerRef.current);
    };
  }, []);

  const [foundCrashDraft, setFoundCrashDraft] = useState<DesignPage[] | null>(() => {
    try {
      const raw = localStorage.getItem(crashDraftKey);
      return raw ? (JSON.parse(raw) as DesignPage[]) : null;
    } catch {
      return null;
    }
  });

  const clearCrashDraft = () => {
    pendingCrashDraftRef.current = null;
    crashDraftSaverRef.current?.cancel();
    try {
      localStorage.removeItem(crashDraftKey);
    } catch {
      // ignore
    }
    setFoundCrashDraft(null);
  };

  const handleManualSave = () => {
    setSaveState('saving');
    clearCrashDraft();
    setHasUnsavedChanges(false);
    if (onFlushSync) {
      void onFlushSync().then((ok) => {
        setSaveState('saved');
        showToastMsg(
          ok
            ? 'All changes saved to PostgreSQL.'
            : 'Saved locally — database sync will retry automatically.'
        );
      });
    } else {
      setTimeout(() => {
        setSaveState('saved');
        showToastMsg('All changes saved.');
      }, 200);
    }
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);
  const [csvInput, setCsvInput] = useState(
    'productName,price,description\nCloudStride Pro,$159.00,Breathable studio trainer with carbon plate.\nSolaris Trail,$139.00,All-weather grip outsole for daily miles.'
  );

  const activePage = project.pages.find((p) => p.id === activePageId) || project.pages[0];
  const selectedLayer = activePage?.layers.find((l) => l.id === selectedLayerId) || null;
  const preflightIssues = useMemo(() => runPreflight(project), [project]);

  const toastTimerRef = useRef<number | null>(null);
  const projectRef = useRef(project);
  useEffect(() => {
    projectRef.current = project;
  }, [project]);
  const showToastMsg = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  };

  const snapshotPagesFast = (pages: DesignPage[]): DesignPage[] =>
    pages.map((p) => ({
      ...p,
      layers: p.layers.map((l) => ({
        ...l,
        ...(l.filters ? { filters: { ...l.filters } } : {}),
        ...(l.objectEdits ? { objectEdits: l.objectEdits.map((oe) => ({ ...oe })) } : {}),
      })),
    }));

  const commitPages = (nextPages: DesignPage[], recordUndo = true) => {
    if (!rolePerms.canEditDesign) {
      showToastMsg(`Read-only for ${rolePerms.label} role. Switch to Owner or Editor on the Dashboard.`);
      return;
    }
    const latestProj = projectRef.current;
    if (recordUndo) {
      setHistoryPast((prev) => [...prev.slice(-24), snapshotPagesFast(latestProj.pages)]);
      setHistoryFuture([]);
    }
    setSaveState('saving');
    setHasUnsavedChanges(true);
    pendingCrashDraftRef.current = nextPages;
    crashDraftSaverRef.current?.schedule();
    onUpdateProject({
      ...latestProj,
      status: !latestProj.status || latestProj.status === 'draft' ? 'editing' : latestProj.status,
      pages: nextPages,
      updatedAt: new Date().toISOString(),
    });
    if (saveIndicatorTimerRef.current) window.clearTimeout(saveIndicatorTimerRef.current);
    saveIndicatorTimerRef.current = window.setTimeout(() => setSaveState('saved'), 350);
  };

  const handleApplyHarmonicTheme = (theme: HarmonicTheme) => {
    if (!activePage) return;
    const themedPage = applyHarmonicThemeToPage(activePage, theme);
    const nextPages = project.pages.map((p) => (p.id === activePage.id ? themedPage : p));
    commitPages(nextPages, true);
    showToastMsg(`Applied "${theme.name}" harmonic color theme (Ctrl+Z to undo).`);
  };

  const handleMagicResizeCampaign = (presets: MagicFormatPreset[]) => {
    if (!activePage || presets.length === 0) return;
    const now = new Date().toISOString();
    const generated: StudioProject[] = presets.map((preset, idx) => {
      const reflowed = reflowPageForFormat(
        activePage,
        project.width,
        project.height,
        preset.width,
        preset.height,
        preset.name
      );
      return {
        ...structuredClone(project),
        id: `proj-mr-${Date.now()}-${idx}`,
        name: `${project.name} — ${preset.name}`,
        width: preset.width,
        height: preset.height,
        formatLabel: `${preset.width} × ${preset.height} px`,
        pages: [reflowed],
        status: 'draft',
        exportHistory: [],
        createdAt: now,
        updatedAt: now,
      };
    });
    onCreateBulkProjects(generated);
    showToastMsg(
      `Generated ${generated.length} Magic Resize campaign project(s) — check Projects Dashboard!`
    );
  };

  const handleSendCanvasPageToVideo = async (switchToVideoMode = true) => {
    if (!activePage) return;
    showToastMsg('Capturing canvas page for Video Timeline…');
    const dataUrl = await renderDesignPageToDataUrl(activePage, project.width, project.height, 1);
    if (!dataUrl) {
      showToastMsg('Could not capture canvas page.');
      return;
    }
    const existingEnd = project.videoClips
      .filter((c) => c.track === 'video')
      .reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);
    const sceneClip = {
      id: `clip-canvas-${Date.now()}`,
      name: `${activePage.name} (Design)`,
      track: 'video' as const,
      startSec: Number(existingEnd.toFixed(1)),
      durationSec: 4.0,
      sourceStartSec: 0,
      transition: 'fade' as const,
      color: '#8b5cf6',
      label: activePage.name,
      thumbnailSrc: dataUrl,
      speed: 1,
      volume: 100,
    };
    onUpdateProject({
      ...project,
      mode: switchToVideoMode ? 'video' : project.mode,
      videoClips: [...project.videoClips, sceneClip],
      updatedAt: new Date().toISOString(),
    });
    showToastMsg(`Added "${activePage.name}" to Video Timeline!`);
  };

  const handleAnimateAllPagesToVideo = async () => {
    if (project.pages.length === 0) return;
    showToastMsg(`Rendering ${project.pages.length} design page(s) into animated Video scenes…`);
    const motions: Array<'zoom-in' | 'pan-right' | 'zoom-out' | 'pan-left'> = [
      'zoom-in',
      'pan-right',
      'zoom-out',
      'pan-left',
    ];
    let cursorSec = project.videoClips
      .filter((c) => c.track === 'video')
      .reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);

    const newClips = [];
    for (let i = 0; i < project.pages.length; i += 1) {
      const pg = project.pages[i];
      const dataUrl = await renderDesignPageToDataUrl(pg, project.width, project.height, 1);
      if (!dataUrl) continue;
      newClips.push({
        id: `clip-anim-${Date.now()}-${i}`,
        name: `${pg.name} (Animated)`,
        track: 'video' as const,
        startSec: Number(cursorSec.toFixed(1)),
        durationSec: 4.0,
        sourceStartSec: 0,
        transition: (i === 0 ? 'fade' : 'dissolve') as 'fade' | 'dissolve',
        transitionDurationSec: 0.65,
        motion: motions[i % motions.length],
        color: '#8b5cf6',
        label: pg.name,
        thumbnailSrc: dataUrl,
        speed: 1,
        volume: 100,
      });
      cursorSec += 4.0;
    }

    if (newClips.length === 0) {
      showToastMsg('Could not render design pages into video scenes.');
      return;
    }
    onUpdateProject({
      ...project,
      mode: 'video',
      videoClips: [...project.videoClips, ...newClips],
      updatedAt: new Date().toISOString(),
    });
    showToastMsg(`Created ${newClips.length} animated video scene(s) with smooth motion & transitions!`);
  };

  const handleCaptureVideoFrameToDesign = (dataUrl: string, label: string) => {
    const pad = Math.round(Math.min(project.width, project.height) * 0.08);
    const frameLayer: CanvasLayer = {
      id: `l-vframe-${Date.now()}`,
      name: label,
      type: 'image',
      x: pad,
      y: pad,
      width: Math.max(180, project.width - pad * 2),
      height: Math.max(140, project.height - pad * 2),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      src: dataUrl,
      originalSrc: dataUrl,
      fit: 'contain',
      cornerRadius: 16,
      shadow: 'elevated',
      filters: { ...DEFAULT_FILTERS },
    };
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id ? { ...p, layers: [...p.layers, frameLayer] } : p
    );
    setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(project.pages))]);
    setHistoryFuture([]);
    onUpdateProject({
      ...project,
      mode: 'design',
      pages: nextPages,
      updatedAt: new Date().toISOString(),
    });
    setSelectedLayerId(frameLayer.id);
    showToastMsg(`Captured "${label}" onto Design Canvas — ready to style as Thumbnail or Poster!`);
  };

  const handleInsertSmartBlock = (kind: SmartBlockKind) => {
    const blocks = buildSmartDesignBlock(kind, project.width, project.height);
    if (blocks.length === 0) return;
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id ? { ...p, layers: [...p.layers, ...blocks] } : p
    );
    commitPages(nextPages, true);
    setSelectedLayerId(blocks[blocks.length - 1].id);
    setActiveTool('select');
    showToastMsg(`Added "${blocks[0].name}" — drag or edit any part (Ctrl+Z to undo).`);
  };

  const handleApplyProDesignTheme = (theme: DesignStyleTheme) => {
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id ? applyStyleThemeToPage(p, theme) : p
    );
    commitPages(nextPages, true);
    showToastMsg(`Applied "${theme.name}" theme — Press Ctrl+Z to undo.`);
  };

  const handleApplyCropToLayer = (layerId: string, croppedDataUrl: string, newAspectRatio: number) => {
    const target = activePage?.layers.find((l) => l.id === layerId);
    if (!target) return;
    const nextHeight = Math.max(
      40,
      Math.min(project.height, Math.round(target.width / Math.max(0.2, newAspectRatio)))
    );
    handleUpdateLayer(
      layerId,
      {
        originalSrc: target.originalSrc || target.src,
        src: croppedDataUrl,
        height: nextHeight,
        fit: 'cover',
      },
      true
    );
    showToastMsg(`Cropped "${target.name}" — original photo preserved.`);
  };

  const handleAutoFixAllPreflight = () => {
    if (preflightIssues.length === 0) return;
    let fixedCount = 0;
    const nextPages = project.pages.map((p) => ({
      ...p,
      layers: p.layers.map((layer) => {
        const layerIssues = preflightIssues.filter(
          (i) => i.pageId === p.id && i.layerId === layer.id
        );
        if (layerIssues.length === 0) return layer;
        fixedCount += layerIssues.length;
        let updated = { ...layer };
        for (const issue of layerIssues) {
          updated = {
            ...updated,
            ...buildAutoFixPatch(updated, project.width, project.height, issue.message),
          };
        }
        return updated;
      }),
    }));
    commitPages(nextPages, true);
    showToastMsg(`Auto-fixed ${fixedCount} preflight issue(s) — ready to export!`);
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const prevPages = historyPast[historyPast.length - 1];
    setHistoryFuture((f) => [JSON.parse(JSON.stringify(project.pages)), ...f]);
    setHistoryPast((p) => p.slice(0, -1));
    onUpdateProject({ ...project, pages: prevPages, updatedAt: new Date().toISOString() });
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const nextPages = historyFuture[0];
    setHistoryPast((p) => [...p, JSON.parse(JSON.stringify(project.pages))]);
    setHistoryFuture((f) => f.slice(1));
    onUpdateProject({ ...project, pages: nextPages, updatedAt: new Date().toISOString() });
  };

  const handleDeleteLayer = (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    if (!target) return;
    if (target.locked) {
      showToastMsg(`"${target.name}" is locked. Press Ctrl+L to unlock before deleting.`);
      return;
    }
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id ? { ...p, layers: p.layers.filter((l) => l.id !== layerId) } : p
    );
    commitPages(nextPages, true);
    if (selectedLayerId === layerId) setSelectedLayerId(null);
    setSelectedLayerIds((prev) => prev.filter((id) => id !== layerId));
    showToastMsg(`Deleted "${target.name}" — Press Ctrl+Z to undo.`);
  };

  const handleUpdateLayer = (id: string, patch: Partial<CanvasLayer>, commitHistory = true) => {
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id
        ? { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }
        : p
    );
    commitPages(nextPages, commitHistory);
  };

  const handleReorderLayer = (layerId: string, mode: 'up' | 'down' | 'front' | 'back') => {
    const layers = [...activePage.layers];
    const idx = layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    if (mode === 'up' && idx < layers.length - 1) {
      [layers[idx], layers[idx + 1]] = [layers[idx + 1], layers[idx]];
    } else if (mode === 'down' && idx > 0) {
      [layers[idx], layers[idx - 1]] = [layers[idx - 1], layers[idx]];
    } else if (mode === 'front') {
      const [item] = layers.splice(idx, 1);
      layers.push(item);
    } else if (mode === 'back') {
      const [item] = layers.splice(idx, 1);
      layers.unshift(item);
    } else {
      return;
    }
    const nextPages = project.pages.map((p) => (p.id === activePage.id ? { ...p, layers } : p));
    commitPages(nextPages, true);
  };

  const addLayerToPage = (layer: CanvasLayer) => {
    const nextPages = project.pages.map((p) =>
      p.id === activePage.id ? { ...p, layers: [...p.layers, layer] } : p
    );
    commitPages(nextPages, true);
    setSelectedLayerId(layer.id);
    setActiveTool('select');
  };

  const createElementAt = (
    kind: 'text' | 'image' | 'shape' | 'pen',
    x: number,
    y: number,
    shapeKindOverride?: CanvasLayer['shapeKind']
  ) => {
    const offset = (activePage.layers.length % 5) * 18;
    const cx = Math.max(24, Math.min(project.width - 200, Math.round(x + offset)));
    const cy = Math.max(24, Math.min(project.height - 100, Math.round(y + offset)));

    if (kind === 'text') {
      addLayerToPage({
        id: `l-${Date.now()}`,
        name: 'Text Layer',
        type: 'text',
        x: cx,
        y: cy,
        width: 300,
        height: 58,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: 'Double-click to edit text',
        fontFamily: "'Urbanist', 'Plus Jakarta Sans', 'Khmer OS Siemreap', 'Siemreap', sans-serif",
        fontSize: 32,
        fontWeight: 700,
        textAlign: 'left',
        lineHeight: 1.4,
        color:
          activePage.background === '#0f172a' || activePage.background === '#111827'
            ? '#ffffff'
            : '#0f172a',
      });
      showToastMsg('Added Text layer — drag to move or double-click to edit.');
    } else if (kind === 'shape' || kind === 'pen') {
      const sk = shapeKindOverride || (kind === 'pen' ? 'pill' : 'rect');
      const labels: Record<string, string> = {
        rect: 'Rectangle',
        circle: 'Circle',
        pill: 'Pill Badge',
        triangle: 'Triangle',
        star: 'Star',
        line: 'Arrow Line',
      };
      addLayerToPage({
        id: `l-${Date.now()}`,
        name: labels[sk] || 'Shape',
        type: 'shape',
        shapeKind: sk,
        x: cx,
        y: cy,
        width: sk === 'circle' || sk === 'star' || sk === 'triangle' ? 160 : sk === 'line' ? 220 : 190,
        height: sk === 'circle' || sk === 'star' || sk === 'triangle' ? 160 : sk === 'line' ? 32 : sk === 'pill' ? 60 : 130,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: sk === 'star' ? '#F4C56B' : sk === 'pill' ? '#BCA6FF' : '#9AF2C1',
        stroke: 'transparent',
        strokeWidth: sk === 'line' ? 5 : 0,
        cornerRadius: sk === 'pill' ? 999 : sk === 'circle' ? 999 : 16,
      });
      showToastMsg(`Added ${labels[sk] || 'Shape'} — drag to position or resize.`);
    } else if (kind === 'image') {
      addLayerToPage({
        id: `l-${Date.now()}`,
        name: 'Product Image',
        type: 'image',
        x: cx,
        y: cy,
        width: 280,
        height: 220,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src: SAMPLE_SNEAKER_SVG,
        fit: 'contain',
        cornerRadius: 14,
        filters: { ...DEFAULT_FILTERS },
      });
      showToastMsg('Added Image layer — replace it in Properties or Media Library.');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Do not intercept shortcuts when an editor modal (e.g. Draw Cutout, AI Tools, Export) is open
      const modalOpen = Boolean(
        objectEditorLayerId ||
          exportShareMode ||
          showAITools ||
          showResizeModal ||
          showPreflight ||
          showBrandKit ||
          showCsvModal ||
          showHistoryModal ||
          showCommentsModal ||
          editorDialog ||
          showExitGuard
      );
      if (modalOpen) {
        if (e.key === 'Escape') {
          setShowPreflight(false);
          setShowBrandKit(false);
          setShowCsvModal(false);
          setShowHistoryModal(false);
          setShowCommentsModal(false);
          setShowExitGuard(false);
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }
      if (mod && lower === 's') {
        e.preventDefault();
        handleManualSave();
        return;
      }
      if (isTextInputTarget(e.target)) {
        return;
      }

      // Adobe / Figma View & Zoom shortcuts (10% - 500%)
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setZoom((z) => stepZoom(z, 'in'));
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        setZoom((z) => stepZoom(z, 'out'));
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        const fit = computeFitToViewport(project.width, project.height, viewportSize.w, viewportSize.h);
        setZoom(fit);
        setPanOffset({ x: 0, y: 0 });
        showToastMsg(`Zoom: Fit (${Math.round(fit * 100)}%)`);
        return;
      }
      if (mod && e.key === '1') {
        e.preventDefault();
        setZoom(1);
        showToastMsg('Zoom: 100%');
        return;
      }
      if (!mod && e.shiftKey && (e.key === '2' || e.key === '@') && selectedLayer) {
        e.preventDefault();
        const zSel = computeZoomToSelection(
          selectedLayer.width,
          selectedLayer.height,
          viewportSize.w,
          viewportSize.h
        );
        setZoom(zSel);
        showToastMsg(`Zoomed to "${selectedLayer.name}" (${Math.round(zSel * 100)}%)`);
        return;
      }
      if (!mod && e.shiftKey && lower === 'r') {
        e.preventDefault();
        setShowRulers((r) => !r);
        return;
      }
      if (!mod && e.shiftKey && lower === 'h' && selectedLayer && !selectedLayer.locked) {
        e.preventDefault();
        handleUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX }, true);
        showToastMsg(`Flipped "${selectedLayer.name}" horizontally.`);
        return;
      }
      if (!mod && e.shiftKey && lower === 'v' && selectedLayer && !selectedLayer.locked) {
        e.preventDefault();
        handleUpdateLayer(selectedLayer.id, { flipY: !selectedLayer.flipY }, true);
        showToastMsg(`Flipped "${selectedLayer.name}" vertically.`);
        return;
      }
      if (mod && (e.key === "'" || e.key === ';')) {
        e.preventDefault();
        setShowGrid((g) => !g);
        return;
      }
      if (mod && lower === 'e') {
        e.preventDefault();
        setExportShareMode('export');
        return;
      }
      if (mod && lower === 'i') {
        e.preventDefault();
        setShowAITools((v) => !v);
        return;
      }
      if (mod && e.shiftKey && lower === 'p') {
        e.preventDefault();
        setShowPreflight((v) => !v);
        return;
      }
      if (mod && e.shiftKey && lower === 'h') {
        e.preventDefault();
        setShowHistoryModal((v) => !v);
        return;
      }
      if (mod && !e.shiftKey && lower === 'h' && selectedLayer) {
        e.preventDefault();
        handleUpdateLayer(selectedLayer.id, { visible: !selectedLayer.visible }, true);
        showToastMsg(selectedLayer.visible ? `Hid "${selectedLayer.name}".` : `Showed "${selectedLayer.name}".`);
        return;
      }
      if (e.altKey && !mod && e.key === '1') {
        e.preventDefault();
        onUpdateProject({ ...project, mode: 'design' });
        showToastMsg('Switched to Design Mode');
        return;
      }
      if (e.altKey && !mod && e.key === '2') {
        e.preventDefault();
        onUpdateProject({ ...project, mode: 'video' });
        showToastMsg('Switched to Video Mode');
        return;
      }
      if (e.altKey && !mod && e.key === '3') {
        e.preventDefault();
        onUpdateProject({ ...project, mode: 'audio' });
        showToastMsg('Switched to Audio & Captions Mode');
        return;
      }
      if (e.altKey && !mod && e.key === '4') {
        e.preventDefault();
        onUpdateProject({ ...project, mode: 'template' });
        showToastMsg('Switched to Template Mode');
        return;
      }

      // Page navigation
      if (e.key === 'PageDown' && project.pages.length > 1) {
        e.preventDefault();
        const idx = project.pages.findIndex((p) => p.id === activePage.id);
        const next = project.pages[(idx + 1) % project.pages.length];
        setActivePageId(next.id);
        setSelectedLayerId(null);
        return;
      }
      if (e.key === 'PageUp' && project.pages.length > 1) {
        e.preventDefault();
        const idx = project.pages.findIndex((p) => p.id === activePage.id);
        const prev = project.pages[(idx - 1 + project.pages.length) % project.pages.length];
        setActivePageId(prev.id);
        setSelectedLayerId(null);
        return;
      }

      // Skip canvas-only shortcuts while in Video / Audio / Template Mode
      if (project.mode !== 'design') {
        if (!mod && e.key === '?') {
          setShowShortcutsModal((v) => !v);
        }
        return;
      }

      // Alt + Alignment shortcuts (Figma/Adobe)
      if (e.altKey && !mod && selectedLayer && !selectedLayer.locked) {
        if (lower === 'a') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { x: 24 }, true);
          return;
        }
        if (lower === 'h') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { x: Math.round((project.width - selectedLayer.width) / 2) }, true);
          return;
        }
        if (lower === 'd') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { x: project.width - selectedLayer.width - 24 }, true);
          return;
        }
        if (lower === 'w') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { y: 24 }, true);
          return;
        }
        if (lower === 'v') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { y: Math.round((project.height - selectedLayer.height) / 2) }, true);
          return;
        }
        if (lower === 's') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { y: project.height - selectedLayer.height - 24 }, true);
          return;
        }
        if (lower === 'r') {
          e.preventDefault();
          handleUpdateLayer(selectedLayer.id, { rotation: 0 }, true);
          showToastMsg('Reset rotation to 0°');
          return;
        }
      }

      // Cycle layers with Tab / Shift+Tab
      if (e.key === 'Tab' && activePage.layers.length > 0) {
        e.preventDefault();
        const curIdx = activePage.layers.findIndex((l) => l.id === selectedLayerId);
        const nextIdx = e.shiftKey
          ? (curIdx <= 0 ? activePage.layers.length - 1 : curIdx - 1)
          : (curIdx + 1) % activePage.layers.length;
        const target = activePage.layers[nextIdx];
        setSelectedLayerId(target.id);
        setSelectedLayerIds([target.id]);
        return;
      }

      // Photoshop 0-9 Opacity shortcut on selected layer
      if (!mod && !e.altKey && !e.shiftKey && selectedLayer && !selectedLayer.locked && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const opacity = e.key === '0' ? 1 : Number(e.key) / 10;
        handleUpdateLayer(selectedLayer.id, { opacity }, true);
        showToastMsg(`Opacity: ${Math.round(opacity * 100)}%`);
        return;
      }

      // Selection & History
      if (e.key === 'Escape') {
        setShowCommandPalette(false);
        setShowShortcutsModal(false);
        setShowMoreMenu(false);
        setSelectedLayerId(null);
        setSelectedLayerIds([]);
        setActiveTool('select');
      } else if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (mod && lower === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (mod && lower === 'a') {
        e.preventDefault();
        if (e.shiftKey) {
          setSelectedLayerId(null);
          setSelectedLayerIds([]);
        } else {
          const visibleIds = activePage.layers.filter((l) => l.visible).map((l) => l.id);
          setSelectedLayerIds(visibleIds);
          setSelectedLayerId(visibleIds[visibleIds.length - 1] || null);
          showToastMsg(`Selected ${visibleIds.length} layer(s).`);
        }
      } else if (mod && lower === 'l' && selectedLayer) {
        e.preventDefault();
        handleUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked }, true);
        showToastMsg(selectedLayer.locked ? `Unlocked "${selectedLayer.name}".` : `Locked "${selectedLayer.name}".`);
      } else if (mod && e.key === ']' && selectedLayer) {
        e.preventDefault();
        handleReorderLayer(selectedLayer.id, e.shiftKey ? 'front' : 'up');
      } else if (mod && e.key === '[' && selectedLayer) {
        e.preventDefault();
        handleReorderLayer(selectedLayer.id, e.shiftKey ? 'back' : 'down');
      } else if (mod && e.altKey && lower === 'c' && selectedLayer) {
        e.preventDefault();
        setStyleClipboard(extractLayerStyle(selectedLayer));
        showToastMsg(`Copied style from "${selectedLayer.name}" (Ctrl+Alt+C).`);
      } else if (mod && e.altKey && lower === 'v' && selectedLayer && styleClipboard) {
        e.preventDefault();
        handleUpdateLayer(selectedLayer.id, applyStyleToLayer(selectedLayer, styleClipboard), true);
        showToastMsg(`Pasted style onto "${selectedLayer.name}" (Ctrl+Alt+V).`);
      } else if (mod && lower === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          const ids = selectedLayerIds.length > 0 ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : [];
          if (ids.length === 0) return;
          const nextPages = project.pages.map((p) =>
            p.id === activePage.id ? { ...p, layers: ungroupSelectedLayers(p.layers, ids) } : p
          );
          commitPages(nextPages, true);
          showToastMsg('Ungrouped layers (Ctrl+Shift+G).');
        } else if (selectedLayerIds.length >= 2) {
          const res = groupSelectedLayers(activePage.layers, selectedLayerIds);
          const nextPages = project.pages.map((p) =>
            p.id === activePage.id ? { ...p, layers: res.layers } : p
          );
          commitPages(nextPages, true);
          showToastMsg(`Grouped ${selectedLayerIds.length} layers (Ctrl+G).`);
        }
      } else if (mod && lower === 'c' && selectedLayer) {
        e.preventDefault();
        setClipboardLayer(structuredClone(selectedLayer));
        showToastMsg(`Copied "${selectedLayer.name}".`);
      } else if (mod && lower === 'x' && selectedLayer) {
        e.preventDefault();
        setClipboardLayer(structuredClone(selectedLayer));
        const nextPages = project.pages.map((p) =>
          p.id === activePage.id
            ? { ...p, layers: p.layers.filter((l) => l.id !== selectedLayer.id) }
            : p
        );
        commitPages(nextPages, true);
        setSelectedLayerId(null);
        showToastMsg(`Cut "${selectedLayer.name}" — Press Ctrl+Z to undo.`);
      } else if (mod && lower === 'v' && clipboardLayer) {
        e.preventDefault();
        const inPlace = e.shiftKey;
        const pasted: CanvasLayer = {
          ...structuredClone(clipboardLayer),
          id: `l-paste-${Date.now()}`,
          name: `${clipboardLayer.name} Copy`,
          x: inPlace ? clipboardLayer.x : clipboardLayer.x + 24,
          y: inPlace ? clipboardLayer.y : clipboardLayer.y + 24,
          locked: false,
        };
        const nextPages = project.pages.map((p) =>
          p.id === activePage.id ? { ...p, layers: [...p.layers, pasted] } : p
        );
        commitPages(nextPages, true);
        setSelectedLayerId(pasted.id);
        setSelectedLayerIds([pasted.id]);
        showToastMsg(inPlace ? `Pasted "${pasted.name}" in place.` : `Pasted "${pasted.name}".`);
      } else if (mod && (lower === 'j' || lower === 'd') && selectedLayer) {
        // Ctrl/Cmd+J (Photoshop) or Ctrl/Cmd+D (Figma/Illustrator)
        e.preventDefault();
        const dup: CanvasLayer = {
          ...structuredClone(selectedLayer),
          id: `l-dup-${Date.now()}`,
          name: `${selectedLayer.name} Copy`,
          x: selectedLayer.x + 24,
          y: selectedLayer.y + 24,
          locked: false,
        };
        const nextPages = project.pages.map((p) =>
          p.id === activePage.id ? { ...p, layers: [...p.layers, dup] } : p
        );
        commitPages(nextPages, true);
        setSelectedLayerId(dup.id);
        setSelectedLayerIds([dup.id]);
        showToastMsg(`Duplicated "${selectedLayer.name}" (Ctrl+J).`);
      } else if (
        (selectedLayerIds.length > 0 || selectedLayer) &&
        ((e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) ||
          (!mod && e.shiftKey && (e.key === ']' || e.key === '[' || e.key === '}' || e.key === '{')))
      ) {
        // Proportional center-anchored Keyboard Scaling on Design Canvas (Alt+Up/Down or Shift+[/])
        e.preventDefault();
        const scaleUp = e.key === 'ArrowUp' || e.key === ']' || e.key === '}';
        const factor = scaleUp ? 1.08 : 1 / 1.08;
        const targetIds =
          selectedLayerIds.length > 1
            ? selectedLayerIds
            : selectedLayer
              ? [selectedLayer.id]
              : [];
        if (targetIds.length > 0) {
          const nextPages = project.pages.map((p) => {
            if (p.id !== activePage.id) return p;
            return {
              ...p,
              layers: p.layers.map((l) => {
                if (!targetIds.includes(l.id) || l.locked) return l;
                const nextW = Math.max(24, Math.min(project.width * 2, Math.round(l.width * factor)));
                const nextH = Math.max(24, Math.min(project.height * 2, Math.round(l.height * factor)));
                const nextX = Math.round(l.x + (l.width - nextW) / 2);
                const nextY = Math.round(l.y + (l.height - nextH) / 2);
                const nextFontSize =
                  l.type === 'text' && l.fontSize
                    ? Math.max(10, Math.min(260, Math.round(l.fontSize * factor)))
                    : l.fontSize;
                return { ...l, x: nextX, y: nextY, width: nextW, height: nextH, fontSize: nextFontSize };
              }),
            };
          });
          commitPages(nextPages, true);
          showToastMsg(scaleUp ? 'Scaled up (+8%) · Alt+↑/↓' : 'Scaled down (-8%) · Alt+↑/↓');
        }
      } else if (
        (selectedLayerIds.length > 0 || selectedLayer) &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const targetIds =
          selectedLayerIds.length > 1
            ? selectedLayerIds
            : selectedLayer
              ? [selectedLayer.id]
              : [];
        if (targetIds.length > 0) {
          const nextPages = project.pages.map((p) =>
            p.id === activePage.id
              ? { ...p, layers: moveLayersByDelta(p.layers, targetIds, dx, dy) }
              : p
          );
          commitPages(nextPages, true);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedLayerIds.length > 0 || selectedLayerId)) {
        e.preventDefault();
        const idsToDelete =
          selectedLayerIds.length > 1
            ? selectedLayerIds
            : selectedLayerId
              ? [selectedLayerId]
              : [];
        if (idsToDelete.length === 1) {
          handleDeleteLayer(idsToDelete[0]);
        } else if (idsToDelete.length > 1) {
          const unlockedIds = activePage.layers
            .filter((l) => idsToDelete.includes(l.id) && !l.locked)
            .map((l) => l.id);
          if (unlockedIds.length === 0) {
            showToastMsg('Selected layers are locked. Unlock them first.');
            return;
          }
          const nextPages = project.pages.map((p) =>
            p.id === activePage.id
              ? { ...p, layers: p.layers.filter((l) => !unlockedIds.includes(l.id)) }
              : p
          );
          commitPages(nextPages, true);
          setSelectedLayerId(null);
          setSelectedLayerIds([]);
          showToastMsg(`Deleted ${unlockedIds.length} layers — Press Ctrl+Z to undo.`);
        }
      } else if (!mod && lower === 'v') {
        setActiveTool('select');
      } else if (!mod && lower === 'h') {
        setActiveTool('hand');
        showToastMsg('Hand tool active — drag anywhere to pan canvas.');
      } else if (!mod && lower === 'z') {
        setActiveTool('zoom');
        showToastMsg('Zoom tool active — Click to Zoom In, Alt+Click to Zoom Out.');
      } else if (!mod && lower === 't') {
        createElementAt('text', project.width / 2 - 120, project.height / 2 - 40);
      } else if (!mod && (lower === 'r' || lower === 'u')) {
        setActiveTool('shape');
        showToastMsg('Shape tool active — pick a shape in the top bar or click the canvas.');
      } else if (!mod && lower === 'p') {
        setActiveTool('pen');
        showToastMsg('Pen Draw active — draw freely on the canvas!');
      } else if (!mod && lower === 'i') {
        updateLayout({ showLeftPanel: true });
        setLeftPanelTab('media');
        setActiveTool('image');
        showToastMsg('Image tool active — upload from PC or pick from Icons & Media.');
      } else if (!mod && lower === 'e') {
        const imgLayer =
          selectedLayer?.type === 'image'
            ? selectedLayer
            : activePage.layers.find((l) => l.type === 'image');
        if (imgLayer) {
          setSelectedLayerId(imgLayer.id);
          setObjectEditorTarget('person');
          setObjectEditorLayerId(imgLayer.id);
        }
      } else if (!mod && lower === 'c') {
        setActiveTool('comment');
        showToastMsg('Click anywhere on the canvas to pin a comment.');
      } else if (!mod && lower === 'a') {
        const imgLayer =
          selectedLayer?.type === 'image'
            ? selectedLayer
            : activePage.layers.find((l) => l.type === 'image');
        if (imgLayer) {
          setSelectedLayerId(imgLayer.id);
          setActiveTool('select');
          showToastMsg(`Selected "${imgLayer.name}" — adjust Color Filters in Properties.`);
        }
      } else if (!mod && lower === 'f') {
        setPreviewMode((v) => !v);
      } else if (!mod && e.key === '?') {
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleCanvasToolClick = (x: number, y: number) => {
    if (activeTool === 'text' || activeTool === 'shape' || activeTool === 'pen' || activeTool === 'image') {
      createElementAt(activeTool, x - 110, y - 40);
    } else if (activeTool === 'comment') {
      setEditorDialog({
        kind: 'prompt',
        title: 'Pin Review Comment',
        message: `Add a note at canvas position (${x}, ${y}):`,
        placeholder: 'e.g. Make headline slightly brighter…',
        confirmLabel: 'Pin Comment',
        onConfirm: (note) => {
          if (note) {
            onUpdateProject({
              ...project,
              comments: [
                ...project.comments,
                {
                  id: `c-${Date.now()}`,
                  x,
                  y,
                  author: rolePerms.label,
                  text: note,
                  resolved: false,
                  createdAt: new Date().toISOString(),
                },
              ],
            });
            showToastMsg('Comment pinned on canvas.');
          }
        },
      });
      setActiveTool('select');
    }
  };

  const readFileAsDataUrlSafe = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  const probeMediaDurationSec = (url: string, kind: 'video' | 'audio'): Promise<number> =>
    new Promise((resolve) => {
      const el = document.createElement(kind);
      let settled = false;
      const done = (sec: number) => {
        if (settled) return;
        settled = true;
        el.removeAttribute('src');
        el.load();
        resolve(sec);
      };
      const timer = window.setTimeout(() => done(6), 2500);
      el.preload = 'metadata';
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number.isFinite(el.duration) && el.duration > 0.2 ? Math.min(3600, Number(el.duration.toFixed(1))) : 6;
        done(dur);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        done(6);
      };
      el.src = url;
    });

  const probeImageNaturalBox = (src: string, maxW = 420, maxH = 340): Promise<{ width: number; height: number }> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 320;
        const nh = img.naturalHeight || 260;
        const scale = Math.min(1, maxW / nw, maxH / nh);
        resolve({
          width: Math.max(80, Math.round(nw * scale)),
          height: Math.max(80, Math.round(nh * scale)),
        });
      };
      img.onerror = () => resolve({ width: 320, height: 260 });
      img.src = src;
    });

  const handleDropExternalMediaFiles = async (files: File[], dropX: number, dropY: number) => {
    if (!files.length) return;
    const imageFiles: File[] = [];
    const mediaFiles: Array<{ file: File; kind: 'video' | 'audio' }> = [];

    files.forEach((file) => {
      if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(file.name)) {
        imageFiles.push(file);
      } else if (file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
        mediaFiles.push({ file, kind: 'video' });
      } else if (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name)) {
        mediaFiles.push({ file, kind: 'audio' });
      }
    });

    if (imageFiles.length === 0 && mediaFiles.length === 0) {
      showToastMsg('Unsupported file type. Drop PNG, JPG, WEBP, GIF, SVG, MP4, WEBM, MOV, MP3, or WAV.');
      return;
    }

    const now = Date.now();
    const addedImageLayers: CanvasLayer[] = [];
    const addedAssets: MediaAsset[] = [];

    if (imageFiles.length > 0) {
      const loadedImages = await Promise.all(
        imageFiles.map(async (file, idx) => {
          const src = await readFileAsDataUrlSafe(file);
          if (!src) return null;
          const dims = await probeImageNaturalBox(src);
          return { file, src, dims, idx };
        })
      );

      const cur = projectRef.current;
      loadedImages.forEach((entry) => {
        if (!entry) return;
        const { file, src, dims, idx } = entry;
        const cx = dropX + idx * 28;
        const cy = dropY + idx * 28;
        addedImageLayers.push({
          id: `l-drop-${now}-${idx}`,
          name: file.name.replace(/\.[^.]+$/, '') || 'Dropped Image',
          type: 'image',
          x: Math.max(0, Math.min(Math.max(0, cur.width - 80), Math.round(cx - dims.width / 2))),
          y: Math.max(0, Math.min(Math.max(0, cur.height - 80), Math.round(cy - dims.height / 2))),
          width: dims.width,
          height: dims.height,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src,
          fit: 'contain',
          cornerRadius: 12,
          filters: { ...DEFAULT_FILTERS },
        });
        addedAssets.push({
          id: `asset-img-${now}-${idx}`,
          kind: 'image',
          name: file.name,
          mimeType: file.type || 'image/*',
          sizeBytes: file.size,
          url: src,
          uploadedAt: new Date().toISOString(),
        });
      });
    }

    const addedClips: VideoClip[] = [];
    if (mediaFiles.length > 0) {
      const probed = await Promise.all(
        mediaFiles.map(async ({ file, kind }, idx) => {
          const persisted = await persistMediaFile(file);
          const durationSec = await probeMediaDurationSec(persisted.playbackUrl, kind);
          return { file, kind, mediaUrl: persisted.persistentUrl, durationSec, idx };
        })
      );

      const cur = projectRef.current;
      let videoEnd = cur.videoClips
        .filter((c) => c.track === 'video')
        .reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);
      let audioEnd = cur.videoClips
        .filter((c) => c.track === 'audio')
        .reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);

      probed.forEach(({ file, kind, mediaUrl, durationSec, idx }) => {
        const cleanName = file.name.replace(/\.[^.]+$/, '') || (kind === 'video' ? 'Video Clip' : 'Audio Track');
        const startSec = kind === 'video' ? Number(videoEnd.toFixed(1)) : Number(audioEnd.toFixed(1));
        if (kind === 'video') videoEnd += durationSec;
        else audioEnd += durationSec;

        addedClips.push({
          id: `clip-drop-${now}-${idx}`,
          name: cleanName,
          track: kind,
          startSec,
          durationSec,
          sourceStartSec: 0,
          sourceDurationSec: durationSec,
          color: kind === 'video' ? '#6366f1' : '#10b981',
          label: cleanName,
          mediaUrl,
          volume: 100,
          muted: false,
        });
        addedAssets.push({
          id: `asset-${kind}-${now}-${idx}`,
          kind,
          name: file.name,
          mimeType: file.type || `${kind}/*`,
          sizeBytes: file.size,
          url: mediaUrl,
          uploadedAt: new Date().toISOString(),
        });
      });
    }

    const latest = projectRef.current;
    let nextPages = latest.pages;
    if (addedImageLayers.length > 0) {
      if (rolePerms.canEditDesign) {
        setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(latest.pages))]);
        setHistoryFuture([]);
        nextPages = latest.pages.map((p) =>
          p.id === activePage.id ? { ...p, layers: [...p.layers, ...addedImageLayers] } : p
        );
        setSelectedLayerId(addedImageLayers[addedImageLayers.length - 1].id);
        setActiveTool('select');
      }
    }

    onUpdateProject({
      ...latest,
      mode: addedClips.length > 0 ? 'video' : latest.mode,
      status: !latest.status || latest.status === 'draft' ? 'editing' : latest.status,
      pages: nextPages,
      videoClips: addedClips.length > 0 ? [...latest.videoClips, ...addedClips] : latest.videoClips,
      mediaAssets: [...addedAssets, ...(latest.mediaAssets || [])],
      updatedAt: new Date().toISOString(),
    });

    if (addedImageLayers.length > 0 && addedClips.length > 0) {
      showToastMsg(
        `Added ${addedImageLayers.length} photo(s) to Canvas and ${addedClips.length} clip(s) to Video Timeline!`
      );
    } else if (addedClips.length > 0) {
      showToastMsg(`Added ${addedClips.length} video/audio clip(s) and switched to Video Mode!`);
    } else if (addedImageLayers.length === 1) {
      showToastMsg(`Added "${addedImageLayers[0].name}" onto canvas!`);
    } else if (addedImageLayers.length > 1) {
      showToastMsg(`Added ${addedImageLayers.length} photos onto canvas!`);
    }
  };

  const handleDropExternalImageFile = (file: File, dropX: number, dropY: number) => {
    void handleDropExternalMediaFiles([file], dropX, dropY);
  };

  const handleDuplicateLayer = (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    if (!target) return;
    const copy: CanvasLayer = {
      ...JSON.parse(JSON.stringify(target)),
      id: `l-${Date.now()}`,
      name: `${target.name} Copy`,
      x: target.x + 24,
      y: target.y + 24,
      locked: false,
    };
    addLayerToPage(copy);
  };

  const handleMoveLayer = (layerId: string, dir: 'up' | 'down') => {
    const layers = [...activePage.layers];
    const idx = layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const swapIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (swapIdx < 0 || swapIdx >= layers.length) return;
    [layers[idx], layers[swapIdx]] = [layers[swapIdx], layers[idx]];
    const nextPages = project.pages.map((p) => (p.id === activePage.id ? { ...p, layers } : p));
    commitPages(nextPages, true);
  };

  const handleAlignLayer = (
    layerId: string,
    alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
  ) => {
    const l = activePage.layers.find((item) => item.id === layerId);
    if (!l || l.locked) return;
    if (alignment === 'left') handleUpdateLayer(layerId, { x: 24 }, true);
    if (alignment === 'center')
      handleUpdateLayer(layerId, { x: Math.round((project.width - l.width) / 2) }, true);
    if (alignment === 'right')
      handleUpdateLayer(layerId, { x: project.width - l.width - 24 }, true);
    if (alignment === 'top') handleUpdateLayer(layerId, { y: 24 }, true);
    if (alignment === 'middle')
      handleUpdateLayer(layerId, { y: Math.round((project.height - l.height) / 2) }, true);
    if (alignment === 'bottom')
      handleUpdateLayer(layerId, { y: project.height - l.height - 24 }, true);
  };

  const handleApplyObjectEdit = (
    layerId: string,
    edit: ObjectEditRecord,
    cutoutDataUrl?: string
  ) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    if (!target) return;
    const nextEdits = [...(target.objectEdits || []), edit];
    const patch: Partial<CanvasLayer> = { objectEdits: nextEdits };
    if (cutoutDataUrl) {
      patch.originalSrc = target.originalSrc || target.src;
      patch.src = cutoutDataUrl;
    }
    handleUpdateLayer(layerId, patch, true);
    showToastMsg(
      cutoutDataUrl
        ? `Removed background on "${target.name}" — Press Ctrl+Z to undo.`
        : `Applied ${edit.target} edit as a non-destructive layer.`
    );
  };

  const handleQuickRemoveBackground = async (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    const source = target?.originalSrc || target?.src;
    if (!target || !source) return;
    showToastMsg('Removing background with edge defringing & hole cleanup…');
    try {
      const res = await removeImageBackground(source, {
        tolerance: 42,
        softness: 24,
        edgeChoke: 1,
        defringe: true,
        edgeSmooth: true,
        removeInterior: true,
        trimTransparent: true,
      });
      handleUpdateLayer(
        layerId,
        {
          originalSrc: source,
          src: res.dataUrl,
        },
        true
      );
      showToastMsg(`Clean cutout ready (${res.removedPercent}% removed, defringed) — Ctrl+Z to undo.`);
    } catch {
      showToastMsg('Could not remove background from this image.');
    }
  };

  const handleQuickRemoveBackgroundAI = async (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    const source = target?.originalSrc || target?.src;
    if (!target || !source) return;
    setToast('AI Neural Cutout: loading model…');
    try {
      const res = await removeImageBackgroundAI(
        source,
        (label, pct) => setToast(`${label} (${pct}%)`),
        true
      );
      handleUpdateLayer(
        layerId,
        {
          originalSrc: source,
          src: res.dataUrl,
        },
        true
      );
      showToastMsg('AI Neural HD Cutout applied! Press Ctrl+Z to undo or Restore Original anytime.');
    } catch {
      showToastMsg('AI Neural model unavailable offline — falling back to Fast Studio Cutout…');
      await handleQuickRemoveBackground(layerId);
    }
  };

  const handleRestoreOriginalImage = (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    if (!target) return;
    handleUpdateLayer(
      layerId,
      {
        src: target.originalSrc || target.src,
        originalSrc: undefined,
        objectEdits: [],
        filters: { ...DEFAULT_FILTERS },
      },
      true
    );
    showToastMsg('Restored original image.');
  };

  const handleResizeFrame = (opts: {
    width: number;
    height: number;
    unit: StudioProject['unit'];
    mode: FrameResizeMode;
    formatLabel: string;
  }) => {
    const nextPages = applyFrameResize(
      project.pages,
      project.width,
      project.height,
      opts.width,
      opts.height,
      opts.mode
    );
    setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(project.pages))]);
    setHistoryFuture([]);
    onUpdateProject({
      ...project,
      width: opts.width,
      height: opts.height,
      unit: opts.unit,
      formatLabel: opts.formatLabel,
      pages: nextPages,
      updatedAt: new Date().toISOString(),
    });
    setZoom(computeFitZoom(opts.width, opts.height));
    showToastMsg(`Frame resized to ${opts.width} × ${opts.height} ${opts.unit}.`);
  };

  const handleApplyBrandKit = () => {
    const nextPages = project.pages.map((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.type === 'text' && l.fieldKey === 'productName') {
          return { ...l, fontFamily: project.brandKit.primaryFont, color: project.brandKit.colors[0] };
        }
        if (l.type === 'shape' && l.shapeKind === 'pill') {
          return { ...l, fill: project.brandKit.colors[1] };
        }
        return l;
      }),
    }));
    commitPages(nextPages, true);
    setShowBrandKit(false);
    showToastMsg('Brand kit colors & fonts applied.');
  };

  const handleGenerateCsvDesigns = () => {
    const lines = csvInput
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    const headers = lines[0].split(',').map((h) => h.trim());
    const generated: StudioProject[] = lines.slice(1).map((row, idx) => {
      const cols = row.split(',').map((c) => c.trim());
      const map: Record<string, string> = {};
      headers.forEach((h, i) => {
        map[h] = cols[i] || '';
      });
      const clonedPages: DesignPage[] = JSON.parse(JSON.stringify(project.pages));
      clonedPages.forEach((p) => {
        p.layers.forEach((l) => {
          if (l.type === 'text' && l.fieldKey && map[l.fieldKey]) {
            l.text = map[l.fieldKey];
          }
        });
      });
      const now = new Date().toISOString();
      return {
        ...project,
        id: `proj-csv-${Date.now()}-${idx}`,
        name: map.productName || `${project.name} #${idx + 1}`,
        pages: clonedPages,
        createdAt: now,
        updatedAt: now,
      };
    });
    onCreateBulkProjects(generated);
    setShowCsvModal(false);
    showToastMsg(`Generated ${generated.length} product designs in Recent Projects.`);
  };

  const objectEditorLayer = activePage?.layers.find((l) => l.id === objectEditorLayerId) || null;

  const handleFitLayerToCanvas = (layerId: string) => {
    const target = activePage.layers.find((l) => l.id === layerId);
    if (!target || target.locked) return;
    const ratio = target.width / Math.max(1, target.height);
    let nextW = project.width;
    let nextH = Math.round(nextW / ratio);
    if (nextH > project.height) {
      nextH = project.height;
      nextW = Math.round(nextH * ratio);
    }
    handleUpdateLayer(
      layerId,
      {
        width: nextW,
        height: nextH,
        x: Math.round((project.width - nextW) / 2),
        y: Math.round((project.height - nextH) / 2),
      },
      true
    );
    showToastMsg(`Fitted "${target.name}" to canvas.`);
  };

  const handleZoomToSelection = (layerId?: string) => {
    const target = layerId
      ? activePage.layers.find((l) => l.id === layerId)
      : selectedLayer;
    if (!target) return;
    const nextZ = computeZoomToSelection(target.width, target.height, viewportSize.w, viewportSize.h);
    setZoom(nextZ);
    showToastMsg(`Zoomed to "${target.name}" (${Math.round(nextZ * 100)}%)`);
  };

  const handleFitToScreen = () => {
    const fit = computeFitToViewport(project.width, project.height, viewportSize.w, viewportSize.h);
    setZoom(fit);
    setPanOffset({ x: 0, y: 0 });
  };

  const tools: { id: ToolId; label: string; short: string; shortcut: string; icon: React.ReactNode }[] = [
    { id: 'select', label: 'Select / Move', short: 'Select', shortcut: 'V', icon: <MousePointer2 size={18} /> },
    { id: 'hand', label: 'Hand / Pan Canvas', short: 'Pan', shortcut: 'H', icon: <Hand size={18} /> },
    { id: 'zoom', label: 'Zoom Tool (Click / Alt+Click)', short: 'Zoom', shortcut: 'Z', icon: <ZoomIn size={18} /> },
    { id: 'text', label: 'Add Text', short: 'Text', shortcut: 'T', icon: <Type size={18} /> },
    { id: 'image', label: 'Add Image', short: 'Image', shortcut: 'I', icon: <ImageIcon size={18} /> },
    { id: 'shape', label: 'Add Shape', short: 'Shape', shortcut: 'R', icon: <Square size={18} /> },
    { id: 'pen', label: 'Pen / Vector', short: 'Pen', shortcut: 'P', icon: <PenTool size={18} /> },
    { id: 'object-edit', label: 'AI Face & Object Edit', short: 'AI Edit', shortcut: 'E', icon: <Wand2 size={18} /> },
    { id: 'adjust', label: 'Color & Filters', short: 'Filters', shortcut: 'A', icon: <Sliders size={18} /> },
    { id: 'comment', label: 'Pin Comment', short: 'Note', shortcut: 'C', icon: <MessageSquare size={18} /> },
  ];

  return (
    <div
      className="editor-shell"
      style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}
    >
      {/* Top Bar — True 3-Column Symmetrical Grid (Dead-Center Mode Switcher!) */}
      <header
        className="editor-topbar editor-topbar-aurora"
        style={{
          height: 58,
          padding: '0 14px',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
          alignItems: 'center',
          gap: 10,
          flexShrink: 0,
          position: 'relative',
          zIndex: 30,
        }}
      >
        {/* Left: Brand Mark + Back + Editable Title + Status Pill */}
        <div className="editor-topbar-left" style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, justifySelf: 'start' }}>
          <button
            type="button"
            onClick={() => {
              if (hasUnsavedChanges) setShowExitGuard(true);
              else onBackToDashboard();
            }}
            title="CutTool Studio — Back to Dashboard"
            style={{ padding: 0, background: 'transparent', border: 'none', cursor: 'pointer', flexShrink: 0 }}
          >
            <CutToolLogo size={28} glow={false} />
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (hasUnsavedChanges) setShowExitGuard(true);
              else onBackToDashboard();
            }}
            title="Back to projects"
          >
            <ArrowLeft size={14} /> <span className="editor-btn-label">Projects</span>
          </button>
          <div style={{ width: 1, height: 20, background: 'var(--border)', flexShrink: 0 }} />
          <input
            className="input display-title editor-title-input"
            value={project.name}
            onChange={(e) => onUpdateProject({ ...project, name: e.target.value })}
            aria-label="Document name"
            style={{
              fontWeight: 700,
              fontSize: 13.5,
              background: 'transparent',
              borderColor: 'transparent',
              padding: '4px 6px',
            }}
          />
          {syncStatus === 'error' ? (
            <button
              type="button"
              className="badge editor-save-badge"
              onClick={() => handleManualSave()}
              title="Database sync failed — click to retry now"
              style={{
                flexShrink: 0,
                cursor: 'pointer',
                color: '#FCA5A5',
                background: 'rgba(248, 113, 113, 0.16)',
                borderColor: 'rgba(248, 113, 113, 0.4)',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: '#F87171',
                }}
              />
              Retry Save
            </button>
          ) : (
            <span
              className="badge editor-save-badge"
              style={{
                flexShrink: 0,
                color:
                  !isOnline || syncStatus === 'offline'
                    ? 'var(--warning)'
                    : saveState === 'saving' || syncStatus === 'saving'
                      ? 'var(--warning)'
                      : 'var(--success)',
                background:
                  !isOnline || syncStatus === 'offline' || saveState === 'saving' || syncStatus === 'saving'
                    ? 'rgba(244, 197, 107, 0.12)'
                    : 'rgba(141, 233, 184, 0.1)',
              }}
            >
              <span
                className={
                  isOnline && syncStatus !== 'offline' && saveState !== 'saving' && syncStatus !== 'saving'
                    ? 'pulse-dot'
                    : undefined
                }
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  color: 'var(--success)',
                  background:
                    !isOnline || syncStatus === 'offline' || saveState === 'saving' || syncStatus === 'saving'
                      ? 'var(--warning)'
                      : 'var(--success)',
                }}
              />
              {!isOnline || syncStatus === 'offline'
                ? 'Offline'
                : saveState === 'saving' || syncStatus === 'saving'
                  ? 'Saving…'
                  : 'Saved'}
            </span>
          )}
        </div>

        {/* Center: Undo/Redo + Mode Switcher — Locked Mathematically Dead-Center */}
        <div className="editor-topbar-center" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, justifySelf: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <button
              className="icon-btn"
              disabled={historyPast.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={15} />
            </button>
            <button
              className="icon-btn"
              disabled={historyFuture.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              <Redo2 size={15} />
            </button>
          </div>

          <div className="pill-tabs">
            <button
              className={`pill-tab${project.mode === 'design' ? ' active' : ''}`}
              onClick={() => onUpdateProject({ ...project, mode: 'design' as ProjectMode })}
              title="Design Mode (Alt+1)"
            >
              <Layers size={14} /> <span className="editor-mode-label">Design</span>
            </button>
            <button
              className={`pill-tab${project.mode === 'video' ? ' active' : ''}`}
              onClick={() => onUpdateProject({ ...project, mode: 'video' as ProjectMode })}
              title="Video Mode (Alt+2)"
            >
              <Film size={14} /> <span className="editor-mode-label">Video</span>
            </button>
            <button
              className={`pill-tab${project.mode === 'audio' ? ' active' : ''}`}
              onClick={() => onUpdateProject({ ...project, mode: 'audio' as ProjectMode })}
              title="Audio & Captions Mode (Alt+3)"
            >
              <Music size={14} /> <span className="editor-mode-label">Audio</span>
            </button>
            <button
              className={`pill-tab${project.mode === 'template' ? ' active' : ''}`}
              onClick={() => onUpdateProject({ ...project, mode: 'template' as ProjectMode })}
              title="Template Mode (Alt+4)"
            >
              <LayoutTemplate size={14} /> <span className="editor-mode-label">Templates</span>
            </button>
          </div>
          {userRole !== 'owner' && (
            <span
              className="badge editor-save-badge"
              style={{ color: rolePerms.badgeColor }}
              title={rolePerms.description}
            >
              {rolePerms.label}
            </span>
          )}
        </div>

        {/* Right: Focused Primary Actions + Clean More Menu */}
        <div className="editor-topbar-right" style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative', flexShrink: 0, justifySelf: 'end' }}>
          {isCompactViewport && project.mode === 'design' && !previewMode && (
            <>
              <button
                type="button"
                className={compactDrawer === 'left' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                onClick={() => setCompactDrawer((d) => (d === 'left' ? 'none' : 'left'))}
                title="Open Layers, Slides & Media drawer"
                aria-label="Toggle Layers and Media drawer"
              >
                <PanelLeft size={14} />
              </button>
              <button
                type="button"
                className={compactDrawer === 'right' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                onClick={() => setCompactDrawer((d) => (d === 'right' ? 'none' : 'right'))}
                title="Open Properties Inspector drawer"
                aria-label="Toggle Properties drawer"
              >
                <PanelRight size={14} />
              </button>
            </>
          )}
          <button className="btn btn-ai btn-sm" onClick={() => setShowAITools(true)} title="AI Tools">
            <Sparkles size={14} color="var(--accent)" /> <span className="editor-btn-label">AI Tools</span>
          </button>

          {project.mode === 'design' && (
            <button
              className="btn btn-secondary btn-sm"
              style={{ borderColor: 'rgba(188, 166, 255, 0.42)', color: '#F8FAFC' }}
              onClick={() => setShowPresenterMode(true)}
              title="Present slides fullscreen (Canva-style Slideshow with Draw, Laser & Magic Shortcuts)"
            >
              <Presentation size={14} color="#BCA6FF" /> <span className="editor-btn-label">Present</span>
            </button>
          )}

          {previewMode && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setPreviewMode(false)}
              title="Exit Clean Preview Mode (F)"
            >
              <Eye size={14} /> Exit Preview
            </button>
          )}

          <button
            className={showLayoutMenu ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            onClick={() => {
              setShowLayoutMenu((v) => !v);
              setShowMoreMenu(false);
            }}
            title="Move, swap, undock, or resize studio panels"
          >
            <Columns2 size={14} /> <span className="editor-btn-label">Layout</span>
          </button>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setShowMoreMenu((v) => !v);
              setShowLayoutMenu(false);
            }}
            aria-expanded={showMoreMenu}
            title="More tools & project status"
          >
            <span className="editor-btn-label">More</span> <ChevronDown size={13} />
          </button>

          <button
            className="btn btn-primary btn-sm"
            disabled={!rolePerms.canExport}
            title={!rolePerms.canExport ? `Export disabled for ${rolePerms.label} role` : 'Export (Ctrl+E)'}
            onClick={() => setExportShareMode('export')}
          >
            <Download size={14} /> Export
          </button>

          {showLayoutMenu && (
            <div
              className="dropdown-menu"
              style={{
                position: 'absolute',
                top: 42,
                right: 148,
                width: 248,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ padding: '4px 8px', fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Move &amp; Customize Layout
              </div>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'space-between' }}
                onClick={() => updateLayout({ swapped: !workspaceLayout.swapped })}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <ArrowLeftRight size={13} color="var(--accent)" /> Swap Left ↔ Right Panels
                </span>
                <span className="badge">{workspaceLayout.swapped ? 'On' : 'Off'}</span>
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'space-between' }}
                onClick={() =>
                  updateLayout({
                    floatingInspector: !workspaceLayout.floatingInspector,
                    showRightPanel: true,
                  })
                }
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <PictureInPicture2 size={13} color="var(--accent-secondary)" /> Float Properties Panel
                </span>
                <span className="badge">{workspaceLayout.floatingInspector ? 'Float' : 'Dock'}</span>
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'space-between' }}
                onClick={() => updateLayout({ showLeftPanel: !workspaceLayout.showLeftPanel })}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <PanelLeft size={13} /> Layers &amp; Media Panel
                </span>
                <span className="badge">{workspaceLayout.showLeftPanel ? 'Show' : 'Hide'}</span>
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'space-between' }}
                onClick={() => updateLayout({ showRightPanel: !workspaceLayout.showRightPanel })}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <PanelRight size={13} /> Properties Panel
                </span>
                <span className="badge">{workspaceLayout.showRightPanel ? 'Show' : 'Hide'}</span>
              </button>
              <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  updateLayout({ showLeftPanel: false, showRightPanel: false });
                  setShowLayoutMenu(false);
                  showToastMsg('Focus Canvas layout — maximum editing room.');
                }}
              >
                Focus Canvas (Hide Sidebars)
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start', color: 'var(--accent)' }}
                onClick={() => {
                  updateLayout(DEFAULT_WORKSPACE_LAYOUT);
                  setShowLayoutMenu(false);
                  showToastMsg('Workspace layout reset to default.');
                }}
              >
                <RotateCcw size={13} /> Reset Default Layout
              </button>
              <div style={{ padding: '4px 8px 2px', fontSize: 10.5, color: 'var(--text-muted)' }}>
                Tip: Drag panel borders to resize, drag layers to reorder, or drag a box on the canvas to move multiple items together.
              </div>
            </div>
          )}

          {showMoreMenu && (
            <div
              className="dropdown-menu"
              style={{
                position: 'absolute',
                top: 42,
                right: 82,
                width: 236,
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              <div style={{ padding: '6px 8px 4px', fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Project Status
              </div>
              <div style={{ padding: '0 6px 6px' }}>
                <select
                  className="input"
                  aria-label="Project lifecycle status"
                  value={project.status || 'draft'}
                  onChange={(e) => {
                    const nextStatus = e.target.value as ProjectStatus;
                    const check = validateStatusTransition(project, nextStatus, preflightIssues);
                    if (!check.ok) {
                      showToastMsg(check.reason || 'Invalid status transition.');
                      return;
                    }
                    onUpdateProject({ ...project, status: nextStatus, updatedAt: new Date().toISOString() });
                    showToastMsg(`Status set to ${STATUS_META[nextStatus].label}.`);
                  }}
                  style={{ fontSize: 12, padding: '5px 8px', color: STATUS_META[project.status || 'draft'].color }}
                >
                  {(['draft', 'editing', 'in_review', 'changes_requested', 'approved', 'completed', 'archived'] as ProjectStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setPreviewMode((v) => !v);
                }}
              >
                <Eye size={14} color="var(--accent)" /> {previewMode ? 'Exit Clean Preview' : 'Clean Preview Mode (F)'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowMagicResize(true);
                }}
              >
                <Sparkles size={14} color="var(--accent)" /> Magic Resize Campaign
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  void handleSendCanvasPageToVideo(true);
                }}
              >
                <Film size={14} color="var(--accent-secondary)" /> Send Page to Video
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowResizeModal(true);
                }}
              >
                <Maximize2 size={14} /> Custom Frame Size
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowPreflight(true);
                }}
              >
                {preflightIssues.length > 0 ? (
                  <AlertTriangle size={14} color="var(--warning)" />
                ) : (
                  <CheckCircle2 size={14} color="var(--success)" />
                )}
                Check Design ({preflightIssues.length})
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowBrandKit(true);
                }}
              >
                <Palette size={14} /> Brand Kit
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowCsvModal(true);
                }}
              >
                <Table size={14} /> Import Product CSV
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowCommentsModal(true);
                }}
              >
                <MessageSquare size={14} color="var(--warning)" /> Review Comments ({project.comments.length})
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowHistoryModal(true);
                }}
              >
                <History size={14} /> Version History
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  onSaveAsTemplate(project);
                  showToastMsg('Your template is ready to reuse.');
                }}
              >
                <BookmarkPlus size={14} /> Save as Template
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setExportShareMode('share');
                }}
              >
                <Share2 size={14} /> Share Link
              </button>
              <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowCommandPalette(true);
                }}
              >
                <Command size={14} /> Command Palette (Ctrl+K)
              </button>
              <button
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowShortcutsModal(true);
                }}
              >
                <Keyboard size={14} /> Keyboard Shortcuts
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Process 16: Local Crash Draft Recovery Banner */}
      {foundCrashDraft && (
        <div
          style={{
            padding: '8px 16px',
            background: 'rgba(244, 197, 107, 0.14)',
            borderBottom: '1px solid rgba(244, 197, 107, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: 12,
          }}
        >
          <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
            An unsaved local draft was found for this project.
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-primary"
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => {
                commitPages(foundCrashDraft, true);
                clearCrashDraft();
                showToastMsg('Restored local draft.');
              }}
            >
              Restore draft
            </button>
            <button
              className="btn btn-secondary"
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={clearCrashDraft}
            >
              Discard draft
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace across all 4 Application Modes */}
      {project.mode === 'video' || project.mode === 'audio' ? (
        <VideoTimeline
          focusMode={project.mode}
          clips={project.videoClips}
          projectTitle={project.name}
          targetDurationSec={project.targetDurationSec}
          initialEditorState={project.editorState}
          exportHistory={project.exportHistory || []}
          onInsertCanvasScene={() => void handleSendCanvasPageToVideo(false)}
          onCaptureFrameToDesign={handleCaptureVideoFrameToDesign}
          onOpenVideoExportModal={(ctx) => {
            setVideoExportCtx(ctx);
            setExportInitialTab('video');
            setExportShareMode('export');
          }}
          onChangeTargetDuration={(sec) =>
            updateLatestProject({ targetDurationSec: sec })
          }
          onChangeClips={(nextClips) =>
            updateLatestProject({ videoClips: nextClips })
          }
          onChangeEditorState={(nextState) =>
            updateLatestProject({ editorState: nextState })
          }
          onAddExportSnapshot={(snapshot) => {
            const nextExports = [snapshot, ...(latestProjectRef.current.exportHistory || [])];
            updateLatestProject({ exportHistory: nextExports });
            showToastMsg(`Exported immutable Export v${snapshot.version}.`);
          }}
        />
      ) : project.mode === 'template' ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', background: 'var(--bg-app)' }}>
          <div style={{ maxWidth: 1120, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Template Mode</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Apply a reusable layout to this project (undoable) or save your current design as a template.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => onUpdateProject({ ...project, mode: 'design' })}
                >
                  <Layers size={14} /> Back to Canvas
                </button>
                {onOpenAdminTemplates && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={onOpenAdminTemplates}
                  >
                    <LayoutTemplate size={14} /> Admin Add Template
                  </button>
                )}
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onSaveAsTemplate(project);
                    showToastMsg('Saved current project to My Templates.');
                  }}
                >
                  <BookmarkPlus size={14} /> Save Current as Template
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  className="input"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Search templates by name, format, or category..."
                  style={{ paddingLeft: 32 }}
                />
              </div>
              {['All', 'Favorites', 'Catalog', 'Product Card', 'Social Post', 'Flyer', 'Ad Banner', 'Video Ad'].map((cat) => (
                <button
                  key={cat}
                  className={templateCat === cat ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  onClick={() => setTemplateCat(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 }}>
              {allModeTemplates.filter((tpl) => {
                if (templateCat === 'Favorites' && !favoriteTemplateIds.includes(tpl.id)) return false;
                if (templateCat !== 'All' && templateCat !== 'Favorites' && tpl.category !== templateCat) return false;
                const q = templateSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  tpl.name.toLowerCase().includes(q) ||
                  tpl.category.toLowerCase().includes(q) ||
                  tpl.description.toLowerCase().includes(q)
                );
              }).map((tpl) => {
                const isFav = favoriteTemplateIds.includes(tpl.id);
                const isAdminTpl = tpl.id.startsWith('tpl-admin-');
                const editableCount = tpl.pages.reduce(
                  (sum, p) => sum + p.layers.filter((l) => l.isTemplateField).length,
                  0
                );
                return (
                  <div key={tpl.id} className="studio-card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    <div
                      style={{
                        height: 152,
                        background: 'rgba(8, 12, 22, 0.9)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                        padding: 10,
                      }}
                    >
                      {tpl.pages[0] && (
                        <ProjectMiniPreview
                          width={tpl.width}
                          height={tpl.height}
                          page={tpl.pages[0]}
                          maxWidth={224}
                          maxHeight={132}
                        />
                      )}
                      {isAdminTpl && (
                        <span className="slide-tpl-hot-pill is-admin">ADMIN</span>
                      )}
                      {onToggleFavoriteTemplate && (
                        <button
                          onClick={() => onToggleFavoriteTemplate(tpl.id)}
                          style={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'rgba(9,11,15,0.8)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: isFav ? '#F4C56B' : '#F4F6F8',
                          }}
                          title="Toggle favorite"
                        >
                          <Star size={14} fill={isFav ? '#F4C56B' : 'none'} />
                        </button>
                      )}
                    </div>
                    <div style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{tpl.name}</span>
                        <span className="badge">{tpl.category}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>
                        {tpl.description}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {tpl.formatLabel} • {editableCount} editable field(s)
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1 }}
                          onClick={() => {
                            const clonedPages: DesignPage[] = JSON.parse(JSON.stringify(tpl.pages));
                            setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(project.pages))]);
                            setHistoryFuture([]);
                            onUpdateProject({
                              ...project,
                              mode: 'design',
                              width: tpl.width,
                              height: tpl.height,
                              formatLabel: tpl.formatLabel,
                              pages: clonedPages,
                              updatedAt: new Date().toISOString(),
                            });
                            setActivePageId(clonedPages[0]?.id || 'page-1');
                            setSelectedLayerId(clonedPages[0]?.layers[0]?.id || null);
                            setZoom(computeFitZoom(tpl.width, tpl.height));
                            showToastMsg(`Applied "${tpl.name}" to current project — Ctrl+Z to undo.`);
                          }}
                        >
                          Apply here
                        </button>
                        {onUseTemplateInNewProject && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => onUseTemplateInNewProject(tpl)}
                          >
                            New copy
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="editor-body-shell" style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
          {/* Compact Tablet/Mobile Backdrop for Slide-Over Drawers */}
          {isCompactViewport && compactDrawer !== 'none' && !previewMode && (
            <div
              className="studio-drawer-backdrop"
              onClick={() => setCompactDrawer('none')}
              aria-hidden="true"
            />
          )}
          {/* Left Labeled Tool Rail — Obsidian-Aurora v3 Glass Rail */}
          {!previewMode && (
            <nav
              aria-label="Editor tools"
              className="tool-rail-shell"
              style={{
                width: 72,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '10px 6px',
                gap: 6,
                flexShrink: 0,
                overflowY: 'auto',
              }}
            >
              {tools.map((t) => {
                const active = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    className={`rail-btn${active ? ' active' : ''}`}
                    title={`${t.label} (${t.shortcut})`}
                    onClick={() => {
                      if (t.id === 'object-edit') {
                        const imgLayer =
                          selectedLayer?.type === 'image'
                            ? selectedLayer
                            : activePage.layers.find((l) => l.type === 'image');
                        if (imgLayer) {
                          setSelectedLayerId(imgLayer.id);
                          setObjectEditorTarget('background');
                          setObjectEditorCutoutEngine('manual-draw');
                          setObjectEditorLayerId(imgLayer.id);
                        } else {
                          setActiveTool('image');
                          updateLayout({ showLeftPanel: true });
                          setLeftPanelTab('media');
                          if (isCompactViewport) setCompactDrawer('left');
                          showToastMsg('Upload or add an image first to use AI Edit & Cutout Studio.');
                        }
                        return;
                      }
                      if (t.id === 'adjust') {
                        const imgLayer =
                          selectedLayer?.type === 'image'
                            ? selectedLayer
                            : activePage.layers.find((l) => l.type === 'image');
                        if (imgLayer) {
                          setSelectedLayerId(imgLayer.id);
                          updateLayout({ showRightPanel: true });
                          if (isCompactViewport) setCompactDrawer('right');
                          setActiveTool('select');
                          showToastMsg(`Selected "${imgLayer.name}" — adjust Color Filters in the right panel.`);
                        } else {
                          showToastMsg('Add an image layer first to apply Color Filters.');
                        }
                        return;
                      }
                      if (t.id === 'text') {
                        createElementAt('text', project.width / 2 - 140, project.height / 2 - 30);
                        return;
                      }
                      if (t.id === 'shape') {
                        setActiveTool('shape');
                        showToastMsg('Shape tool active — pick Rectangle, Circle, Star, Triangle, or Arrow above.');
                        return;
                      }
                      if (t.id === 'pen') {
                        setActiveTool('pen');
                        showToastMsg('Pen Draw active — drag anywhere on the canvas to draw vector strokes!');
                        return;
                      }
                      if (t.id === 'image') {
                        updateLayout({ showLeftPanel: true });
                        setLeftPanelTab('media');
                        if (isCompactViewport) setCompactDrawer('left');
                        setActiveTool('image');
                        showToastMsg('Image tool active — upload from PC or choose from Icons & Media.');
                        return;
                      }
                      setActiveTool(t.id);
                      if (t.id === 'comment') {
                        showToastMsg('Note tool active — click anywhere on the canvas to pin a comment.');
                      } else if (t.id === 'hand') {
                        showToastMsg('Pan tool active — drag anywhere to move the canvas view.');
                      } else if (t.id === 'zoom') {
                        showToastMsg('Zoom tool active — click canvas to zoom or toggle In/Out above.');
                      }
                    }}
                  >
                    {t.icon}
                    <span>{t.short}</span>
                    <span className="rail-kbd">{t.shortcut}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Docked Layers & Media Panel (Resizable on Desktop · Slide-Over Drawer on Tablet/Mobile) */}
          {!previewMode &&
            (isCompactViewport ? compactDrawer === 'left' : workspaceLayout.showLeftPanel) && (
            <div
              className={isCompactViewport ? 'studio-drawer-panel from-left' : undefined}
              style={
                isCompactViewport
                  ? { width: clampResponsiveDrawerWidth(viewportWidth, 320) }
                  : {
                      display: 'flex',
                      order: workspaceLayout.swapped ? 3 : 1,
                      flexShrink: 0,
                      overflow: 'hidden',
                    }
              }
            >
              {!isCompactViewport && workspaceLayout.swapped && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  title="Drag to resize Layers & Media panel"
                  onMouseDown={(e) => startPanelResize(e, 'left', true)}
                  style={{
                    width: 5,
                    cursor: 'col-resize',
                    background: 'transparent',
                    borderLeft: '1px solid var(--border)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(154, 242, 193, 0.35)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                />
              )}

              <div
                className="editor-panel-left"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  width: isCompactViewport ? '100%' : workspaceLayout.leftWidth,
                  maxWidth: isCompactViewport ? '100%' : undefined,
                  flex: isCompactViewport ? 1 : undefined,
                  background: 'var(--bg-panel)',
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: 48,
                    padding: '0 10px',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <div className="pill-tabs" style={{ width: '100%', flex: 1 }}>
                    <button
                      className={`pill-tab${leftPanelTab === 'layers' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 4px' }}
                      onClick={() => setLeftPanelTab('layers')}
                    >
                      Layers
                    </button>
                    <button
                      className={`pill-tab${leftPanelTab === 'slides' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 4px' }}
                      onClick={() => setLeftPanelTab('slides')}
                    >
                      Slides
                    </button>
                    <button
                      className={`pill-tab${leftPanelTab === 'media' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 4px' }}
                      onClick={() => setLeftPanelTab('media')}
                    >
                      Media
                    </button>
                  </div>
                  {isCompactViewport && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setCompactDrawer('none')}
                      aria-label="Close drawer"
                      style={{ width: 28, height: 28, flexShrink: 0 }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {leftPanelTab === 'slides' ? (
                  <SlideTemplatesDrawer
                    onOpenAdminTemplates={onOpenAdminTemplates}
                    onOpenAiSlideGenerator={() => setShowAiSlideGen(true)}
                    onApplyFullDeck={(deck: SlideDeckTemplate) => {
                      const cloned = cloneSlideDeckPages(deck);
                      setHistoryPast((prev) => [
                        ...prev.slice(-24),
                        JSON.parse(JSON.stringify(project.pages)),
                      ]);
                      setHistoryFuture([]);
                      onUpdateProject({
                        ...project,
                        mode: 'design',
                        width: deck.width,
                        height: deck.height,
                        formatLabel: `${deck.width} × ${deck.height} px · Slides`,
                        pages: cloned,
                        updatedAt: new Date().toISOString(),
                      });
                      setActivePageId(cloned[0].id);
                      setSelectedLayerId(null);
                      setSelectedLayerIds([]);
                      showToastMsg(`Loaded "${deck.name}" (${cloned.length} slides) — Press Ctrl+Z to undo.`);
                    }}
                    onInsertSingleSlide={(tplPage, insertMode) => {
                      const ts = Date.now();
                      const clonedPage: DesignPage = {
                        ...structuredClone(tplPage),
                        id: `slide-${ts}`,
                        layers: tplPage.layers.map((l, idx) => ({
                          ...structuredClone(l),
                          id: `sl-${ts}-${idx}`,
                        })),
                      };
                      if (insertMode === 'replace') {
                        const nextPages = project.pages.map((p) =>
                          p.id === activePage.id
                            ? { ...clonedPage, id: p.id, name: p.name }
                            : p
                        );
                        commitPages(nextPages, true);
                        setSelectedLayerId(null);
                        showToastMsg(`Applied "${tplPage.name}" layout to current slide.`);
                      } else {
                        const curIdx = project.pages.findIndex((p) => p.id === activePage.id);
                        const nextPages = [...project.pages];
                        nextPages.splice(curIdx + 1, 0, clonedPage);
                        commitPages(nextPages, true);
                        setActivePageId(clonedPage.id);
                        setSelectedLayerId(null);
                        showToastMsg(`Added "${tplPage.name}" as Slide ${curIdx + 2}!`);
                      }
                    }}
                    onInsertQuickBlock={(blockId: SlideQuickBlockId) => {
                      const slideNum = Math.max(
                        1,
                        project.pages.findIndex((p) => p.id === activePage.id) + 1
                      );
                      const newLayers = buildSlideQuickBlockLayers(
                        blockId,
                        project.width,
                        project.height,
                        slideNum
                      );
                      const nextPages = project.pages.map((p) =>
                        p.id === activePage.id ? { ...p, layers: [...p.layers, ...newLayers] } : p
                      );
                      commitPages(nextPages, true);
                      if (newLayers[0]) {
                        setSelectedLayerId(newLayers[0].id);
                        setSelectedLayerIds(newLayers.map((l) => l.id));
                      }
                      showToastMsg('Inserted editable slide block — drag or double-click text to edit!');
                    }}
                  />
                ) : leftPanelTab === 'layers' ? (
                  <LayersPanel
                    pages={project.pages}
                    activePageId={activePage.id}
                    selectedLayerId={selectedLayerId}
                    selectedLayerIds={selectedLayerIds}
                    onSelectPage={(id) => {
                      setActivePageId(id);
                      setSelectedLayerId(null);
                      setSelectedLayerIds([]);
                    }}
                    onAddPage={() => {
                      const newPage: DesignPage = {
                        id: `page-${Date.now()}`,
                        name: `Page ${project.pages.length + 1}`,
                        background: '#ffffff',
                        layers: [],
                      };
                      commitPages([...project.pages, newPage], true);
                      setActivePageId(newPage.id);
                    }}
                    onDeletePage={(pageId) => {
                      if (project.pages.length <= 1) return;
                      const pg = project.pages.find((p) => p.id === pageId);
                      setEditorDialog({
                        kind: 'confirm',
                        title: `Delete "${pg?.name || 'Page'}"?`,
                        message: 'You can press Ctrl+Z to undo this page removal.',
                        confirmLabel: 'Delete Page',
                        danger: true,
                        onConfirm: () => {
                          const remaining = project.pages.filter((p) => p.id !== pageId);
                          commitPages(remaining, true);
                          setActivePageId(remaining[0].id);
                          showToastMsg('Deleted page — Press Ctrl+Z to undo.');
                        },
                      });
                    }}
                    onReorderPages={(srcId, targetId) => {
                      const reordered = reorderById(project.pages, srcId, targetId, (p) => p.id);
                      commitPages(reordered, true);
                      showToastMsg('Reordered pages.');
                    }}
                    onSelectLayer={(id, shiftKey) => {
                      if (shiftKey) {
                        setSelectedLayerIds((prev) =>
                          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                        );
                        setSelectedLayerId(id);
                      } else {
                        setSelectedLayerId(id);
                        setSelectedLayerIds([id]);
                      }
                    }}
                    onToggleVisible={(id) => {
                      const target = activePage.layers.find((l) => l.id === id);
                      if (target) handleUpdateLayer(id, { visible: !target.visible }, true);
                    }}
                    onToggleLock={(id) => {
                      const target = activePage.layers.find((l) => l.id === id);
                      if (target) handleUpdateLayer(id, { locked: !target.locked }, true);
                    }}
                    onDuplicateLayer={handleDuplicateLayer}
                    onDeleteLayer={handleDeleteLayer}
                    onMoveLayer={handleMoveLayer}
                    onReorderLayerDrag={(srcId, targetId) => {
                      const reversed = [...activePage.layers].reverse();
                      const nextReversed = reorderById(reversed, srcId, targetId, (l) => l.id);
                      const nextLayers = nextReversed.reverse();
                      const nextPages = project.pages.map((p) =>
                        p.id === activePage.id ? { ...p, layers: nextLayers } : p
                      );
                      commitPages(nextPages, true);
                      showToastMsg('Reordered layer stack.');
                    }}
                  />
                ) : (
                  <MediaLibraryPanel
                    assets={project.mediaAssets || []}
                    components={allComponents}
                    onInsertComponent={(comp) => {
                      const newLayer: CanvasLayer = {
                        ...structuredClone(comp.layer),
                        id: `l-comp-${Date.now()}`,
                        x: Math.max(24, Math.round((project.width - comp.layer.width) / 2)),
                        y: Math.max(24, Math.round((project.height - comp.layer.height) / 2)),
                      };
                      addLayerToPage(newLayer);
                      showToastMsg(`Inserted reusable component "${comp.name}".`);
                    }}
                    onDeleteComponent={(compId) => {
                      saveCustomComponents(customComponents.filter((c) => c.id !== compId));
                      showToastMsg('Removed custom component.');
                    }}
                    onUploadAsset={(asset) => {
                      onUpdateProject({
                        ...project,
                        mediaAssets: [asset, ...(project.mediaAssets || [])],
                        updatedAt: new Date().toISOString(),
                      });
                      showToastMsg(`Uploaded "${asset.name}".`);
                    }}
                    onUploadAssets={(uploaded) => {
                      onUpdateProject({
                        ...project,
                        mediaAssets: [...uploaded, ...(project.mediaAssets || [])],
                        updatedAt: new Date().toISOString(),
                      });
                      showToastMsg(
                        uploaded.length === 1
                          ? `Uploaded "${uploaded[0].name}".`
                          : `Uploaded ${uploaded.length} media files to Library!`
                      );
                    }}
                    onDeleteAsset={(assetId) => {
                      setEditorDialog({
                        kind: 'confirm',
                        title: 'Remove Media Asset?',
                        message: 'Remove this uploaded file from your project Media Library?',
                        confirmLabel: 'Remove',
                        danger: true,
                        onConfirm: () => {
                          onUpdateProject({
                            ...project,
                            mediaAssets: (project.mediaAssets || []).filter((a) => a.id !== assetId),
                          });
                          showToastMsg('Removed asset from Media Library.');
                        },
                      });
                    }}
                    onAddStudioAsset={(item) => {
                      const isIcon = item.category === 'icon';
                      const isBadge = item.category === 'badge' || item.category === 'logo';
                      const w = isIcon ? 140 : isBadge ? 240 : 320;
                      const h = isIcon ? 140 : isBadge ? 90 : 240;
                      const cascade = ((activePage.layers.length % 5) - 2) * 22;
                      addLayerToPage({
                        id: `l-studio-${Date.now()}`,
                        name: item.name,
                        type: 'image',
                        x: Math.max(24, Math.min(project.width - w - 24, Math.round((project.width - w) / 2 + cascade))),
                        y: Math.max(24, Math.min(project.height - h - 24, Math.round((project.height - h) / 2 + cascade))),
                        width: w,
                        height: h,
                        rotation: 0,
                        opacity: 1,
                        visible: true,
                        locked: false,
                        src: item.dataUrl,
                        fit: 'contain',
                        cornerRadius: 0,
                        filters: { ...DEFAULT_FILTERS },
                      });
                      showToastMsg(`Added "${item.name}" from Studio Library.`);
                    }}
                    onAddToProject={(asset) => {
                      if (asset.kind === 'image') {
                        addLayerToPage({
                          id: `l-img-${Date.now()}`,
                          name: asset.name,
                          type: 'image',
                          x: 80,
                          y: 80,
                          width: 340,
                          height: 260,
                          rotation: 0,
                          opacity: 1,
                          visible: true,
                          locked: false,
                          src: asset.url,
                          fit: 'contain',
                          cornerRadius: 10,
                          filters: { ...DEFAULT_FILTERS },
                        });
                        showToastMsg(`Added "${asset.name}" to canvas.`);
                      } else {
                        const track = asset.kind === 'video' ? 'video' : 'audio';
                        const end = project.videoClips
                          .filter((c) => c.track === track)
                          .reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);
                        onUpdateProject({
                          ...project,
                          mode: 'video',
                          videoClips: [
                            ...project.videoClips,
                            {
                              id: `clip-media-${Date.now()}`,
                              name: asset.name,
                              track,
                              startSec: Number(end.toFixed(1)),
                              durationSec: 5,
                              color: track === 'video' ? '#6366f1' : '#10b981',
                              label: asset.name,
                              mediaUrl: asset.url,
                              volume: 100,
                            },
                          ],
                          updatedAt: new Date().toISOString(),
                        });
                        showToastMsg(`Added "${asset.name}" to ${track} timeline.`);
                      }
                    }}
                  />
                )}
              </div>

              {!workspaceLayout.swapped && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  title="Drag to resize Layers & Media panel"
                  onMouseDown={(e) => startPanelResize(e, 'left', false)}
                  style={{
                    width: 5,
                    cursor: 'col-resize',
                    background: 'transparent',
                    borderRight: '1px solid var(--border)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(154, 242, 193, 0.35)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                />
              )}
            </div>
          )}

          {/* Center Canvas + Active Tool Floating Sub-Bar + Multi-Select Floating Bar */}
          <div style={{ flex: 1, minWidth: 0, order: 2, display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
            {/* Contextual Active Tool Floating Control Bar (Pen, Shape, Image, Pan, Zoom, Note) */}
            {!previewMode && activeTool !== 'select' && (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 35,
                  background: 'rgba(15, 20, 31, 0.96)',
                  backdropFilter: 'blur(14px)',
                  border: '1px solid rgba(154, 242, 193, 0.42)',
                  borderRadius: 999,
                  padding: '6px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 14px 36px rgba(0,0,0,0.6)',
                  maxWidth: '94%',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                }}
              >
                {activeTool === 'pen' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>Pen Draw</span>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      {['#9AF2C1', '#BCA6FF', '#F4C56B', '#F87171', '#FFFFFF', '#0F172A'].map((c) => (
                        <button
                          key={c}
                          onClick={() => setPenColor(c)}
                          title={c}
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            background: c,
                            border: penColor === c ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.25)',
                          }}
                        />
                      ))}
                      <input
                        type="color"
                        value={penColor}
                        onChange={(e) => setPenColor(e.target.value)}
                        title="Custom pen color"
                        style={{ width: 22, height: 22, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
                      {penStrokeWidth}px
                      <input
                        type="range"
                        min={2}
                        max={24}
                        value={penStrokeWidth}
                        onChange={(e) => setPenStrokeWidth(Number(e.target.value))}
                        style={{ width: 70 }}
                      />
                    </label>
                    <button className="btn btn-primary btn-sm" style={{ borderRadius: 999 }} onClick={() => setActiveTool('select')}>
                      Done (V)
                    </button>
                  </>
                )}

                {activeTool === 'shape' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>Add Shape</span>
                    {(
                      [
                        ['rect', 'Rectangle'],
                        ['circle', 'Circle'],
                        ['pill', 'Pill'],
                        ['triangle', 'Triangle'],
                        ['star', 'Star'],
                        ['line', 'Arrow'],
                      ] as const
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        className="btn btn-secondary btn-sm"
                        style={{ borderRadius: 999, padding: '4px 10px', fontSize: 11 }}
                        onClick={() =>
                          createElementAt('shape', project.width / 2 - 95, project.height / 2 - 65, kind)
                        }
                      >
                        + {label}
                      </button>
                    ))}
                    <button className="btn btn-ghost btn-sm" onClick={() => setActiveTool('select')}>
                      Close
                    </button>
                  </>
                )}

                {activeTool === 'image' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>Add Media</span>
                    <label className="btn btn-primary btn-sm" style={{ borderRadius: 999, cursor: 'pointer' }}>
                      Upload Photos / Video / Audio
                      <input
                        type="file"
                        accept="image/*,video/*,audio/*,.png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.mp3,.wav,.m4a"
                        multiple
                        hidden
                        onChange={(e) => {
                          const picked = Array.from(e.target.files || []);
                          if (picked.length > 0) {
                            void handleDropExternalMediaFiles(picked, project.width / 2, project.height / 2);
                            setActiveTool('select');
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 999 }}
                      onClick={() => {
                        updateLayout({ showLeftPanel: true });
                        setLeftPanelTab('media');
                      }}
                    >
                      Icons &amp; Library
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 999 }}
                      onClick={() => createElementAt('image', project.width / 2 - 140, project.height / 2 - 110)}
                    >
                      + Sample
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setActiveTool('select')}>
                      Close
                    </button>
                  </>
                )}

                {activeTool === 'hand' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>Pan Tool</span>
                    <span className="subtext-meta">Drag anywhere to move canvas</span>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 999 }}
                      onClick={() => setPanOffset({ x: 0, y: 0 })}
                    >
                      Center Canvas
                    </button>
                    <button className="btn btn-primary btn-sm" style={{ borderRadius: 999 }} onClick={() => setActiveTool('select')}>
                      Select (V)
                    </button>
                  </>
                )}

                {activeTool === 'zoom' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>Zoom Tool</span>
                    <button
                      className={zoomDirection === 'in' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      style={{ borderRadius: 999 }}
                      onClick={() => setZoomDirection('in')}
                    >
                      <ZoomIn size={12} /> Click = Zoom In
                    </button>
                    <button
                      className={zoomDirection === 'out' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      style={{ borderRadius: 999 }}
                      onClick={() => setZoomDirection('out')}
                    >
                      <ZoomOut size={12} /> Click = Zoom Out
                    </button>
                    <button className="btn btn-secondary btn-sm" style={{ borderRadius: 999 }} onClick={handleFitToScreen}>
                      Fit
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setActiveTool('select')}>
                      Done (V)
                    </button>
                  </>
                )}

                {activeTool === 'comment' && (
                  <>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--warning)' }}>Note Tool</span>
                    <span className="subtext-meta">Click anywhere on canvas to pin a note</span>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 999 }}
                      onClick={() => setShowCommentsModal(true)}
                    >
                      View All ({project.comments.length})
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setActiveTool('select')}>
                      Cancel
                    </button>
                  </>
                )}
              </div>
            )}

            {selectedLayerIds.length > 1 && !previewMode && activeTool === 'select' && (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 30,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--accent)',
                  borderRadius: 999,
                  padding: '5px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 10px 28px rgba(0,0,0,0.55)',
                }}
              >
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>
                  {selectedLayerIds.length} selected
                </span>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px' }}
                  onClick={() => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? {
                            ...p,
                            layers: p.layers.map((l) =>
                              selectedLayerIds.includes(l.id) ? { ...l, x: 24 } : l
                            ),
                          }
                        : p
                    );
                    commitPages(nextPages, true);
                  }}
                >
                  Align Left
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px' }}
                  onClick={() => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? {
                            ...p,
                            layers: p.layers.map((l) =>
                              selectedLayerIds.includes(l.id)
                                ? { ...l, x: Math.round((project.width - l.width) / 2) }
                                : l
                            ),
                          }
                        : p
                    );
                    commitPages(nextPages, true);
                  }}
                >
                  Align Center
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px' }}
                  onClick={() => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? { ...p, layers: distributeLayers(p.layers, selectedLayerIds, 'horizontal') }
                        : p
                    );
                    commitPages(nextPages, true);
                    showToastMsg('Distributed selected layers horizontally.');
                  }}
                >
                  Distribute H
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px' }}
                  onClick={() => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? { ...p, layers: distributeLayers(p.layers, selectedLayerIds, 'vertical') }
                        : p
                    );
                    commitPages(nextPages, true);
                    showToastMsg('Distributed selected layers vertically.');
                  }}
                >
                  Distribute V
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px', color: 'var(--accent)' }}
                  onClick={() => {
                    const res = groupSelectedLayers(activePage.layers, selectedLayerIds);
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id ? { ...p, layers: res.layers } : p
                    );
                    commitPages(nextPages, true);
                    showToastMsg(`Grouped ${selectedLayerIds.length} layers (Ctrl+G).`);
                  }}
                >
                  Group
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 7px' }}
                  onClick={() => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? { ...p, layers: ungroupSelectedLayers(p.layers, selectedLayerIds) }
                        : p
                    );
                    commitPages(nextPages, true);
                    showToastMsg('Ungrouped layers (Ctrl+Shift+G).');
                  }}
                >
                  Ungroup
                </button>
                <button
                  className="btn btn-danger"
                  style={{ fontSize: 11, padding: '3px 8px' }}
                  onClick={() => {
                    const count = selectedLayerIds.length;
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id
                        ? {
                            ...p,
                            layers: p.layers.filter((l) => !selectedLayerIds.includes(l.id)),
                          }
                        : p
                    );
                    commitPages(nextPages, true);
                    setSelectedLayerIds([]);
                    setSelectedLayerId(null);
                    showToastMsg(`Deleted ${count} layers — Press Ctrl+Z to undo.`);
                  }}
                >
                  Delete all
                </button>
              </div>
            )}

            {/* Friendly Beginner Guide Pill when Text / Image / Shape / Comment Tool is Active */}
            {!previewMode &&
              (activeTool === 'text' ||
                activeTool === 'image' ||
                activeTool === 'shape' ||
                activeTool === 'comment') && (
                <div
                  className="floating-action-pill"
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 42,
                    padding: '6px 12px',
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#E2E8F0' }}>
                    Click anywhere on the slide to place{' '}
                    <strong style={{ color: '#9AF2C1', textTransform: 'capitalize' }}>
                      {activeTool}
                    </strong>
                  </span>
                  {activeTool !== 'comment' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ padding: '3px 9px', fontSize: 11, borderRadius: 999 }}
                      onClick={() => {
                        createElementAt(
                          activeTool,
                          Math.round(project.width / 2 - 120),
                          Math.round(project.height / 2 - 50)
                        );
                        setActiveTool('select');
                      }}
                    >
                      + Add to Center
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '3px 7px', fontSize: 11 }}
                    onClick={() => setActiveTool('select')}
                  >
                    Done
                  </button>
                </div>
              )}

            <StudioCanvas
              width={project.width}
              height={project.height}
              pageName={activePage.name}
              background={activePage.background}
              layers={activePage.layers}
              comments={project.comments}
              selectedLayerId={selectedLayerId}
              selectedLayerIds={selectedLayerIds}
              zoom={zoom}
              zoomDirection={zoomDirection}
              panOffset={panOffset}
              penColor={penColor}
              penStrokeWidth={penStrokeWidth}
              showGrid={showGrid}
              showRulers={showRulers}
              previewMode={previewMode}
              activeTool={activeTool}
              onZoomChange={(nextZ) => setZoom(clampZoom(nextZ))}
              onPanOffsetChange={setPanOffset}
              onPenStrokeComplete={(stroke) => {
                const newLayer: CanvasLayer = {
                  id: `l-pen-${Date.now()}`,
                  name: 'Pen Drawing',
                  type: 'shape',
                  shapeKind: 'path',
                  x: stroke.x,
                  y: stroke.y,
                  width: stroke.width,
                  height: stroke.height,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  fill: 'transparent',
                  stroke: stroke.stroke,
                  strokeWidth: stroke.strokeWidth,
                  pathData: stroke.pathData,
                };
                const nextPages = project.pages.map((p) =>
                  p.id === activePage.id ? { ...p, layers: [...p.layers, newLayer] } : p
                );
                commitPages(nextPages, true);
                setSelectedLayerId(newLayer.id);
                setSelectedLayerIds([newLayer.id]);
                showToastMsg('Pen stroke added — keep drawing or press V to Select.');
              }}
              onViewportSizeChange={(w, h) =>
                setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
              }
              onSelectLayer={(id, shiftKey) => {
                if (!id) {
                  setSelectedLayerId(null);
                  setSelectedLayerIds([]);
                  return;
                }
                const groupIds = getGroupMemberIds(activePage.layers, id);
                if (shiftKey) {
                  setSelectedLayerIds((prev) => {
                    const base = prev.length > 0 ? prev : selectedLayerId ? [selectedLayerId] : [];
                    return base.includes(id)
                      ? base.filter((x) => !groupIds.includes(x))
                      : [...new Set([...base, ...groupIds])];
                  });
                  setSelectedLayerId(id);
                } else {
                  setSelectedLayerId(id);
                  setSelectedLayerIds(groupIds);
                }
              }}
              onSelectMultipleLayers={(ids) => {
                setSelectedLayerIds(ids);
                setSelectedLayerId(ids[ids.length - 1] || null);
                showToastMsg(`Selected ${ids.length} element(s) — drag any one to move the layout together.`);
              }}
              onUpdateLayer={handleUpdateLayer}
              onMoveMultipleLayers={(ids, dx, dy) => {
                const nextPages = project.pages.map((p) =>
                  p.id === activePage.id
                    ? { ...p, layers: moveLayersByDelta(p.layers, ids, dx, dy) }
                    : p
                );
                commitPages(nextPages, true);
              }}
              onCanvasToolClick={handleCanvasToolClick}
              onClickCommentPin={() => setShowCommentsModal(true)}
              onDropExternalImageFile={handleDropExternalImageFile}
              onDropExternalFiles={handleDropExternalMediaFiles}
              onLayerContextAction={(layerId, action) => {
                const t = activePage.layers.find((l) => l.id === layerId);
                if (action === 'duplicate') handleDuplicateLayer(layerId);
                else if (action === 'forward') handleMoveLayer(layerId, 'up');
                else if (action === 'backward') handleMoveLayer(layerId, 'down');
                else if (action === 'delete') handleDeleteLayer(layerId);
                else if (action === 'lock' && t) {
                  handleUpdateLayer(layerId, { locked: !t.locked }, true);
                } else if (action === 'hide' && t) {
                  handleUpdateLayer(layerId, { visible: !t.visible }, true);
                } else if (action === 'flip-x' && t) {
                  handleUpdateLayer(layerId, { flipX: !t.flipX }, true);
                } else if (action === 'flip-y' && t) {
                  handleUpdateLayer(layerId, { flipY: !t.flipY }, true);
                } else if (action === 'rotate-90' && t) {
                  handleUpdateLayer(layerId, { rotation: ((t.rotation || 0) + 90) % 360 }, true);
                } else if (action === 'copy-style' && t) {
                  setStyleClipboard(extractLayerStyle(t));
                  showToastMsg(`Copied style from "${t.name}".`);
                } else if (action === 'paste-style' && t) {
                  if (!styleClipboard) {
                    showToastMsg('Copy a layer style first (Ctrl+Alt+C).');
                  } else {
                    handleUpdateLayer(layerId, applyStyleToLayer(t, styleClipboard), true);
                    showToastMsg(`Pasted style onto "${t.name}".`);
                  }
                } else if (action === 'save-component' && t) {
                  const { id: _id, x: _x, y: _y, ...rest } = structuredClone(t);
                  const saved: ReusableComponentItem = {
                    id: `comp-custom-${Date.now()}`,
                    name: t.name,
                    category: 'Custom',
                    layer: rest,
                  };
                  saveCustomComponents([saved, ...customComponents]);
                  showToastMsg(`Saved "${t.name}" to Icons & Media → UI Kits!`);
                } else if (action === 'fit-canvas') {
                  handleFitLayerToCanvas(layerId);
                } else if (action === 'zoom-selection') {
                  handleZoomToSelection(layerId);
                } else if (action === 'remove-bg') {
                  void handleQuickRemoveBackgroundAI(layerId);
                } else if (action === 'draw-remove-bg') {
                  setObjectEditorTarget('background');
                  setObjectEditorCutoutEngine('manual-draw');
                  setObjectEditorLayerId(layerId);
                } else if (action === 'crop-image') {
                  setCropLayerId(layerId);
                }
              }}
              onLockedNotice={(name) =>
                showToastMsg(`"${name}" is locked. Click the lock icon in Layers to unlock and move it.`)
              }
              onQuickAdd={(kind) =>
                createElementAt(kind, project.width / 2 - 120, project.height / 2 - 60)
              }
              onAltDuplicateDrop={(sourceId, nextX, nextY) => {
                const src = activePage.layers.find((l) => l.id === sourceId);
                if (!src) return;
                const clone: CanvasLayer = {
                  ...structuredClone(src),
                  id: `l-alt-${Date.now()}`,
                  name: `${src.name} Copy`,
                  x: nextX,
                  y: nextY,
                  locked: false,
                };
                addLayerToPage(clone);
                showToastMsg(`Alt+Dragged copy of "${src.name}".`);
              }}
            />
          </div>

          {/* Properties Panel — Docked on Desktop · Slide-Over Drawer on Tablet/Mobile */}
          {!previewMode &&
            (isCompactViewport
              ? compactDrawer === 'right'
              : workspaceLayout.showRightPanel && !workspaceLayout.floatingInspector) && (
            <div
              className={isCompactViewport ? 'studio-drawer-panel from-right' : undefined}
              style={
                isCompactViewport
                  ? { width: clampResponsiveDrawerWidth(viewportWidth, 340) }
                  : {
                      display: 'flex',
                      order: workspaceLayout.swapped ? 1 : 3,
                      flexShrink: 0,
                      overflow: 'hidden',
                    }
              }
            >
              {isCompactViewport && (
                <div className="studio-drawer-header">
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC' }}>
                    Properties &amp; Inspector
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setCompactDrawer('none')}
                    aria-label="Close inspector drawer"
                    style={{ width: 28, height: 28 }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              {!isCompactViewport && !workspaceLayout.swapped && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  title="Drag to resize Properties panel"
                  onMouseDown={(e) => startPanelResize(e, 'right', true)}
                  style={{
                    width: 5,
                    cursor: 'col-resize',
                    background: 'transparent',
                    borderLeft: '1px solid var(--border)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(154, 242, 193, 0.35)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                />
              )}

              <div
                className="editor-panel-right"
                style={{
                  width: isCompactViewport ? '100%' : workspaceLayout.rightWidth,
                  maxWidth: isCompactViewport ? '100%' : undefined,
                  minWidth: isCompactViewport ? 0 : undefined,
                  flex: isCompactViewport ? 1 : undefined,
                  height: isCompactViewport ? undefined : '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }}
              >
                <PropertiesPanel
                  layer={selectedLayer}
                  pageBackground={activePage.background}
                  canvasWidth={project.width}
                  canvasHeight={project.height}
                  brandColors={project.brandKit.colors}
                  onUpdatePageBackground={(color) => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id ? { ...p, background: color } : p
                    );
                    commitPages(nextPages, true);
                  }}
                  onUpdateLayer={handleUpdateLayer}
                  onAlignLayer={handleAlignLayer}
                  onOpenObjectImageEditor={(layerId, target = 'person', cutoutEngine = 'studio') => {
                    setObjectEditorTarget(target);
                    setObjectEditorCutoutEngine(cutoutEngine);
                    setObjectEditorLayerId(layerId);
                  }}
                  onQuickRemoveBackground={handleQuickRemoveBackground}
                  onQuickRemoveBackgroundAI={handleQuickRemoveBackgroundAI}
                  onRestoreOriginalImage={handleRestoreOriginalImage}
                  onOpenCropImage={(id) => setCropLayerId(id)}
                  onOpenResizeFrame={() => setShowResizeModal(true)}
                  onOpenMagicResize={() => setShowMagicResize(true)}
                  onAnimatePagesToVideo={() => void handleAnimateAllPagesToVideo()}
                  onApplyHarmonicTheme={handleApplyHarmonicTheme}
                  onApplyProTheme={handleApplyProDesignTheme}
                  onInsertSmartBlock={handleInsertSmartBlock}
                  pageCount={project.pages.length}
                  onFitToCanvas={handleFitLayerToCanvas}
                  onZoomToSelection={handleZoomToSelection}
                  onQuickAddElement={(kind) =>
                    createElementAt(kind, project.width / 2 - 120, project.height / 2 - 60)
                  }
                  onQuickResizeFrame={(w, h) =>
                    handleResizeFrame({
                      width: w,
                      height: h,
                      unit: project.unit,
                      mode: 'canvas-only',
                      formatLabel: `${w} × ${h} ${project.unit}`,
                    })
                  }
                />
              </div>

              {workspaceLayout.swapped && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  title="Drag to resize Properties panel"
                  onMouseDown={(e) => startPanelResize(e, 'right', false)}
                  style={{
                    width: 5,
                    cursor: 'col-resize',
                    background: 'transparent',
                    borderRight: '1px solid var(--border)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(154, 242, 193, 0.35)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                />
              )}
            </div>
          )}

          {/* Undocked Draggable Floating Properties Panel (Desktop Adobe Style!) */}
          {!previewMode && !isCompactViewport && workspaceLayout.showRightPanel && workspaceLayout.floatingInspector && (
            <div
              style={{
                position: 'fixed',
                left: workspaceLayout.floatingPos.x,
                top: workspaceLayout.floatingPos.y,
                width: workspaceLayout.rightWidth,
                maxHeight: 'calc(100vh - 120px)',
                borderRadius: 12,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-panel)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.72)',
                zIndex: 65,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <div
                onMouseDown={startFloatingDrag}
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--bg-surface)',
                  cursor: 'grab',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  userSelect: 'none',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>
                  <GripHorizontal size={14} /> Properties (Drag to move)
                </span>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 6px', fontSize: 11 }}
                  onClick={() => updateLayout({ floatingInspector: false })}
                >
                  Dock
                </button>
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <PropertiesPanel
                  layer={selectedLayer}
                  pageBackground={activePage.background}
                  canvasWidth={project.width}
                  canvasHeight={project.height}
                  brandColors={project.brandKit.colors}
                  onUpdatePageBackground={(color) => {
                    const nextPages = project.pages.map((p) =>
                      p.id === activePage.id ? { ...p, background: color } : p
                    );
                    commitPages(nextPages, true);
                  }}
                  onUpdateLayer={handleUpdateLayer}
                  onAlignLayer={handleAlignLayer}
                  onOpenObjectImageEditor={(layerId, target = 'person', cutoutEngine = 'studio') => {
                    setObjectEditorTarget(target);
                    setObjectEditorCutoutEngine(cutoutEngine);
                    setObjectEditorLayerId(layerId);
                  }}
                  onQuickRemoveBackground={handleQuickRemoveBackground}
                  onQuickRemoveBackgroundAI={handleQuickRemoveBackgroundAI}
                  onRestoreOriginalImage={handleRestoreOriginalImage}
                  onOpenCropImage={(id) => setCropLayerId(id)}
                  onOpenResizeFrame={() => setShowResizeModal(true)}
                  onOpenMagicResize={() => setShowMagicResize(true)}
                  onAnimatePagesToVideo={() => void handleAnimateAllPagesToVideo()}
                  onApplyHarmonicTheme={handleApplyHarmonicTheme}
                  onApplyProTheme={handleApplyProDesignTheme}
                  onInsertSmartBlock={handleInsertSmartBlock}
                  pageCount={project.pages.length}
                  onFitToCanvas={handleFitLayerToCanvas}
                  onZoomToSelection={handleZoomToSelection}
                  onQuickAddElement={(kind) =>
                    createElementAt(kind, project.width / 2 - 120, project.height / 2 - 60)
                  }
                  onQuickResizeFrame={(w, h) =>
                    handleResizeFrame({
                      width: w,
                      height: h,
                      unit: project.unit,
                      mode: 'canvas-only',
                      formatLabel: `${w} × ${h} ${project.unit}`,
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Canva-Style Bottom Slide Deck Filmstrip, Notes, Timer & Grid View */}
      {project.mode === 'design' && !previewMode && (
        <SlideDeckFilmstrip
          pages={project.pages}
          activePageId={activePage.id}
          canvasWidth={project.width}
          canvasHeight={project.height}
          onSelectPage={(id) => {
            setActivePageId(id);
            setSelectedLayerId(null);
            setSelectedLayerIds([]);
          }}
          onAddSlide={(layoutId: QuickSlideLayoutId, afterPageId?: string) => {
            const insertAfterIdx = afterPageId
              ? project.pages.findIndex((p) => p.id === afterPageId)
              : project.pages.length - 1;
            const targetIdx = insertAfterIdx >= 0 ? insertAfterIdx + 1 : project.pages.length;
            const newSlide = createSlideFromLayout(
              layoutId,
              targetIdx + 1,
              project.width,
              project.height,
              activePage.background || '#0F172A'
            );
            const nextPages = [...project.pages];
            nextPages.splice(targetIdx, 0, newSlide);
            commitPages(nextPages, true);
            setActivePageId(newSlide.id);
            setSelectedLayerId(null);
            setSelectedLayerIds([]);
            showToastMsg(`Added Slide ${targetIdx + 1}!`);
          }}
          onDuplicateSlide={(pageId) => {
            const idx = project.pages.findIndex((p) => p.id === pageId);
            if (idx === -1) return;
            const src = project.pages[idx];
            const ts = Date.now();
            const dup: DesignPage = {
              ...structuredClone(src),
              id: `slide-dup-${ts}`,
              name: `${src.name} (Copy)`,
              layers: src.layers.map((l, i) => ({ ...structuredClone(l), id: `sl-dup-${ts}-${i}` })),
            };
            const nextPages = [...project.pages];
            nextPages.splice(idx + 1, 0, dup);
            commitPages(nextPages, true);
            setActivePageId(dup.id);
            showToastMsg(`Duplicated Slide ${idx + 1}.`);
          }}
          onDeleteSlide={(pageId) => {
            if (project.pages.length <= 1) {
              const cleared: DesignPage[] = [
                {
                  ...project.pages[0],
                  name: 'Slide 1',
                  background: '#FFFFFF',
                  layers: [],
                  notes: '',
                },
              ];
              commitPages(cleared, true);
              setSelectedLayerId(null);
              setSelectedLayerIds([]);
              showToastMsg('Cleared Slide 1 to blank — Press Ctrl+Z to undo.');
              return;
            }
            const removedIdx = project.pages.findIndex((p) => p.id === pageId);
            const remaining = project.pages.filter((p) => p.id !== pageId);
            commitPages(remaining, true);
            if (activePage.id === pageId) {
              const nextIdx = Math.min(Math.max(0, removedIdx), remaining.length - 1);
              setActivePageId(remaining[nextIdx].id);
              setSelectedLayerId(null);
              setSelectedLayerIds([]);
            }
            showToastMsg(`Deleted Slide ${removedIdx + 1} — Press Ctrl+Z to undo.`);
          }}
          onReorderSlides={(srcId, targetId) => {
            const reordered = reorderById(project.pages, srcId, targetId, (p) => p.id);
            commitPages(reordered, true);
            showToastMsg('Reordered slide deck.');
          }}
          onUpdateSlideNotes={(pageId, notes) => {
            const nextPages = project.pages.map((p) =>
              p.id === pageId ? { ...p, notes } : p
            );
            commitPages(nextPages, false);
          }}
          onUpdateSlideTransition={(pageId, transition, applyAll) => {
            const nextPages = applyAll
              ? applySlideTransitionToAll(project.pages, transition)
              : project.pages.map((p) => (p.id === pageId ? { ...p, transition } : p));
            commitPages(nextPages, true);
            showToastMsg(
              applyAll
                ? `Applied "${transition}" transition to all ${project.pages.length} slides.`
                : `Set slide transition to "${transition}".`
            );
          }}
          onOpenPresentMode={() => setShowPresenterMode(true)}
          onOpenAiSlideGenerator={() => setShowAiSlideGen(true)}
        />
      )}

      {/* Bottom Status & Pro Zoom Console (Obsidian-Aurora v3 Glass Footer) */}
      {project.mode === 'design' && (
        <footer
          className="editor-footer editor-footer-glass"
          style={{
            height: 42,
            padding: '0 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 12,
            color: 'var(--text-secondary)',
            flexShrink: 0,
            position: 'relative',
            zIndex: 25,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <button
              className="btn btn-secondary btn-sm"
              style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
              onClick={() => setShowResizeModal(true)}
              title="Click to customize frame size"
            >
              <Maximize2 size={11} color="var(--accent)" />
              {project.width} × {project.height} {project.unit}
              <span className="editor-btn-label"> · Resize</span>
            </button>
            <span className="editor-page-label" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activePage.name}
            </span>
            <span className="badge editor-hint-pill" style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
              Ctrl + Scroll to Zoom · Space + Drag to Pan
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, position: 'relative', flexShrink: 0 }}>
            <button
              className={showRulers ? 'btn btn-primary editor-footer-tools' : 'btn btn-ghost editor-footer-tools'}
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => setShowRulers((r) => !r)}
              title="Toggle Pixel Rulers (Shift+R)"
            >
              <Ruler size={12} /> <span className="editor-btn-label">Rulers</span>
            </button>
            <button
              className={showGrid ? 'btn btn-primary editor-footer-tools' : 'btn btn-ghost editor-footer-tools'}
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Grid & Safe Area (Ctrl+')"
            >
              <Grid size={12} /> <span className="editor-btn-label">Grid</span>
            </button>

            <div className="editor-footer-tools" style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 2px' }} />

            <button
              className="btn btn-ghost"
              style={{ padding: 4 }}
              title="Zoom Out (Ctrl+-)"
              aria-label="Zoom Out"
              onClick={() => setZoom((z) => stepZoom(z, 'out'))}
            >
              <ZoomOut size={14} />
            </button>

            <input
              type="range"
              className="editor-zoom-slider-wrap"
              aria-label="Canvas Zoom Slider"
              min={Math.round(MIN_ZOOM * 100)}
              max={Math.round(MAX_ZOOM * 100)}
              step={5}
              value={Math.round(zoom * 100)}
              onChange={(e) => setZoom(clampZoom(Number(e.target.value) / 100))}
              style={{ width: 90 }}
            />

            <button
              className="btn btn-ghost"
              style={{ padding: 4 }}
              title="Zoom In (Ctrl++)"
              aria-label="Zoom In"
              onClick={() => setZoom((z) => stepZoom(z, 'in'))}
            >
              <ZoomIn size={14} />
            </button>

            <button
              className="btn btn-secondary btn-sm"
              style={{ minWidth: 58, padding: '2px 7px', fontFamily: 'var(--mono)', fontSize: 11 }}
              onClick={() => setShowZoomMenu((v) => !v)}
              title="Choose exact zoom preset"
            >
              {Math.round(zoom * 100)}% <ChevronDown size={11} />
            </button>

            <button
              className="btn btn-ghost"
              style={{ padding: '3px 6px', fontSize: 11 }}
              onClick={handleFitToScreen}
              title="Fit Full Canvas to Screen (Ctrl+0)"
            >
              <Maximize2 size={12} /> Fit
            </button>

            {selectedLayer && (
              <button
                className="btn btn-ghost"
                style={{ padding: '3px 6px', fontSize: 11, color: 'var(--accent)' }}
                onClick={() => handleZoomToSelection()}
                title="Zoom directly to selected layer (Shift+2)"
              >
                <ScanSearch size={12} /> <span className="editor-btn-label">Selection</span>
              </button>
            )}

            {showZoomMenu && (
              <div
                className="dropdown-menu"
                style={{
                  position: 'absolute',
                  bottom: 36,
                  right: 48,
                  width: 176,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                {ZOOM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    className={
                      Math.round(zoom * 100) === Math.round(preset * 100)
                        ? 'btn btn-primary btn-sm'
                        : 'btn btn-ghost btn-sm'
                    }
                    style={{ justifyContent: 'space-between', fontFamily: 'var(--mono)' }}
                    onClick={() => {
                      setZoom(preset);
                      setShowZoomMenu(false);
                    }}
                  >
                    <span>{Math.round(preset * 100)}%</span>
                    {preset === 1 && <span style={{ fontSize: 10, opacity: 0.7 }}>Ctrl+1</span>}
                  </button>
                ))}
                <div style={{ height: 1, background: 'var(--border)', margin: '3px 0' }} />
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    handleFitToScreen();
                    setShowZoomMenu(false);
                  }}
                >
                  <span>Fit to Screen</span>
                  <span style={{ fontSize: 10, opacity: 0.7 }}>Ctrl+0</span>
                </button>
                {selectedLayer && (
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'space-between', color: 'var(--accent)' }}
                    onClick={() => {
                      handleZoomToSelection();
                      setShowZoomMenu(false);
                    }}
                  >
                    <span>Zoom to Selection</span>
                    <span style={{ fontSize: 10, opacity: 0.7 }}>Shift+2</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </footer>
      )}

      {/* Animated Studio Alert Toast */}
      {toast && (
        <StudioAlertToast
          message={toast}
          position="top-right"
          durationMs={2800}
          onDismiss={() => setToast(null)}
        />
      )}

      {/* Object / Face Image Editor Modal */}
      {objectEditorLayer && (
        <ObjectImageEditorModal
          layer={objectEditorLayer}
          initialTarget={objectEditorTarget}
          initialCutoutEngine={objectEditorCutoutEngine}
          onClose={() => setObjectEditorLayerId(null)}
          onApplyEdit={handleApplyObjectEdit}
          onRestoreOriginal={handleRestoreOriginalImage}
        />
      )}

      {showMagicResize && activePage && (
        <MagicResizeModal
          currentPageName={activePage.name}
          currentWidth={project.width}
          currentHeight={project.height}
          onClose={() => setShowMagicResize(false)}
          onGenerateFormats={handleMagicResizeCampaign}
        />
      )}

      {cropLayerId &&
        (() => {
          const cropLayer = activePage?.layers.find((l) => l.id === cropLayerId);
          return cropLayer ? (
            <ImageCropModal
              layer={cropLayer}
              onClose={() => setCropLayerId(null)}
              onApplyCrop={(url, ratio) => handleApplyCropToLayer(cropLayer.id, url, ratio)}
            />
          ) : null;
        })()}

      {/* AI Auto Slide Deck Generator Modal */}
      {showAiSlideGen && (
        <AISlideGeneratorModal
          mode="editor"
          onClose={() => setShowAiSlideGen(false)}
          onApplyToEditor={(generatedPages, deckTitle, insertMode) => {
            if (generatedPages.length === 0) return;
            const cloned: DesignPage[] = JSON.parse(JSON.stringify(generatedPages));
            setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(project.pages))]);
            setHistoryFuture([]);
            if (insertMode === 'append') {
              const merged = [...project.pages, ...cloned];
              onUpdateProject({
                ...project,
                mode: 'design',
                pages: merged,
                updatedAt: new Date().toISOString(),
              });
              setActivePageId(cloned[0].id);
              setSelectedLayerId(null);
              setSelectedLayerIds([]);
              showToastMsg(`Appended ${cloned.length} AI slides ("${deckTitle}") — Press Ctrl+Z to undo.`);
            } else {
              onUpdateProject({
                ...project,
                name: deckTitle.slice(0, 48) || project.name,
                mode: 'design',
                width: 1280,
                height: 720,
                formatLabel: '1280 × 720 px · AI Slides',
                pages: cloned,
                updatedAt: new Date().toISOString(),
              });
              setActivePageId(cloned[0].id);
              setSelectedLayerId(null);
              setSelectedLayerIds([]);
              setZoom(computeFitZoom(1280, 720));
              showToastMsg(`Created ${cloned.length} AI slides ("${deckTitle}") — Press Ctrl+Z to undo.`);
            }
          }}
        />
      )}

      {/* Fullscreen Interactive Slide Presenter Modal */}
      {showPresenterMode && (
        <SlidePresenterModal
          pages={project.pages}
          initialIndex={Math.max(0, project.pages.findIndex((p) => p.id === activePage.id))}
          width={project.width}
          height={project.height}
          projectTitle={project.name}
          onClose={() => setShowPresenterMode(false)}
        />
      )}

      {/* Export / Share Modal */}
      {exportShareMode && (
        <ExportShareModal
          mode={exportShareMode}
          project={project}
          activePageId={activePage.id}
          preflightIssues={preflightIssues}
          initialTab={exportInitialTab}
          videoStageContext={videoExportCtx}
          onClose={() => {
            setExportShareMode(null);
            setExportInitialTab(undefined);
          }}
          onAutoFixIssues={handleAutoFixAllPreflight}
          onBeforeExportFlush={onFlushSync}
          onExportCompleted={(fmt, pageCount = 1) => {
            const snap = createImmutableExportSnapshot(
              project.exportHistory || [],
              project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
              project.name
            );
            onUpdateProject({
              ...project,
              status: 'completed',
              exportHistory: [snap, ...(project.exportHistory || [])],
              updatedAt: new Date().toISOString(),
            });
            setHasUnsavedChanges(false);
            clearCrashDraft();
            const pagesNote = pageCount > 1 ? ` (${pageCount} pages)` : '';
            showToastMsg(`Exported ${fmt.toUpperCase()}${pagesNote} — saved as Export v${snap.version}.`);
          }}
        />
      )}

      {/* Preflight Check Modal */}
      {showPreflight && (
        <div className="modal-backdrop" onClick={() => setShowPreflight(false)}>
          <div className="modal-card" style={{ width: 460, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
              Design Preflight Check ({preflightIssues.length})
            </div>
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 380, overflowY: 'auto' }}>
              {preflightIssues.length === 0 ? (
                <div style={{ color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={16} /> All checks passed! Ready to export.
                </div>
              ) : (
                preflightIssues.map((issue) => (
                  <div
                    key={issue.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ fontWeight: 600, color: issue.severity === 'error' ? '#fca5a5' : '#fcd34d' }}>
                      {issue.message}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {issue.fixHint}
                    </div>
                    {issue.layerId && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => {
                            setActivePageId(issue.pageId);
                            setSelectedLayerId(issue.layerId || null);
                            setShowPreflight(false);
                          }}
                        >
                          Go to item
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => {
                            const targetPage = project.pages.find((p) => p.id === issue.pageId);
                            const targetLayer = targetPage?.layers.find((l) => l.id === issue.layerId);
                            if (!targetLayer) return;
                            const patch = buildAutoFixPatch(
                              targetLayer,
                              project.width,
                              project.height,
                              issue.message
                            );
                            const nextPages = project.pages.map((p) =>
                              p.id === issue.pageId
                                ? {
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === targetLayer.id ? { ...l, ...patch } : l
                                    ),
                                  }
                                : p
                            );
                            commitPages(nextPages, true);
                            showToastMsg(`Auto-fixed "${targetLayer.name}".`);
                          }}
                        >
                          <Sparkles size={11} /> Auto-Fix
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={() => setShowPreflight(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Brand Kit Modal */}
      {showBrandKit && (
        <div className="modal-backdrop" onClick={() => setShowBrandKit(false)}>
          <div className="modal-card" style={{ width: 460, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
              Brand Kit — {project.brandKit.name}
            </div>
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Brand Name</label>
                  <input
                    className="input"
                    value={project.brandKit.name}
                    onChange={(e) =>
                      onUpdateProject({
                        ...project,
                        brandKit: { ...project.brandKit, name: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Logo Wordmark</label>
                  <input
                    className="input"
                    value={project.brandKit.logoText}
                    onChange={(e) =>
                      onUpdateProject({
                        ...project,
                        brandKit: { ...project.brandKit, logoText: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                  Brand Palette
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {project.brandKit.colors.map((c, idx) => (
                    <input
                      key={idx}
                      type="color"
                      value={c}
                      onChange={(e) => {
                        const next = [...project.brandKit.colors];
                        next[idx] = e.target.value;
                        onUpdateProject({ ...project, brandKit: { ...project.brandKit, colors: next } });
                      }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  Primary Brand Font
                </label>
                <select
                  className="input"
                  value={project.brandKit.primaryFont}
                  onChange={(e) =>
                    onUpdateProject({
                      ...project,
                      brandKit: { ...project.brandKit, primaryFont: e.target.value },
                    })
                  }
                >
                  <option value="Space Grotesk, sans-serif">Space Grotesk</option>
                  <option value="Plus Jakarta Sans, Inter, sans-serif">Plus Jakarta Sans</option>
                  <option value="Outfit, sans-serif">Outfit</option>
                  <option value="Playfair Display, Georgia, serif">Playfair Display</option>
                  <option value="Kantumruy Pro, Noto Sans Khmer, sans-serif">Kantumruy Pro (ខ្មែរ)</option>
                </select>
              </div>
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  addLayerToPage({
                    id: `l-brand-logo-${Date.now()}`,
                    name: 'Brand Logo',
                    type: 'text',
                    x: 36,
                    y: 32,
                    width: 200,
                    height: 44,
                    rotation: 0,
                    opacity: 1,
                    visible: true,
                    locked: false,
                    text: project.brandKit.logoText || 'STUDIO',
                    fontFamily: project.brandKit.primaryFont,
                    fontSize: 22,
                    fontWeight: 800,
                    letterSpacing: 3,
                    textTransform: 'uppercase',
                    color: project.brandKit.colors[0] || '#111827',
                    isTemplateField: true,
                    fieldKey: 'logo',
                  });
                  setShowBrandKit(false);
                  showToastMsg('Inserted Brand Logo onto canvas.');
                }}
              >
                + Insert Logo
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowBrandKit(false)}>
                  Close
                </button>
                <button className="btn btn-primary btn-sm" onClick={handleApplyBrandKit}>
                  <Sparkles size={13} /> Apply to Design
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CSV Bulk Product Generator Modal */}
      {showCsvModal && (
        <div className="modal-backdrop" onClick={() => setShowCsvModal(false)}>
          <div className="modal-card" style={{ width: 540, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700 }}>Import Product Data (CSV)</span>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', fontSize: 11 }}>
                Upload .CSV file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setCsvInput(String(reader.result || ''));
                    reader.readAsText(f);
                  }}
                />
              </label>
            </div>
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Upload or paste CSV rows with columns matching template fields (<code>productName</code>, <code>price</code>, <code>description</code>) to generate individual editable designs:
              </div>
              <textarea
                className="input"
                rows={6}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                style={{ fontFamily: 'var(--mono)', fontSize: 12 }}
              />
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-secondary" onClick={() => setShowCsvModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleGenerateCsvDesigns}>
                Generate designs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comments & Review Panel Modal */}
      {showCommentsModal && (
        <div className="modal-backdrop" onClick={() => setShowCommentsModal(false)}>
          <div className="modal-card" style={{ width: 480, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700 }}>
                Review Comments ({project.comments.filter((c) => !c.resolved).length} open)
              </span>
              <span className="badge">{project.comments.length} total</span>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Write a review comment or note…"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newCommentText.trim()) {
                      onUpdateProject({
                        ...project,
                        comments: [
                          {
                            id: `c-${Date.now()}`,
                            x: Math.round(project.width / 2),
                            y: Math.round(project.height / 2),
                            author: rolePerms.label,
                            text: newCommentText.trim(),
                            resolved: false,
                            createdAt: new Date().toISOString(),
                          },
                          ...project.comments,
                        ],
                        updatedAt: new Date().toISOString(),
                      });
                      setNewCommentText('');
                    }
                  }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!newCommentText.trim()}
                  onClick={() => {
                    if (!newCommentText.trim()) return;
                    onUpdateProject({
                      ...project,
                      comments: [
                        {
                          id: `c-${Date.now()}`,
                          x: Math.round(project.width / 2),
                          y: Math.round(project.height / 2),
                          author: rolePerms.label,
                          text: newCommentText.trim(),
                          resolved: false,
                          createdAt: new Date().toISOString(),
                        },
                        ...project.comments,
                      ],
                      updatedAt: new Date().toISOString(),
                    });
                    setNewCommentText('');
                  }}
                >
                  Post
                </button>
              </div>

              {project.comments.length === 0 ? (
                <div className="subtext-card" style={{ padding: '20px 8px', textAlign: 'center' }}>
                  No review comments yet. Post above or use the <strong>Note (C)</strong> tool to pin directly on the canvas.
                </div>
              ) : (
                project.comments.map((c) => (
                  <div
                    key={c.id}
                    className="panel-section"
                    style={{
                      opacity: c.resolved ? 0.65 : 1,
                      borderColor: c.resolved ? 'rgba(141,233,184,0.3)' : 'rgba(244,197,107,0.32)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: 12 }}>{c.author}</span>
                      <span className="badge" style={{ color: c.resolved ? 'var(--success)' : 'var(--warning)' }}>
                        {c.resolved ? 'Resolved' : 'Open'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>{c.text}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                      <span className="subtext-meta" style={{ fontSize: 10.5 }}>
                        Pin ({c.x}, {c.y}) · {new Date(c.createdAt).toLocaleTimeString()}
                      </span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => {
                            onUpdateProject({
                              ...project,
                              comments: project.comments.map((item) =>
                                item.id === c.id ? { ...item, resolved: !item.resolved } : item
                              ),
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                        >
                          {c.resolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => {
                            onUpdateProject({
                              ...project,
                              comments: project.comments.filter((item) => item.id !== c.id),
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowCommentsModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Checkpoints Modal */}
      {showHistoryModal && (
        <div className="modal-backdrop" onClick={() => setShowHistoryModal(false)}>
          <div className="modal-card" style={{ width: 440, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700 }}>Version History</span>
              <button
                className="btn btn-primary"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() =>
                  setEditorDialog({
                    kind: 'prompt',
                    title: 'Save Version Checkpoint',
                    message: 'Give this snapshot a clear name so you can restore it anytime.',
                    defaultValue: `Checkpoint ${project.checkpoints.length + 1}`,
                    placeholder: 'e.g. Ready for Review',
                    confirmLabel: 'Save Checkpoint',
                    onConfirm: (label) => {
                      if (!label) return;
                      onUpdateProject({
                        ...project,
                        checkpoints: [
                          {
                            id: `chk-${Date.now()}`,
                            label,
                            timestamp: new Date().toISOString(),
                            pages: JSON.parse(JSON.stringify(project.pages)),
                          },
                          ...project.checkpoints,
                        ],
                      });
                      showToastMsg(`Saved version "${label}".`);
                    },
                  })
                }
              >
                Save checkpoint
              </button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
              {project.checkpoints.map((chk) => (
                <div
                  key={chk.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{chk.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(chk.timestamp).toLocaleString()}
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary"
                    style={{ fontSize: 11, padding: '4px 8px' }}
                    onClick={() => {
                      commitPages(JSON.parse(JSON.stringify(chk.pages)), true);
                      setShowHistoryModal(false);
                      showToastMsg(`Restored "${chk.label}".`);
                    }}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowHistoryModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Frame Resize Modal */}
      {showResizeModal && (
        <ResizeFrameModal
          currentWidth={project.width}
          currentHeight={project.height}
          currentUnit={project.unit}
          onClose={() => setShowResizeModal(false)}
          onApply={handleResizeFrame}
        />
      )}

      {/* Command Palette (Ctrl/Cmd+K) */}
      {showCommandPalette && (
        <CommandPalette
          onClose={() => setShowCommandPalette(false)}
          commands={
            [
              {
                id: 'cmd-ai',
                label: 'Open Gemini AI Tools',
                category: 'AI',
                onRun: () => setShowAITools(true),
              },
              {
                id: 'cmd-text',
                label: 'Add Text Layer',
                shortcut: 'T',
                category: 'Canvas',
                onRun: () => {
                  createElementAt('text', project.width / 2 - 120, project.height / 2 - 40);
                },
              },
              {
                id: 'cmd-image',
                label: 'Add Image Layer',
                shortcut: 'I',
                category: 'Canvas',
                onRun: () => {
                  createElementAt('image', project.width / 2 - 140, project.height / 2 - 110);
                },
              },
              {
                id: 'cmd-shape',
                label: 'Add Shape Layer',
                shortcut: 'R',
                category: 'Canvas',
                onRun: () => {
                  createElementAt('shape', project.width / 2 - 90, project.height / 2 - 60);
                },
              },
              {
                id: 'cmd-design',
                label: 'Switch to Design Mode',
                shortcut: 'Alt+1',
                category: 'Mode',
                onRun: () => onUpdateProject({ ...project, mode: 'design' }),
              },
              {
                id: 'cmd-video',
                label: 'Switch to Video Mode',
                shortcut: 'Alt+2',
                category: 'Mode',
                onRun: () => onUpdateProject({ ...project, mode: 'video' }),
              },
              {
                id: 'cmd-audio',
                label: 'Switch to Audio & Captions Mode',
                shortcut: 'Alt+3',
                category: 'Mode',
                onRun: () => onUpdateProject({ ...project, mode: 'audio' }),
              },
              {
                id: 'cmd-templates',
                label: 'Switch to Template Mode',
                shortcut: 'Alt+4',
                category: 'Mode',
                onRun: () => onUpdateProject({ ...project, mode: 'template' }),
              },
              {
                id: 'cmd-undo',
                label: 'Undo',
                shortcut: 'Ctrl+Z',
                category: 'History',
                onRun: handleUndo,
              },
              {
                id: 'cmd-redo',
                label: 'Redo',
                shortcut: 'Ctrl+Shift+Z',
                category: 'History',
                onRun: handleRedo,
              },
              {
                id: 'cmd-preview',
                label: previewMode ? 'Exit Preview Mode' : 'Enter Preview Mode',
                category: 'View',
                onRun: () => setPreviewMode((v) => !v),
              },
              {
                id: 'cmd-resize',
                label: 'Resize Frame / Custom Canvas Size',
                category: 'Canvas',
                onRun: () => setShowResizeModal(true),
              },
              {
                id: 'cmd-fit',
                label: 'Fit Canvas to Screen',
                category: 'View',
                onRun: () => setZoom(0.68),
              },
              {
                id: 'cmd-preflight',
                label: 'Run Design Quality Check',
                category: 'Quality',
                onRun: () => setShowPreflight(true),
              },
              {
                id: 'cmd-export',
                label: 'Export Design',
                category: 'Export',
                onRun: () => setExportShareMode('export'),
              },
              {
                id: 'cmd-shortcuts',
                label: 'Show Keyboard Shortcuts',
                category: 'Help',
                onRun: () => setShowShortcutsModal(true),
              },
              {
                id: 'cmd-home',
                label: 'Back to Project Dashboard',
                category: 'Navigation',
                onRun: onBackToDashboard,
              },
            ] as CommandItem[]
          }
        />
      )}

      {/* Gemini AI & MCP Tools Modal */}
      {showAITools && (
        <AIToolsModal
          projectId={project.id}
          projectName={project.name}
          projectWidth={project.width}
          projectHeight={project.height}
          projectPages={project.pages}
          onClose={() => setShowAITools(false)}
          onOpenSlideGenerator={() => setShowAiSlideGen(true)}
          onInsertTextLayer={(text) => {
            const newLayer: CanvasLayer = {
              id: `l-ai-${Date.now()}`,
              name: 'AI Generated Text',
              type: 'text',
              x: 80,
              y: 80,
              width: 520,
              height: 110,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              text,
              fontFamily: 'Plus Jakarta Sans, Inter, sans-serif',
              fontSize: 26,
              fontWeight: 600,
              textAlign: 'left',
              lineHeight: 1.35,
              color:
                activePage.background === '#0f172a' || activePage.background === '#111827'
                  ? '#ffffff'
                  : '#111827',
            };
            const nextPages = project.pages.map((p) =>
              p.id === activePage.id ? { ...p, layers: [...p.layers, newLayer] } : p
            );
            setHistoryPast((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(project.pages))]);
            setHistoryFuture([]);
            onUpdateProject({
              ...project,
              mode: 'design',
              pages: nextPages,
              updatedAt: new Date().toISOString(),
            });
            setSelectedLayerId(newLayer.id);
            showToastMsg('Added AI text layer to canvas.');
          }}
        />
      )}

      {/* Process 1: Guided Tour Overlay */}
      {showTour && (
        <GuidedTourOverlay
          onClose={() => {
            setShowTour(false);
            onTourClosed?.();
          }}
        />
      )}

      {/* Process 16: Unsaved Changes Exit Guard */}
      {showExitGuard && (
        <div className="modal-backdrop" onClick={() => setShowExitGuard(false)}>
          <div className="modal-card" style={{ width: 420, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
              Unsaved changes
            </div>
            <div style={{ padding: 18, fontSize: 13, color: 'var(--text-secondary)' }}>
              You have unsaved changes. What would you like to do?
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-ghost" onClick={() => setShowExitGuard(false)}>
                Cancel
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  clearCrashDraft();
                  setHasUnsavedChanges(false);
                  setShowExitGuard(false);
                  onBackToDashboard();
                }}
              >
                Leave without saving
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  handleManualSave();
                  setShowExitGuard(false);
                  onBackToDashboard();
                }}
              >
                Save and leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transparent Click-Outside Backdrop for Dropdown Popovers */}
      {(showMoreMenu || showLayoutMenu || showZoomMenu) && (
        <div
          aria-hidden="true"
          onClick={() => {
            setShowMoreMenu(false);
            setShowLayoutMenu(false);
            setShowZoomMenu(false);
          }}
          style={{ position: 'fixed', inset: 0, zIndex: 20 }}
        />
      )}

      {/* Sleek In-App Confirm / Prompt Dialog (Zero Native Browser Popups!) */}
      {editorDialog && (
        <StudioDialogModal config={editorDialog} onClose={() => setEditorDialog(null)} />
      )}

      {/* Adobe + CapCut Complete Keyboard Shortcuts Dialog */}
      {showShortcutsModal && (
        <div className="modal-backdrop" onClick={() => setShowShortcutsModal(false)}>
          <div className="modal-card" style={{ width: 760, maxWidth: '96vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: 15 }}>All Keyboard Shortcuts (Adobe &amp; CapCut Style)</span>
              <span className="badge">Press ? anytime</span>
            </div>
            <div
              style={{
                padding: 18,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
                gap: 16,
                overflowY: 'auto',
                maxHeight: '68vh',
              }}
            >
              {[
                {
                  group: 'Design Tools & Navigation',
                  items: [
                    ['Select / Hand Pan / Zoom Tool', 'V / H / Z'],
                    ['Add Text / Image / Shape / Pen', 'T / I / R or U / P'],
                    ['AI Face & Object Edit', 'E'],
                    ['Color Filters / Pin Comment', 'A / C'],
                    ['Pan Canvas / Wheel Zoom', 'Space+Drag / Ctrl+Wheel'],
                    ['Zoom In / Out / Fit / 100% / Sel', 'Ctrl++ / - / 0 / 1 • Shift+2'],
                    ['Toggle Rulers / Grid', "Shift+R / Ctrl+'"],
                    ['Flip Horizontal / Vertical', 'Shift+H / Shift+V'],
                    ['Toggle Preview Mode', 'F'],
                    ['Next / Prev Page', 'PageDown / PageUp'],
                  ],
                },
                {
                  group: 'Layers, Editing & Alignment',
                  items: [
                    ['Undo / Redo', 'Ctrl+Z / Ctrl+Shift+Z or Y'],
                    ['Delete Layer (Instant, Undoable)', 'Delete / Backspace'],
                    ['Duplicate Layer', 'Ctrl+J or Ctrl+D'],
                    ['Duplicate While Dragging', 'Alt + Drag'],
                    ['Copy / Cut / Paste / In Place', 'Ctrl+C / X / V / Shift+V'],
                    ['Select All / Deselect / Next Layer', 'Ctrl+A / Esc / Tab'],
                    ['Forward / Backward / Front / Back', 'Ctrl+] / [ / Shift+] / ['],
                    ['Lock / Hide Layer', 'Ctrl+L / Ctrl+H'],
                    ['Set Layer Opacity (10%–100%)', 'Keys 1–9, 0'],
                    ['Nudge 1px / 10px', 'Arrows / Shift+Arrows'],
                    ['Align L/C/R & T/M/B & Reset Rot', 'Alt+A/H/D • W/V/S • R'],
                  ],
                },
                {
                  group: 'Video, Audio & Captions Mode',
                  items: [
                    ['Play / Pause', 'Space or K'],
                    ['Step Back / Forward 1s', 'J / L'],
                    ['Frame Step ±0.1s (±1s Shift)', 'Left / Right Arrows'],
                    ['Jump to Start / End', 'Home / End'],
                    ['Split Selected Clip at Playhead', 'Ctrl+B or S'],
                    ['Toggle Voiceover Mute', 'M'],
                    ['Toggle Captions On / Off', 'C'],
                    ['Remove Selected Clip', 'Delete / Backspace'],
                    ['Timeline Zoom In / Out', '+ / -'],
                    ['Export Snapshot vN / Reset', 'Ctrl+E / Ctrl+Shift+R'],
                  ],
                },
                {
                  group: 'Workspace, Modes & AI',
                  items: [
                    ['Design / Video / Audio / Templates', 'Alt+1 / 2 / 3 / 4'],
                    ['Command Palette', 'Ctrl+K'],
                    ['Gemini AI Tools', 'Ctrl+I'],
                    ['Save Draft', 'Ctrl+S'],
                    ['Export Dialog', 'Ctrl+E'],
                    ['Check Design (Preflight)', 'Ctrl+Shift+P'],
                    ['Version History', 'Ctrl+Shift+H'],
                    ['Show This Cheatsheet', '?'],
                  ],
                },
              ].map((sec) => (
                <div key={sec.group} className="panel-section">
                  <div className="panel-title">{sec.group}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px', fontSize: 12 }}>
                    {sec.items.map(([action, keys]) => (
                      <React.Fragment key={action}>
                        <span style={{ color: 'var(--text-secondary)' }}>{action}</span>
                        <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>{keys}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={() => setShowShortcutsModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
