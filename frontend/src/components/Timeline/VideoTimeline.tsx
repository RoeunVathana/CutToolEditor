import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  Camera,
  Captions,
  Clock,
  Copy,
  Crosshair,
  Diamond,
  Download,
  Film,
  Flag,
  FlipHorizontal2,
  FlipVertical2,
  History,
  Loader2,
  Magnet,
  Maximize2,
  Minimize2,
  MousePointer2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  SkipBack,
  Sliders,
  Snowflake,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ClipColorAdjust,
  ClipMotion,
  ClipTransition,
  OverlayAnimation,
  OverlayPlacement,
  TimelineMarker,
  TransitionEasing,
  VideoAspectRatio,
  VideoClip,
} from '../../types/studio';
import {
  DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
  type CaptionPosition,
  type EditorState,
  type ExportSnapshot,
} from '../../types/editor';
import { useEditorHistory } from '../../hooks/useEditorHistory';
import { createImmutableExportSnapshot } from '../../services/exportService';
import {
  apiPost,
  persistMediaFile,
  resolveSongAudioUrl,
  resolveStudioMediaUrl,
  type StudioSongItem,
} from '../../services/apiClient';
import {
  extractVaultKey,
  isVaultMediaUrl,
  loadBlobFromMediaVault,
} from '../../utils/localMediaVault';
import {
  combineStageFilterAndEffect,
  formatSongDuration,
  getEffectOverlayVisual,
  VIDEO_EFFECT_PRESETS,
  VIDEO_TRANSITION_CATALOG,
  type VideoTextTemplate,
} from '../../data/videoCreativeLibrary';
import { CapCutMediaHub, type HoverPreviewPayload } from './CapCutMediaHub';
import {
  CapCutTransitionPopover,
  type ActiveJunctionPopoverState,
} from './CapCutTransitionPopover';
import {
  batchAppendMediaItemsToTimeline,
  buildClipFromMediaBinItem,
  CAPCUT_STOCK_LIBRARY,
  detectBestAspectRatio,
  type MediaBinItem,
  type MediaPlacementMode,
} from '../../utils/capcutMediaBin';
import {
  buildClipColorAdjustCss,
  CAPCUT_SPEED_PRESETS,
  combineCssFilters,
  DEFAULT_CLIP_COLOR_ADJUST,
  toggleTimelineMarker,
  VIDEO_CANVAS_BG_PRESETS,
} from '../../utils/studioProTools';
import { buildWavMixBuffer, parseSubtitles } from '../../utils/subtitleParser';
import { isTextInputTarget } from '../../utils/keyboardHelpers';
import { createRafCoalescer } from '../../utils/smoothMotion';
import {
  clampResponsiveDrawerWidth,
  shouldUseCompactDrawers,
} from '../../utils/responsiveLayout';
import {
  buildKeyframePreset,
  clampTimelinePxPerSec,
  clearTrackClips,
  computeClipAnimationFrame,
  computeFocalZoomScrollLeft,
  computeOverlayAnimationFrame,
  computeRulerStepSec,
  computeSourcePlaybackTime,
  deleteClipFromTimeline,
  findCutTargetClip,
  findKeyframeAtTime,
  findVideoCutJunctions,
  formatRulerMark,
  interpolateClipKeyframes,
  minutesSecondsToSec,
  resolveTargetClipForDelete,
  secToMinutesSeconds,
  sliderToTimelineZoom,
  snapTimeToTargets,
  splitClipAtTime,
  TIMELINE_DEFAULT_PX_PER_SEC,
  timelineZoomToSlider,
  trimClipLeft,
  trimClipRight,
  trimLeftToPlayhead,
  trimRightToPlayhead,
  upsertClipKeyframe,
  VIDEO_DURATION_PRESETS,
  type KeyframePresetId,
} from '../../utils/videoCutEngine';
import { exportCutTimelineToWebm } from '../../utils/exportCutVideo';
import { computeKenBurnsTransform, generateScannableQrDataUrl } from '../../utils/designerToolkit';
import {
  computeEffectiveAudioVolume,
  computeFadeEnvelopeGain,
  StudioAudioPreviewEngine,
} from '../../utils/audioPreviewEngine';
import { StudioAlertToast } from '../Modals/StudioAlertToast';
import { VideoLoadingPopup } from '../Modals/VideoLoadingPopup';
import type { VideoExportStageContext } from '../Modals/ExportShareModal';
import {
  computeActiveStepIndex,
  computeMultiFileProgress,
  createVideoLoadingState,
  formatMediaFileSize,
  formatTransferProgress,
  formatVideoDurationBadge,
  mapUploadProgressToStage,
  type VideoLoadingState,
} from '../../utils/videoLoadingProcess';
import {
  computeScaleFromCornerDrag,
  resolveCaptionPositionFromYPercent,
  resolveOverlayCenterPercent,
  snapAngleDegrees,
  snapStagePosition,
  snapVideoOffset,
} from '../../utils/videoStageInteract';

interface VideoTimelineProps {
  focusMode?: 'video' | 'audio';
  clips: VideoClip[];
  projectTitle: string;
  targetDurationSec?: number;
  initialEditorState?: EditorState;
  exportHistory?: ExportSnapshot[];
  onInsertCanvasScene?: () => void;
  onCaptureFrameToDesign?: (dataUrl: string, label: string) => void;
  onOpenVideoExportModal?: (ctx: VideoExportStageContext) => void;
  onChangeTargetDuration?: (sec: number | undefined) => void;
  onChangeClips: (clips: VideoClip[]) => void;
  onChangeEditorState?: (state: EditorState) => void;
  onAddExportSnapshot?: (snapshot: ExportSnapshot) => void;
}

const TRANSITIONS: Array<{ id: ClipTransition; label: string }> = [
  { id: 'none', label: 'Cut' },
  ...VIDEO_TRANSITION_CATALOG.map((t) => ({ id: t.id, label: t.label })),
];

const OUT_TRANSITIONS: Array<{ id: ClipTransition; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade Out' },
  { id: 'black-flash', label: 'Black Beat' },
  { id: 'light-leak', label: 'Light Leak' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'zoom-blur', label: 'Hyper Zoom' },
  { id: 'slide', label: 'Slide Out' },
  { id: 'slide-up', label: 'Push Up' },
  { id: 'iris-open', label: 'Iris Close' },
  { id: 'split-open', label: 'Split Close' },
  { id: 'flip-x', label: '3D Flip H' },
  { id: 'blur', label: 'Blur Out' },
  { id: 'flash', label: 'White Flash' },
];

const TRANSITION_EASINGS: Array<{ id: TransitionEasing; label: string }> = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'snappy', label: 'Snappy' },
  { id: 'linear', label: 'Linear' },
];

const OVERLAY_ANIMATIONS: Array<{ id: OverlayAnimation; label: string }> = [
  { id: 'none', label: 'Static' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'slide-left', label: 'Slide L' },
  { id: 'credits-roll', label: 'Credits Roll' },
];

const ASPECT_RATIO_META: Record<VideoAspectRatio, { label: string; pixels: string; ratio: number }> = {
  '9:16': { label: '9:16', pixels: '1080×1920 Reels / TikTok', ratio: 9 / 16 },
  '16:9': { label: '16:9', pixels: '1920×1080 YouTube / HD', ratio: 16 / 9 },
  '1:1': { label: '1:1', pixels: '1080×1080 Square Post', ratio: 1 },
  '4:5': { label: '4:5', pixels: '1080×1350 Portrait Feed', ratio: 4 / 5 },
};

const DEFAULT_CREDITS_LINES = [
  'DIRECTED & PRODUCED BY',
  'Creative Studio CutTool',
  '',
  'VIDEO EDITING & MOTION',
  'Your Studio Name',
  '',
  'MUSIC & SOUND DESIGN',
  'CutTool Audio Studio',
  '',
  'THANK YOU FOR WATCHING',
];

const MOTIONS: Array<{ id: ClipMotion; label: string }> = [
  { id: 'none', label: 'Static' },
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
];

function formatTimecode(sec: number): string {
  const mins = String(Math.floor(sec / 60)).padStart(2, '0');
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

function probeVideoFile(
  url: string
): Promise<{ durationSec: number; thumbnailSrc?: string; width?: number; height?: number }> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.preload = 'auto';
    vid.muted = true;
    vid.playsInline = true;
    let settled = false;
    const finish = (durationSec: number, thumbnailSrc?: string, width?: number, height?: number) => {
      if (settled) return;
      settled = true;
      vid.onloadeddata = null;
      vid.onseeked = null;
      vid.onerror = null;
      resolve({
        durationSec: Number.isFinite(durationSec) && durationSec > 0.3 ? Number(durationSec.toFixed(1)) : 6,
        thumbnailSrc,
        width: width && width > 0 ? width : undefined,
        height: height && height > 0 ? height : undefined,
      });
    };
    const captureFrame = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 280;
        c.height = Math.max(150, Math.round((vid.videoHeight / Math.max(1, vid.videoWidth)) * 280));
        const ctx = c.getContext('2d');
        if (ctx && vid.videoWidth > 0) {
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          finish(vid.duration, c.toDataURL('image/jpeg', 0.78), vid.videoWidth, vid.videoHeight);
          return;
        }
      } catch {
        // Ignore thumbnail capture failure
      }
      finish(vid.duration, undefined, vid.videoWidth, vid.videoHeight);
    };
    vid.onloadeddata = () => {
      const targetSeek =
        Number.isFinite(vid.duration) && vid.duration > 1.2
          ? Math.min(1.0, Number((vid.duration * 0.12).toFixed(2)))
          : 0;
      if (targetSeek > 0.08) {
        vid.onseeked = captureFrame;
        try {
          vid.currentTime = targetSeek;
          return;
        } catch {
          // fall through
        }
      }
      captureFrame();
    };
    vid.onerror = () => finish(6);
    vid.src = url;
    setTimeout(() => captureFrame(), 3200);
  });
}

function probeImageDimensions(url: string): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve({ width: img.naturalWidth || undefined, height: img.naturalHeight || undefined });
    img.onerror = () => resolve({});
    img.src = url;
  });
}

function probeAudioFile(url: string): Promise<number> {
  return new Promise((resolve) => {
    const aud = document.createElement('audio');
    aud.preload = 'metadata';
    let settled = false;
    const finish = (d: number) => {
      if (settled) return;
      settled = true;
      resolve(Number.isFinite(d) && d > 0.3 ? Number(d.toFixed(1)) : 8);
    };
    aud.onloadedmetadata = () => finish(aud.duration);
    aud.onerror = () => finish(8);
    aud.src = url;
    setTimeout(() => finish(aud.duration || 8), 2000);
  });
}

export const VideoTimeline: React.FC<VideoTimelineProps> = ({
  focusMode = 'video',
  clips: propClips,
  projectTitle,
  targetDurationSec,
  initialEditorState,
  exportHistory = [],
  onInsertCanvasScene,
  onCaptureFrameToDesign,
  onOpenVideoExportModal,
  onChangeTargetDuration,
  onChangeClips,
  onChangeEditorState,
  onAddExportSnapshot,
}) => {
  const [liveClipPatches, setLiveClipPatches] = useState<Record<string, Partial<VideoClip>> | null>(
    null
  );
  const clips = useMemo(
    () =>
      liveClipPatches
        ? propClips.map((c) => (liveClipPatches[c.id] ? { ...c, ...liveClipPatches[c.id] } : c))
        : propClips,
    [propClips, liveClipPatches]
  );
  const latestExport = exportHistory[0] ?? null;
  const {
    history,
    present,
    canUndo,
    canRedo,
    isDraftModifiedSinceExport,
    commitEdit,
    undo,
    redo,
    resetToLastExport,
  } = useEditorHistory(
    initialEditorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
    latestExport
  );

  const [sliderOverride, setSliderOverride] = useState<Partial<EditorState> | null>(null);
  const liveDraft: EditorState = sliderOverride ? { ...present, ...sliderOverride } : present;

  // Ref-stabilized sync to parent so inline callback prop never triggers render loops
  const onChangeEditorStateRef = useRef(onChangeEditorState);
  useEffect(() => {
    onChangeEditorStateRef.current = onChangeEditorState;
  }, [onChangeEditorState]);

  const lastSyncedPresentRef = useRef(present);
  useEffect(() => {
    if (lastSyncedPresentRef.current === present) return;
    lastSyncedPresentRef.current = present;
    onChangeEditorStateRef.current?.(present);
  }, [present]);

  // Dedicated CapCut Timeline Clip Undo / Redo Stack
  const [clipPast, setClipPast] = useState<VideoClip[][]>([]);
  const [clipFuture, setClipFuture] = useState<VideoClip[][]>([]);
  const clipsRef = useRef(propClips);
  useEffect(() => {
    clipsRef.current = propClips;
  }, [propClips]);

  // Persistent CapCut Local Media Bin + Drag-to-Timeline Drop Ghost State (Deduplicated!)
  const [mediaBin, setMediaBin] = useState<MediaBinItem[]>(() => {
    const seeded: MediaBinItem[] = [];
    const seenKeys = new Set<string>();
    for (const c of clips) {
      const dedupeKey = `${c.track}:${c.mediaUrl || c.name}`;
      if (seenKeys.has(dedupeKey)) continue;
      if (c.track === 'video' && (c.mediaUrl || c.thumbnailSrc)) {
        seenKeys.add(dedupeKey);
        seeded.push({
          id: `bin-seed-${c.id}`,
          name: c.name,
          kind: c.mediaUrl ? 'video' : 'image',
          mediaUrl: c.mediaUrl,
          thumbnailSrc: c.thumbnailSrc,
          durationSec: c.sourceDurationSec || c.durationSec || 5,
        });
      } else if (c.track === 'audio' && c.mediaUrl) {
        seenKeys.add(dedupeKey);
        seeded.push({
          id: `bin-seed-${c.id}`,
          name: c.name,
          kind: 'audio',
          mediaUrl: c.mediaUrl,
          durationSec: c.sourceDurationSec || c.durationSec || 8,
        });
      }
    }
    return seeded;
  });
  // Hydrated IndexedDB vault blob URLs for offline-saved videos/audio (`idb://...`)
  const [vaultBlobUrls, setVaultBlobUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const needed = new Set<string>();
    clips.forEach((c) => {
      if (isVaultMediaUrl(c.mediaUrl) && c.mediaUrl && !vaultBlobUrls[c.mediaUrl]) {
        needed.add(c.mediaUrl);
      }
    });
    mediaBin.forEach((m) => {
      if (isVaultMediaUrl(m.mediaUrl) && m.mediaUrl && !vaultBlobUrls[m.mediaUrl]) {
        needed.add(m.mediaUrl);
      }
    });
    if (needed.size === 0) return;
    let active = true;
    void Promise.all(
      Array.from(needed).map(async (refUrl) => {
        const blob = await loadBlobFromMediaVault(extractVaultKey(refUrl));
        return blob ? ([refUrl, URL.createObjectURL(blob)] as const) : null;
      })
    ).then((pairs) => {
      if (!active) return;
      const patch: Record<string, string> = {};
      pairs.forEach((p) => {
        if (p) patch[p[0]] = p[1];
      });
      if (Object.keys(patch).length > 0) {
        setVaultBlobUrls((prev) => ({ ...prev, ...patch }));
      }
    });
    return () => {
      active = false;
    };
  }, [clips, mediaBin, vaultBlobUrls]);

  const resolveLiveMediaSrc = (rawUrl?: string): string => {
    if (!rawUrl) return '';
    if (isVaultMediaUrl(rawUrl)) return vaultBlobUrls[rawUrl] || '';
    return resolveStudioMediaUrl(rawUrl);
  };
  const [isImportingMedia, setIsImportingMedia] = useState(false);
  const [videoLoadingPopup, setVideoLoadingPopup] = useState<VideoLoadingState | null>(() => {
    const primaryVideo = clips.find((c) => c.track === 'video');
    return createVideoLoadingState('open-studio', {
      title: primaryVideo ? `Opening "${primaryVideo.name}"` : `Opening "${projectTitle}"`,
      subtitle: primaryVideo?.mediaUrl
        ? 'Buffering HD video stream, audio channels & timeline tracks…'
        : 'Preparing cinema monitor, audio mixer & multi-track timeline…',
      fileName: primaryVideo?.name,
      durationLabel: primaryVideo ? formatVideoDurationBadge(primaryVideo.durationSec) : undefined,
      thumbnailSrc: primaryVideo?.thumbnailSrc,
      progress: 18,
    });
  });
  const [isVideoBuffering, setIsVideoBuffering] = useState(false);
  const videoLoadingOpenedAtRef = useRef<number>(0);
  const videoLoadingTimersRef = useRef<number[]>([]);
  const importAbortRef = useRef<AbortController | null>(null);
  const loadedVideoUrlsRef = useRef<Set<string>>(new Set());
  const bufferDelayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    videoLoadingOpenedAtRef.current = Date.now();
  }, []);

  const clearVideoLoadingTimers = () => {
    videoLoadingTimersRef.current.forEach((id) => window.clearTimeout(id));
    videoLoadingTimersRef.current = [];
  };

  const dismissVideoLoadingPopup = () => {
    clearVideoLoadingTimers();
    setVideoLoadingPopup(null);
  };

  const openVideoLoadingPopup = (nextState: VideoLoadingState) => {
    clearVideoLoadingTimers();
    videoLoadingOpenedAtRef.current = Date.now();
    setVideoLoadingPopup(nextState);
  };

  const finishVideoLoadingPopup = (finalSubtitle?: string, minVisibleMs = 460) => {
    clearVideoLoadingTimers();
    const elapsed = Date.now() - videoLoadingOpenedAtRef.current;
    const waitMs = Math.max(0, minVisibleMs - elapsed);

    const runComplete = () => {
      setVideoLoadingPopup((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          progress: 100,
          activeStepIndex: Math.max(0, prev.steps.length - 1),
          subtitle: finalSubtitle || 'Video ready to edit!',
          cancellable: false,
        };
      });
      const exitTimer = window.setTimeout(() => {
        setVideoLoadingPopup((prev) => (prev ? { ...prev, exiting: true } : null));
        const closeTimer = window.setTimeout(() => {
          setVideoLoadingPopup(null);
        }, 260);
        videoLoadingTimersRef.current.push(closeTimer);
      }, 220);
      videoLoadingTimersRef.current.push(exitTimer);
    };

    if (waitMs > 0) {
      const delayTimer = window.setTimeout(runComplete, waitMs);
      videoLoadingTimersRef.current.push(delayTimer);
    } else {
      runComplete();
    }
  };

  const handleCancelVideoImport = () => {
    importAbortRef.current?.abort();
    importAbortRef.current = null;
    setIsImportingMedia(false);
    dismissVideoLoadingPopup();
    flashCutNotice('Video loading cancelled.');
  };

  useEffect(() => {
    return () => {
      videoLoadingTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (bufferDelayTimerRef.current) window.clearTimeout(bufferDelayTimerRef.current);
      importAbortRef.current?.abort();
    };
  }, []);
  const [draggingBinItem, setDraggingBinItem] = useState<MediaBinItem | null>(null);
  const [timelineDropPreview, setTimelineDropPreview] = useState<{
    track: VideoClip['track'];
    startSec: number;
    durationSec: number;
    label: string;
  } | null>(null);
  const [canvasBgPresetId, setCanvasBgPresetId] = useState<string>('default');
  const [timelineMarkers, setTimelineMarkers] = useState<TimelineMarker[]>([]);
  const [activeJunctionPopover, setActiveJunctionPopover] =
    useState<ActiveJunctionPopoverState | null>(null);
  const [selectedKeyframe, setSelectedKeyframe] = useState<{
    clipId: string;
    kfId: string;
    anchorX: number;
    anchorY: number;
  } | null>(null);
  const quickImportInputRef = useRef<HTMLInputElement | null>(null);
  const activeCanvasBgPreset =
    VIDEO_CANVAS_BG_PRESETS.find((b) => b.id === canvasBgPresetId) || VIDEO_CANVAS_BG_PRESETS[0];

  const commitClips = (nextClips: VideoClip[]) => {
    setClipPast((prev) => [...prev.slice(-39), structuredClone(clipsRef.current)]);
    setClipFuture([]);
    onChangeClips(nextClips);
  };

  const handleUndoClips = () => {
    if (clipPast.length === 0) return;
    const previous = clipPast[clipPast.length - 1];
    setClipPast((prev) => prev.slice(0, -1));
    setClipFuture((prev) => [structuredClone(clipsRef.current), ...prev]);
    onChangeClips(previous);
    flashCutNotice('Undid timeline edit.');
  };

  const handleRedoClips = () => {
    if (clipFuture.length === 0) return;
    const next = clipFuture[0];
    setClipFuture((prev) => prev.slice(1));
    setClipPast((prev) => [...prev, structuredClone(clipsRef.current)]);
    onChangeClips(next);
    flashCutNotice('Redid timeline edit.');
  };

  // CapCut Cutting State
  const [timelineTool, setTimelineTool] = useState<'select' | 'razor'>('select');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [dragHudText, setDragHudText] = useState<string | null>(null);
  const [razorHover, setRazorHover] = useState<{ clipId: string; sec: number } | null>(null);
  const [cutNotice, setCutNotice] = useState<string | null>(null);
  const cutNoticeTimerRef = useRef<number | null>(null);

  const flashCutNotice = (msg: string) => {
    setCutNotice(msg);
    if (cutNoticeTimerRef.current) window.clearTimeout(cutNoticeTimerRef.current);
    cutNoticeTimerRef.current = window.setTimeout(() => setCutNotice(null), 2600);
  };

  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [isMorphingSize, setIsMorphingSize] = useState(false);
  const sizeMorphTimerRef = useRef<number | null>(null);
  const [theaterMode, setTheaterMode] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [compactVideoDrawer, setCompactVideoDrawer] = useState<'none' | 'media' | 'inspector'>(
    'none'
  );
  const isCompactVideo = shouldUseCompactDrawers(viewportWidth);

  useEffect(() => {
    const raf = createRafCoalescer<number>((w) => {
      setViewportWidth(w);
      if (!shouldUseCompactDrawers(w)) {
        setCompactVideoDrawer('none');
      }
    });
    const onResize = () => raf.schedule(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      raf.cancel();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const monitorWrapRef = useRef<HTMLDivElement | null>(null);
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const [monitorBounds, setMonitorBounds] = useState({ w: 860, h: 480 });
  const [stageSnapGuides, setStageSnapGuides] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });
  const [stageEditingClipId, setStageEditingClipId] = useState<string | null>(null);
  const [stageEditingText, setStageEditingText] = useState<string>('');
  const [stageEditingCaption, setStageEditingCaption] = useState<boolean>(false);
  const [stageCaptionDraftText, setStageCaptionDraftText] = useState<string>('');
  const [stageCaptionSelected, setStageCaptionSelected] = useState<boolean>(false);

  const startOverlayDrag = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0 || stageEditingClipId === clip.id) return;
    e.stopPropagation();
    setStageCaptionSelected(false);
    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const origin = resolveOverlayCenterPercent(clip);
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let latestX = origin.xPct;
    let latestY = origin.yPct;

    const raf = createRafCoalescer<{ clientX: number; clientY: number }>(({ clientX, clientY }) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      const rawX = origin.xPct + (dx / Math.max(1, rect.width)) * 100;
      const rawY = origin.yPct + (dy / Math.max(1, rect.height)) * 100;
      const snapped = snapStagePosition(rawX, rawY);
      latestX = snapped.xPct;
      latestY = snapped.yPct;
      setStageSnapGuides({ x: snapped.snappedX, y: snapped.snappedY });
      setDragHudText(
        `Pos ${Math.round(latestX)}% × ${Math.round(latestY)}%${snapped.snappedX && snapped.snappedY ? ' · Centered' : ''}`
      );
      setLiveClipPatches({ [clip.id]: { overlayXPercent: latestX, overlayYPercent: latestY } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule({ clientX: ev.clientX, clientY: ev.clientY });

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setStageSnapGuides({ x: false, y: false });
      setDragHudText(null);
      setLiveClipPatches(null);
      if (moved) {
        commitClips(
          clipsRef.current.map((c) =>
            c.id === clip.id ? { ...c, overlayXPercent: latestX, overlayYPercent: latestY } : c
          )
        );
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startOverlayResize = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const center = resolveOverlayCenterPercent(clip);
    const cx = rect.left + (center.xPct / 100) * rect.width;
    const cy = rect.top + (center.yPct / 100) * rect.height;
    const startDist = Math.max(16, Math.hypot(e.clientX - cx, e.clientY - cy));
    const startScale = clip.overlayScale || 1;
    let latestScale = startScale;

    const raf = createRafCoalescer<{ clientX: number; clientY: number }>(({ clientX, clientY }) => {
      const curDist = Math.hypot(clientX - cx, clientY - cy);
      latestScale = computeScaleFromCornerDrag(startScale, startDist, curDist, 0.25, 3.5);
      setDragHudText(`Scale ${Math.round(latestScale * 100)}%`);
      setLiveClipPatches({ [clip.id]: { overlayScale: latestScale } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule({ clientX: ev.clientX, clientY: ev.clientY });

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHudText(null);
      setLiveClipPatches(null);
      commitClips(
        clipsRef.current.map((c) => (c.id === clip.id ? { ...c, overlayScale: latestScale } : c))
      );
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startOverlayRotate = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const center = resolveOverlayCenterPercent(clip);
    const cx = rect.left + (center.xPct / 100) * rect.width;
    const cy = rect.top + (center.yPct / 100) * rect.height;
    const startPointerAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
    const startDeg = clip.rotateDeg || 0;
    let latestDeg = startDeg;

    const raf = createRafCoalescer<{ clientX: number; clientY: number }>(({ clientX, clientY }) => {
      const curAngle = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
      const snapped = snapAngleDegrees(startDeg + (curAngle - startPointerAngle));
      latestDeg = snapped.deg;
      setDragHudText(`Rotate ${latestDeg}°${snapped.snapped ? ' · Snapped' : ''}`);
      setLiveClipPatches({ [clip.id]: { rotateDeg: latestDeg } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule({ clientX: ev.clientX, clientY: ev.clientY });

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHudText(null);
      setLiveClipPatches(null);
      commitClips(
        clipsRef.current.map((c) => (c.id === clip.id ? { ...c, rotateDeg: latestDeg } : c))
      );
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startVideoStageDrag = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0 || monitorZoom > 1) return;
    e.stopPropagation();
    setStageCaptionSelected(false);
    setStageEditingClipId(null);
    setStageEditingCaption(false);
    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const origX = clip.videoOffsetXPercent || 0;
    const origY = clip.videoOffsetYPercent || 0;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let latestX = origX;
    let latestY = origY;

    const raf = createRafCoalescer<{ clientX: number; clientY: number }>(({ clientX, clientY }) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      const rawX = origX + (dx / Math.max(1, rect.width)) * 100;
      const rawY = origY + (dy / Math.max(1, rect.height)) * 100;
      const snapped = snapVideoOffset(rawX, rawY);
      latestX = snapped.xPct;
      latestY = snapped.yPct;
      setStageSnapGuides({ x: snapped.snappedX, y: snapped.snappedY });
      setDragHudText(
        `Video Pos ${latestX >= 0 ? '+' : ''}${Math.round(latestX)}% · ${latestY >= 0 ? '+' : ''}${Math.round(latestY)}%`
      );
      setLiveClipPatches({
        [clip.id]: { videoOffsetXPercent: latestX, videoOffsetYPercent: latestY },
      });
    });

    const onMove = (ev: MouseEvent) => raf.schedule({ clientX: ev.clientX, clientY: ev.clientY });

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setStageSnapGuides({ x: false, y: false });
      setDragHudText(null);
      setLiveClipPatches(null);
      if (moved) {
        commitClips(
          clipsRef.current.map((c) =>
            c.id === clip.id
              ? { ...c, videoOffsetXPercent: latestX, videoOffsetYPercent: latestY }
              : c
          )
        );
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startVideoStageResize = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startDist = Math.max(24, Math.hypot(e.clientX - cx, e.clientY - cy));
    const startScale = clip.videoScale || 1;
    let latestScale = startScale;

    const raf = createRafCoalescer<{ clientX: number; clientY: number }>(({ clientX, clientY }) => {
      const curDist = Math.hypot(clientX - cx, clientY - cy);
      latestScale = computeScaleFromCornerDrag(startScale, startDist, curDist, 0.35, 3.0);
      setDragHudText(`Video Scale ${Math.round(latestScale * 100)}%`);
      setLiveClipPatches({ [clip.id]: { videoScale: latestScale } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule({ clientX: ev.clientX, clientY: ev.clientY });

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHudText(null);
      setLiveClipPatches(null);
      commitClips(
        clipsRef.current.map((c) => (c.id === clip.id ? { ...c, videoScale: latestScale } : c))
      );
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startCaptionDrag = (e: React.MouseEvent, activeCapClip?: VideoClip) => {
    if (e.button !== 0 || stageEditingCaption) return;
    e.stopPropagation();
    setStageCaptionSelected(true);
    setStageEditingClipId(null);
    if (activeCapClip) setSelectedClipId(activeCapClip.id);
    setInspectorTab('audio-captions');
    const stageEl = videoStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const startY = e.clientY;
    let moved = false;
    let targetPos: CaptionPosition = liveDraft.captionPosition;

    const raf = createRafCoalescer<number>((clientY) => {
      if (!moved && Math.abs(clientY - startY) < 5) return;
      moved = true;
      const yPct = ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
      targetPos = resolveCaptionPositionFromYPercent(yPct);
      setDragHudText(`Caption Position: ${targetPos.toUpperCase()}`);
      setSliderOverride({ captionPosition: targetPos });
    });

    const onMove = (ev: MouseEvent) => raf.schedule(ev.clientY);

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHudText(null);
      setSliderOverride(null);
      if (moved && targetPos !== present.captionPosition) {
        commitEdit({ ...present, captionPosition: targetPos });
        flashCutNotice(`Moved captions to ${targetPos}.`);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDuplicateStageClip = (clip: VideoClip) => {
    const center = resolveOverlayCenterPercent(clip);
    const clone: VideoClip = {
      ...structuredClone(clip),
      id: `clip-dup-${Date.now()}`,
      name: `${clip.name} Copy`,
      overlayXPercent: Math.min(92, center.xPct + 6),
      overlayYPercent: Math.min(90, center.yPct + 6),
    };
    commitClips([...clipsRef.current, clone]);
    setSelectedClipId(clone.id);
    flashCutNotice(`Duplicated "${clip.name}" on stage.`);
  };

  const handleDeleteClipById = (clipId: string, ripple = false) => {
    const res = deleteClipFromTimeline(clipsRef.current, clipId, ripple ? 'ripple' : 'delete');
    if (!res.removed) {
      flashCutNotice('Clip was already removed.');
      return;
    }
    commitClips(res.clips);
    setSelectedClipId(res.nextSelectedId);
    if (selectedKeyframe?.clipId === clipId) setSelectedKeyframe(null);
    setClipContextMenu(null);
    flashCutNotice(
      ripple
        ? `Ripple deleted "${res.removed.label || res.removed.name}" — gap closed (Ctrl+Z to undo).`
        : `Deleted "${res.removed.label || res.removed.name}" (Ctrl+Z to undo).`
    );
  };

  const handleDeleteStageClip = (clip: VideoClip) => {
    handleDeleteClipById(clip.id, false);
  };

  const handleCommitInlineStageText = (clip: VideoClip) => {
    const cleaned = stageEditingText.trim();
    setStageEditingClipId(null);
    if (!cleaned || cleaned === clip.label) return;
    commitClips(
      clipsRef.current.map((c) =>
        c.id === clip.id
          ? {
              ...c,
              label: cleaned,
              name: cleaned.slice(0, 26),
              creditsLines:
                c.overlayAnimation === 'credits-roll' ? cleaned.split('\n') : c.creditsLines,
            }
          : c
      )
    );
    flashCutNotice('Updated text directly on Video Monitor!');
  };

  const handleCommitInlineCaption = (activeCapClip?: VideoClip) => {
    const cleaned = stageCaptionDraftText.trim();
    setStageEditingCaption(false);
    if (!cleaned) return;
    if (activeCapClip) {
      commitClips(
        clipsRef.current.map((c) =>
          c.id === activeCapClip.id ? { ...c, label: cleaned, name: cleaned.slice(0, 26) } : c
        )
      );
    } else {
      commitEdit({ ...present, captionText: cleaned });
    }
    flashCutNotice('Updated caption text!');
  };

  useEffect(() => {
    const el = monitorWrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 60 && rect.height > 60) {
        setMonitorBounds({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [theaterMode]);
  const [stageFilterId, setStageFilterId] = useState('none');
  const [stageEffectId, setStageEffectId] = useState('none');
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewPayload | null>(null);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);

  const handleAddStudioSongToTimeline = (song: StudioSongItem) => {
    const targetTrack: VideoClip['track'] = song.isSfx || song.category === 'sfx' ? 'sfx' : 'audio';
    const trackEnd = clips
      .filter((c) => c.track === targetTrack)
      .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
    const startSec = targetTrack === 'sfx' ? Number(playhead.toFixed(1)) : Number(trackEnd.toFixed(1));
    const dur = Math.max(1, Number((song.durationSec || 12).toFixed(1)));
    const nextClip: VideoClip = {
      id: `clip-song-${Date.now()}`,
      name: song.title,
      track: targetTrack,
      startSec,
      durationSec: dur,
      sourceStartSec: 0,
      sourceDurationSec: dur,
      color: targetTrack === 'sfx' ? '#06b6d4' : '#10b981',
      label: `${song.title} (${formatSongDuration(dur)})`,
      mediaUrl: resolveSongAudioUrl(song.audioUrl),
      volume: 100,
      muted: false,
    };
    commitClips([...clips, nextClip]);
    setSelectedClipId(nextClip.id);
    setInspectorTab('clip');
    flashCutNotice(`Added "${song.title}" onto ${targetTrack === 'sfx' ? 'Sound FX' : 'Audio'} track!`);
  };

  const handleAddStyledText = (tpl: VideoTextTemplate) => {
    const startSec = Number(playhead.toFixed(1));
    const nextClip: VideoClip = {
      id: `clip-txt-${Date.now()}`,
      name: tpl.label,
      track: 'text',
      startSec,
      durationSec: 4,
      color: '#ec4899',
      label: tpl.sampleText,
      overlayPlacement: tpl.placement,
      overlayScale: tpl.scale,
      overlayFontFamily: tpl.fontFamily,
      overlayColor: tpl.color,
      overlayAnimation: tpl.overlayAnimation,
    };
    commitClips([...clips, nextClip]);
    setSelectedClipId(nextClip.id);
    setInspectorTab('clip');
    flashCutNotice(`Added "${tpl.label}" title onto Overlay track!`);
  };
  const [selectedClipId, setSelectedClipId] = useState<string | null>(clips[0]?.id || null);
  const [clipContextMenu, setClipContextMenu] = useState<{
    clipId: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!clipContextMenu) return;
    const dismiss = () => setClipContextMenu(null);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setClipContextMenu(null);
    };
    window.addEventListener('click', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [clipContextMenu]);
  const [pxPerSec, setPxPerSec] = useState(TIMELINE_DEFAULT_PX_PER_SEC);
  const pxPerSecRef = useRef(pxPerSec);
  const playheadRef = useRef(playhead);
  const pendingScrollLeftRef = useRef<number | null>(null);
  const [monitorZoom, setMonitorZoom] = useState(1);
  const [monitorPan, setMonitorPan] = useState({ x: 0, y: 0 });
  const [isPanningMonitor, setIsPanningMonitor] = useState(false);
  const [showDurationMenu, setShowDurationMenu] = useState(false);
  const initialDurParts = secToMinutesSeconds(targetDurationSec ?? 60);
  const [customMinInput, setCustomMinInput] = useState(initialDurParts.minutes);
  const [customSecInput, setCustomSecInput] = useState(initialDurParts.seconds);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const [generatingCaptions, setGeneratingCaptions] = useState(false);
  const [exportingVideoPct, setExportingVideoPct] = useState<number | null>(null);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micRecordSec, setMicRecordSec] = useState(0);
  const [masterMuted, setMasterMuted] = useState(false);
  const [expiredClipIds, setExpiredClipIds] = useState<string[]>([]);
  const [audioEngine] = useState(() => new StudioAudioPreviewEngine());
  const triggeredSfxRef = useRef<Set<string>>(new Set());
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const micTimerRef = useRef<number | null>(null);
  const micStartTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, [audioEngine]);

  const handleToggleMicRecord = async () => {
    if (isRecordingMic) {
      micRecorderRef.current?.stop();
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      setIsRecordingMic(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      flashCutNotice('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      micChunksRef.current = [];
      micStartTimeRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const dur = Math.max(
          0.8,
          Number(((Date.now() - micStartTimeRef.current) / 1000).toFixed(1))
        );
        const addRecordedClip = (mediaUrl: string) => {
          const newClip: VideoClip = {
            id: `clip-vo-${Date.now()}`,
            name: `Voiceover (${dur}s)`,
            track: 'audio',
            startSec: Number(playhead.toFixed(1)),
            durationSec: dur,
            sourceStartSec: 0,
            sourceDurationSec: dur,
            color: '#10b981',
            label: `Mic Voiceover (${dur}s)`,
            mediaUrl,
            volume: 100,
          };
          commitClips([...clipsRef.current, newClip]);
          setSelectedClipId(newClip.id);
          setInspectorTab('clip');
          setMicRecordSec(0);
          flashCutNotice(`Recorded ${dur}s Voiceover onto Audio track!`);
        };
        // Persist short mic voiceovers (< 4MB) as data URL so sound survives page refresh!
        if (blob.size < 4 * 1024 * 1024) {
          const reader = new FileReader();
          reader.onload = () => addRecordedClip(String(reader.result || URL.createObjectURL(blob)));
          reader.onerror = () => addRecordedClip(URL.createObjectURL(blob));
          reader.readAsDataURL(blob);
        } else {
          addRecordedClip(URL.createObjectURL(blob));
        }
      };
      micRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      setMicRecordSec(0);
      micTimerRef.current = window.setInterval(() => {
        setMicRecordSec((s) => Number((s + 0.2).toFixed(1)));
      }, 200);
      flashCutNotice('Recording voiceover from microphone… Click Stop when done.');
    } catch {
      flashCutNotice('Microphone permission denied — allow mic access to record voiceover.');
    }
  };
  const [subtitleNotice, setSubtitleNotice] = useState<string | null>(null);
  const [prevFocusMode, setPrevFocusMode] = useState<'video' | 'audio'>(focusMode);
  const [inspectorTab, setInspectorTab] = useState<'audio-captions' | 'clip' | 'exports'>(
    focusMode === 'audio' ? 'audio-captions' : 'clip'
  );
  if (focusMode !== prevFocusMode) {
    setPrevFocusMode(focusMode);
    setInspectorTab(focusMode === 'audio' ? 'audio-captions' : 'clip');
  }
  const [soloTrack, setSoloTrack] = useState<VideoClip['track'] | null>(null);
  const [mutedTracks, setMutedTracks] = useState<VideoClip['track'][]>([]);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const contentEndSec = clips.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
  const effectiveDurationSec =
    targetDurationSec && targetDurationSec >= 5
      ? targetDurationSec
      : Math.max(20, Math.ceil(contentEndSec + 2));
  const totalDuration = Math.max(effectiveDurationSec, Math.ceil(contentEndSec + 2));

  const fitTimelineToDuration = (durSec: number) => {
    const viewW = timelineScrollRef.current?.clientWidth
      ? Math.max(360, timelineScrollRef.current.clientWidth - 168)
      : 920;
    const idealPx = clampTimelinePxPerSec(Math.min(110, viewW / Math.max(8, durSec)));
    pendingScrollLeftRef.current = 0;
    setPxPerSec(idealPx);
  };

  useEffect(() => {
    pxPerSecRef.current = pxPerSec;
  }, [pxPerSec]);

  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  // Apply focal-point scrollLeft synchronously before browser paint so playhead/cursor stays pixel-locked!
  useLayoutEffect(() => {
    if (pendingScrollLeftRef.current !== null && timelineScrollRef.current) {
      timelineScrollRef.current.scrollLeft = pendingScrollLeftRef.current;
      pendingScrollLeftRef.current = null;
    }
  }, [pxPerSec]);

  const applyTimelineZoom = (
    nextRawPx: number,
    customAnchor?: { sec: number; viewportOffsetPx: number }
  ) => {
    const nextPx = clampTimelinePxPerSec(nextRawPx);
    const oldPx = pxPerSecRef.current;
    if (Math.abs(nextPx - oldPx) < 0.01) return;

    const scroller = timelineScrollRef.current;
    if (scroller) {
      let anchorSec = playheadRef.current;
      let anchorOffsetPx: number;
      if (customAnchor) {
        anchorSec = customAnchor.sec;
        anchorOffsetPx = customAnchor.viewportOffsetPx;
      } else {
        const visibleTrackW = Math.max(120, scroller.clientWidth - 160);
        const curPlayheadScreenX = playheadRef.current * oldPx - scroller.scrollLeft;
        anchorOffsetPx =
          curPlayheadScreenX >= 0 && curPlayheadScreenX <= visibleTrackW
            ? curPlayheadScreenX
            : Math.round(visibleTrackW * 0.45);
      }
      pendingScrollLeftRef.current = computeFocalZoomScrollLeft(nextPx, anchorSec, anchorOffsetPx);
    }
    setPxPerSec(nextPx);
  };

  const stepTimelineZoom = (direction: 'in' | 'out') => {
    const factor = direction === 'in' ? 1.32 : 1 / 1.32;
    applyTimelineZoom(pxPerSecRef.current * factor);
  };

  const applyMonitorZoom = (nextZoom: number) => {
    const clamped = Number(Math.max(0.5, Math.min(3, nextZoom)).toFixed(2));
    setMonitorZoom(clamped);
    if (clamped <= 1) {
      setMonitorPan({ x: 0, y: 0 });
    }
  };

  const startMonitorPan = (e: React.MouseEvent<HTMLDivElement>) => {
    if (monitorZoom <= 1 || e.button !== 0) return;
    e.preventDefault();
    setIsPanningMonitor(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...monitorPan };
    const maxOffset = Math.round(280 * (monitorZoom - 1));
    const raf = createRafCoalescer<{ x: number; y: number }>((next) => setMonitorPan(next));
    const onMove = (ev: MouseEvent) => {
      raf.schedule({
        x: Math.max(-maxOffset, Math.min(maxOffset, orig.x + (ev.clientX - startX))),
        y: Math.max(-maxOffset, Math.min(maxOffset, orig.y + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      raf.flush();
      raf.cancel();
      setIsPanningMonitor(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Real CapCut / Premiere Pro Ctrl/Alt + Wheel (and Trackpad Pinch) Cursor-Anchored Timeline Zoom
  useEffect(() => {
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        const rect = scroller.getBoundingClientRect();
        const oldPx = pxPerSecRef.current;
        const viewportOffsetPx = Math.max(0, e.clientX - rect.left - 146);
        const secUnderCursor = Math.max(0, (scroller.scrollLeft + viewportOffsetPx) / oldPx);
        const factor = Math.exp(-e.deltaY * 0.0024);
        const nextPx = clampTimelinePxPerSec(oldPx * factor);
        if (Math.abs(nextPx - oldPx) < 0.01) return;
        pendingScrollLeftRef.current = computeFocalZoomScrollLeft(
          nextPx,
          secUnderCursor,
          viewportOffsetPx
        );
        setPxPerSec(nextPx);
      } else if (e.shiftKey && Math.abs(e.deltaY) > 0) {
        e.preventDefault();
        scroller.scrollLeft += e.deltaY;
      }
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, []);

  // Real Ctrl + Wheel / Pinch Zoom directly on the Video Monitor Viewport
  useEffect(() => {
    const wrap = monitorWrapRef.current;
    if (!wrap) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0022);
      setMonitorZoom((prev) => {
        const next = Number(Math.max(0.5, Math.min(3, prev * factor)).toFixed(2));
        if (next <= 1) setMonitorPan({ x: 0, y: 0 });
        return next;
      });
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', onWheel);
  }, []);

  const applyCustomVideoLength = (nextSec: number | undefined) => {
    onChangeTargetDuration?.(nextSec);
    if (nextSec) {
      const parts = secToMinutesSeconds(nextSec);
      setCustomMinInput(parts.minutes);
      setCustomSecInput(parts.seconds);
      fitTimelineToDuration(nextSec);
      flashCutNotice(`Video length set to ${formatRulerMark(nextSec)}.`);
    } else {
      fitTimelineToDuration(Math.max(20, Math.ceil(contentEndSec + 2)));
      flashCutNotice('Video length set to Auto (match clips).');
    }
    setShowDurationMenu(false);
  };

  useEffect(() => {
    if (!isPlaying) return;
    const stopAt = targetDurationSec && targetDurationSec >= 5
      ? targetDurationSec
      : Math.max(4, contentEndSec || totalDuration);
    const interval = setInterval(() => {
      setPlayhead((prev) => {
        const next = prev + 0.08 * speed;
        if (next >= stopAt) {
          setIsPlaying(false);
          return 0;
        }
        return Number(next.toFixed(2));
      });
    }, 80);
    return () => clearInterval(interval);
  }, [isPlaying, speed, targetDurationSec, contentEndSec, totalDuration]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || null;
  const activeVideoClip = clips.find(
    (c) => c.track === 'video' && playhead >= c.startSec && playhead < c.startSec + c.durationSec
  );
  const activeCaption = clips.find(
    (c) => c.track === 'caption' && playhead >= c.startSec && playhead < c.startSec + c.durationSec
  );
  const activeOverlayClips = clips.filter(
    (c) =>
      (c.track === 'text' || c.track === 'overlay') &&
      playhead >= c.startSec &&
      playhead < c.startSec + c.durationSec
  );
  const activeAudioTrackClip = clips.find(
    (c) =>
      c.track === 'audio' &&
      playhead >= c.startSec &&
      playhead < c.startSec + c.durationSec
  );
  const activeAudioClip = activeAudioTrackClip?.mediaUrl ? activeAudioTrackClip : undefined;
  const activeSfxClips = clips.filter(
    (c) => c.track === 'sfx' && playhead >= c.startSec && playhead < c.startSec + c.durationSec
  );
  const activeVideoSrc =
    activeVideoClip?.mediaUrl &&
    !activeVideoClip.isFrozen &&
    !expiredClipIds.includes(activeVideoClip.id)
      ? resolveLiveMediaSrc(activeVideoClip.mediaUrl)
      : '';

  const markVideoSourceReady = (src: string) => {
    if (bufferDelayTimerRef.current) {
      window.clearTimeout(bufferDelayTimerRef.current);
      bufferDelayTimerRef.current = null;
    }
    setIsVideoBuffering(false);
    if (src) loadedVideoUrlsRef.current.add(src);
    if (
      videoLoadingPopup?.open &&
      !videoLoadingPopup.exiting &&
      (videoLoadingPopup.kind === 'open-studio' || videoLoadingPopup.kind === 'open-clip')
    ) {
      finishVideoLoadingPopup('Video loaded & ready to edit!', 480);
    }
  };

  // Smooth progress glide & guaranteed failsafe auto-complete for studio/clip open popups
  const activePopupKind = videoLoadingPopup?.open && !videoLoadingPopup.exiting ? videoLoadingPopup.kind : null;
  useEffect(() => {
    if (activePopupKind !== 'open-studio' && activePopupKind !== 'open-clip') return;

    const tickId = window.setInterval(() => {
      setVideoLoadingPopup((prev) => {
        if (!prev || prev.exiting || prev.progress >= 88) return prev;
        const delta = prev.progress < 48 ? 11 : prev.progress < 74 ? 7 : 3;
        const nextPct = Math.min(88, prev.progress + delta);
        return {
          ...prev,
          progress: nextPct,
          activeStepIndex: computeActiveStepIndex(nextPct, prev.steps.length),
        };
      });
    }, 95);

    const alreadyDecoded =
      Boolean(activeVideoSrc) &&
      (loadedVideoUrlsRef.current.has(activeVideoSrc) ||
        Boolean(videoRef.current && videoRef.current.readyState >= 2));

    let fallbackTimer: number;
    if (!activeVideoSrc || alreadyDecoded) {
      fallbackTimer = window.setTimeout(() => {
        if (activeVideoSrc) loadedVideoUrlsRef.current.add(activeVideoSrc);
        finishVideoLoadingPopup('Video studio ready!', 520);
      }, 620);
    } else {
      fallbackTimer = window.setTimeout(() => {
        finishVideoLoadingPopup('Video studio ready!', 0);
      }, 2600);
    }

    return () => {
      window.clearInterval(tickId);
      window.clearTimeout(fallbackTimer);
    };
  }, [activePopupKind, activeVideoSrc]);

  // Unlock browser Web Audio & kick off <video>/<audio> inside user click gesture so Chrome NEVER blocks sound!
  const handleTogglePlay = () => {
    audioEngine.unlock();
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);

    if (nextPlaying) {
      const vid = videoRef.current;
      if (vid && activeVideoClip?.mediaUrl && !activeVideoClip.isFrozen) {
        const videoMuted =
          masterMuted ||
          liveDraft.voiceoverMuted ||
          mutedTracks.includes('video') ||
          Boolean(activeVideoClip.muted) ||
          Boolean(soloTrack && soloTrack !== 'video');
        vid.muted = videoMuted;
        vid.volume = computeEffectiveAudioVolume({
          masterVolumePct: liveDraft.voiceoverVolume,
          clipVolumePct: activeVideoClip.volume ?? 100,
          muted: videoMuted,
        });
        vid.play().catch(() => {});
      }
      const aud = audioRef.current;
      if (aud && activeAudioClip?.mediaUrl) {
        const audMuted =
          masterMuted ||
          liveDraft.backgroundMusicMuted ||
          mutedTracks.includes('audio') ||
          Boolean(activeAudioClip.muted) ||
          Boolean(soloTrack && soloTrack !== 'audio');
        aud.muted = audMuted;
        aud.volume = computeEffectiveAudioVolume({
          masterVolumePct: liveDraft.backgroundMusicVolume,
          clipVolumePct: activeAudioClip.volume ?? 100,
          muted: audMuted,
        });
        aud.play().catch(() => {});
      }
    } else {
      videoRef.current?.pause();
      audioRef.current?.pause();
      audioEngine.stopSynthBgm();
    }
  };

  // Frame-accurate real <video> sync with timeline playhead, sourceStartSec, speed & smooth sound!
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeVideoClip?.mediaUrl) return;
    const targetSrcTime = computeSourcePlaybackTime(activeVideoClip, playhead);
    const desiredRate = Math.max(0.25, Math.min(4, (activeVideoClip.speed ?? 1) * speed));

    const videoMuted =
      masterMuted ||
      liveDraft.voiceoverMuted ||
      mutedTracks.includes('video') ||
      Boolean(activeVideoClip.muted) ||
      Boolean(soloTrack && soloTrack !== 'video');

    const fadeGain = computeFadeEnvelopeGain(
      playhead - activeVideoClip.startSec,
      activeVideoClip.durationSec,
      activeVideoClip.fadeInSec ?? 0,
      activeVideoClip.fadeOutSec ?? 0
    );

    vid.muted = videoMuted;
    vid.volume = computeEffectiveAudioVolume({
      masterVolumePct: liveDraft.voiceoverVolume,
      clipVolumePct: activeVideoClip.volume ?? 100,
      muted: videoMuted,
      fadeGain,
    });
    vid.playbackRate = desiredRate;

    if (activeVideoClip.isFrozen) {
      vid.pause();
      if (Math.abs(vid.currentTime - targetSrcTime) > 0.1) {
        try {
          vid.currentTime = targetSrcTime;
        } catch {
          // Ignore seek before metadata
        }
      }
      return;
    }

    const drift = Math.abs(vid.currentTime - targetSrcTime);
    // Avoid micro-seeking every 80ms while playing so audio plays seamlessly without stutter!
    if (!isPlaying || drift > 0.65 || activeVideoClip.isReversed) {
      try {
        vid.currentTime = targetSrcTime;
      } catch {
        // Ignore seek before metadata
      }
    }

    if (isPlaying && !activeVideoClip.isReversed) {
      if (vid.paused) vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [
    playhead,
    isPlaying,
    speed,
    masterMuted,
    activeVideoClip,
    liveDraft.voiceoverVolume,
    liveDraft.voiceoverMuted,
    mutedTracks,
    soloTrack,
  ]);

  // Synchronized real <audio> playback + Built-in Studio Synth BGM (when starter clip has no MP3!)
  useEffect(() => {
    const audioMuted =
      masterMuted ||
      liveDraft.backgroundMusicMuted ||
      mutedTracks.includes('audio') ||
      Boolean(activeAudioTrackClip?.muted) ||
      Boolean(soloTrack && soloTrack !== 'audio');

    const fadeGain = activeAudioTrackClip
      ? computeFadeEnvelopeGain(
          playhead - activeAudioTrackClip.startSec,
          activeAudioTrackClip.durationSec,
          activeAudioTrackClip.fadeInSec ?? liveDraft.fadeInSec,
          activeAudioTrackClip.fadeOutSec ?? liveDraft.fadeOutSec
        )
      : 0;

    const effectiveVol = computeEffectiveAudioVolume({
      masterVolumePct: liveDraft.backgroundMusicVolume,
      clipVolumePct: activeAudioTrackClip?.volume ?? 100,
      muted: audioMuted,
      fadeGain,
    });

    // 1. Uploaded MP3 / WAV / Mic recording audio clip
    const el = audioRef.current;
    if (el && activeAudioClip?.mediaUrl) {
      audioEngine.stopSynthBgm();
      const targetSrcTime = computeSourcePlaybackTime(activeAudioClip, playhead);
      el.muted = audioMuted;
      el.volume = effectiveVol;
      if (!isPlaying || Math.abs(el.currentTime - targetSrcTime) > 0.65) {
        try {
          el.currentTime = targetSrcTime;
        } catch {
          // ignore
        }
      }
      if (isPlaying) {
        if (el.paused) el.play().catch(() => {});
      } else {
        el.pause();
      }
      return;
    }

    // 2. Starter / built-in Background Music clip (no uploaded file yet) -> rich Web Audio studio synth!
    if (isPlaying && activeAudioTrackClip && !activeAudioTrackClip.mediaUrl) {
      audioEngine.syncSynthBgm(true, effectiveVol);
    } else {
      audioEngine.stopSynthBgm();
    }
  }, [
    playhead,
    isPlaying,
    masterMuted,
    activeAudioTrackClip,
    activeAudioClip,
    liveDraft.backgroundMusicVolume,
    liveDraft.backgroundMusicMuted,
    liveDraft.fadeInSec,
    liveDraft.fadeOutSec,
    mutedTracks,
    soloTrack,
    audioEngine,
  ]);

  // Trigger crisp Web Audio Sound Effects on cue during playback!
  useEffect(() => {
    if (!isPlaying) {
      triggeredSfxRef.current.clear();
      return;
    }
    const sfxMuted =
      masterMuted ||
      mutedTracks.includes('sfx') ||
      Boolean(soloTrack && soloTrack !== 'sfx');
    if (sfxMuted) return;

    const activeIds = new Set(activeSfxClips.map((c) => c.id));
    for (const id of Array.from(triggeredSfxRef.current)) {
      if (!activeIds.has(id)) triggeredSfxRef.current.delete(id);
    }
    for (const sfx of activeSfxClips) {
      if (!triggeredSfxRef.current.has(sfx.id)) {
        triggeredSfxRef.current.add(sfx.id);
        audioEngine.triggerSfx(sfx.label, ((sfx.volume ?? 85) / 100) * 0.85);
      }
    }
  }, [isPlaying, masterMuted, mutedTracks, soloTrack, activeSfxClips, audioEngine]);

  const commitPatch = (patch: Partial<EditorState>) => {
    const next = { ...liveDraft, ...patch };
    setSliderOverride(null);
    commitEdit(next);
  };

  // --- CapCut Core Cut Operations ---
  const handleSplitAtPlayhead = () => {
    const target = findCutTargetClip(clips, selectedClipId, playhead);
    if (!target) {
      flashCutNotice('Move playhead inside a clip to Split (S).');
      return;
    }
    const res = splitClipAtTime(clips, target.id, playhead);
    if (res.error) {
      flashCutNotice(res.error);
      return;
    }
    commitClips(res.clips);
    if (res.secondClipId) setSelectedClipId(res.secondClipId);
    setInspectorTab('clip');
    flashCutNotice(`Split "${target.label}" at ${formatTimecode(playhead)}.`);
  };

  const handleRazorSliceClip = (clip: VideoClip, clickSec: number) => {
    const res = splitClipAtTime(clips, clip.id, clickSec);
    if (res.error) {
      flashCutNotice(res.error);
      return;
    }
    commitClips(res.clips);
    setPlayhead(Number(clickSec.toFixed(1)));
    if (res.secondClipId) setSelectedClipId(res.secondClipId);
    setInspectorTab('clip');
    flashCutNotice(`Razor cut "${clip.label}" at ${formatTimecode(clickSec)}.`);
  };

  const handleTrimLeftQ = () => {
    const target = findCutTargetClip(clips, selectedClipId, playhead);
    if (!target) {
      flashCutNotice('Place playhead inside a clip to Trim Left (Q).');
      return;
    }
    const res = trimLeftToPlayhead(clips, target.id, playhead, true);
    if (res.error) {
      flashCutNotice(res.error);
      return;
    }
    commitClips(res.clips);
    setPlayhead(Number(Math.max(0, playhead - res.trimmedSec).toFixed(1)));
    setSelectedClipId(target.id);
    flashCutNotice(`Trimmed left ${res.trimmedSec}s & closed gap (Q).`);
  };

  const handleTrimRightW = () => {
    const target = findCutTargetClip(clips, selectedClipId, playhead);
    if (!target) {
      flashCutNotice('Place playhead inside a clip to Trim Right (W).');
      return;
    }
    const res = trimRightToPlayhead(clips, target.id, playhead, true);
    if (res.error) {
      flashCutNotice(res.error);
      return;
    }
    commitClips(res.clips);
    setSelectedClipId(target.id);
    flashCutNotice(`Trimmed right ${res.trimmedSec}s & closed gap (W).`);
  };

  const handleDeleteActiveClip = (ripple = false) => {
    const currentList = clipsRef.current;
    if (currentList.length === 0) {
      flashCutNotice('Timeline is already empty.');
      return;
    }
    const target =
      resolveTargetClipForDelete(currentList, selectedClipId, playhead) ||
      currentList[currentList.length - 1];
    if (!target) {
      flashCutNotice('Click any clip to delete it.');
      return;
    }
    handleDeleteClipById(target.id, ripple);
  };

  const handleRippleDelete = () => {
    handleDeleteActiveClip(true);
  };

  const handleClearTrack = (trackId: VideoClip['track'], trackLabel: string) => {
    const next = clearTrackClips(clipsRef.current, trackId);
    if (next.length === clipsRef.current.length) {
      flashCutNotice(`${trackLabel} track is already empty.`);
      return;
    }
    commitClips(next);
    setSelectedClipId(next[0]?.id || null);
    setSelectedKeyframe(null);
    setClipContextMenu(null);
    flashCutNotice(`Cleared all clips on ${trackLabel} track (Ctrl+Z to undo).`);
  };

  const handleClearAllTimeline = () => {
    if (clipsRef.current.length === 0) {
      flashCutNotice('Timeline is already empty.');
      return;
    }
    const count = clipsRef.current.length;
    commitClips([]);
    setSelectedClipId(null);
    setSelectedKeyframe(null);
    setClipContextMenu(null);
    setPlayhead(0);
    flashCutNotice(`Cleared all ${count} timeline clips — press Ctrl+Z to restore.`);
  };

  const handleFreezeFrame = () => {
    const target =
      (selectedClip?.track === 'video' ? selectedClip : null) ||
      activeVideoClip ||
      clips.find((c) => c.track === 'video');
    if (!target) {
      flashCutNotice('Add or select a video clip first to create a Freeze Frame.');
      return;
    }

    // Try capturing exact current <video> frame onto canvas
    let capturedThumb = target.thumbnailSrc;
    const vid = videoRef.current;
    if (vid && target.mediaUrl && vid.videoWidth > 0) {
      try {
        const c = document.createElement('canvas');
        c.width = vid.videoWidth;
        c.height = vid.videoHeight;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          capturedThumb = c.toDataURL('image/jpeg', 0.85);
        }
      } catch {
        // Fallback to thumbnailSrc
      }
    }

    const freezeDur = 2.0;
    const insertAt =
      playhead > target.startSec + 0.15 && playhead < target.startSec + target.durationSec - 0.15
        ? Number(playhead.toFixed(2))
        : Number((target.startSec + target.durationSec).toFixed(2));

    let baseClips = clips;
    if (insertAt > target.startSec + 0.15 && insertAt < target.startSec + target.durationSec - 0.15) {
      const splitRes = splitClipAtTime(clips, target.id, insertAt);
      if (!splitRes.error) baseClips = splitRes.clips;
    }

    // Shift subsequent video clips right by freezeDur
    const shifted = baseClips.map((c) =>
      c.track === 'video' && c.startSec >= insertAt - 0.02
        ? { ...c, startSec: Number((c.startSec + freezeDur).toFixed(2)) }
        : c
    );

    const freezeClip: VideoClip = {
      id: `clip-freeze-${Date.now()}`,
      name: `${target.name} (Freeze)`,
      track: 'video',
      startSec: insertAt,
      durationSec: freezeDur,
      sourceStartSec: computeSourcePlaybackTime(target, insertAt),
      isFrozen: true,
      transition: 'none',
      color: '#38bdf8',
      label: `Freeze Frame (${freezeDur}s)`,
      thumbnailSrc: capturedThumb,
      mediaUrl: target.mediaUrl,
    };

    commitClips([...shifted, freezeClip]);
    setSelectedClipId(freezeClip.id);
    setInspectorTab('clip');
    flashCutNotice(`Inserted ${freezeDur}s Freeze Frame at ${formatTimecode(insertAt)}.`);
  };

  const handleDuplicateSelectedClip = () => {
    if (!selectedClip) return;
    const copy: VideoClip = {
      ...selectedClip,
      id: `clip-dup-${Date.now()}`,
      name: `${selectedClip.name} Copy`,
      startSec: Number((selectedClip.startSec + selectedClip.durationSec + 0.1).toFixed(1)),
    };
    commitClips([...clips, copy]);
    setSelectedClipId(copy.id);
    flashCutNotice(`Duplicated "${selectedClip.label}".`);
  };

  const handleImportSubtitles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const cues = parseSubtitles(String(reader.result || ''));
      if (cues.length === 0) {
        setSubtitleNotice('No valid SRT/VTT cues found in that file.');
        return;
      }
      const nonCaption = clips.filter((c) => c.track !== 'caption');
      const imported: VideoClip[] = cues.map((cue, idx) => ({
        id: `cap-imp-${Date.now()}-${idx}`,
        name: `Caption ${idx + 1}`,
        track: 'caption',
        startSec: cue.startSec,
        durationSec: cue.durationSec,
        color: '#f59e0b',
        label: cue.text,
      }));
      commitClips([...nonCaption, ...imported]);
      commitPatch({ captionsEnabled: true, captionText: cues[0].text });
      setSubtitleNotice(`Imported ${cues.length} caption cues from ${file.name}.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddOverlaySticker = (name: string, src: string, placement: OverlayPlacement = 'top-right') => {
    const newClip: VideoClip = {
      id: `clip-stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      track: 'text',
      startSec: Number(playhead.toFixed(1)),
      durationSec: 4.0,
      color: '#ec4899',
      label: name,
      overlaySrc: src,
      overlayPlacement: placement,
      overlayScale: 1,
    };
    commitClips([...clipsRef.current, newClip]);
    setSelectedClipId(newClip.id);
    setInspectorTab('clip');
    flashCutNotice(`Added "${name}" sticker overlay onto video at ${formatTimecode(playhead)}.`);
  };

  const handleAddVideoQrOverlay = async (qrText: string) => {
    const cleanText = qrText.trim() || 'https://cuttool.studio';
    try {
      const qrDataUrl = await generateScannableQrDataUrl(cleanText, '#0F172A', '#FFFFFF');
      handleAddOverlaySticker(
        `QR: ${cleanText.replace(/^https?:\/\//, '').slice(0, 18) || 'Scan'}`,
        qrDataUrl,
        'bottom-right'
      );
    } catch {
      flashCutNotice('Could not generate QR overlay.');
    }
  };

  const ingestFilesToMediaBin = async (
    fileList: FileList | File[],
    alsoAddToTimeline = true,
    dropOverride?: { track: VideoClip['track']; startSec: number }
  ) => {
    const rawFiles = Array.from(fileList);
    const files = rawFiles.filter(
      (file) =>
        file.type.startsWith('video/') ||
        /\.(mp4|mov|webm|mkv)$/i.test(file.name) ||
        file.type.startsWith('audio/') ||
        /\.(mp3|wav|m4a|ogg)$/i.test(file.name) ||
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif)$/i.test(file.name)
    );
    if (files.length === 0) {
      if (rawFiles.length > 0) {
        flashCutNotice('Choose MP4, MOV, WebM, PNG, JPG, MP3, or WAV files.');
      }
      return;
    }

    const abortController = new AbortController();
    importAbortRef.current = abortController;
    setIsImportingMedia(true);
    const importedItems: MediaBinItem[] = [];
    const firstFile = files[0];
    openVideoLoadingPopup(
      createVideoLoadingState('import-media', {
        title:
          files.length === 1
            ? `Opening "${firstFile.name.replace(/\.[^.]+$/, '')}"`
            : `Importing ${files.length} Media Files`,
        subtitle: 'Validating video format & preparing permanent studio storage…',
        fileName: firstFile.name,
        fileSizeLabel: formatMediaFileSize(firstFile.size),
        fileIndex: 0,
        fileCount: files.length,
        progress: 10,
        activeStepIndex: 0,
        cancellable: true,
      })
    );

    let wasCancelled = false;
    try {
      for (let idx = 0; idx < files.length; idx += 1) {
        if (abortController.signal.aborted) {
          wasCancelled = true;
          break;
        }
        const file = files[idx];
        const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/i.test(file.name);
        const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(file.name);
        const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
        const baseName = file.name.replace(/\.[^.]+$/, '');

        setVideoLoadingPopup((prev) =>
          prev
            ? {
                ...prev,
                title: `Opening "${baseName}"`,
                subtitle: isVideo
                  ? 'Saving HD video permanently so it survives browser refresh…'
                  : isAudio
                  ? 'Saving audio track to Studio Storage…'
                  : 'Importing visual asset to Media Bin…',
                fileName: file.name,
                fileSizeLabel: formatMediaFileSize(file.size),
                transferLabel: `0 B / ${formatMediaFileSize(file.size)}`,
                fileIndex: idx,
                fileCount: files.length,
                thumbnailSrc: undefined,
                durationLabel: undefined,
                resolutionLabel: undefined,
                progress: computeMultiFileProgress(idx, files.length, 14),
                activeStepIndex: 1,
              }
            : prev
        );

        // Permanently persist to local Express /uploads/media/ (or IndexedDB fallback) with live XHR progress!
        const persisted = await persistMediaFile(file, {
          signal: abortController.signal,
          onProgress: ({ percent, loadedBytes, totalBytes }) => {
            const globalPct = computeMultiFileProgress(
              idx,
              files.length,
              mapUploadProgressToStage(percent)
            );
            setVideoLoadingPopup((prev) =>
              prev
                ? {
                    ...prev,
                    progress: globalPct,
                    activeStepIndex: 1,
                    transferLabel: formatTransferProgress(loadedBytes, totalBytes),
                  }
                : prev
            );
          },
        });
        if (isVaultMediaUrl(persisted.persistentUrl)) {
          setVaultBlobUrls((prev) => ({ ...prev, [persisted.persistentUrl]: persisted.playbackUrl }));
        }

        setVideoLoadingPopup((prev) =>
          prev
            ? {
                ...prev,
                subtitle: isVideo
                  ? 'Decoding video frames, resolution & preview thumbnail…'
                  : isAudio
                  ? 'Analyzing audio duration & waveform…'
                  : 'Preparing image frame & dimensions…',
                progress: computeMultiFileProgress(idx, files.length, 76),
                activeStepIndex: 2,
              }
            : prev
        );

        let durationSec = isImage ? 4.5 : 6;
        let thumbnailSrc: string | undefined = isImage ? persisted.persistentUrl : undefined;
        let finalMediaUrl: string | undefined =
          isVideo || isAudio ? persisted.persistentUrl : undefined;
        let width: number | undefined;
        let height: number | undefined;

        if (isVideo) {
          const probed = await probeVideoFile(persisted.playbackUrl);
          durationSec = probed.durationSec;
          thumbnailSrc = probed.thumbnailSrc;
          width = probed.width;
          height = probed.height;
        } else if (isImage) {
          const dims = await probeImageDimensions(persisted.playbackUrl);
          width = dims.width;
          height = dims.height;
          if (persisted.storedIn !== 'server' && file.size < 4 * 1024 * 1024) {
            thumbnailSrc = await new Promise<string>((resolve) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || persisted.playbackUrl));
              r.onerror = () => resolve(persisted.playbackUrl);
              r.readAsDataURL(file);
            });
          }
        } else if (isAudio) {
          durationSec = await probeAudioFile(persisted.playbackUrl);
        }

        setVideoLoadingPopup((prev) =>
          prev
            ? {
                ...prev,
                subtitle: 'Adding decoded clip to Timeline & Media Bin…',
                thumbnailSrc: thumbnailSrc || prev.thumbnailSrc,
                durationLabel: formatVideoDurationBadge(durationSec),
                resolutionLabel: width && height ? `${width} × ${height}` : undefined,
                progress: computeMultiFileProgress(idx, files.length, 94),
                activeStepIndex: 3,
              }
            : prev
        );

        importedItems.push({
          id: `bin-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          name: file.name,
          kind: isVideo ? 'video' : isAudio ? 'audio' : 'image',
          mediaUrl: finalMediaUrl,
          thumbnailSrc,
          durationSec,
          width,
          height,
          fileSizeBytes: file.size,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        wasCancelled = true;
      }
    } finally {
      setIsImportingMedia(false);
      if (importAbortRef.current === abortController) {
        importAbortRef.current = null;
      }
    }

    if (wasCancelled) {
      dismissVideoLoadingPopup();
      return;
    }

    if (importedItems.length === 0) {
      dismissVideoLoadingPopup();
      flashCutNotice('Choose MP4, MOV, WebM, PNG, JPG, MP3, or WAV files.');
      return;
    }

    // Always store imported files in the persistent CapCut Media Bin!
    setMediaBin((prev) => [...importedItems, ...prev]);

    if (!alsoAddToTimeline) {
      finishVideoLoadingPopup(
        importedItems.length === 1
          ? `"${importedItems[0].name}" saved to Media Bin!`
          : `${importedItems.length} files saved to Media Bin!`,
        520
      );
      flashCutNotice(
        importedItems.length === 1
          ? `Imported "${importedItems[0].name}" to Media Bin — click + or drag onto Timeline!`
          : `Imported ${importedItems.length} files to Media Bin — click + Add All or drag onto Timeline!`
      );
      return;
    }

    const hadVideoBefore = clipsRef.current.some((c) => c.track === 'video');
    let nextClips = [...clipsRef.current];
    let firstAdded: VideoClip | null = null;

    for (let i = 0; i < importedItems.length; i += 1) {
      const item = importedItems[i];
      const built = buildClipFromMediaBinItem(nextClips, item, {
        mode: dropOverride && i === 0 ? 'drop' : 'append',
        dropStartSec: dropOverride && i === 0 ? dropOverride.startSec : undefined,
        targetTrack: dropOverride && i === 0 ? dropOverride.track : undefined,
        addTransition: importedItems.length > 1,
      });
      nextClips = [...nextClips, built];
      if (!firstAdded) firstAdded = built;
    }

    commitClips(nextClips);
    if (firstAdded) {
      setSelectedClipId(firstAdded.id);
      setPlayhead(firstAdded.startSec);
    }
    setInspectorTab('clip');

    // CapCut Auto-Aspect Match on first real video!
    const firstVisual = importedItems.find((m) => m.kind === 'video' && m.width && m.height);
    if (!hadVideoBefore && firstVisual?.width && firstVisual?.height) {
      const matched = detectBestAspectRatio(firstVisual.width, firstVisual.height);
      if (matched !== aspectRatio) {
        handleChangeAspectRatio(matched);
      }
    }

    finishVideoLoadingPopup(
      importedItems.length === 1 && firstAdded
        ? `"${firstAdded.name}" (${firstAdded.durationSec}s) ready on Timeline!`
        : `${importedItems.length} clips ready on Timeline!`,
      540
    );

    flashCutNotice(
      importedItems.length === 1 && firstAdded
        ? `Added "${firstAdded.name}" (${firstAdded.durationSec}s) to Timeline & Media Bin!`
        : `Added ${importedItems.length} clips to Timeline & Media Bin!`
    );
  };

  const handleAddBinItemToTimeline = (
    item: MediaBinItem,
    mode: MediaPlacementMode,
    dropOpts?: { track: VideoClip['track']; startSec: number }
  ) => {
    const hadVideoBefore = clipsRef.current.some((c) => c.track === 'video');
    const built = buildClipFromMediaBinItem(clipsRef.current, item, {
      mode,
      playheadSec: playhead,
      dropStartSec: dropOpts?.startSec,
      targetTrack: dropOpts?.track,
      addTransition: mode === 'append',
    });
    commitClips([...clipsRef.current, built]);
    setSelectedClipId(built.id);
    setPlayhead(built.startSec);
    setInspectorTab('clip');

    if (item.kind === 'video') {
      openVideoLoadingPopup(
        createVideoLoadingState('open-clip', {
          title: `Opening "${item.name.replace(/\.[^.]+$/, '')}"`,
          subtitle: 'Loading video stream, decoding preview frame & syncing timeline…',
          fileName: item.name,
          fileSizeLabel: formatMediaFileSize(item.fileSizeBytes),
          durationLabel: formatVideoDurationBadge(item.durationSec),
          resolutionLabel: item.width && item.height ? `${item.width} × ${item.height}` : undefined,
          thumbnailSrc: item.thumbnailSrc,
          progress: 26,
        })
      );
    }

    if (!hadVideoBefore && built.track === 'video' && item.width && item.height) {
      const matched = detectBestAspectRatio(item.width, item.height);
      if (matched !== aspectRatio) {
        handleChangeAspectRatio(matched);
      }
    }

    if (mode === 'overlay') {
      flashCutNotice(`Added "${item.name}" as PIP Overlay at ${formatTimecode(built.startSec)}!`);
    } else if (mode === 'extract-audio') {
      flashCutNotice(`Extracted audio from "${item.name}" onto Audio track!`);
    } else if (mode === 'drop') {
      flashCutNotice(`Dropped "${item.name}" onto ${built.track} track at ${formatTimecode(built.startSec)}!`);
    } else {
      flashCutNotice(`Added "${item.name}" (${built.durationSec}s) to Timeline!`);
    }
  };

  const handleBatchAddBinToTimeline = (items: MediaBinItem[]) => {
    if (items.length === 0) return;
    const hadVideoBefore = clipsRef.current.some((c) => c.track === 'video');
    const next = batchAppendMediaItemsToTimeline(clipsRef.current, items, true);
    commitClips(next);
    const firstNew = next[clipsRef.current.length];
    if (firstNew) {
      setSelectedClipId(firstNew.id);
      setPlayhead(firstNew.startSec);
    }
    const firstVid = items.find((m) => m.kind === 'video' && m.width && m.height);
    if (!hadVideoBefore && firstVid?.width && firstVid?.height) {
      const matched = detectBestAspectRatio(firstVid.width, firstVid.height);
      if (matched !== aspectRatio) handleChangeAspectRatio(matched);
    }
    setInspectorTab('clip');
    flashCutNotice(`Added all ${items.length} Media Bin clips to Timeline with smooth crossfades!`);
  };

  const handleRemoveBinItem = (itemId: string) => {
    setMediaBin((prev) => prev.filter((m) => m.id !== itemId));
    flashCutNotice('Removed item from Media Bin.');
  };

  const ingestTimelineMediaFiles = async (fileList: FileList | File[]) => {
    await ingestFilesToMediaBin(fileList, true);
  };

  const handleUploadTimelineMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await ingestFilesToMediaBin(files, true);
    }
    e.target.value = '';
  };

  const handleDownloadWavMix = () => {
    const wavBytes = buildWavMixBuffer(liveDraft, Math.min(12, totalDuration));
    const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectTitle.replace(/\s+/g, '-').toLowerCase()}-mix.wav`;
    a.click();
    URL.revokeObjectURL(url);
    flashCutNotice('Exported WAV audio mix.');
  };

  const handleToggleBeatMarker = () => {
    const res = toggleTimelineMarker(timelineMarkers, playhead);
    setTimelineMarkers(res.markers);
    flashCutNotice(
      res.action === 'added'
        ? `Added marker "${res.marker.label}" at ${formatTimecode(res.marker.timeSec)} (M)`
        : `Removed marker at ${formatTimecode(res.marker.timeSec)}`
    );
  };

  const handleCaptureCurrentFrame = () => {
    if (!onCaptureFrameToDesign) return;
    const vid = videoRef.current;
    if (vid && vid.videoWidth > 0 && activeVideoClip?.mediaUrl) {
      try {
        const c = document.createElement('canvas');
        c.width = vid.videoWidth;
        c.height = vid.videoHeight;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          onCaptureFrameToDesign(c.toDataURL('image/png'), `${activeVideoClip.label} Frame`);
          return;
        }
      } catch {
        // fall through to thumbnail
      }
    }
    if (activeVideoClip?.thumbnailSrc) {
      onCaptureFrameToDesign(activeVideoClip.thumbnailSrc, `${activeVideoClip.label} Cover`);
      return;
    }
    flashCutNotice('Move playhead onto a video or photo clip first to capture a frame.');
  };

  const handleUpdateClipColorAdjust = (
    clipId: string,
    patch: Partial<ClipColorAdjust>,
    commitToUndo = false
  ) => {
    const next = clips.map((c) =>
      c.id === clipId
        ? { ...c, colorAdjust: { ...DEFAULT_CLIP_COLOR_ADJUST, ...(c.colorAdjust || {}), ...patch } }
        : c
    );
    if (commitToUndo) commitClips(next);
    else onChangeClips(next);
  };

  const handleExportCutWebm = async () => {
    setIsPlaying(false);
    if (onOpenVideoExportModal) {
      onOpenVideoExportModal({
        aspectRatio,
        filterCss: activeStageFilterCss,
        canvasBgMode: activeCanvasBgPreset.mode,
        canvasBgValue: activeCanvasBgPreset.value,
        effectOverlayStyle: activeEffectPreset?.overlayStyle || 'none',
      });
      return;
    }
    if (exportingVideoPct !== null) return;
    setExportingVideoPct(1);
    try {
      const fileName = await exportCutTimelineToWebm({
        clips,
        editorState: liveDraft,
        aspectRatio,
        filterCss: activeStageFilterCss,
        canvasBgMode: activeCanvasBgPreset.mode,
        canvasBgValue: activeCanvasBgPreset.value,
        effectOverlayStyle: activeEffectPreset?.overlayStyle || 'none',
        projectTitle,
        targetDurationSec,
        onProgress: (pct) => setExportingVideoPct(pct),
      });
      flashCutNotice(`Downloaded cut video "${fileName}"!`);
    } catch (err) {
      flashCutNotice(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setTimeout(() => setExportingVideoPct(null), 500);
    }
  };

  const handleExportVersion = () => {
    const snapshot = createImmutableExportSnapshot(exportHistory, present, projectTitle);
    onAddExportSnapshot?.(snapshot);
    setInspectorTab('exports');
    flashCutNotice(`Saved immutable Export v${snapshot.version}.`);
  };

  const handleRemoveKeyframeById = (clipId: string, kfId: string) => {
    const target = clipsRef.current.find((c) => c.id === clipId);
    const removedKf = target?.keyframes?.find((k) => k.id === kfId);
    if (!target || !removedKf) {
      setSelectedKeyframe(null);
      return;
    }
    commitClips(
      clipsRef.current.map((c) =>
        c.id === clipId
          ? { ...c, keyframes: (c.keyframes || []).filter((k) => k.id !== kfId) }
          : c
      )
    );
    setSelectedKeyframe(null);
    flashCutNotice(
      `Removed Keyframe ◆ at ${formatTimecode(target.startSec + removedKf.timeSec)} (Ctrl+Z to undo).`
    );
  };

  const handleClearAllKeyframesOnClip = (clipId: string) => {
    commitClips(
      clipsRef.current.map((c) => (c.id === clipId ? { ...c, keyframes: [] } : c))
    );
    setSelectedKeyframe(null);
    flashCutNotice('Cleared all keyframes ◆ on clip (Ctrl+Z to undo).');
  };

  const handleToggleKeyframeAtPlayhead = (explicitClip?: VideoClip) => {
    if (
      selectedKeyframe &&
      (!explicitClip || selectedKeyframe.clipId === explicitClip.id)
    ) {
      const selTarget = clipsRef.current.find((c) => c.id === selectedKeyframe.clipId);
      if (selTarget?.keyframes?.some((k) => k.id === selectedKeyframe.kfId)) {
        handleRemoveKeyframeById(selectedKeyframe.clipId, selectedKeyframe.kfId);
        return;
      }
      setSelectedKeyframe(null);
    }

    const target =
      explicitClip ||
      (selectedClip && (selectedClip.track === 'video' || selectedClip.track === 'text' || selectedClip.track === 'overlay')
        ? selectedClip
        : activeVideoClip);
    if (!target) {
      flashCutNotice('Select a Video or Overlay clip to add a Keyframe ◆.');
      return;
    }
    const localT = Number(Math.max(0, Math.min(target.durationSec, playhead - target.startSec)).toFixed(2));
    const existing = findKeyframeAtTime(target.keyframes, localT, 0.25);
    if (existing) {
      handleRemoveKeyframeById(target.id, existing.id);
      return;
    }
    const curVal = interpolateClipKeyframes(target.keyframes, localT);
    const nextKfs = upsertClipKeyframe(
      target.keyframes,
      {
        id: `kf-${Date.now()}`,
        timeSec: localT,
        scale: curVal.scale,
        xPercent: curVal.xPercent,
        yPercent: curVal.yPercent,
        rotationDeg: curVal.rotationDeg,
        opacity: curVal.opacity,
        easing: 'smooth',
      },
      target.durationSec
    );
    commitClips(clips.map((c) => (c.id === target.id ? { ...c, keyframes: nextKfs } : c)));
    setSelectedClipId(target.id);
    setInspectorTab('clip');
    flashCutNotice(`Added Keyframe ◆ (${Math.round(curVal.scale * 100)}% scale) — click any ◆ to move or remove!`);
  };

  const handleUpdateClipKeyframeValue = (
    clip: VideoClip,
    patch: Partial<{
      scale: number;
      xPercent: number;
      yPercent: number;
      rotationDeg: number;
      opacity: number;
      easing: TransitionEasing;
    }>,
    commitToUndo = false
  ) => {
    const localT = Number(Math.max(0, Math.min(clip.durationSec, playhead - clip.startSec)).toFixed(2));
    const curVal = interpolateClipKeyframes(clip.keyframes, localT);
    const existingKf = findKeyframeAtTime(clip.keyframes, localT, 0.12);
    const nextKfs = upsertClipKeyframe(
      clip.keyframes,
      {
        id: `kf-${Date.now()}`,
        timeSec: localT,
        scale: patch.scale ?? curVal.scale,
        xPercent: patch.xPercent ?? curVal.xPercent,
        yPercent: patch.yPercent ?? curVal.yPercent,
        rotationDeg: patch.rotationDeg ?? curVal.rotationDeg,
        opacity: patch.opacity ?? curVal.opacity,
        easing: patch.easing ?? existingKf?.easing ?? 'smooth',
      },
      clip.durationSec
    );
    const nextAll = clips.map((c) => (c.id === clip.id ? { ...c, keyframes: nextKfs } : c));
    if (commitToUndo) commitClips(nextAll);
    else onChangeClips(nextAll);
  };

  // CapCut / Premiere Pro Keyboard Shortcuts (V, B, S/Ctrl+B, Q, W, F, N, Shift+K, Alt+Up/Down Key Scale, Shift+Del, Ctrl+Z/Y, Space, J/K/L)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'z' && !e.shiftKey) {
        if (clipPast.length > 0) {
          e.preventDefault();
          handleUndoClips();
        } else if (canUndo) {
          e.preventDefault();
          undo();
        }
      } else if ((mod && e.shiftKey && lower === 'z') || (mod && lower === 'y')) {
        if (clipFuture.length > 0) {
          e.preventDefault();
          handleRedoClips();
        } else if (canRedo) {
          e.preventDefault();
          redo();
        }
      } else if (e.code === 'Space' || (!mod && !e.shiftKey && lower === 'k')) {
        e.preventDefault();
        handleTogglePlay();
      } else if (!mod && lower === 'v') {
        e.preventDefault();
        setTimelineTool('select');
      } else if (!mod && lower === 'b') {
        e.preventDefault();
        setTimelineTool((t) => (t === 'razor' ? 'select' : 'razor'));
      } else if ((mod && lower === 'b') || (!mod && lower === 's')) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (!mod && (lower === 'q' || e.key === '[')) {
        e.preventDefault();
        handleTrimLeftQ();
      } else if (!mod && (lower === 'w' || e.key === ']')) {
        e.preventDefault();
        handleTrimRightW();
      } else if (!mod && lower === 'f') {
        e.preventDefault();
        handleFreezeFrame();
      } else if (!mod && lower === 'n') {
        e.preventDefault();
        setSnapEnabled((s) => !s);
      } else if (!mod && !e.shiftKey && lower === 'm') {
        e.preventDefault();
        handleToggleBeatMarker();
      } else if (!mod && lower === 'j') {
        e.preventDefault();
        setPlayhead((p) => Math.max(0, Number((p - 1).toFixed(1))));
      } else if (!mod && lower === 'l') {
        e.preventDefault();
        setPlayhead((p) => Math.min(totalDuration, Number((p + 1).toFixed(1))));
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        // Direct Keyboard Keyframe Scale (Alt+Up = +10%, Alt+Down = -10% at Playhead!)
        e.preventDefault();
        const target =
          selectedClip &&
          (selectedClip.track === 'video' || selectedClip.track === 'text' || selectedClip.track === 'overlay')
            ? selectedClip
            : activeVideoClip;
        if (target) {
          const localT = Math.max(0, Math.min(target.durationSec, playhead - target.startSec));
          const curScale = interpolateClipKeyframes(target.keyframes, localT).scale;
          const delta = e.key === 'ArrowUp' ? 0.1 : -0.1;
          const nextScale = Number(Math.max(0.3, Math.min(3, curScale + delta)).toFixed(2));
          handleUpdateClipKeyframeValue(target, { scale: nextScale }, true);
          flashCutNotice(`Key Scale ◆ ${Math.round(nextScale * 100)}% at ${formatTimecode(playhead)}`);
        }
      } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        // Jump straight to Previous / Next Keyframe ◆
        e.preventDefault();
        const target =
          selectedClip &&
          (selectedClip.track === 'video' || selectedClip.track === 'text' || selectedClip.track === 'overlay')
            ? selectedClip
            : activeVideoClip;
        const kfs = target?.keyframes || [];
        if (target && kfs.length > 0) {
          const localT = playhead - target.startSec;
          const next =
            e.key === 'ArrowLeft'
              ? [...kfs].reverse().find((k) => k.timeSec < localT - 0.12)
              : kfs.find((k) => k.timeSec > localT + 0.12);
          if (next) {
            setPlayhead(Number((target.startSec + next.timeSec).toFixed(2)));
            flashCutNotice(`Jumped to Keyframe ◆ (${Math.round(next.scale * 100)}%)`);
          }
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 0.1;
        setPlayhead((p) => Math.max(0, Number((p - step).toFixed(1))));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 0.1;
        setPlayhead((p) => Math.min(totalDuration, Number((p + step).toFixed(1))));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlayhead(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlayhead(contentEndSec || totalDuration);
      } else if (!mod && e.shiftKey && lower === 'm') {
        e.preventDefault();
        commitEdit({ ...liveDraft, voiceoverMuted: !liveDraft.voiceoverMuted });
      } else if (!mod && lower === 'c') {
        e.preventDefault();
        commitEdit({ ...liveDraft, captionsEnabled: !liveDraft.captionsEnabled });
      } else if (e.key === 'Escape' && selectedKeyframe) {
        e.preventDefault();
        setSelectedKeyframe(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedKeyframe) {
        e.preventDefault();
        handleRemoveKeyframeById(selectedKeyframe.clipId, selectedKeyframe.kfId);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const targetToDelete = resolveTargetClipForDelete(
          clipsRef.current,
          selectedClipId,
          playhead
        );
        if (!targetToDelete) return;
        e.preventDefault();
        // If playhead is parked directly on a keyframe diamond of this clip, delete ONLY that keyframe first (CapCut behavior)
        const localT = playhead - targetToDelete.startSec;
        const kfUnderPlayhead = findKeyframeAtTime(targetToDelete.keyframes, localT, 0.16);
        if (kfUnderPlayhead && !e.shiftKey) {
          handleRemoveKeyframeById(targetToDelete.id, kfUnderPlayhead.id);
          return;
        }
        handleDeleteClipById(targetToDelete.id, e.shiftKey);
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        stepTimelineZoom('in');
      } else if (e.key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        stepTimelineZoom('out');
      } else if (!mod && e.shiftKey && lower === 'k') {
        e.preventDefault();
        handleToggleKeyframeAtPlayhead();
      } else if (!mod && e.shiftKey && lower === 'z') {
        e.preventDefault();
        fitTimelineToDuration(effectiveDurationSec);
      } else if (mod && e.key === '0') {
        e.preventDefault();
        applyTimelineZoom(TIMELINE_DEFAULT_PX_PER_SEC);
        applyMonitorZoom(1);
      } else if (mod && e.shiftKey && lower === 'r') {
        e.preventDefault();
        resetToLastExport();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleApplyKeyframePreset = (clip: VideoClip, preset: KeyframePresetId) => {
    const nextKfs = buildKeyframePreset(preset, clip.durationSec);
    commitClips(clips.map((c) => (c.id === clip.id ? { ...c, keyframes: nextKfs } : c)));
    setPlayhead(clip.startSec);
    setIsPlaying(true);
    audioEngine.unlock();
    flashCutNotice(`Applied "${preset}" Keyframe Scale animation (${nextKfs.length} ◆) ▶`);
  };

  const startDragKeyframeDiamond = (
    e: React.MouseEvent,
    clip: VideoClip,
    kfId: string,
    origLocalTime: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const diamondRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setSelectedKeyframe({
      clipId: clip.id,
      kfId,
      anchorX: diamondRect.left + diamondRect.width / 2,
      anchorY: diamondRect.top,
    });
    setPlayhead(Number((clip.startSec + origLocalTime).toFixed(2)));
    if (e.button !== 0) return;

    const startX = e.clientX;
    const baseKeyframes = clip.keyframes || [];
    let latestKeyframes = baseKeyframes;
    let moved = false;

    const raf = createRafCoalescer<number>((clientX) => {
      const deltaSec = (clientX - startX) / pxPerSecRef.current;
      if (!moved && Math.abs(deltaSec) < 0.03) return;
      moved = true;
      const nextLocal = Number(
        Math.max(0, Math.min(clip.durationSec, origLocalTime + deltaSec)).toFixed(2)
      );
      setPlayhead(Number((clip.startSec + nextLocal).toFixed(2)));
      setSelectedKeyframe({
        clipId: clip.id,
        kfId,
        anchorX: clientX,
        anchorY: diamondRect.top,
      });
      setDragHudText(`Keyframe ◆ · ${formatTimecode(clip.startSec + nextLocal)}`);
      latestKeyframes = baseKeyframes
        .map((k) => (k.id === kfId ? { ...k, timeSec: nextLocal } : k))
        .sort((a, b) => a.timeSec - b.timeSec);
      setLiveClipPatches({ [clip.id]: { keyframes: latestKeyframes } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule(ev.clientX);

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragHudText(null);
      setLiveClipPatches(null);
      if (moved) {
        commitClips(
          clipsRef.current.map((c) =>
            c.id === clip.id ? { ...c, keyframes: latestKeyframes } : c
          )
        );
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleAddCreditsRoll = () => {
    const endOfVideo = clips
      .filter((c) => c.track === 'video')
      .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
    const startSec = Number(Math.max(0, endOfVideo > 0 ? endOfVideo - 0.5 : playhead).toFixed(1));
    const creditsDur = 8;

    const backdropClip: VideoClip = {
      id: `clip-cred-bg-${Date.now()}`,
      name: 'Credits Backdrop',
      track: 'video',
      startSec,
      durationSec: creditsDur,
      transition: 'fade',
      outTransition: 'fade',
      transitionDurationSec: 0.9,
      transitionEasing: 'smooth',
      color: '#1e1b4b',
      label: 'End Credits Scene',
    };
    const creditsClip: VideoClip = {
      id: `clip-credits-${Date.now() + 1}`,
      name: 'End Credits Roll',
      track: 'text',
      startSec,
      durationSec: creditsDur,
      color: '#a855f7',
      label: 'End Credits Roll',
      overlayPlacement: 'center',
      overlayScale: 1,
      overlayColor: '#F8FAFC',
      overlayFontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
      overlayAnimation: 'credits-roll',
      creditsLines: [...DEFAULT_CREDITS_LINES],
    };

    commitClips([...clips, backdropClip, creditsClip]);
    setSelectedClipId(creditsClip.id);
    setInspectorTab('clip');
    setPlayhead(startSec);
    flashCutNotice('Added animated End Credits Roll! Edit credits lines on the right.');
  };

  const handlePreviewClipAnimation = (clip: VideoClip) => {
    const previewStart = Math.max(0, Number((clip.startSec - 0.35).toFixed(2)));
    audioEngine.unlock();
    setSelectedClipId(clip.id);
    setPlayhead(previewStart);
    setIsPlaying(true);
    flashCutNotice(`Previewing "${clip.transition || clip.overlayAnimation || 'cut'}" animation ▶`);
  };

  const handleApplyTransitionToAllCuts = (sourceClip: VideoClip) => {
    const tr = sourceClip.transition || 'fade';
    const dur = sourceClip.transitionDurationSec ?? 0.6;
    const easing = sourceClip.transitionEasing ?? 'smooth';
    const outTr = sourceClip.outTransition ?? 'none';
    const sortedVideos = clips
      .filter((c) => c.track === 'video')
      .sort((a, b) => a.startSec - b.startSec);
    const firstId = sortedVideos[0]?.id;

    commitClips(
      clips.map((c) => {
        if (c.track !== 'video') return c;
        return {
          ...c,
          transition: c.id === firstId ? (c.transition || 'fade') : tr,
          outTransition: outTr,
          transitionDurationSec: dur,
          transitionEasing: easing,
        };
      })
    );
    flashCutNotice(`Applied "${tr}" animation (${dur.toFixed(1)}s) to all video cuts!`);
  };

  const handleChangeAspectRatio = (nextRatio: VideoAspectRatio) => {
    if (nextRatio === aspectRatio) return;
    setAspectRatio(nextRatio);
    setIsMorphingSize(true);
    if (sizeMorphTimerRef.current) window.clearTimeout(sizeMorphTimerRef.current);
    sizeMorphTimerRef.current = window.setTimeout(() => setIsMorphingSize(false), 460);
    flashCutNotice(`Animated video size → ${ASPECT_RATIO_META[nextRatio].pixels}`);
  };

  const handleAddClip = (
    track: VideoClip['track'],
    customLabel?: string,
    customDur?: number,
    customColor?: string
  ) => {
    const existingEnd = clips
      .filter((c) => c.track === track)
      .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
    const colors: Record<VideoClip['track'], string> = {
      video: '#6366f1',
      overlay: '#8b5cf6',
      text: '#ec4899',
      caption: '#f59e0b',
      audio: '#10b981',
      sfx: '#06b6d4',
    };
    const newClip: VideoClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: customLabel || (track === 'sfx' ? 'Sound Effect' : `New ${track}`),
      track,
      startSec: Number(existingEnd.toFixed(1)),
      durationSec: customDur ?? (track === 'sfx' ? 1.2 : 3.0),
      sourceStartSec: 0,
      transition: 'none',
      color: customColor || colors[track],
      label:
        customLabel ||
        (track === 'caption'
          ? liveDraft.captionText
          : track === 'sfx'
            ? 'Whoosh / Pop SFX'
            : track === 'text'
              ? 'BOLD HEADLINE'
              : `Scene ${clips.filter((c) => c.track === 'video').length + 1}`),
      speed: 1,
      volume: track === 'audio' ? liveDraft.backgroundMusicVolume : liveDraft.voiceoverVolume,
    };
    commitClips([...clips, newClip]);
    setSelectedClipId(newClip.id);
    setInspectorTab('clip');
  };

  const handleGenerateCaptions = async () => {
    setGeneratingCaptions(true);
    try {
      const data = await apiPost<{
        captions?: Array<{ startSec: number; durationSec: number; text: string }>;
      }>('/api/ai/captions', { topic: projectTitle, durationSec: totalDuration });
      const nonCaption = clips.filter((c) => c.track !== 'caption');
      const generated: VideoClip[] = (data.captions || []).map((cap, idx) => ({
        id: `cap-${Date.now()}-${idx}`,
        name: `Caption ${idx + 1}`,
        track: 'caption' as const,
        startSec: cap.startSec,
        durationSec: cap.durationSec,
        color: '#f59e0b',
        label: cap.text,
      }));
      commitClips([...nonCaption, ...generated]);
      if (generated[0]) commitPatch({ captionsEnabled: true, captionText: generated[0].label });
    } catch {
      const nonCaption = clips.filter((c) => c.track !== 'caption');
      commitClips([
        ...nonCaption,
        {
          id: `cap-${Date.now()}-1`,
          name: 'Caption 1',
          track: 'caption',
          startSec: 0.4,
          durationSec: 4.5,
          color: '#f59e0b',
          label: `Introducing ${projectTitle}.`,
        },
        {
          id: `cap-${Date.now()}-2`,
          name: 'Caption 2',
          track: 'caption',
          startSec: 5.0,
          durationSec: 5.0,
          color: '#f59e0b',
          label: 'Crafted for everyday studio quality.',
        },
      ]);
    } finally {
      setGeneratingCaptions(false);
    }
  };

  const collectSnapTargets = (excludeClipId: string): number[] => {
    const targets: number[] = [0, playhead, ...timelineMarkers.map((m) => m.timeSec)];
    for (const c of clipsRef.current) {
      if (c.id === excludeClipId) continue;
      targets.push(c.startSec, Number((c.startSec + c.durationSec).toFixed(2)));
    }
    return targets;
  };

  const startScrubRuler = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = rulerRef.current;
    if (!el) return;
    const updateFromClientX = (clientX: number) => {
      const rect = el.getBoundingClientRect();
      const sec = Math.max(0, Math.min(totalDuration, (clientX - rect.left) / pxPerSec));
      setPlayhead(Number(sec.toFixed(1)));
    };
    updateFromClientX(e.clientX);
    const raf = createRafCoalescer<number>(updateFromClientX);
    const onMove = (ev: MouseEvent) => raf.schedule(ev.clientX);
    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startDragClip = (e: React.MouseEvent, clip: VideoClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    // If Razor (Cut Blade) tool is active, slice immediately where clicked!
    if (timelineTool === 'razor') {
      const rect = e.currentTarget.getBoundingClientRect();
      const relPx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const clickSec = clip.startSec + relPx / pxPerSec;
      handleRazorSliceClip(clip, clickSec);
      return;
    }

    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const startX = e.clientX;
    const origStart = clip.startSec;
    const snapTargets = collectSnapTargets(clip.id);
    let moved = false;
    let latestStart = origStart;

    const raf = createRafCoalescer<number>((clientX) => {
      const deltaSec = (clientX - startX) / pxPerSec;
      if (!moved && Math.abs(deltaSec) < 0.06) return;
      moved = true;
      const rawStart = Math.max(0, origStart + deltaSec);
      let nextStart = Number(rawStart.toFixed(2));

      if (snapEnabled) {
        const startSnap = snapTimeToTargets(rawStart, snapTargets, 0.25);
        const endSnap = snapTimeToTargets(rawStart + clip.durationSec, snapTargets, 0.25);
        if (startSnap.snappedTo !== null) {
          nextStart = startSnap.snappedSec;
          setSnapGuideSec(startSnap.snappedTo);
        } else if (endSnap.snappedTo !== null) {
          nextStart = Math.max(0, Number((endSnap.snappedSec - clip.durationSec).toFixed(2)));
          setSnapGuideSec(endSnap.snappedTo);
        } else {
          setSnapGuideSec(null);
        }
      } else {
        setSnapGuideSec(null);
      }

      latestStart = nextStart;
      setDragHudText(`Move · ${formatTimecode(nextStart)}`);
      setLiveClipPatches({ [clip.id]: { startSec: nextStart } });
    });

    const onMove = (ev: MouseEvent) => raf.schedule(ev.clientX);

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setSnapGuideSec(null);
      setDragHudText(null);
      setLiveClipPatches(null);
      if (moved) {
        commitClips(
          clipsRef.current.map((c) => (c.id === clip.id ? { ...c, startSec: latestStart } : c))
        );
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // CapCut Direct Left/Right Edge Trim Handle Drag!
  const startTrimClipEdge = (e: React.MouseEvent, clip: VideoClip, edge: 'left' | 'right') => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const startX = e.clientX;
    const origStart = clip.startSec;
    const origDur = clip.durationSec;
    const baseClips = clipsRef.current;
    const snapTargets = collectSnapTargets(clip.id);
    let trimmed = false;
    let latestUpdatedClips: VideoClip[] | null = null;

    const raf = createRafCoalescer<number>((clientX) => {
      const deltaSec = (clientX - startX) / pxPerSec;
      if (!trimmed && Math.abs(deltaSec) < 0.04) return;
      trimmed = true;

      if (edge === 'left') {
        const rawStart = origStart + deltaSec;
        const snap = snapEnabled
          ? snapTimeToTargets(rawStart, snapTargets, 0.22)
          : { snappedSec: rawStart, snappedTo: null };
        setSnapGuideSec(snap.snappedTo);
        const updated = trimClipLeft(baseClips, clip.id, snap.snappedSec);
        latestUpdatedClips = updated;
        const nextClip = updated.find((c) => c.id === clip.id);
        if (nextClip) {
          setDragHudText(`Trim In · ${formatTimecode(nextClip.startSec)} (${nextClip.durationSec}s)`);
          setLiveClipPatches({
            [clip.id]: {
              startSec: nextClip.startSec,
              durationSec: nextClip.durationSec,
              sourceStartSec: nextClip.sourceStartSec,
            },
          });
        }
      } else {
        const rawEnd = origStart + origDur + deltaSec;
        const snap = snapEnabled
          ? snapTimeToTargets(rawEnd, snapTargets, 0.22)
          : { snappedSec: rawEnd, snappedTo: null };
        setSnapGuideSec(snap.snappedTo);
        const desiredDur = snap.snappedSec - origStart;
        const updated = trimClipRight(baseClips, clip.id, desiredDur);
        latestUpdatedClips = updated;
        const nextClip = updated.find((c) => c.id === clip.id);
        if (nextClip) {
          setDragHudText(`Trim Out · ${nextClip.durationSec}s`);
          setLiveClipPatches({ [clip.id]: { durationSec: nextClip.durationSec } });
        }
      }
    });

    const onMove = (ev: MouseEvent) => raf.schedule(ev.clientX);

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setSnapGuideSec(null);
      setDragHudText(null);
      setLiveClipPatches(null);
      if (trimmed && latestUpdatedClips) {
        commitClips(latestUpdatedClips);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const tracks: { id: VideoClip['track']; label: string; dot: string }[] = [
    { id: 'video', label: 'Video', dot: '#6366f1' },
    { id: 'text', label: 'Overlay', dot: '#ec4899' },
    { id: 'caption', label: 'Captions', dot: '#f59e0b' },
    { id: 'audio', label: 'Audio', dot: '#10b981' },
    { id: 'sfx', label: 'Sound FX', dot: '#06b6d4' },
  ];

  const captionPositionStyle: React.CSSProperties =
    liveDraft.captionPosition === 'top'
      ? { top: 20 }
      : liveDraft.captionPosition === 'center'
        ? { top: '50%', transform: 'translateY(-50%)' }
        : { bottom: 20 };

  const previewFilterId = hoverPreview?.kind === 'filter' ? hoverPreview.id : stageFilterId;
  const previewEffectId = hoverPreview?.kind === 'effect' ? hoverPreview.id : stageEffectId;
  const activeEffectPreset = VIDEO_EFFECT_PRESETS.find((e) => e.id === stageEffectId);
  const displayEffectPreset = VIDEO_EFFECT_PRESETS.find((e) => e.id === previewEffectId);
  const activeStageFilterCss = combineStageFilterAndEffect(stageFilterId, stageEffectId);
  const displayStageFilterCss = combineStageFilterAndEffect(previewFilterId, previewEffectId);
  const stageLiveAnimClass =
    hoverPreview?.kind === 'transition' && hoverPreview.id !== 'none'
      ? `cc-tr-live-${hoverPreview.id}`
      : previewEffectId === 'rgb-glitch' || previewEffectId === 'cyber-pulse'
        ? 'cc-fx-live-glitch'
        : previewEffectId === 'color-invert' && hoverPreview?.kind === 'effect'
          ? 'cc-fx-live-invert'
          : hoverPreview?.kind === 'effect' && previewEffectId !== 'none'
            ? 'cc-fx-live-zoom'
            : '';

  const activeAnimationVisual = activeVideoClip
    ? computeClipAnimationFrame(
        activeVideoClip,
        playhead - activeVideoClip.startSec,
        activeVideoClip.durationSec
      )
    : {
        opacity: 1,
        scale: 1,
        translateXPercent: 0,
        translateYPercent: 0,
        rotateDeg: 0,
        blurPx: 0,
        flashOpacity: 0,
        wipeRevealPercent: 100,
      };

  const videoCutJunctions = findVideoCutJunctions(clips);

  const activeKeyframeVisual = activeVideoClip
    ? interpolateClipKeyframes(activeVideoClip.keyframes, playhead - activeVideoClip.startSec)
    : { scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1 };

  const activeMotionVisual = activeVideoClip
    ? computeKenBurnsTransform(
        activeVideoClip.motion,
        (playhead - activeVideoClip.startSec) / Math.max(0.1, activeVideoClip.durationSec)
      )
    : { scale: 1, translateXPercent: 0, translateYPercent: 0 };

  const ratioNum = ASPECT_RATIO_META[aspectRatio].ratio;
  const availW = Math.max(240, monitorBounds.w - 12);
  const availH = Math.max(180, monitorBounds.h - 8);
  let fittedW = availW;
  let fittedH = fittedW / ratioNum;
  if (fittedH > availH) {
    fittedH = availH;
    fittedW = fittedH * ratioNum;
  }
  const stageDims = {
    width: Math.round(fittedW),
    height: Math.round(fittedH),
  };

  return (
    <div
      onClick={() => {
        if (activeJunctionPopover) {
          setActiveJunctionPopover(null);
          setHoverPreview(null);
        }
        if (selectedKeyframe) {
          setSelectedKeyframe(null);
        }
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        setIsDraggingMedia(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingMedia(false);
      }}
      onDrop={(e) => {
        setIsDraggingMedia(false);
        const files = e.dataTransfer?.files;
        if (!files || files.length === 0) return;
        e.preventDefault();
        void ingestTimelineMediaFiles(files);
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        overflow: 'hidden',
        background: 'var(--bg-app)',
        position: 'relative',
      }}
    >
      {isDraggingMedia && (
        <div
          style={{
            position: 'absolute',
            inset: 10,
            zIndex: 80,
            borderRadius: 18,
            border: '2px dashed var(--accent)',
            background: 'rgba(7, 11, 20, 0.86)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            pointerEvents: 'none',
          }}
        >
          <Upload size={34} color="var(--accent)" />
          <div className="display-title" style={{ fontSize: 18, fontWeight: 800, color: '#FFFFFF' }}>
            Drop Videos, Photos or Audio Here
          </div>
          <div className="subtext-meta">
            MP4 · WebM · MP3 · WAV · PNG · JPG — added automatically onto your tracks
          </div>
        </div>
      )}
      {/* Hidden quick-import input used by empty monitor & empty timeline drop banner */}
      <input
        ref={quickImportInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,image/*,.mp4,.mov,.webm,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a"
        hidden
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void ingestFilesToMediaBin(e.target.files, true);
          }
          e.target.value = '';
        }}
      />

      {/* Upper 3-Column Studio Workspace: Media/Stickers/FX Dock | Cinematic Monitor | Inspector */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', minHeight: 0, position: 'relative' }}>
        {/* Compact Tablet/Mobile Drawer Backdrop */}
        {isCompactVideo && compactVideoDrawer !== 'none' && (
          <div
            className="studio-drawer-backdrop"
            onClick={() => setCompactVideoDrawer('none')}
            aria-hidden="true"
          />
        )}

        {/* Left Creative Media Hub: Docked on Desktop · Slide-Over Drawer on Tablet/Mobile */}
        {((!isCompactVideo && !theaterMode) || (isCompactVideo && compactVideoDrawer === 'media')) && (
          <div
            className={isCompactVideo ? 'video-drawer-host from-left' : undefined}
            style={
              isCompactVideo
                ? { width: clampResponsiveDrawerWidth(viewportWidth, 352) }
                : { display: 'flex', flexShrink: 0, overflow: 'hidden' }
            }
          >
            {isCompactVideo && (
              <div className="studio-drawer-header">
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Film size={13} color="var(--accent)" /> Media, Audio &amp; Effects
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setCompactVideoDrawer('none')}
                  aria-label="Close media drawer"
                  style={{ width: 28, height: 28 }}
                >
                  <X size={14} />
                </button>
              </div>
            )}
          <CapCutMediaHub
            initialTab={focusMode === 'audio' ? 'audio' : 'media'}
            mediaBin={mediaBin.map((m) => ({
              ...m,
              mediaUrl: m.mediaUrl ? resolveLiveMediaSrc(m.mediaUrl) || m.mediaUrl : undefined,
            }))}
            isImportingMedia={isImportingMedia}
            previewThumbSrc={activeVideoClip?.thumbnailSrc || clips.find((c) => c.track === 'video' && c.thumbnailSrc)?.thumbnailSrc}
            stageFilterId={stageFilterId}
            stageEffectId={stageEffectId}
            activeTransitionId={
              (selectedClip?.track === 'video'
                ? selectedClip.transition
                : activeVideoClip?.transition) || 'none'
            }
            cutJunctionCount={videoCutJunctions.length}
            isRecordingMic={isRecordingMic}
            micRecordSec={micRecordSec}
            canUndoHistory={canUndo}
            canRedoHistory={canRedo}
            historyCount={history.past.length}
            isDraftModified={isDraftModifiedSinceExport}
            latestExportVersion={latestExport?.version}
            hasInsertCanvasScene={Boolean(onInsertCanvasScene)}
            onHoverPreview={setHoverPreview}
            onSelectFilter={(id, label) => {
              setStageFilterId(id);
              flashCutNotice(`Color Filter: ${label}`);
            }}
            onSelectEffect={(id, label) => {
              setStageEffectId(id);
              flashCutNotice(`Video Effect: ${label}`);
            }}
            onApplyTransition={(trId) => {
              const targetVid =
                selectedClip?.track === 'video'
                  ? selectedClip
                  : activeVideoClip || clips.find((c) => c.track === 'video');
              if (!targetVid) {
                flashCutNotice('Add or select a video scene first.');
                return;
              }
              const updated = {
                ...targetVid,
                transition: trId,
                transitionDurationSec: targetVid.transitionDurationSec ?? 0.65,
              };
              commitClips(clips.map((c) => (c.id === targetVid.id ? updated : c)));
              handlePreviewClipAnimation(updated);
            }}
            onApplyTransitionAllCuts={() => {
              const targetVid =
                selectedClip?.track === 'video'
                  ? selectedClip
                  : activeVideoClip || clips.find((c) => c.track === 'video');
              if (targetVid) handleApplyTransitionToAllCuts(targetVid);
            }}
            onImportToBin={(files, alsoAdd) => void ingestFilesToMediaBin(files, Boolean(alsoAdd))}
            onAddBinItemToTimeline={(item, mode) => handleAddBinItemToTimeline(item, mode)}
            onBatchAddBinToTimeline={handleBatchAddBinToTimeline}
            onRemoveBinItem={handleRemoveBinItem}
            onStartDragMediaItem={(item) => setDraggingBinItem(item)}
            onEndDragMediaItem={() => {
              setDraggingBinItem(null);
              setTimelineDropPreview(null);
            }}
            onUploadFiles={handleUploadTimelineMedia}
            onToggleMicRecord={() => void handleToggleMicRecord()}
            onInsertCanvasScene={onInsertCanvasScene}
            onQuickAddClip={handleAddClip}
            onAddCreditsRoll={handleAddCreditsRoll}
            onAddStyledText={handleAddStyledText}
            onAddStickerOverlay={handleAddOverlaySticker}
            onAddQrOverlay={handleAddVideoQrOverlay}
            onAddSongToTimeline={handleAddStudioSongToTimeline}
            onPlaySynthSfx={(name, dur, color) => {
              audioEngine.unlock();
              audioEngine.triggerSfx(name, 0.75);
              handleAddClip('sfx', name, dur, color);
            }}
            onUndoHistory={undo}
            onRedoHistory={redo}
            onResetToLastExport={resetToLastExport}
            onNotice={flashCutNotice}
          />
          </div>
        )}

        {/* Center Cinematic Video Preview Stage — Symmetrical 54px Horizon Header + Centered Monitor */}
        <div
          className="studio-stage"
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Flush 54px Studio Horizon Header (Aligns 1:1 with Left Ribbon & Right Inspector Header!) */}
          <div className="video-monitor-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              {isCompactVideo && (
                <>
                  <button
                    type="button"
                    className={
                      compactVideoDrawer === 'media'
                        ? 'btn btn-primary btn-sm'
                        : 'btn btn-secondary btn-sm'
                    }
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() =>
                      setCompactVideoDrawer((d) => (d === 'media' ? 'none' : 'media'))
                    }
                    title="Open Media, Audio, Stickers & Effects drawer"
                  >
                    <Film size={12} /> Media
                  </button>
                  <button
                    type="button"
                    className={
                      compactVideoDrawer === 'inspector'
                        ? 'btn btn-primary btn-sm'
                        : 'btn btn-secondary btn-sm'
                    }
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() =>
                      setCompactVideoDrawer((d) => (d === 'inspector' ? 'none' : 'inspector'))
                    }
                    title="Open Audio, Captions, Clip & Exports inspector drawer"
                  >
                    <Sliders size={12} /> Edit
                  </button>
                  <div className="video-dock-divider" />
                </>
              )}
              <div className="pill-tabs" style={{ padding: 2 }} title="Switch video size & aspect ratio with smooth animation">
                {(['9:16', '16:9', '1:1', '4:5'] as VideoAspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    className={`pill-tab${aspectRatio === ratio ? ' active' : ''}`}
                    style={{ padding: '4px 8px', fontSize: 11, fontFamily: 'var(--mono)' }}
                    onClick={() => handleChangeAspectRatio(ratio)}
                  >
                    {ratio}
                  </button>
                ))}
              </div>

              <div className="video-dock-divider" />

              <button
                className={theaterMode ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setTheaterMode((v) => !v)}
                title={theaterMode ? 'Show Side Panels' : 'Theater Mode — Expand Preview Container'}
              >
                {theaterMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                {theaterMode ? 'Exit Big' : 'Big Preview'}
              </button>

              <div className="video-dock-divider" />

              {/* Smooth Video Preview Monitor Zoom Controls */}
              <div
                className="pill-tabs"
                style={{ padding: 2, gap: 1, alignItems: 'center' }}
                title="Zoom Video Preview (Ctrl + Scroll · Drag to Pan · Double-click to Reset)"
              >
                <button
                  type="button"
                  className="pill-tab"
                  style={{ padding: '3px 6px' }}
                  onClick={() => applyMonitorZoom(monitorZoom / 1.2)}
                  aria-label="Zoom out video monitor"
                >
                  <ZoomOut size={11} />
                </button>
                <button
                  type="button"
                  className={`pill-tab${monitorZoom !== 1 ? ' active' : ''}`}
                  style={{ padding: '3px 6px', fontSize: 10.5, fontFamily: 'var(--mono)', minWidth: 40 }}
                  onClick={() => applyMonitorZoom(1)}
                  title="Reset monitor zoom to 100%"
                >
                  {Math.round(monitorZoom * 100)}%
                </button>
                <button
                  type="button"
                  className="pill-tab"
                  style={{ padding: '3px 6px' }}
                  onClick={() => applyMonitorZoom(monitorZoom * 1.2)}
                  aria-label="Zoom in video monitor"
                >
                  <ZoomIn size={11} />
                </button>
              </div>

              {/* Custom Video Length (Minutes / Seconds) Popover Trigger */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={showDurationMenu ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                  style={{ padding: '4px 8px', fontSize: 11, fontFamily: 'var(--mono)' }}
                  onClick={() => {
                    const parts = secToMinutesSeconds(effectiveDurationSec);
                    setCustomMinInput(parts.minutes);
                    setCustomSecInput(parts.seconds);
                    setShowDurationMenu((v) => !v);
                  }}
                  title="Set custom video length in minutes & seconds"
                >
                  <Clock size={12} color={showDurationMenu ? undefined : 'var(--accent)'} />
                  {formatRulerMark(effectiveDurationSec)}
                  {targetDurationSec ? '' : ' Auto'}
                </button>

                {showDurationMenu && (
                  <div
                    className="dropdown-menu"
                    style={{
                      position: 'absolute',
                      top: 34,
                      left: 0,
                      width: 268,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      zIndex: 60,
                    }}
                  >
                    <div className="panel-title">
                      <span style={{ color: 'var(--accent)' }}>Custom Video Length</span>
                      <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 9.5 }}>
                        Max 60m
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                      {VIDEO_DURATION_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          className={
                            targetDurationSec === p.sec
                              ? 'btn btn-primary btn-sm'
                              : 'btn btn-secondary btn-sm'
                          }
                          style={{ padding: '4px 4px', fontSize: 11, fontFamily: 'var(--mono)' }}
                          onClick={() => applyCustomVideoLength(p.sec)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Minutes</label>
                        <input
                          className="input"
                          type="number"
                          min={0}
                          max={60}
                          value={customMinInput}
                          onChange={(e) => setCustomMinInput(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                          style={{ padding: '6px 8px', fontFamily: 'var(--mono)' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Seconds</label>
                        <input
                          className="input"
                          type="number"
                          min={0}
                          max={59}
                          value={customSecInput}
                          onChange={(e) => setCustomSecInput(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                          style={{ padding: '6px 8px', fontFamily: 'var(--mono)' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, fontSize: 11 }}
                        onClick={() => applyCustomVideoLength(undefined)}
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1.4, fontSize: 11 }}
                        onClick={() =>
                          applyCustomVideoLength(minutesSecondsToSec(customMinInput, customSecInput))
                        }
                      >
                        Apply ({formatRulerMark(minutesSecondsToSec(customMinInput, customSecInput))})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span
                style={{
                  fontFamily: 'var(--mono)',
                  fontSize: 10.5,
                  color: '#CBD5E1',
                  padding: '3px 8px',
                  borderRadius: 7,
                  background: 'rgba(255,255,255,0.045)',
                  border: '1px solid rgba(255,255,255,0.075)',
                }}
              >
                VO <strong style={{ color: 'var(--accent)' }}>{liveDraft.voiceoverMuted ? 'MUTE' : `${liveDraft.voiceoverVolume}%`}</strong>
                {' · '}
                BGM <strong style={{ color: 'var(--accent-secondary)' }}>{liveDraft.backgroundMusicMuted ? 'MUTE' : `${liveDraft.backgroundMusicVolume}%`}</strong>
              </span>
              <div className="video-dock-divider" />
              {onCaptureFrameToDesign && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={handleCaptureCurrentFrame}
                  title="Capture current video frame into Design Mode as a Thumbnail / Poster"
                >
                  <Camera size={12} color="var(--accent-secondary)" /> Frame → Design
                </button>
              )}
              <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleDownloadWavMix} title="Export WAV audio mix">
                <Music size={12} color="var(--accent)" /> WAV
              </button>
              <button
                className="btn btn-ai btn-sm"
                style={{ padding: '4px 10px', fontSize: 11 }}
                disabled={exportingVideoPct !== null}
                onClick={() => void handleExportCutWebm()}
                title="Open CapCut Pro Export Studio (MP4 H.264 / H.265 HEVC / 4K UHD / 60fps)"
              >
                {exportingVideoPct !== null ? (
                  <>
                    <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
                    {exportingVideoPct}%
                  </>
                ) : (
                  <>
                    <Video size={12} color="var(--accent)" /> Export Video
                  </>
                )}
              </button>
              <button className="btn btn-primary btn-sm" style={{ padding: '4px 10px', fontSize: 11 }} onClick={handleExportVersion}>
                <Download size={12} /> Export v{exportHistory.length + 1}
              </button>
            </div>
          </div>

          {/* Balanced Center Stage Body (Monitor + Floating Transport Pill) */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              width: '100%',
              padding: '14px 20px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              overflow: 'hidden',
              position: 'relative',
            }}
          >

          {/* Live Drag HUD Pill (stays ultra-lightweight while dragging clip edges) */}
          {dragHudText && (
            <div
              className="glass-pill"
              style={{
                position: 'absolute',
                top: 48,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 25,
                borderColor: 'rgba(154, 242, 193, 0.5)',
                color: 'var(--accent)',
                padding: '5px 14px',
                fontSize: 11.5,
              }}
            >
              {dragHudText}
            </div>
          )}

          {/* Animated Cut / Export Alert Toast */}
          {cutNotice && !dragHudText && (
            <StudioAlertToast
              message={cutNotice}
              position="top-right"
              durationMs={2600}
              onDismiss={() => setCutNotice(null)}
            />
          )}

          {/* Auto-Filling Cinematic Monitor Viewport */}
          <div
            ref={monitorWrapRef}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedClipId(null);
                setStageCaptionSelected(false);
                setStageEditingClipId(null);
                setStageEditingCaption(false);
              }
              startMonitorPan(e);
            }}
            onDoubleClick={() => {
              if (monitorZoom !== 1) applyMonitorZoom(1);
            }}
            style={{
              flex: 1,
              minHeight: 0,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              cursor: monitorZoom > 1 ? (isPanningMonitor ? 'grabbing' : 'grab') : 'default',
            }}
          >
            <div
              ref={videoStageRef}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  setStageCaptionSelected(false);
                  setStageEditingClipId(null);
                  setStageEditingCaption(false);
                  if (activeVideoClip) {
                    startVideoStageDrag(e, activeVideoClip);
                  } else {
                    setSelectedClipId(null);
                  }
                }
              }}
              style={{
                width: stageDims.width,
                height: stageDims.height,
                background:
                  activeCanvasBgPreset.mode === 'blur'
                    ? '#090D16'
                    : activeCanvasBgPreset.value,
                borderRadius: 16,
                border: '1px solid rgba(255,255,255,0.14)',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: isMorphingSize
                  ? '0 28px 70px rgba(0,0,0,0.8), 0 0 0 2px rgba(154,242,193,0.65), 0 0 48px rgba(154,242,193,0.28)'
                  : '0 28px 70px rgba(0,0,0,0.75), 0 0 0 1px rgba(154,242,193,0.14), 0 0 36px rgba(188,166,255,0.08)',
                transform: `translate(${monitorPan.x}px, ${monitorPan.y}px) scale(${isMorphingSize ? Number((monitorZoom * 0.965).toFixed(3)) : monitorZoom})`,
                transition: isPanningMonitor
                  ? 'none'
                  : 'width 0.36s cubic-bezier(0.22, 1, 0.36, 1), height 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.34s ease',
              }}
            >
              {/* CapCut Pro Blur Video Canvas Background */}
              {activeCanvasBgPreset.mode === 'blur' && (activeVideoClip?.thumbnailSrc || activeVideoClip?.mediaUrl) && (
                <img
                  aria-hidden="true"
                  src={activeVideoClip.thumbnailSrc || ''}
                  alt=""
                  style={{
                    position: 'absolute',
                    inset: -20,
                    width: 'calc(100% + 40px)',
                    height: 'calc(100% + 40px)',
                    objectFit: 'cover',
                    filter: 'blur(22px) brightness(0.62) saturate(1.25)',
                    transform: 'scale(1.12)',
                    pointerEvents: 'none',
                    zIndex: 0,
                  }}
                />
              )}

              {activeAudioClip?.mediaUrl && resolveLiveMediaSrc(activeAudioClip.mediaUrl) && (
                <audio
                  ref={audioRef}
                  src={resolveLiveMediaSrc(activeAudioClip.mediaUrl)}
                  crossOrigin="anonymous"
                  onLoadedData={(e) => {
                    const el = e.currentTarget;
                    try {
                      el.currentTime = computeSourcePlaybackTime(activeAudioClip, playhead);
                    } catch {
                      // ignore
                    }
                    if (isPlaying) el.play().catch(() => {});
                  }}
                  hidden
                />
              )}

              {isVideoBuffering && !videoLoadingPopup?.open && (
                <div className="video-monitor-buffer-pill" role="status" aria-live="polite">
                  <Loader2 size={14} className="spin" color="#9AF2C1" />
                  <span>Buffering video stream…</span>
                </div>
              )}

              <div
                className={stageLiveAnimClass || undefined}
                onMouseDown={(e) => {
                  if (activeVideoClip && !expiredClipIds.includes(activeVideoClip.id)) {
                    startVideoStageDrag(e, activeVideoClip);
                  }
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor:
                    activeVideoClip && monitorZoom <= 1
                      ? selectedClipId === activeVideoClip.id
                        ? 'grab'
                        : 'pointer'
                      : undefined,
                  opacity: Number((activeAnimationVisual.opacity * activeKeyframeVisual.opacity).toFixed(3)),
                  filter:
                    activeAnimationVisual.blurPx > 0.05
                      ? `blur(${activeAnimationVisual.blurPx}px)`
                      : undefined,
                  clipPath:
                    activeAnimationVisual.clipPathCss
                      ? activeAnimationVisual.clipPathCss
                      : activeAnimationVisual.wipeRevealPercent < 99.5
                        ? `inset(0 ${Math.max(0, 100 - activeAnimationVisual.wipeRevealPercent)}% 0 0)`
                        : undefined,
                  transform:
                    hoverPreview?.kind === 'transition'
                      ? undefined
                      : `translate(${activeAnimationVisual.translateXPercent + activeMotionVisual.translateXPercent + activeKeyframeVisual.xPercent + (activeVideoClip?.videoOffsetXPercent || 0)}%, ${activeAnimationVisual.translateYPercent + activeMotionVisual.translateYPercent + activeKeyframeVisual.yPercent + (activeVideoClip?.videoOffsetYPercent || 0)}%) scale(${Number((activeAnimationVisual.scale * activeMotionVisual.scale * activeKeyframeVisual.scale * (activeAnimationVisual.scaleX ?? 1)).toFixed(4))}, ${Number((activeAnimationVisual.scale * activeMotionVisual.scale * activeKeyframeVisual.scale * (activeAnimationVisual.scaleY ?? 1)).toFixed(4))}) rotate(${activeAnimationVisual.rotateDeg + activeKeyframeVisual.rotationDeg}deg)`,
                }}
              >
                {activeVideoClip?.mediaUrl &&
                activeVideoSrc &&
                !activeVideoClip.isFrozen &&
                !expiredClipIds.includes(activeVideoClip.id) ? (
                  <video
                    ref={videoRef}
                    src={activeVideoSrc}
                    crossOrigin="anonymous"
                    playsInline
                    onLoadStart={() => {
                      if (
                        activeVideoSrc &&
                        !loadedVideoUrlsRef.current.has(activeVideoSrc) &&
                        !videoLoadingPopup?.open
                      ) {
                        openVideoLoadingPopup(
                          createVideoLoadingState('open-clip', {
                            title: `Opening "${activeVideoClip.name}"`,
                            subtitle: 'Buffering HD video stream & syncing frame preview…',
                            fileName: activeVideoClip.name,
                            durationLabel: formatVideoDurationBadge(activeVideoClip.durationSec),
                            thumbnailSrc: activeVideoClip.thumbnailSrc,
                            progress: 24,
                          })
                        );
                      }
                    }}
                    onLoadedData={(e) => {
                      const vid = e.currentTarget;
                      try {
                        vid.currentTime = computeSourcePlaybackTime(activeVideoClip, playhead);
                      } catch {
                        // ignore
                      }
                      markVideoSourceReady(activeVideoSrc);
                      if (isPlaying && !activeVideoClip.isReversed) {
                        vid.play().catch(() => {});
                      }
                    }}
                    onCanPlay={() => markVideoSourceReady(activeVideoSrc)}
                    onPlaying={() => {
                      if (bufferDelayTimerRef.current) {
                        window.clearTimeout(bufferDelayTimerRef.current);
                        bufferDelayTimerRef.current = null;
                      }
                      setIsVideoBuffering(false);
                    }}
                    onPause={() => {
                      if (bufferDelayTimerRef.current) {
                        window.clearTimeout(bufferDelayTimerRef.current);
                        bufferDelayTimerRef.current = null;
                      }
                      setIsVideoBuffering(false);
                    }}
                    onWaiting={() => {
                      if (bufferDelayTimerRef.current) window.clearTimeout(bufferDelayTimerRef.current);
                      bufferDelayTimerRef.current = window.setTimeout(() => {
                        setIsVideoBuffering(true);
                      }, 320);
                    }}
                    onError={() => {
                      if (bufferDelayTimerRef.current) {
                        window.clearTimeout(bufferDelayTimerRef.current);
                        bufferDelayTimerRef.current = null;
                      }
                      setIsVideoBuffering(false);
                      if (
                        videoLoadingPopup?.open &&
                        (videoLoadingPopup.kind === 'open-studio' ||
                          videoLoadingPopup.kind === 'open-clip')
                      ) {
                        dismissVideoLoadingPopup();
                      }
                      if (activeVideoClip.mediaUrl?.startsWith('blob:')) {
                        setExpiredClipIds((prev) =>
                          prev.includes(activeVideoClip.id) ? prev : [...prev, activeVideoClip.id]
                        );
                      }
                    }}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: activeVideoClip.videoFit || 'contain',
                      transform: `scaleX(${activeVideoClip.flipX ? -1 : 1}) scaleY(${activeVideoClip.flipY ? -1 : 1}) rotate(${activeVideoClip.rotateDeg || 0}deg) scale(${activeVideoClip.videoScale || 1})`,
                      filter: combineCssFilters(
                        displayStageFilterCss,
                        buildClipColorAdjustCss(activeVideoClip.colorAdjust)
                      ),
                    }}
                  />
                ) : activeVideoClip && expiredClipIds.includes(activeVideoClip.id) ? (
                  <div style={{ textAlign: 'center', padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <Film size={28} color="var(--warning)" />
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC' }}>
                      Video file link expired after browser refresh
                    </div>
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={12} /> Re-link &amp; Save Permanently &ldquo;{activeVideoClip.name}&rdquo;
                      <input
                        type="file"
                        accept="video/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const expiredName = activeVideoClip.name;
                          const expiredUrl = activeVideoClip.mediaUrl;
                          const abortController = new AbortController();
                          importAbortRef.current = abortController;
                          openVideoLoadingPopup(
                            createVideoLoadingState('relink-video', {
                              title: `Restoring "${f.name.replace(/\.[^.]+$/, '')}"`,
                              subtitle: 'Saving video permanently so it survives every refresh…',
                              fileName: f.name,
                              fileSizeLabel: formatMediaFileSize(f.size),
                              transferLabel: `0 B / ${formatMediaFileSize(f.size)}`,
                              progress: 12,
                              activeStepIndex: 0,
                              cancellable: true,
                            })
                          );
                          void (async () => {
                            try {
                              const persisted = await persistMediaFile(f, {
                                signal: abortController.signal,
                                onProgress: ({ percent, loadedBytes, totalBytes }) => {
                                  setVideoLoadingPopup((prev) =>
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
                              if (isVaultMediaUrl(persisted.persistentUrl)) {
                                setVaultBlobUrls((prev) => ({
                                  ...prev,
                                  [persisted.persistentUrl]: persisted.playbackUrl,
                                }));
                              }
                              setVideoLoadingPopup((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      subtitle: 'Decoding video thumbnail & restoring all timeline clips…',
                                      progress: 82,
                                      activeStepIndex: 2,
                                    }
                                  : prev
                              );
                              const probed = await probeVideoFile(persisted.playbackUrl);
                              setVideoLoadingPopup((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      thumbnailSrc: probed.thumbnailSrc || prev.thumbnailSrc,
                                      durationLabel: formatVideoDurationBadge(probed.durationSec),
                                      resolutionLabel:
                                        probed.width && probed.height
                                          ? `${probed.width} × ${probed.height}`
                                          : undefined,
                                      progress: 96,
                                    }
                                  : prev
                              );
                              commitClips(
                                clipsRef.current.map((c) =>
                                  c.id === activeVideoClip.id ||
                                  c.mediaUrl === expiredUrl ||
                                  c.name === expiredName
                                    ? {
                                        ...c,
                                        mediaUrl: persisted.persistentUrl,
                                        thumbnailSrc: probed.thumbnailSrc || c.thumbnailSrc,
                                      }
                                    : c
                                )
                              );
                              setMediaBin((prev) =>
                                prev.map((m) =>
                                  m.mediaUrl === expiredUrl || m.name === expiredName
                                    ? {
                                        ...m,
                                        mediaUrl: persisted.persistentUrl,
                                        thumbnailSrc: probed.thumbnailSrc || m.thumbnailSrc,
                                      }
                                    : m
                                )
                              );
                              setExpiredClipIds([]);
                              finishVideoLoadingPopup('Video saved permanently & restored!', 500);
                              flashCutNotice(
                                `Saved "${f.name}" permanently — it will now survive every page refresh!`
                              );
                            } catch (err) {
                              if (err instanceof DOMException && err.name === 'AbortError') {
                                dismissVideoLoadingPopup();
                              } else {
                                dismissVideoLoadingPopup();
                                flashCutNotice('Could not restore video file — please try again.');
                              }
                            } finally {
                              if (importAbortRef.current === abortController) {
                                importAbortRef.current = null;
                              }
                            }
                          })();
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                ) : activeVideoClip?.thumbnailSrc ? (
                  <img
                    src={activeVideoClip.thumbnailSrc}
                    alt={activeVideoClip.name}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: activeVideoClip.videoFit || 'contain',
                      transform: `scaleX(${activeVideoClip.flipX ? -1 : 1}) scaleY(${activeVideoClip.flipY ? -1 : 1}) rotate(${activeVideoClip.rotateDeg || 0}deg) scale(${activeVideoClip.videoScale || 1})`,
                      filter: combineCssFilters(
                        displayStageFilterCss,
                        buildClipColorAdjustCss(activeVideoClip.colorAdjust)
                      ),
                      padding: activeVideoClip.isFrozen || activeVideoClip.videoFit === 'cover' ? 0 : 14,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        background: 'rgba(154, 242, 193, 0.1)',
                        border: '1px solid rgba(154, 242, 193, 0.3)',
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--accent)',
                      }}
                    >
                      <Film size={22} />
                    </span>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#E2E8F0' }}>
                      {activeVideoClip?.label || (clips.length === 0 ? 'Add Video to Start Editing' : `Blank Gap · ${formatTimecode(playhead)}`)}
                    </div>
                    {clips.length === 0 && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => quickImportInputRef.current?.click()}
                        >
                          <Upload size={12} /> Import Video
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => handleAddBinItemToTimeline(CAPCUT_STOCK_LIBRARY[0], 'append')}
                        >
                          <Plus size={12} /> Try Starter Clip
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Per-Clip Color Grading Vignette */}
              {(activeVideoClip?.colorAdjust?.vignette || 0) > 0 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    zIndex: 3,
                    background: `radial-gradient(circle at center, transparent 42%, rgba(0,0,0,${Math.min(0.85, (activeVideoClip?.colorAdjust?.vignette || 0) / 100)}) 100%)`,
                  }}
                />
              )}

              {(() => {
                const stageOverlay = getEffectOverlayVisual(displayEffectPreset?.overlayStyle, 'stage');
                if (!stageOverlay) return null;
                return (
                  <div
                    aria-hidden="true"
                    className={stageOverlay.className}
                    style={{
                      position: 'absolute',
                      pointerEvents: 'none',
                      zIndex: 4,
                      ...stageOverlay.style,
                    }}
                  />
                );
              })()}

              {/* Live CapCut Pro Hover Preview Overlays on Main Video Monitor (Text / Sticker / Badge) */}
              {hoverPreview?.kind === 'text' && (
                <div
                  aria-hidden="true"
                  className={`cc-txt-live-${hoverPreview.tpl.overlayAnimation}`}
                  style={{
                    position: 'absolute',
                    left: 20,
                    right: 20,
                    ...(hoverPreview.tpl.placement === 'top'
                      ? { top: 26 }
                      : hoverPreview.tpl.placement === 'bottom'
                        ? { bottom: 64 }
                        : { top: '44%' }),
                    textAlign: 'center',
                    fontFamily: hoverPreview.tpl.fontFamily,
                    color: hoverPreview.tpl.color,
                    fontWeight: 800,
                    fontSize: Math.max(18, Math.round(stageDims.height * 0.068 * hoverPreview.tpl.scale)),
                    textShadow: '0 4px 18px rgba(0,0,0,0.92)',
                    pointerEvents: 'none',
                    zIndex: 9,
                  }}
                >
                  {hoverPreview.tpl.sampleText}
                </div>
              )}

              {hoverPreview?.kind === 'sticker' && (
                <img
                  aria-hidden="true"
                  className="cc-sticker-img"
                  src={hoverPreview.dataUrl}
                  alt={hoverPreview.name}
                  style={{
                    position: 'absolute',
                    top: 18,
                    right: 18,
                    width: Math.round(Math.min(stageDims.width, stageDims.height) * 0.24),
                    height: Math.round(Math.min(stageDims.width, stageDims.height) * 0.24),
                    objectFit: 'contain',
                    pointerEvents: 'none',
                    filter: 'drop-shadow(0 8px 20px rgba(0,0,0,0.7))',
                    zIndex: 9,
                    animation: 'ccStickerBounce 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite',
                  }}
                />
              )}

              {hoverPreview && (
                <span
                  className="glass-pill"
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 12,
                    padding: '4px 12px',
                    fontSize: 10.5,
                    color: '#9AF2C1',
                    borderColor: 'rgba(154, 242, 193, 0.45)',
                    background: 'rgba(7, 11, 20, 0.85)',
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Sparkles size={11} color="#9AF2C1" />
                  Live Preview ·{' '}
                  {hoverPreview.kind === 'text'
                    ? hoverPreview.tpl.label
                    : hoverPreview.kind === 'sticker'
                      ? hoverPreview.name
                      : hoverPreview.label}
                </span>
              )}

              {activeVideoClip?.keyframes && activeVideoClip.keyframes.length > 0 && (
                <span
                  className="glass-pill"
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    zIndex: 11,
                    padding: '3px 9px',
                    fontSize: 10.5,
                    fontFamily: 'var(--mono)',
                    color: '#FDE047',
                    borderColor: 'rgba(253, 224, 71, 0.42)',
                    background: 'rgba(7, 11, 20, 0.78)',
                    pointerEvents: 'none',
                  }}
                >
                  <Diamond size={10} fill="#FDE047" color="#FDE047" />
                  {Math.round(activeKeyframeVisual.scale * 100)}%
                </span>
              )}

              {activeAnimationVisual.flashOpacity > 0.01 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: activeAnimationVisual.flashColor || '#FFFFFF',
                    opacity: activeAnimationVisual.flashOpacity,
                    pointerEvents: 'none',
                    zIndex: 6,
                  }}
                />
              )}

              {activeVideoClip?.isFrozen && (
                <span
                  className="glass-pill"
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    fontSize: 10.5,
                    color: '#38bdf8',
                  }}
                >
                  <Snowflake size={11} /> Freeze Frame
                </span>
              )}

              {/* Magnetic Center Snap Guides while dragging items directly on Video Monitor */}
              {stageSnapGuides.x && <div className="vstage-guide-v" aria-hidden="true" />}
              {stageSnapGuides.y && <div className="vstage-guide-h" aria-hidden="true" />}

              {/* Interactive CapCut Frame + Quick Controls when Main Video Clip is Selected */}
              {activeVideoClip &&
                selectedClipId === activeVideoClip.id &&
                !stageCaptionSelected &&
                !expiredClipIds.includes(activeVideoClip.id) && (
                  <div className="vstage-main-frame" aria-label="Selected video transform controls">
                    <div
                      className="vstage-toolbar"
                      style={{ top: 10, left: '50%', transform: 'translateX(-50%)' }}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <span className="vstage-toolbar-tag">
                        <Film size={10} /> {activeVideoClip.name.slice(0, 18)} · {Math.round((activeVideoClip.videoScale || 1) * 100)}%
                      </span>
                      <button
                        type="button"
                        className="vstage-tb-btn"
                        title="Reset position, zoom & rotation (100%)"
                        onClick={() => {
                          commitClips(
                            clipsRef.current.map((c) =>
                              c.id === activeVideoClip.id
                                ? { ...c, videoScale: 1, videoOffsetXPercent: 0, videoOffsetYPercent: 0, rotateDeg: 0 }
                                : c
                            )
                          );
                          flashCutNotice('Reset video transform to 100% centered.');
                        }}
                      >
                        <Crosshair size={11} /> Fit
                      </button>
                      <button
                        type="button"
                        className="vstage-tb-btn"
                        title="Flip video horizontally"
                        onClick={() =>
                          commitClips(
                            clipsRef.current.map((c) =>
                              c.id === activeVideoClip.id ? { ...c, flipX: !c.flipX } : c
                            )
                          )
                        }
                      >
                        <FlipHorizontal2 size={11} />
                      </button>
                      <button
                        type="button"
                        className="vstage-tb-btn"
                        title="Rotate video 90°"
                        onClick={() =>
                          commitClips(
                            clipsRef.current.map((c) =>
                              c.id === activeVideoClip.id
                                ? { ...c, rotateDeg: ((c.rotateDeg || 0) + 90) % 360 }
                                : c
                            )
                          )
                        }
                      >
                        <RotateCw size={11} />
                      </button>
                      <button
                        type="button"
                        className="vstage-tb-btn"
                        title="Split clip at playhead (S)"
                        onClick={handleSplitAtPlayhead}
                      >
                        <Scissors size={11} />
                      </button>
                      <button
                        type="button"
                        className="vstage-tb-btn danger"
                        title="Delete selected video clip"
                        onClick={() => handleDeleteStageClip(activeVideoClip)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>

                    {/* 4 Corner Resize Handles for Main Video Zoom */}
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                      <span
                        key={corner}
                        className={`vstage-handle ${corner}`}
                        title="Drag corner to scale video"
                        onMouseDown={(e) => startVideoStageResize(e, activeVideoClip)}
                      />
                    ))}
                  </div>
                )}

              {activeOverlayClips.map((ov) => {
                const ovAnim = computeOverlayAnimationFrame(
                  ov.overlayAnimation,
                  playhead - ov.startSec,
                  ov.durationSec
                );
                const ovKf = interpolateClipKeyframes(ov.keyframes, playhead - ov.startSec);
                const scaleFactor = (ov.overlayScale || 1) * ovKf.scale;
                const isSelected = selectedClipId === ov.id && !stageCaptionSelected;
                const isEditingThis = stageEditingClipId === ov.id;
                const center = resolveOverlayCenterPercent(ov);
                const toolbarBelow = center.yPct < 26;
                const toolbarAlignStyle: React.CSSProperties =
                  center.xPct > 74
                    ? { right: 0 }
                    : center.xPct < 26
                      ? { left: 0 }
                      : { left: '50%', transform: 'translateX(-50%)' };

                // Scrolling Cinema Credits Roll Animation
                if (ov.overlayAnimation === 'credits-roll') {
                  const lines =
                    ov.creditsLines && ov.creditsLines.length > 0
                      ? ov.creditsLines
                      : ov.label.split('\n');
                  return (
                    <div
                      key={ov.id}
                      className={`vstage-item${isSelected ? ' is-selected' : ''}`}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setStageCaptionSelected(false);
                        setSelectedClipId(ov.id);
                        setInspectorTab('clip');
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setStageEditingClipId(ov.id);
                        setStageEditingText(lines.join('\n'));
                      }}
                      title="Click to select Credits · Double-click to edit lines"
                      style={{
                        position: 'absolute',
                        left: 16,
                        right: 16,
                        top: '50%',
                        padding: '8px 18px',
                        textAlign: 'center',
                        opacity: ovAnim.opacity,
                        transform: `translateY(calc(-50% + ${ovAnim.translateYPercent}%))`,
                        fontFamily:
                          ov.overlayFontFamily ||
                          "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
                        color: ov.overlayColor || '#F8FAFC',
                        zIndex: isSelected ? 15 : 8,
                        cursor: 'pointer',
                      }}
                    >
                      {isEditingThis ? (
                        <textarea
                          autoFocus
                          rows={4}
                          className="vstage-inline-input"
                          value={stageEditingText}
                          onChange={(e) => setStageEditingText(e.target.value)}
                          onBlur={() => handleCommitInlineStageText(ov)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setStageEditingClipId(null);
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                              handleCommitInlineStageText(ov);
                            }
                          }}
                          style={{ width: '100%', textAlign: 'center', fontSize: 13 }}
                        />
                      ) : (
                        lines.map((line, i) => {
                          const trimmed = line.trim();
                          if (!trimmed) return <div key={i} style={{ height: 10 }} />;
                          const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length <= 36;
                          return (
                            <div
                              key={i}
                              style={{
                                fontSize: isHeading
                                  ? Math.max(11, Math.round(stageDims.height * 0.03 * scaleFactor))
                                  : Math.max(15, Math.round(stageDims.height * 0.048 * scaleFactor)),
                                fontWeight: isHeading ? 700 : 800,
                                letterSpacing: isHeading ? '0.16em' : '0.02em',
                                color: isHeading ? 'var(--accent)' : ov.overlayColor || '#FFFFFF',
                                textShadow: '0 2px 14px rgba(0,0,0,0.9)',
                              }}
                            >
                              {trimmed}
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                }

                const totalRotDeg = (ov.rotateDeg || 0) + ovKf.rotationDeg;
                const combinedOvOpacity = Number((ovAnim.opacity * ovKf.opacity).toFixed(3));
                const boxTransform = `translate(-50%, -50%) translate(${ovAnim.translateXPercent + ovKf.xPercent}%, ${ovAnim.translateYPercent + ovKf.yPercent}%) scale(${ovAnim.scale}) rotate(${totalRotDeg}deg)`;
                const flipTransform =
                  ov.flipX || ov.flipY
                    ? `scaleX(${ov.flipX ? -1 : 1}) scaleY(${ov.flipY ? -1 : 1})`
                    : undefined;

                const isPipVideo = Boolean(ov.mediaUrl && resolveLiveMediaSrc(ov.mediaUrl));
                const isStickerImg = Boolean(!isPipVideo && ov.overlaySrc);
                const isTextOverlay = !isPipVideo && !isStickerImg;

                const pipW = Math.round(stageDims.width * 0.36 * scaleFactor);
                const pipH = Math.round(stageDims.height * 0.36 * scaleFactor);
                const stickerBox = Math.round(Math.min(stageDims.width, stageDims.height) * 0.24 * scaleFactor);

                return (
                  <div
                    key={ov.id}
                    className={`vstage-item${isSelected ? ' is-selected' : ''}`}
                    onMouseDown={(e) => startOverlayDrag(e, ov)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (isTextOverlay) {
                        setStageEditingClipId(ov.id);
                        setStageEditingText(ov.label);
                      }
                    }}
                    title={
                      isTextOverlay
                        ? 'Click to select · Drag to move · Double-click to edit text'
                        : 'Click to select · Drag to move · Drag corners to resize'
                    }
                    style={{
                      position: 'absolute',
                      left: `${center.xPct}%`,
                      top: `${center.yPct}%`,
                      transform: boxTransform,
                      opacity: combinedOvOpacity,
                      zIndex: isSelected ? 16 : 9,
                      cursor: isEditingThis ? 'text' : isSelected ? 'grab' : 'pointer',
                      padding: isTextOverlay ? '4px 10px' : 2,
                      maxWidth: isTextOverlay ? '88%' : undefined,
                    }}
                  >
                    {isPipVideo ? (
                      <video
                        src={resolveLiveMediaSrc(ov.mediaUrl)}
                        crossOrigin="anonymous"
                        muted={masterMuted || Boolean(ov.muted)}
                        playsInline
                        autoPlay={isPlaying}
                        loop
                        style={{
                          display: 'block',
                          width: pipW,
                          height: pipH,
                          objectFit: 'cover',
                          borderRadius: 12,
                          border: '2px solid rgba(255,255,255,0.28)',
                          boxShadow: '0 12px 30px rgba(0,0,0,0.72)',
                          transform: flipTransform,
                          pointerEvents: 'none',
                        }}
                      />
                    ) : isStickerImg ? (
                      <img
                        src={ov.overlaySrc}
                        alt={ov.name}
                        draggable={false}
                        style={{
                          display: 'block',
                          width: stickerBox,
                          height: stickerBox,
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.65))',
                          transform: flipTransform,
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      />
                    ) : isEditingThis ? (
                      <input
                        autoFocus
                        className="vstage-inline-input"
                        value={stageEditingText}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => setStageEditingText(e.target.value)}
                        onBlur={() => handleCommitInlineStageText(ov)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitInlineStageText(ov);
                          if (e.key === 'Escape') setStageEditingClipId(null);
                        }}
                        style={{
                          fontFamily:
                            ov.overlayFontFamily ||
                            "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
                          fontWeight: 800,
                          fontSize: Math.max(15, Math.round(stageDims.height * 0.055 * scaleFactor)),
                          color: ov.overlayColor || '#FFFFFF',
                          textAlign: 'center',
                          minWidth: 160,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          fontFamily:
                            ov.overlayFontFamily ||
                            "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
                          fontWeight: 800,
                          fontSize: Math.max(15, Math.round(stageDims.height * 0.055 * scaleFactor)),
                          letterSpacing: '0.02em',
                          color: ov.overlayColor || '#FFFFFF',
                          textShadow: '0 2px 14px rgba(0,0,0,0.88)',
                          textAlign: 'center',
                          whiteSpace: 'nowrap',
                          transform: flipTransform,
                          userSelect: 'none',
                        }}
                      >
                        {ov.label}
                      </div>
                    )}

                    {/* CapCut Interactive Corner Resize, Rotate & Floating Action Controls */}
                    {isSelected && !isEditingThis && (
                      <>
                        {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                          <span
                            key={corner}
                            className={`vstage-handle ${corner}`}
                            title="Drag corner to resize"
                            onMouseDown={(e) => startOverlayResize(e, ov)}
                          />
                        ))}
                        <span
                          className="vstage-rotate-handle"
                          style={toolbarBelow ? { bottom: -26, top: 'auto' } : { top: -26 }}
                          title="Drag to rotate"
                          onMouseDown={(e) => startOverlayRotate(e, ov)}
                        >
                          <RotateCw size={10} />
                        </span>
                        <div
                          className="vstage-toolbar"
                          style={{
                            ...(toolbarBelow
                              ? { top: 'calc(100% + 32px)' }
                              : { bottom: 'calc(100% + 32px)' }),
                            ...toolbarAlignStyle,
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          {isTextOverlay && (
                            <button
                              type="button"
                              className="vstage-tb-btn"
                              title="Edit text inline"
                              onClick={() => {
                                setStageEditingClipId(ov.id);
                                setStageEditingText(ov.label);
                              }}
                            >
                              <Pencil size={11} /> Edit
                            </button>
                          )}
                          <button
                            type="button"
                            className="vstage-tb-btn"
                            title="Center on video"
                            onClick={() =>
                              commitClips(
                                clipsRef.current.map((c) =>
                                  c.id === ov.id
                                    ? { ...c, overlayXPercent: 50, overlayYPercent: 50, rotateDeg: 0 }
                                    : c
                                )
                              )
                            }
                          >
                            <Crosshair size={11} />
                          </button>
                          <button
                            type="button"
                            className="vstage-tb-btn"
                            title="Flip horizontally"
                            onClick={() =>
                              commitClips(
                                clipsRef.current.map((c) =>
                                  c.id === ov.id ? { ...c, flipX: !c.flipX } : c
                                )
                              )
                            }
                          >
                            <FlipHorizontal2 size={11} />
                          </button>
                          <button
                            type="button"
                            className="vstage-tb-btn"
                            title="Duplicate overlay"
                            onClick={() => handleDuplicateStageClip(ov)}
                          >
                            <Copy size={11} />
                          </button>
                          <button
                            type="button"
                            className="vstage-tb-btn danger"
                            title="Delete overlay"
                            onClick={() => handleDeleteStageClip(ov)}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}

              {(() => {
                const hasCaptionTrackClips = clips.some((c) => c.track === 'caption');
                const customManualCaption = liveDraft.captionText.trim();
                const isLegacyOakridgePlaceholder = customManualCaption.startsWith(
                  'Welcome to Oakridge Academy'
                );
                const visibleCaptionText = activeCaption?.label?.trim()
                  ? activeCaption.label
                  : !hasCaptionTrackClips && customManualCaption && !isLegacyOakridgePlaceholder
                    ? customManualCaption
                    : '';
                if (!liveDraft.captionsEnabled || !visibleCaptionText) return null;
                return (
                  <div
                    className="subtitle-stage-pill"
                    style={{
                      position: 'absolute',
                      left: 18,
                      right: 18,
                      ...captionPositionStyle,
                      display: 'flex',
                      justifyContent: 'center',
                      zIndex: stageCaptionSelected ? 17 : 11,
                      pointerEvents: 'none',
                    }}
                  >
                    <div
                      className={`vstage-caption-wrap${stageCaptionSelected ? ' is-selected' : ''}`}
                      onMouseDown={(e) => startCaptionDrag(e, activeCaption)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setStageCaptionSelected(true);
                        setStageEditingCaption(true);
                        setStageCaptionDraftText(visibleCaptionText);
                      }}
                      title="Click to select caption · Drag up/down to move Top/Center/Bottom · Double-click to edit text"
                      style={{ pointerEvents: 'auto', position: 'relative' }}
                    >
                      {stageEditingCaption ? (
                        <input
                          autoFocus
                          className="vstage-inline-input"
                          value={stageCaptionDraftText}
                          onMouseDown={(e) => e.stopPropagation()}
                          onChange={(e) => setStageCaptionDraftText(e.target.value)}
                          onBlur={() => handleCommitInlineCaption(activeCaption)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitInlineCaption(activeCaption);
                            if (e.key === 'Escape') setStageEditingCaption(false);
                          }}
                          style={{
                            fontFamily: liveDraft.captionFontFamily,
                            color: liveDraft.captionColor,
                            fontSize: Math.max(13, Math.min(26, liveDraft.captionFontSize * 0.72)),
                            fontWeight: 600,
                            minWidth: 220,
                            textAlign: 'center',
                          }}
                        />
                      ) : (
                        <span
                          style={{
                            display: 'inline-block',
                            maxWidth: '100%',
                            textAlign: 'center',
                            background: liveDraft.captionBackground,
                            color: liveDraft.captionColor,
                            fontFamily: liveDraft.captionFontFamily,
                            padding:
                              liveDraft.captionBackground === 'transparent' ? '4px 10px' : '8px 16px',
                            borderRadius: 12,
                            border:
                              liveDraft.captionBackground === 'transparent'
                                ? 'none'
                                : '1px solid rgba(255,255,255,0.14)',
                            boxShadow:
                              liveDraft.captionBackground === 'transparent'
                                ? 'none'
                                : '0 8px 24px rgba(0,0,0,0.42)',
                            textShadow:
                              liveDraft.captionBackground === 'transparent'
                                ? '0 2px 10px rgba(0,0,0,0.92)'
                                : '0 1px 3px rgba(0,0,0,0.28)',
                            fontSize: Math.max(13, Math.min(28, liveDraft.captionFontSize * 0.72)),
                            fontWeight: 600,
                            lineHeight: 1.4,
                            userSelect: 'none',
                          }}
                        >
                          {visibleCaptionText}
                        </span>
                      )}

                      {stageCaptionSelected && !stageEditingCaption && (
                        <div
                          className="vstage-toolbar"
                          style={{
                            ...(liveDraft.captionPosition === 'top'
                              ? { top: 'calc(100% + 8px)' }
                              : { bottom: 'calc(100% + 8px)' }),
                            left: '50%',
                            transform: 'translateX(-50%)',
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="vstage-tb-btn"
                            onClick={() => {
                              setStageEditingCaption(true);
                              setStageCaptionDraftText(visibleCaptionText);
                            }}
                          >
                            <Pencil size={11} /> Edit
                          </button>
                          {(['top', 'center', 'bottom'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              className={`vstage-tb-btn${liveDraft.captionPosition === pos ? ' active' : ''}`}
                              onClick={() => commitEdit({ ...present, captionPosition: pos })}
                            >
                              {pos === 'top' ? 'Top' : pos === 'center' ? 'Mid' : 'Bot'}
                            </button>
                          ))}
                          {activeCaption && (
                            <button
                              type="button"
                              className="vstage-tb-btn danger"
                              title="Delete caption clip"
                              onClick={() => {
                                handleDeleteStageClip(activeCaption);
                                setStageCaptionSelected(false);
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Sleek Obsidian-Aurora v3 Transport Control Capsule */}
          <div className="video-transport-dock">
            <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPlayhead(0)} title="Start (Home)">
              <SkipBack size={14} />
            </button>
            <button
              className="btn btn-primary btn-sm"
              style={{ borderRadius: 999, padding: '6px 16px' }}
              onClick={handleTogglePlay}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              className="icon-btn"
              style={{
                width: 28,
                height: 28,
                color: masterMuted ? '#FCA5A5' : 'var(--accent)',
              }}
              onClick={() => {
                audioEngine.unlock();
                setMasterMuted((m) => !m);
              }}
              title={masterMuted ? 'Unmute Studio Sound' : 'Mute Studio Sound'}
            >
              {masterMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <div className="video-dock-divider" />
            <span
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 12,
                fontWeight: 600,
                color: '#F8FAFC',
                minWidth: 118,
                textAlign: 'center',
              }}
            >
              {formatTimecode(playhead)}{' '}
              <span style={{ color: 'var(--text-muted)' }}>
                / {formatTimecode(effectiveDurationSec)}
              </span>
            </span>
            <div className="video-dock-divider" />
            <div className="pill-tabs" style={{ padding: 2 }}>
              {[0.5, 1, 1.5, 2].map((s) => (
                <button
                  key={s}
                  className={`pill-tab${speed === s ? ' active' : ''}`}
                  style={{ padding: '3px 7px', fontSize: 10.5, fontFamily: 'var(--mono)' }}
                  onClick={() => setSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
          </div>
        </div>

        {/* Right Inspector: Docked on Desktop · Slide-Over Drawer on Tablet/Mobile */}
        {((!isCompactVideo && !theaterMode) ||
          (isCompactVideo && compactVideoDrawer === 'inspector')) && (
        <aside
          className={`video-right-inspector${isCompactVideo ? ' video-drawer-host from-right is-drawer-open' : ''}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            flexShrink: 0,
            ...(isCompactVideo
              ? { width: clampResponsiveDrawerWidth(viewportWidth, 352) }
              : {}),
          }}
        >
          {isCompactVideo && (
            <div className="studio-drawer-header">
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sliders size={13} color="var(--accent)" /> Clip, Audio &amp; Captions
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCompactVideoDrawer('none')}
                aria-label="Close inspector drawer"
                style={{ width: 28, height: 28 }}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <div className="video-inspector-header">
            <div className="pill-tabs" style={{ width: '100%' }}>
              <button
                className={`pill-tab${inspectorTab === 'audio-captions' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11, padding: '6px 4px', whiteSpace: 'nowrap' }}
                onClick={() => setInspectorTab('audio-captions')}
              >
                Audio &amp; Sub
              </button>
              <button
                className={`pill-tab${inspectorTab === 'clip' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11, padding: '6px 4px', whiteSpace: 'nowrap' }}
                onClick={() => setInspectorTab('clip')}
              >
                Clip
              </button>
              <button
                className={`pill-tab${inspectorTab === 'exports' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11, padding: '6px 4px', whiteSpace: 'nowrap' }}
                onClick={() => setInspectorTab('exports')}
              >
                <History size={11} /> Exports ({exportHistory.length})
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {inspectorTab === 'audio-captions' && (
              <>
                <div className="panel-section">
                  <div className="panel-title">
                    <span>Audio Mix (Undoable)</span>
                    <button
                      type="button"
                      className="btn btn-ai btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10 }}
                      title="Automatically duck background music under voiceover with smooth fades"
                      onClick={() => {
                        commitPatch({
                          voiceoverVolume: 100,
                          voiceoverMuted: false,
                          backgroundMusicVolume: 22,
                          backgroundMusicMuted: false,
                          fadeInSec: 0.6,
                          fadeOutSec: 1.0,
                        });
                        flashCutNotice('Applied Auto-Duck Mix (VO 100% · BGM 22% · Smooth Fades).');
                      }}
                    >
                      <Sparkles size={10} color="var(--accent)" /> Auto-Duck
                    </button>
                  </div>

                  {/* Voiceover Volume */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12 }}>Voiceover ({liveDraft.voiceoverVolume}%)</span>
                    <button
                      className="icon-btn"
                      style={{ width: 26, height: 26 }}
                      onClick={() => commitPatch({ voiceoverMuted: !liveDraft.voiceoverMuted })}
                      title="Mute voiceover (M)"
                    >
                      {liveDraft.voiceoverMuted ? <VolumeX size={14} color="#fca5a5" /> : <Volume2 size={14} />}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={liveDraft.voiceoverVolume}
                    onChange={(e) => setSliderOverride({ voiceoverVolume: Number(e.target.value) })}
                    onMouseUp={() => commitPatch({ voiceoverVolume: liveDraft.voiceoverVolume })}
                    onTouchEnd={() => commitPatch({ voiceoverVolume: liveDraft.voiceoverVolume })}
                    style={{ width: '100%' }}
                  />

                  {/* Background Music Volume */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12 }}>Background Music ({liveDraft.backgroundMusicVolume}%)</span>
                    <button
                      className="icon-btn"
                      style={{ width: 26, height: 26 }}
                      onClick={() =>
                        commitPatch({ backgroundMusicMuted: !liveDraft.backgroundMusicMuted })
                      }
                      title="Mute background music"
                    >
                      {liveDraft.backgroundMusicMuted ? (
                        <VolumeX size={14} color="#fca5a5" />
                      ) : (
                        <Volume2 size={14} />
                      )}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={liveDraft.backgroundMusicVolume}
                    onChange={(e) =>
                      setSliderOverride({ backgroundMusicVolume: Number(e.target.value) })
                    }
                    onMouseUp={() =>
                      commitPatch({ backgroundMusicVolume: liveDraft.backgroundMusicVolume })
                    }
                    onTouchEnd={() =>
                      commitPatch({ backgroundMusicVolume: liveDraft.backgroundMusicVolume })
                    }
                    style={{ width: '100%' }}
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Fade In (s)</label>
                      <input
                        className="input"
                        type="number"
                        step={0.1}
                        min={0}
                        max={5}
                        value={liveDraft.fadeInSec}
                        onChange={(e) => commitPatch({ fadeInSec: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Fade Out (s)</label>
                      <input
                        className="input"
                        type="number"
                        step={0.1}
                        min={0}
                        max={5}
                        value={liveDraft.fadeOutSec}
                        onChange={(e) => commitPatch({ fadeOutSec: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>

                {/* Captions & Clean Subtitle Presets */}
                <div className="panel-section">
                  <div className="panel-title">
                    <span>Subtitles &amp; Captions</span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, textTransform: 'none', color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={liveDraft.captionsEnabled}
                        onChange={(e) => commitPatch({ captionsEnabled: e.target.checked })}
                      />
                      On
                    </label>
                  </div>

                  <textarea
                    className="input"
                    rows={2}
                    placeholder="Type subtitle text or click AI Sub to generate captions..."
                    value={
                      liveDraft.captionText.trim().startsWith('Welcome to Oakridge Academy')
                        ? ''
                        : liveDraft.captionText
                    }
                    onChange={(e) => setSliderOverride({ captionText: e.target.value })}
                    onBlur={() => commitPatch({ captionText: liveDraft.captionText })}
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                    {[
                      {
                        label: 'Vogue Serif',
                        patch: {
                          captionColor: '#FDE68A',
                          captionBackground: 'rgba(10, 14, 22, 0.78)',
                          captionFontFamily: "'Bodoni Moda', 'Playfair Display', Georgia, serif",
                          captionFontSize: 26,
                        },
                      },
                      {
                        label: 'Dreamy Script',
                        patch: {
                          captionColor: '#F9A8D4',
                          captionBackground: 'rgba(12, 14, 24, 0.74)',
                          captionFontFamily: "'Great Vibes', 'Dancing Script', cursive",
                          captionFontSize: 30,
                        },
                      },
                      {
                        label: 'Viral Bold',
                        patch: {
                          captionColor: '#FACC15',
                          captionBackground: 'rgba(10, 14, 22, 0.82)',
                          captionFontFamily: "'Anton', 'Montserrat', sans-serif",
                          captionFontSize: 28,
                        },
                      },
                      {
                        label: 'Clean Glass',
                        patch: {
                          captionColor: '#FFFFFF',
                          captionBackground: 'rgba(10, 14, 22, 0.72)',
                          captionFontFamily: 'Plus Jakarta Sans, Outfit, sans-serif',
                          captionFontSize: 24,
                        },
                      },
                      {
                        label: 'Cinema',
                        patch: {
                          captionColor: '#FFFFFF',
                          captionBackground: 'transparent',
                          captionFontFamily: 'Outfit, Plus Jakarta Sans, sans-serif',
                          captionFontSize: 26,
                        },
                      },
                      {
                        label: 'Soft White',
                        patch: {
                          captionColor: '#0F172A',
                          captionBackground: 'rgba(248, 250, 252, 0.94)',
                          captionFontFamily: 'Plus Jakarta Sans, sans-serif',
                          captionFontSize: 23,
                        },
                      },
                      {
                        label: 'Mint Glow',
                        patch: {
                          captionColor: '#9AF2C1',
                          captionBackground: 'rgba(9, 13, 21, 0.78)',
                          captionFontFamily: 'Space Grotesk, sans-serif',
                          captionFontSize: 25,
                        },
                      },
                      {
                        label: 'Creator Pop',
                        patch: {
                          captionColor: '#FACC15',
                          captionBackground: 'rgba(10, 14, 22, 0.76)',
                          captionFontFamily: 'Poppins, sans-serif',
                          captionFontSize: 27,
                        },
                      },
                      {
                        label: 'ខ្មែរ Siemreap',
                        patch: {
                          captionColor: '#FFFFFF',
                          captionBackground: 'rgba(10, 14, 22, 0.76)',
                          captionFontFamily: "'Khmer OS Siemreap', 'Siemreap', 'Kantumruy Pro', sans-serif",
                          captionFontSize: 24,
                        },
                      },
                      {
                        label: 'ខ្មែរ មូល Gold',
                        patch: {
                          captionColor: '#FDE68A',
                          captionBackground: 'rgba(10, 14, 22, 0.8)',
                          captionFontFamily: "'Khmer OS Muol Light', 'Khmer OS Muol', 'Moul', serif",
                          captionFontSize: 25,
                        },
                      },
                      {
                        label: 'ខ្មែរ បាត់ដំបង',
                        patch: {
                          captionColor: '#9AF2C1',
                          captionBackground: 'rgba(9, 13, 21, 0.78)',
                          captionFontFamily: "'Khmer OS Battambang', 'Battambang', sans-serif",
                          captionFontSize: 24,
                        },
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '5px 4px', fontSize: 10.5 }}
                        onClick={() => commitPatch(preset.patch)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    {[
                      { label: 'White', hex: '#ffffff' },
                      { label: 'Yellow', hex: '#facc15' },
                      { label: 'Cyan', hex: '#38bdf8' },
                    ].map((swatch) => (
                      <button
                        key={swatch.hex}
                        className={
                          liveDraft.captionColor === swatch.hex ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'
                        }
                        style={{ flex: 1, padding: '4px 6px', fontSize: 11 }}
                        onClick={() => commitPatch({ captionColor: swatch.hex })}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            background: swatch.hex,
                            border: '1px solid rgba(0,0,0,0.4)',
                          }}
                        />
                        {swatch.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                    {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
                      <button
                        key={pos}
                        className={
                          liveDraft.captionPosition === pos ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'
                        }
                        style={{ padding: '5px 4px', fontSize: 11, textTransform: 'capitalize' }}
                        onClick={() => commitPatch({ captionPosition: pos })}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>

                  <select
                    className="input"
                    value={liveDraft.captionFontFamily}
                    onChange={(e) => commitPatch({ captionFontFamily: e.target.value })}
                  >
                    <option value="'Khmer OS Siemreap', 'Siemreap', 'Kantumruy Pro', sans-serif">Khmer OS Siemreap (ខ្មែរ ស្អាត)</option>
                    <option value="'Khmer OS Battambang', 'Battambang', 'Noto Sans Khmer', sans-serif">Khmer OS Battambang (ខ្មែរ បាត់ដំបង)</option>
                    <option value="'Khmer OS Muol Light', 'Khmer OS Muol', 'Moul', serif">Khmer OS Muol Light (ខ្មែរ មូល)</option>
                    <option value="'Khmer OS Koulen', 'Koulen', sans-serif">Khmer OS Koulen (ខ្មែរ គូលែន)</option>
                    <option value="'Khmer OS Freehand', 'Freehand', cursive">Khmer OS Freehand (ខ្មែរ អក្សរដៃ)</option>
                    <option value="'Khmer OS Bokor', 'Bokor', serif">Khmer OS Bokor (ខ្មែរ បូកគោ)</option>
                    <option value="'Khmer OS Metal Chrieng', 'Metal', cursive">Khmer OS Metal Chrieng (ខ្មែរ ទ្រេត)</option>
                    <option value="'Khmer OS Content', 'Content', serif">Khmer OS Content (ខ្មែរ ខ្លឹមសារ)</option>
                    <option value="'Kantumruy Pro', 'Khmer OS Siemreap', 'Noto Sans Khmer', sans-serif">Kantumruy Pro (ខ្មែរ ទំនើប)</option>
                    <option value="'Urbanist', 'Plus Jakarta Sans', sans-serif">Urbanist (Aesthetic Modern)</option>
                    <option value="'Montserrat', sans-serif">Montserrat (Studio Favorite)</option>
                    <option value="'Bodoni Moda', 'Playfair Display', Georgia, serif">Bodoni Moda (Vogue Luxury)</option>
                    <option value="'Fraunces', Georgia, serif">Fraunces (Soft Editorial)</option>
                    <option value="'DM Serif Display', Georgia, serif">DM Serif Display (Magazine)</option>
                    <option value="'Great Vibes', 'Dancing Script', cursive">Great Vibes (Pretty Script)</option>
                    <option value="'Allura', cursive">Allura (Silky Calligraphy)</option>
                    <option value="'Sacramento', cursive">Sacramento (Signature)</option>
                    <option value="'Josefin Sans', sans-serif">Josefin Sans (Chic Fashion)</option>
                    <option value="'Anton', 'Montserrat', sans-serif">Anton (Viral Bold)</option>
                    <option value="Outfit, Plus Jakarta Sans, sans-serif">Outfit (Modern)</option>
                    <option value="Plus Jakarta Sans, Outfit, sans-serif">Plus Jakarta Sans</option>
                    <option value="Poppins, sans-serif">Poppins (Clean)</option>
                    <option value="Space Grotesk, sans-serif">Space Grotesk</option>
                    <option value="Bebas Neue, sans-serif">Bebas Neue (Poster)</option>
                    <option value="Playfair Display, Georgia, serif">Playfair Display</option>
                  </select>

                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Font Size ({liveDraft.captionFontSize}px)
                    </label>
                    <input
                      type="range"
                      min={14}
                      max={40}
                      value={liveDraft.captionFontSize}
                      onChange={(e) => setSliderOverride({ captionFontSize: Number(e.target.value) })}
                      onMouseUp={() => commitPatch({ captionFontSize: liveDraft.captionFontSize })}
                      onTouchEnd={() => commitPatch({ captionFontSize: liveDraft.captionFontSize })}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11 }}
                      onClick={() => {
                        const captionClips = clips.filter((c) => c.track === 'caption');
                        const formatSrtTime = (s: number) => {
                          const mins = String(Math.floor(s / 60)).padStart(2, '0');
                          const secs = String(Math.floor(s % 60)).padStart(2, '0');
                          const ms = String(Math.round((s % 1) * 1000)).padStart(3, '0');
                          return `00:${mins}:${secs},${ms}`;
                        };
                        const body = (captionClips.length > 0
                          ? captionClips
                          : [{ startSec: 0, durationSec: 4, label: liveDraft.captionText }]
                        )
                          .map(
                            (c, i) =>
                              `${i + 1}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.startSec + c.durationSec)}\n${c.label}\n`
                          )
                          .join('\n');
                        const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${projectTitle.replace(/\s+/g, '-').toLowerCase()}.srt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download SRT
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11 }}
                      onClick={() => {
                        const captionClips = clips.filter((c) => c.track === 'caption');
                        const formatVttTime = (s: number) => {
                          const mins = String(Math.floor(s / 60)).padStart(2, '0');
                          const secs = String(Math.floor(s % 60)).padStart(2, '0');
                          const ms = String(Math.round((s % 1) * 1000)).padStart(3, '0');
                          return `00:${mins}:${secs}.${ms}`;
                        };
                        const body =
                          'WEBVTT\n\n' +
                          (captionClips.length > 0
                            ? captionClips
                            : [{ startSec: 0, durationSec: 4, label: liveDraft.captionText }]
                          )
                            .map(
                              (c) =>
                                `${formatVttTime(c.startSec)} --> ${formatVttTime(c.startSec + c.durationSec)}\n${c.label}\n`
                            )
                            .join('\n');
                        const blob = new Blob([body], { type: 'text/vtt;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${projectTitle.replace(/\s+/g, '-').toLowerCase()}.vtt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download VTT
                    </button>
                  </div>

                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', width: '100%', fontSize: 11 }}>
                    <Upload size={12} /> Import SRT / VTT Subtitles
                    <input type="file" accept=".srt,.vtt,text/plain" hidden onChange={handleImportSubtitles} />
                  </label>
                  {subtitleNotice && (
                    <div style={{ fontSize: 11, color: 'var(--accent)' }}>{subtitleNotice}</div>
                  )}
                </div>
              </>
            )}

            {inspectorTab === 'clip' &&
              (selectedClip ? (
                <>
                  <div className="panel-section">
                    <div className="panel-title">
                      <span>Selected {selectedClip.track} Clip</span>
                      <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                        {selectedClip.durationSec}s
                      </span>
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Label / Text</label>
                      <input
                        className="input"
                        value={selectedClip.label}
                        onChange={(e) =>
                          onChangeClips(
                            clips.map((c) => (c.id === selectedClip.id ? { ...c, label: e.target.value } : c))
                          )
                        }
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Start (s)</label>
                        <input
                          className="input"
                          type="number"
                          step={0.1}
                          min={0}
                          value={selectedClip.startSec}
                          onChange={(e) =>
                            commitClips(
                              clips.map((c) =>
                                c.id === selectedClip.id
                                  ? { ...c, startSec: Math.max(0, Number(e.target.value)) }
                                  : c
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Duration (s)</label>
                        <input
                          className="input"
                          type="number"
                          step={0.1}
                          min={0.25}
                          value={selectedClip.durationSec}
                          onChange={(e) =>
                            commitClips(trimClipRight(clips, selectedClip.id, Number(e.target.value)))
                          }
                        />
                      </div>
                    </div>

                    {(selectedClip.mediaUrl || (selectedClip.sourceStartSec ?? 0) > 0) && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: 11,
                          color: 'var(--text-secondary)',
                          background: 'rgba(255,255,255,0.03)',
                          borderRadius: 8,
                          padding: '6px 9px',
                        }}
                      >
                        <span>Source In-Point</span>
                        <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}>
                          {formatTimecode(selectedClip.sourceStartSec ?? 0)}
                          {selectedClip.sourceDurationSec
                            ? ` / ${formatTimecode(selectedClip.sourceDurationSec)}`
                            : ''}
                        </span>
                      </div>
                    )}

                    {(selectedClip.track === 'video' || selectedClip.track === 'text' || selectedClip.track === 'overlay') && (() => {
                      const localElapsed = Number(
                        Math.max(0, Math.min(selectedClip.durationSec, playhead - selectedClip.startSec)).toFixed(2)
                      );
                      const kfList = selectedClip.keyframes || [];
                      const curKfVal = interpolateClipKeyframes(kfList, localElapsed);
                      const kfOnPlayhead = findKeyframeAtTime(kfList, localElapsed, 0.12);
                      const prevKf = [...kfList].reverse().find((k) => k.timeSec < localElapsed - 0.12);
                      const nextKf = kfList.find((k) => k.timeSec > localElapsed + 0.12);

                      return (
                        <div
                          className="panel-hero-aurora"
                          style={{
                            padding: 11,
                            borderRadius: 13,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Diamond size={11} fill="currentColor" /> Keyframe Scale ({kfList.length})
                            </span>
                            <div style={{ display: 'flex', gap: 3 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 5px', fontSize: 10 }}
                                disabled={!prevKf}
                                onClick={() => prevKf && setPlayhead(Number((selectedClip.startSec + prevKf.timeSec).toFixed(2)))}
                                title="Jump to previous keyframe"
                              >
                                ◀
                              </button>
                              <button
                                type="button"
                                className={kfOnPlayhead ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'}
                                style={{ padding: '2px 7px', fontSize: 10 }}
                                onClick={() => handleToggleKeyframeAtPlayhead(selectedClip)}
                                title="Add or remove Keyframe at Playhead (Shift+K)"
                              >
                                {kfOnPlayhead ? '− ◆' : '+ ◆'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 5px', fontSize: 10 }}
                                disabled={!nextKf}
                                onClick={() => nextKf && setPlayhead(Number((selectedClip.startSec + nextKf.timeSec).toFixed(2)))}
                                title="Jump to next keyframe"
                              >
                                ▶
                              </button>
                            </div>
                          </div>

                          {/* Visual CapCut Keyframe Scale Curve Graph (SVG) */}
                          {kfList.length > 0 && (
                            <div
                              style={{
                                position: 'relative',
                                height: 54,
                                borderRadius: 8,
                                background: 'rgba(6, 10, 18, 0.78)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                overflow: 'hidden',
                              }}
                              title="Click any diamond on the curve to jump playhead to that Key Scale point"
                            >
                              <svg width="100%" height="54" viewBox="0 0 220 54" preserveAspectRatio="none">
                                {/* 100% baseline guide */}
                                <line x1="0" y1="38" x2="220" y2="38" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
                                {(() => {
                                  const dur = Math.max(0.1, selectedClip.durationSec);
                                  const pts = Array.from({ length: 36 }, (_, idx) => {
                                    const tSec = (idx / 35) * dur;
                                    const sc = interpolateClipKeyframes(kfList, tSec).scale;
                                    const x = (idx / 35) * 204 + 8;
                                    const y = 48 - ((Math.min(2.6, Math.max(0.3, sc)) - 0.3) / 2.3) * 40;
                                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                                  }).join(' ');
                                  const phX = (localElapsed / dur) * 204 + 8;
                                  return (
                                    <>
                                      <polyline
                                        fill="none"
                                        stroke="#9AF2C1"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        points={pts}
                                      />
                                      <line x1={phX} y1="0" x2={phX} y2="54" stroke="rgba(253,224,71,0.7)" strokeWidth="1.2" />
                                      {kfList.map((k) => {
                                        const kx = (k.timeSec / dur) * 204 + 8;
                                        const ky = 48 - ((Math.min(2.6, Math.max(0.3, k.scale)) - 0.3) / 2.3) * 40;
                                        const activeK = Math.abs(k.timeSec - localElapsed) <= 0.14;
                                        return (
                                          <g
                                            key={k.id}
                                            style={{ cursor: 'pointer' }}
                                            onClick={() =>
                                              setPlayhead(Number((selectedClip.startSec + k.timeSec).toFixed(2)))
                                            }
                                          >
                                            <polygon
                                              points={`${kx},${ky - 5} ${kx + 5},${ky} ${kx},${ky + 5} ${kx - 5},${ky}`}
                                              fill={activeK ? '#FDE047' : '#9AF2C1'}
                                              stroke="#090D16"
                                              strokeWidth="1.2"
                                            />
                                          </g>
                                        );
                                      })}
                                    </>
                                  );
                                })()}
                              </svg>
                            </div>
                          )}

                          {/* Individual Keyframe Chips — click to jump or × to delete any single diamond */}
                          {kfList.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {kfList.map((k) => {
                                const isSelKf =
                                  selectedKeyframe?.clipId === selectedClip.id &&
                                  selectedKeyframe?.kfId === k.id;
                                const isAtPlayhead = Math.abs(k.timeSec - localElapsed) <= 0.16;
                                return (
                                  <span
                                    key={k.id}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      padding: '2px 6px',
                                      borderRadius: 6,
                                      fontSize: 10,
                                      fontFamily: 'var(--mono)',
                                      background:
                                        isSelKf || isAtPlayhead
                                          ? 'rgba(253, 224, 71, 0.18)'
                                          : 'rgba(154, 242, 193, 0.1)',
                                      border:
                                        isSelKf || isAtPlayhead
                                          ? '1px solid rgba(253, 224, 71, 0.65)'
                                          : '1px solid rgba(154, 242, 193, 0.28)',
                                      color: isSelKf || isAtPlayhead ? '#FDE047' : '#9AF2C1',
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPlayhead(Number((selectedClip.startSec + k.timeSec).toFixed(2)))
                                      }
                                      style={{
                                        color: 'inherit',
                                        fontWeight: 700,
                                        fontSize: 10,
                                        padding: 0,
                                      }}
                                      title="Jump to this keyframe"
                                    >
                                      ◆ {formatTimecode(selectedClip.startSec + k.timeSec)} ({Math.round(k.scale * 100)}%)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveKeyframeById(selectedClip.id, k.id)}
                                      style={{
                                        color: '#FCA5A5',
                                        fontWeight: 800,
                                        fontSize: 11,
                                        padding: '0 2px',
                                        lineHeight: 1,
                                      }}
                                      title="Remove this keyframe"
                                      aria-label={`Remove keyframe at ${formatTimecode(selectedClip.startSec + k.timeSec)}`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          <div>
                            <label style={{ fontSize: 10.5, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                              <span>Key Scale (Alt+↑/↓)</span>
                              <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}>
                                {Math.round(curKfVal.scale * 100)}%
                              </span>
                            </label>
                            <input
                              type="range"
                              min={0.3}
                              max={3}
                              step={0.05}
                              value={curKfVal.scale}
                              onChange={(e) =>
                                handleUpdateClipKeyframeValue(selectedClip, { scale: Number(e.target.value) })
                              }
                              style={{ width: '100%' }}
                            />
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3, marginTop: 4 }}>
                              {[0.5, 1, 1.25, 1.5, 2].map((sc) => (
                                <button
                                  key={sc}
                                  type="button"
                                  className={
                                    Math.abs(curKfVal.scale - sc) < 0.04
                                      ? 'btn btn-primary btn-sm'
                                      : 'btn btn-secondary btn-sm'
                                  }
                                  style={{ fontSize: 9.5, padding: '2px 1px', fontFamily: 'var(--mono)' }}
                                  onClick={() => handleUpdateClipKeyframeValue(selectedClip, { scale: sc }, true)}
                                >
                                  {Math.round(sc * 100)}%
                                </button>
                              ))}
                            </div>
                          </div>

                          {kfOnPlayhead && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>Curve:</span>
                              {TRANSITION_EASINGS.map((es) => (
                                <button
                                  key={es.id}
                                  type="button"
                                  className={
                                    (kfOnPlayhead.easing || 'smooth') === es.id
                                      ? 'btn btn-primary btn-sm'
                                      : 'btn btn-secondary btn-sm'
                                  }
                                  style={{ flex: 1, fontSize: 9.5, padding: '2px 2px' }}
                                  onClick={() =>
                                    handleUpdateClipKeyframeValue(selectedClip, { easing: es.id }, true)
                                  }
                                >
                                  {es.label}
                                </button>
                              ))}
                            </div>
                          )}

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 10px' }}>
                            <div>
                              <div className="slider-meta-row">
                                <span>Pos X</span>
                                <span className="slider-meta-val">{curKfVal.xPercent}%</span>
                              </div>
                              <input
                                type="range"
                                min={-50}
                                max={50}
                                step={1}
                                value={curKfVal.xPercent}
                                onChange={(e) =>
                                  handleUpdateClipKeyframeValue(selectedClip, { xPercent: Number(e.target.value) })
                                }
                                style={{ width: '100%' }}
                              />
                            </div>
                            <div>
                              <div className="slider-meta-row">
                                <span>Pos Y</span>
                                <span className="slider-meta-val">{curKfVal.yPercent}%</span>
                              </div>
                              <input
                                type="range"
                                min={-50}
                                max={50}
                                step={1}
                                value={curKfVal.yPercent}
                                onChange={(e) =>
                                  handleUpdateClipKeyframeValue(selectedClip, { yPercent: Number(e.target.value) })
                                }
                                style={{ width: '100%' }}
                              />
                            </div>
                            <div>
                              <div className="slider-meta-row">
                                <span>Rotate</span>
                                <span className="slider-meta-val">{curKfVal.rotationDeg}°</span>
                              </div>
                              <input
                                type="range"
                                min={-180}
                                max={180}
                                step={1}
                                value={curKfVal.rotationDeg}
                                onChange={(e) =>
                                  handleUpdateClipKeyframeValue(selectedClip, { rotationDeg: Number(e.target.value) })
                                }
                                style={{ width: '100%' }}
                              />
                            </div>
                            <div>
                              <div className="slider-meta-row">
                                <span>Opacity</span>
                                <span className="slider-meta-val">{Math.round(curKfVal.opacity * 100)}%</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={curKfVal.opacity}
                                onChange={(e) =>
                                  handleUpdateClipKeyframeValue(selectedClip, { opacity: Number(e.target.value) })
                                }
                                style={{ width: '100%' }}
                              />
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                            {(
                              [
                                ['zoom-in', 'Zoom In'],
                                ['zoom-out', 'Zoom Out'],
                                ['pan-scale', 'Pan+Scale'],
                                ['beat-pulse', 'Beat Pulse'],
                                ['spin-pop', 'Spin Pop'],
                              ] as Array<[KeyframePresetId, string]>
                            ).map(([id, lbl]) => (
                              <button
                                key={id}
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: 9.5, padding: '5px 3px' }}
                                onClick={() => handleApplyKeyframePreset(selectedClip, id)}
                              >
                                ◆ {lbl}
                              </button>
                            ))}
                            {kfList.length > 0 ? (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                style={{ fontSize: 9.5, padding: '5px 3px' }}
                                onClick={() => {
                                  commitClips(
                                    clips.map((c) => (c.id === selectedClip.id ? { ...c, keyframes: [] } : c))
                                  );
                                  flashCutNotice('Cleared all keyframes on clip.');
                                }}
                              >
                                ✕ Clear ◆
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: 9.5, padding: '5px 3px' }}
                                onClick={() =>
                                  handleUpdateClipKeyframeValue(
                                    selectedClip,
                                    { scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1 },
                                    true
                                  )
                                }
                              >
                                ↺ Reset 100%
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {(selectedClip.track === 'video' || selectedClip.track === 'audio' || selectedClip.track === 'sfx') && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Clip Sound ({selectedClip.muted ? 'Muted' : `${selectedClip.volume ?? 100}%`})
                          </label>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            onClick={() =>
                              commitClips(
                                clips.map((c) =>
                                  c.id === selectedClip.id ? { ...c, muted: !c.muted } : c
                                )
                              )
                            }
                            title="Mute / Unmute this clip"
                          >
                            {selectedClip.muted ? (
                              <VolumeX size={13} color="#FCA5A5" />
                            ) : (
                              <Volume2 size={13} color="var(--accent)" />
                            )}
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={selectedClip.volume ?? 100}
                          onChange={(e) =>
                            onChangeClips(
                              clips.map((c) =>
                                c.id === selectedClip.id
                                  ? { ...c, volume: Number(e.target.value), muted: false }
                                  : c
                              )
                            )
                          }
                          style={{ width: '100%' }}
                        />
                      </div>
                    )}

                    <div>
                      <div className="slider-meta-row">
                        <span>Speed Ramp Preset</span>
                        <span className="slider-meta-val">{selectedClip.speed || 1}x</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                        {CAPCUT_SPEED_PRESETS.map((sp) => (
                          <button
                            key={sp.speed}
                            type="button"
                            className={
                              (selectedClip.speed || 1) === sp.speed
                                ? 'btn btn-primary btn-sm'
                                : 'btn btn-secondary btn-sm'
                            }
                            style={{ fontSize: 10, padding: '4px 2px', fontFamily: 'var(--mono)' }}
                            onClick={() =>
                              commitClips(
                                clips.map((c) => (c.id === selectedClip.id ? { ...c, speed: sp.speed } : c))
                              )
                            }
                          >
                            {sp.label} <span style={{ opacity: 0.72, fontFamily: 'var(--sans)' }}>{sp.tag}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedClip.track === 'video' && (
                      <>
                        {/* Transform: Flip H / Flip V / Rotate 90° */}
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Transform &amp; Mirror</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginTop: 4 }}>
                            <button
                              type="button"
                              className={selectedClip.flipX ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                              style={{ fontSize: 10.5, padding: '5px 4px' }}
                              onClick={() =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id ? { ...c, flipX: !c.flipX } : c
                                  )
                                )
                              }
                            >
                              <FlipHorizontal2 size={12} /> Flip H
                            </button>
                            <button
                              type="button"
                              className={selectedClip.flipY ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                              style={{ fontSize: 10.5, padding: '5px 4px' }}
                              onClick={() =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id ? { ...c, flipY: !c.flipY } : c
                                  )
                                )
                              }
                            >
                              <FlipVertical2 size={12} /> Flip V
                            </button>
                            <button
                              type="button"
                              className={(selectedClip.rotateDeg || 0) % 360 !== 0 ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                              style={{ fontSize: 10.5, padding: '5px 4px' }}
                              onClick={() =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, rotateDeg: ((c.rotateDeg || 0) + 90) % 360 }
                                      : c
                                  )
                                )
                              }
                            >
                              <RotateCw size={12} /> {selectedClip.rotateDeg || 0}°
                            </button>
                          </div>
                        </div>

                        {/* CapCut Canvas Background Fill (Blur Video / Solid / Gradient) */}
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Canvas Background (9:16 / 16:9 Fill)</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginTop: 4 }}>
                            {VIDEO_CANVAS_BG_PRESETS.map((bg) => (
                              <button
                                key={bg.id}
                                type="button"
                                className={`filter-swatch-card${canvasBgPresetId === bg.id ? ' active' : ''}`}
                                style={{ padding: 4 }}
                                onClick={() => {
                                  setCanvasBgPresetId(bg.id);
                                  flashCutNotice(`Canvas background: ${bg.label}`);
                                }}
                              >
                                <span
                                  className="filter-swatch-preview"
                                  style={{ height: 18, background: bg.swatch }}
                                />
                                <span style={{ fontSize: 9.5 }}>{bg.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Live CapCut Color Grading Adjustments */}
                        {(() => {
                          const adj = { ...DEFAULT_CLIP_COLOR_ADJUST, ...(selectedClip.colorAdjust || {}) };
                          return (
                            <div
                              style={{
                                padding: 10,
                                borderRadius: 12,
                                background: 'rgba(255,255,255,0.025)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 7,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  <Sliders size={11} /> Color Grading (Live)
                                </span>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '2px 6px', fontSize: 10 }}
                                  onClick={() =>
                                    handleUpdateClipColorAdjust(selectedClip.id, DEFAULT_CLIP_COLOR_ADJUST, true)
                                  }
                                >
                                  Reset
                                </button>
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 10px' }}>
                                <div>
                                  <div className="slider-meta-row">
                                    <span>Brightness</span>
                                    <span className="slider-meta-val">{adj.brightness}</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-50}
                                    max={50}
                                    value={adj.brightness}
                                    onChange={(e) =>
                                      handleUpdateClipColorAdjust(selectedClip.id, { brightness: Number(e.target.value) })
                                    }
                                    style={{ width: '100%' }}
                                  />
                                </div>
                                <div>
                                  <div className="slider-meta-row">
                                    <span>Contrast</span>
                                    <span className="slider-meta-val">{adj.contrast}</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-50}
                                    max={50}
                                    value={adj.contrast}
                                    onChange={(e) =>
                                      handleUpdateClipColorAdjust(selectedClip.id, { contrast: Number(e.target.value) })
                                    }
                                    style={{ width: '100%' }}
                                  />
                                </div>
                                <div>
                                  <div className="slider-meta-row">
                                    <span>Saturation</span>
                                    <span className="slider-meta-val">{adj.saturation}</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-60}
                                    max={60}
                                    value={adj.saturation}
                                    onChange={(e) =>
                                      handleUpdateClipColorAdjust(selectedClip.id, { saturation: Number(e.target.value) })
                                    }
                                    style={{ width: '100%' }}
                                  />
                                </div>
                                <div>
                                  <div className="slider-meta-row">
                                    <span>Warmth</span>
                                    <span className="slider-meta-val">{adj.warmth}</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-40}
                                    max={40}
                                    value={adj.warmth}
                                    onChange={(e) =>
                                      handleUpdateClipColorAdjust(selectedClip.id, { warmth: Number(e.target.value) })
                                    }
                                    style={{ width: '100%' }}
                                  />
                                </div>
                              </div>
                              <div>
                                <div className="slider-meta-row">
                                  <span>Cinema Vignette</span>
                                  <span className="slider-meta-val">{adj.vignette}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={80}
                                  value={adj.vignette}
                                  onChange={(e) =>
                                    handleUpdateClipColorAdjust(selectedClip.id, { vignette: Number(e.target.value) })
                                  }
                                  style={{ width: '100%' }}
                                />
                              </div>
                            </div>
                          );
                        })()}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                          <div>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Video Frame</label>
                            <select
                              className="input"
                              value={selectedClip.videoFit || 'contain'}
                              onChange={(e) =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, videoFit: e.target.value as 'contain' | 'cover' }
                                      : c
                                  )
                                )
                              }
                            >
                              <option value="contain">Fit Full</option>
                              <option value="cover">Fill Crop</option>
                            </select>
                          </div>
                          <div>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              Zoom Crop ({(selectedClip.videoScale || 1).toFixed(1)}x)
                            </label>
                            <input
                              type="range"
                              min={1}
                              max={2.2}
                              step={0.1}
                              value={selectedClip.videoScale || 1}
                              onChange={(e) =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, videoScale: Number(e.target.value) }
                                      : c
                                  )
                                )
                              }
                              style={{ width: '100%', marginTop: 9 }}
                            />
                          </div>
                        </div>

                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ken Burns Motion</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginTop: 4 }}>
                            {MOTIONS.map((m) => (
                              <button
                                key={m.id}
                                className={
                                  (selectedClip.motion || 'none') === m.id
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10.5, padding: '4px 3px' }}
                                onClick={() =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id ? { ...c, motion: m.id } : c
                                    )
                                  )
                                }
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Cut / In Animation</label>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ fontSize: 10, padding: '2px 6px', color: 'var(--accent)' }}
                              onClick={() => handlePreviewClipAnimation(selectedClip)}
                            >
                              ▶ Preview
                            </button>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                            {TRANSITIONS.map((tr) => (
                              <button
                                key={tr.id}
                                className={
                                  (selectedClip.transition || 'none') === tr.id
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10, padding: '4px 2px' }}
                                onClick={() => {
                                  const next = {
                                    ...selectedClip,
                                    transition: tr.id,
                                    transitionDurationSec: selectedClip.transitionDurationSec ?? 0.6,
                                  };
                                  commitClips(clips.map((c) => (c.id === selectedClip.id ? next : c)));
                                }}
                              >
                                {tr.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Out / Exit Animation</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                            {OUT_TRANSITIONS.map((tr) => (
                              <button
                                key={tr.id}
                                className={
                                  (selectedClip.outTransition || 'none') === tr.id
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10, padding: '4px 2px' }}
                                onClick={() =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id ? { ...c, outTransition: tr.id } : c
                                    )
                                  )
                                }
                              >
                                {tr.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              Animation Speed ({(selectedClip.transitionDurationSec ?? 0.6).toFixed(1)}s)
                            </label>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ fontSize: 10, padding: '2px 6px' }}
                              onClick={() => handleApplyTransitionToAllCuts(selectedClip)}
                            >
                              Apply All Cuts
                            </button>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={2.5}
                            step={0.1}
                            value={selectedClip.transitionDurationSec ?? 0.6}
                            onChange={(e) =>
                              onChangeClips(
                                clips.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, transitionDurationSec: Number(e.target.value) }
                                    : c
                                )
                              )
                            }
                            style={{ width: '100%' }}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Animation Easing</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginTop: 4 }}>
                            {TRANSITION_EASINGS.map((es) => (
                              <button
                                key={es.id}
                                className={
                                  (selectedClip.transitionEasing || 'smooth') === es.id
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10, padding: '4px 2px' }}
                                onClick={() =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id ? { ...c, transitionEasing: es.id } : c
                                    )
                                  )
                                }
                              >
                                {es.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    {(selectedClip.track === 'text' || selectedClip.track === 'overlay') && (
                      <>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Overlay / Credits Animation</label>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ fontSize: 10, padding: '2px 6px', color: 'var(--accent)' }}
                              onClick={() => handlePreviewClipAnimation(selectedClip)}
                            >
                              ▶ Preview
                            </button>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                            {OVERLAY_ANIMATIONS.map((an) => (
                              <button
                                key={an.id}
                                className={
                                  (selectedClip.overlayAnimation || 'none') === an.id
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10, padding: '4px 2px' }}
                                onClick={() =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id
                                        ? {
                                            ...c,
                                            overlayAnimation: an.id,
                                            creditsLines:
                                              an.id === 'credits-roll' && !c.creditsLines
                                                ? [...DEFAULT_CREDITS_LINES]
                                                : c.creditsLines,
                                          }
                                        : c
                                    )
                                  )
                                }
                              >
                                {an.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {selectedClip.overlayAnimation === 'credits-roll' && (
                          <div>
                            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              Scrolling Credits Lines (1 per line · ALL CAPS = heading)
                            </label>
                            <textarea
                              className="input"
                              rows={6}
                              value={(selectedClip.creditsLines || DEFAULT_CREDITS_LINES).join('\n')}
                              onChange={(e) =>
                                onChangeClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, creditsLines: e.target.value.split('\n') }
                                      : c
                                  )
                                )
                              }
                              style={{ fontSize: 11, lineHeight: 1.45, marginTop: 4, resize: 'vertical' }}
                            />
                          </div>
                        )}

                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Overlay Position</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                            {(
                              [
                                ['top-left', 'Top-L'],
                                ['top', 'Top'],
                                ['top-right', 'Top-R'],
                                ['center', 'Center'],
                                ['bottom-left', 'Bot-L'],
                                ['bottom-right', 'Bot-R'],
                              ] as Array<[OverlayPlacement, string]>
                            ).map(([pos, label]) => (
                              <button
                                key={pos}
                                className={
                                  (selectedClip.overlayPlacement || (selectedClip.overlaySrc ? 'top-right' : 'top')) === pos
                                    ? 'btn btn-primary btn-sm'
                                    : 'btn btn-secondary btn-sm'
                                }
                                style={{ fontSize: 10, padding: '4px 2px' }}
                                onClick={() =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id ? { ...c, overlayPlacement: pos } : c
                                    )
                                  )
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Overlay Size ({Math.round((selectedClip.overlayScale || 1) * 100)}%)
                          </label>
                          <input
                            type="range"
                            min={0.4}
                            max={1.8}
                            step={0.1}
                            value={selectedClip.overlayScale || 1}
                            onChange={(e) =>
                              onChangeClips(
                                clips.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, overlayScale: Number(e.target.value) }
                                    : c
                                )
                              )
                            }
                            style={{ width: '100%' }}
                          />
                        </div>

                        {!selectedClip.overlaySrc && (
                          <>
                            <select
                              className="input"
                              value={selectedClip.overlayFontFamily || "'Space Grotesk', 'Khmer OS Siemreap', sans-serif"}
                              onChange={(e) =>
                                commitClips(
                                  clips.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, overlayFontFamily: e.target.value }
                                      : c
                                  )
                                )
                              }
                            >
                              <option value="'Space Grotesk', 'Khmer OS Siemreap', sans-serif">Space Grotesk + Khmer</option>
                              <option value="'Khmer OS Muol Light', 'Moul', serif">Khmer OS Muol Light (ខ្មែរ មូល)</option>
                              <option value="'Khmer OS Koulen', 'Koulen', sans-serif">Khmer OS Koulen (ខ្មែរ Poster)</option>
                              <option value="'Khmer OS Siemreap', 'Siemreap', sans-serif">Khmer OS Siemreap</option>
                              <option value="'Bodoni Moda', Georgia, serif">Bodoni Moda (Vogue)</option>
                              <option value="'Great Vibes', cursive">Great Vibes (Pretty Script)</option>
                              <option value="'Anton', sans-serif">Anton (Viral Bold)</option>
                            </select>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              {['#FFFFFF', '#9AF2C1', '#FDE68A', '#F9A8D4', '#38BDF8'].map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  className="swatch-dot"
                                  style={{
                                    width: 20,
                                    height: 20,
                                    background: hex,
                                    border:
                                      (selectedClip.overlayColor || '#FFFFFF') === hex
                                        ? '2px solid #FFFFFF'
                                        : '1px solid rgba(255,255,255,0.2)',
                                  }}
                                  onClick={() =>
                                    commitClips(
                                      clips.map((c) =>
                                        c.id === selectedClip.id ? { ...c, overlayColor: hex } : c
                                      )
                                    )
                                  }
                                />
                              ))}
                              <input
                                type="color"
                                value={selectedClip.overlayColor || '#FFFFFF'}
                                onChange={(e) =>
                                  commitClips(
                                    clips.map((c) =>
                                      c.id === selectedClip.id
                                        ? { ...c, overlayColor: e.target.value }
                                        : c
                                    )
                                  )
                                }
                                style={{ width: 24, height: 22, border: 'none', background: 'transparent' }}
                              />
                            </div>
                          </>
                        )}
                      </>
                    )}

                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Track Tag Color</label>
                      <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                        {['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'].map((hex) => (
                          <button
                            key={hex}
                            className="swatch-dot"
                            onClick={() =>
                              commitClips(
                                clips.map((c) => (c.id === selectedClip.id ? { ...c, color: hex } : c))
                              )
                            }
                            style={{
                              width: 22,
                              height: 22,
                              background: hex,
                              border: selectedClip.color === hex ? '2px solid #FFFFFF' : 'none',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">CapCut Cut Actions</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <button className="btn btn-primary btn-sm" style={{ fontSize: 11 }} onClick={handleSplitAtPlayhead}>
                        <Scissors size={12} /> Split (S)
                      </button>
                      <button className="btn btn-secondary btn-sm" style={{ fontSize: 11 }} onClick={handleDuplicateSelectedClip}>
                        <Copy size={12} /> Duplicate
                      </button>
                      <button className="btn btn-secondary btn-sm" style={{ fontSize: 11 }} onClick={handleTrimLeftQ}>
                        <ArrowLeftToLine size={12} /> Trim Left (Q)
                      </button>
                      <button className="btn btn-secondary btn-sm" style={{ fontSize: 11 }} onClick={handleTrimRightW}>
                        <ArrowRightToLine size={12} /> Trim Right (W)
                      </button>
                      {selectedClip.track === 'video' && (
                        <>
                          <button className="btn btn-secondary btn-sm" style={{ fontSize: 11 }} onClick={handleFreezeFrame}>
                            <Snowflake size={12} color="#38bdf8" /> Freeze (F)
                          </button>
                          <button
                            className={selectedClip.isReversed ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                            style={{ fontSize: 11 }}
                            onClick={() =>
                              commitClips(
                                clips.map((c) =>
                                  c.id === selectedClip.id ? { ...c, isReversed: !c.isReversed } : c
                                )
                              )
                            }
                          >
                            <RotateCcw size={12} /> {selectedClip.isReversed ? 'Reversed' : 'Reverse'}
                          </button>
                        </>
                      )}
                    </div>

                    {selectedClip.track === 'caption' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            const words = selectedClip.label.split(' ');
                            const mid = Math.max(1, Math.ceil(words.length / 2));
                            const halfDur = Number((selectedClip.durationSec / 2).toFixed(2));
                            const first: VideoClip = {
                              ...selectedClip,
                              durationSec: halfDur,
                              label: words.slice(0, mid).join(' '),
                            };
                            const second: VideoClip = {
                              ...selectedClip,
                              id: `cap-split-${Date.now()}`,
                              name: `${selectedClip.name} (2)`,
                              startSec: Number((selectedClip.startSec + halfDur).toFixed(2)),
                              durationSec: halfDur,
                              label: words.slice(mid).join(' ') || selectedClip.label,
                            };
                            commitClips(
                              clips.flatMap((c) => (c.id === selectedClip.id ? [first, second] : [c]))
                            );
                          }}
                        >
                          Split Caption
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            const capClips = clips
                              .filter((c) => c.track === 'caption')
                              .sort((a, b) => a.startSec - b.startSec);
                            const idx = capClips.findIndex((c) => c.id === selectedClip.id);
                            const nextCap = idx >= 0 ? capClips[idx + 1] : null;
                            if (!nextCap) return;
                            const merged: VideoClip = {
                              ...selectedClip,
                              durationSec: Number(
                                (nextCap.startSec + nextCap.durationSec - selectedClip.startSec).toFixed(2)
                              ),
                              label: `${selectedClip.label} ${nextCap.label}`.trim(),
                            };
                            commitClips(
                              clips
                                .filter((c) => c.id !== nextCap.id)
                                .map((c) => (c.id === selectedClip.id ? merged : c))
                            );
                          }}
                        >
                          Merge Next
                        </button>
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <button
                        className="btn btn-danger btn-sm"
                        style={{ fontSize: 11 }}
                        title="Delete clip and slide later clips left to close gap (Shift+Del)"
                        onClick={handleRippleDelete}
                      >
                        <Trash2 size={12} /> Ripple Del
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, color: '#FCA5A5' }}
                        onClick={() => handleDeleteClipById(selectedClip.id, false)}
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="panel-section">
                  <div className="subtext-card">
                    Click any clip on the timeline to trim its left/right edges, split with Razor (`B`), or use `Q` / `W` to chop to the playhead.
                  </div>
                </div>
              ))}

            {inspectorTab === 'exports' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="subtext-card">
                  Exported versions are immutable snapshots and never change when you edit the draft.
                </div>
                {exportHistory.length === 0 ? (
                  <div className="panel-section" style={{ textAlign: 'center', padding: 18 }}>
                    <div className="subtext-card">
                      No exports yet. Click <strong>Export v1</strong> above to create your first immutable snapshot, or click <strong>Export Video</strong> to download a cut `.webm` video.
                    </div>
                  </div>
                ) : (
                  exportHistory.map((exp) => (
                    <div key={exp.id} className="panel-section" style={{ gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="display-title" style={{ fontWeight: 700 }}>
                          Export v{exp.version}
                        </span>
                        <span className="badge" style={{ color: 'var(--success)' }}>
                          {exp.status}
                        </span>
                      </div>
                      <div className="subtext-meta" style={{ fontSize: 10.5 }}>
                        {new Date(exp.createdAt).toLocaleString()}
                      </div>
                      <div className="subtext-card" style={{ fontSize: 11 }}>
                        VO: {exp.editorState.voiceoverVolume}% · BGM: {exp.editorState.backgroundMusicVolume}% · {exp.editorState.captionPosition}
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1, fontSize: 11 }}
                          onClick={() => {
                            const blob = new Blob([JSON.stringify(exp, null, 2)], {
                              type: 'application/json',
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${exp.fileName}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                        >
                          <Download size={12} /> Download
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, fontSize: 11 }}
                          onClick={() => commitEdit(structuredClone(exp.editorState))}
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </aside>
        )}
      </div>

      {/* Bottom CapCut Multi-Track Timeline (Trim Handles + Razor Tool + Snap + All 5 Tracks!) */}
      <div
        style={{
          height: isCompactVideo ? 232 : 274,
          borderTop: '1px solid var(--border-strong)',
          background: 'linear-gradient(180deg, #0E131E 0%, #0A0E16 100%)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}
      >
        {/* CapCut Timeline Cutting Action Bar — Balanced Left · Center · Right Symmetrical Bar */}
        <div
          className="timeline-toolbar-aurora video-tl-toolbar"
          style={{
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'nowrap',
            overflowX: 'auto',
          }}
        >
          {/* Left Zone: Mode Switch + Precision Cut Tools */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <div className="pill-tabs" style={{ padding: 2, flexShrink: 0 }}>
              <button
                className={`pill-tab${timelineTool === 'select' ? ' active' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11 }}
                title="Select & Trim Clips (V)"
                onClick={() => setTimelineTool('select')}
              >
                <MousePointer2 size={12} /> Select
              </button>
              <button
                className={`pill-tab${timelineTool === 'razor' ? ' active' : ''}`}
                style={{
                  padding: '4px 8px',
                  fontSize: 11,
                  color: timelineTool === 'razor' ? '#FCA5A5' : undefined,
                }}
                title="CapCut Razor Blade — click anywhere on a clip to slice it (B)"
                onClick={() => setTimelineTool('razor')}
              >
                <Scissors size={12} /> Razor (B)
              </button>
            </div>

            <div className="timeline-tool-cluster">
              <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleSplitAtPlayhead} title="Split clip at playhead (S / Ctrl+B)">
                <Scissors size={12} color="var(--accent)" /> Split
              </button>
              <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleTrimLeftQ} title="CapCut Trim Left to playhead & close gap (Q)">
                <ArrowLeftToLine size={12} /> Trim L
              </button>
              <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleTrimRightW} title="CapCut Trim Right to playhead & close gap (W)">
                <ArrowRightToLine size={12} /> Trim R
              </button>
              <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleFreezeFrame} title="Insert 2s Freeze Frame at playhead (F)">
                <Snowflake size={12} color="#38bdf8" /> Freeze
              </button>
              {(() => {
                const kfTarget =
                  selectedClip &&
                  (selectedClip.track === 'video' || selectedClip.track === 'text' || selectedClip.track === 'overlay')
                    ? selectedClip
                    : activeVideoClip;
                const hasRemovableKf = Boolean(
                  selectedKeyframe ||
                    (kfTarget &&
                      findKeyframeAtTime(
                        kfTarget.keyframes,
                        Math.max(0, Math.min(kfTarget.durationSec, playhead - kfTarget.startSec)),
                        0.25
                      ))
                );
                return (
                  <button
                    className={hasRemovableKf ? 'btn btn-danger btn-sm' : 'btn btn-ai btn-sm'}
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => handleToggleKeyframeAtPlayhead()}
                    title={
                      hasRemovableKf
                        ? 'Remove selected Keyframe ◆ (Delete / Shift+K)'
                        : 'Add Scale/Position Keyframe ◆ at Playhead (Shift+K)'
                    }
                  >
                    <Diamond
                      size={11}
                      color={hasRemovableKf ? '#FECACA' : '#FDE047'}
                      fill={hasRemovableKf ? '#FCA5A5' : '#FDE047'}
                    />{' '}
                    {hasRemovableKf ? 'Remove ◆' : 'Keyframe'}
                  </button>
                );
              })()}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={handleToggleBeatMarker}
                title="Add or Remove Timeline Beat Marker at Playhead (M)"
              >
                <Flag size={11} color="#FACC15" /> Marker
              </button>
              {(() => {
                const delTarget =
                  resolveTargetClipForDelete(clips, selectedClipId, playhead) ||
                  clips[clips.length - 1] ||
                  null;
                const hasAnyClips = clips.length > 0;
                return (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 8px', fontSize: 11, color: '#FCA5A5' }}
                      disabled={!hasAnyClips}
                      onClick={() => handleDeleteActiveClip(false)}
                      title={
                        delTarget
                          ? `Delete "${delTarget.label || delTarget.name}" (Del)`
                          : 'Delete clip (Del)'
                      }
                    >
                      <Trash2 size={12} color="#FCA5A5" /> Delete
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 8px', fontSize: 11, color: '#FCA5A5' }}
                      disabled={!hasAnyClips}
                      onClick={handleRippleDelete}
                      title={
                        delTarget
                          ? `Ripple Delete "${delTarget.label || delTarget.name}" & close gap (Shift+Del)`
                          : 'Ripple Delete clip & close gap (Shift+Del)'
                      }
                    >
                      <Trash2 size={12} color="#F87171" /> Ripple Del
                    </button>
                    {hasAnyClips && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '4px 7px', fontSize: 10.5, color: '#94A3B8' }}
                        onClick={handleClearAllTimeline}
                        title="Clear all clips from timeline (undoable with Ctrl+Z)"
                      >
                        Clear All
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Center Zone: Quick Track Insert & AI Subtitles */}
          <div className="timeline-tool-cluster">
            <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleAddClip('video')}>
              <Plus size={11} color="#818cf8" /> Video
            </button>
            <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleAddClip('text')}>
              <Plus size={11} color="#f472b6" /> Text
            </button>
            <button className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleAddClip('audio')}>
              <Music size={11} color="#34d399" /> Audio
            </button>
            <button
              className="btn btn-primary btn-sm"
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={handleGenerateCaptions}
              disabled={generatingCaptions}
            >
              <Captions size={12} />
              <Sparkles size={10} />
              {generatingCaptions ? '…' : 'AI Sub'}
            </button>
          </div>

          {/* Right Zone: Undo/Redo + Magnetic Snap + Focal-Point Timeline Zoom */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <div className="timeline-tool-cluster">
              <button
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                disabled={clipPast.length === 0}
                onClick={handleUndoClips}
                title="Undo timeline cut (Ctrl+Z)"
              >
                <Undo2 size={13} />
              </button>
              <button
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                disabled={clipFuture.length === 0}
                onClick={handleRedoClips}
                title="Redo timeline cut (Ctrl+Shift+Z)"
              >
                <Redo2 size={13} />
              </button>
              <button
                className={snapEnabled ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setSnapEnabled((s) => !s)}
                title="Toggle Magnetic Edge Snap (N)"
              >
                <Magnet size={12} /> Snap
              </button>
            </div>

            <div
              className="timeline-tool-cluster"
              style={{ gap: 5, padding: '2px 7px' }}
              title="Timeline Zoom: Ctrl + Scroll over timeline, +/- keys, or drag slider (Shift+Z to Fit)"
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                onClick={() => fitTimelineToDuration(effectiveDurationSec)}
                title="Fit entire video into view (Shift+Z)"
              >
                Fit
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => stepTimelineZoom('out')}
                title="Zoom Out Timeline (-)"
                aria-label="Zoom out timeline"
              >
                <ZoomOut size={12} />
              </button>
              <input
                type="range"
                aria-label="Timeline Zoom"
                min={0}
                max={100}
                step={0.5}
                value={timelineZoomToSlider(pxPerSec)}
                onChange={(e) => applyTimelineZoom(sliderToTimelineZoom(Number(e.target.value)))}
                style={{ width: 92 }}
              />
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => stepTimelineZoom('in')}
                title="Zoom In Timeline (+)"
                aria-label="Zoom in timeline"
              >
                <ZoomIn size={12} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{
                  padding: '2px 6px',
                  fontSize: 10.5,
                  fontFamily: 'var(--mono)',
                  color: 'var(--accent)',
                  minWidth: 44,
                }}
                onClick={() => applyTimelineZoom(TIMELINE_DEFAULT_PX_PER_SEC)}
                title="Reset timeline zoom to 100% (Ctrl+0)"
              >
                {Math.round((pxPerSec / TIMELINE_DEFAULT_PX_PER_SEC) * 100)}%
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable 5-Track Canvas + Centered Floating Empty Studio Pill */}
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div
          ref={timelineScrollRef}
          style={{
            flex: 1,
            overflow: 'auto',
            position: 'relative',
            padding: '6px 14px 10px 0',
            cursor: timelineTool === 'razor' ? 'crosshair' : 'default',
          }}
        >
          {/* Sticky Ruler Row: Edge-to-Edge Time Ruler (Zero Left Bleed & Zero Right Void!) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              marginBottom: 5,
              width: 152 + totalDuration * pxPerSec,
              minWidth: '100%',
            }}
          >
            <div
              style={{
                position: 'sticky',
                left: 0,
                zIndex: 26,
                width: 152,
                height: 24,
                flexShrink: 0,
                background: '#0C1018',
                borderBottom: '1px solid var(--border-strong)',
                borderRight: '1px solid rgba(255,255,255,0.09)',
                boxShadow: '6px 0 14px rgba(0, 0, 0, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 10px 0 14px',
                fontSize: 10,
                fontFamily: 'var(--mono)',
                color: 'var(--accent)',
                whiteSpace: 'nowrap',
                userSelect: 'none',
              }}
            >
              <span>{formatTimecode(playhead)}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 9 }}>Ctrl+Scroll</span>
            </div>

            <div
              ref={rulerRef}
              onMouseDown={startScrubRuler}
              title="Click or drag along ruler to scrub · Ctrl + Wheel to zoom right at your cursor"
              style={{
                flex: 1,
                minWidth: totalDuration * pxPerSec,
                height: 24,
                position: 'relative',
                borderBottom: '1px solid var(--border-strong)',
                cursor: 'ew-resize',
                userSelect: 'none',
                overflow: 'hidden',
              }}
            >
              {(() => {
                const { majorSec, minorSec } = computeRulerStepSec(pxPerSec);
                const showTenths = majorSec < 1;
                const majorSteps = Math.max(1, Math.round(majorSec / minorSec));
                const fullSpanSec = Math.max(
                  totalDuration,
                  Math.ceil(1900 / Math.max(4, pxPerSec))
                );
                const totalSteps = Math.min(2400, Math.floor(fullSpanSec / minorSec));
                const ticks: Array<{ sec: number; isMajor: boolean }> = [];
                for (let idx = 0; idx <= totalSteps; idx += 1) {
                  const sec = Number((idx * minorSec).toFixed(2));
                  ticks.push({ sec, isMajor: idx % majorSteps === 0 });
                }
                return ticks.map(({ sec, isMajor }) => (
                  <div
                    key={sec}
                    style={{
                      position: 'absolute',
                      left: sec * pxPerSec,
                      bottom: 0,
                      height: isMajor ? 12 : 6,
                      borderLeft: `1px solid ${isMajor ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.09)'}`,
                    }}
                  >
                    {isMajor && (
                      <span
                        style={{
                          position: 'absolute',
                          top: -11,
                          left: 3,
                          fontSize: 9.5,
                          fontFamily: 'var(--mono)',
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatRulerMark(sec, showTenths)}
                      </span>
                    )}
                  </div>
                ));
              })()}

              {/* Timeline Beat Markers (Click to jump playhead, magnetic clip snapping!) */}
              {timelineMarkers.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  title={`${mk.label} (${formatTimecode(mk.timeSec)}) — Click to jump`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlayhead(mk.timeSec);
                  }}
                  style={{
                    position: 'absolute',
                    left: mk.timeSec * pxPerSec - 6,
                    top: 1,
                    width: 12,
                    height: 14,
                    padding: 0,
                    background: 'transparent',
                    color: mk.color,
                    display: 'grid',
                    placeItems: 'center',
                    zIndex: 11,
                  }}
                >
                  <Flag size={11} fill={mk.color} />
                </button>
              ))}

              {/* Custom End-of-Video Marker Flag */}
              {targetDurationSec && (
                <div
                  title={`Custom video end (${formatRulerMark(targetDurationSec)})`}
                  style={{
                    position: 'absolute',
                    left: targetDurationSec * pxPerSec,
                    top: 0,
                    bottom: -180,
                    width: 1.5,
                    background: 'rgba(188, 166, 255, 0.72)',
                    pointerEvents: 'none',
                    zIndex: 9,
                  }}
                />
              )}

              {/* Playhead Handle */}
              <div
                style={{
                  position: 'absolute',
                  left: playhead * pxPerSec - 6,
                  bottom: -1,
                  width: 12,
                  height: 12,
                  borderRadius: '3px 3px 6px 6px',
                  background: 'var(--accent)',
                  boxShadow: '0 0 10px rgba(154, 242, 193, 0.75)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
              position: 'relative',
              width: 152 + totalDuration * pxPerSec,
              minWidth: '100%',
            }}
          >
            {/* Continuous Mint Playhead Line */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 152 + playhead * pxPerSec,
                top: -5,
                bottom: 0,
                width: 2,
                background: 'var(--accent)',
                boxShadow: '0 0 12px rgba(154,242,193,0.7)',
                pointerEvents: 'none',
                zIndex: 12,
              }}
            />

            {/* Magnetic Snap Alignment Line */}
            {snapGuideSec !== null && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 152 + snapGuideSec * pxPerSec,
                  top: -5,
                  bottom: 0,
                  width: 1.5,
                  background: '#FACC15',
                  boxShadow: '0 0 10px rgba(250, 204, 21, 0.8)',
                  pointerEvents: 'none',
                  zIndex: 13,
                }}
              />
            )}

            {tracks.map((tr) => {
              const trackClips = clips.filter((c) => c.track === tr.id);
              const isMuted = mutedTracks.includes(tr.id);
              const isSolo = soloTrack === tr.id;
              return (
                <div key={tr.id} style={{ display: 'flex', alignItems: 'center', height: 34 }}>
                  <div
                    style={{
                      position: 'sticky',
                      left: 0,
                      zIndex: 24,
                      width: 152,
                      height: 34,
                      background: '#0C1018',
                      borderRight: '1px solid rgba(255,255,255,0.09)',
                      boxShadow: '6px 0 14px rgba(0, 0, 0, 0.55)',
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: isMuted ? 'var(--text-muted)' : 'var(--text-secondary)',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0 10px 0 14px',
                      whiteSpace: 'nowrap',
                      userSelect: 'none',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: tr.dot }} />
                      {tr.label}
                    </span>
                    <span style={{ display: 'flex', gap: 3 }}>
                      <button
                        title="Mute track"
                        onClick={() =>
                          setMutedTracks((prev) =>
                            prev.includes(tr.id) ? prev.filter((x) => x !== tr.id) : [...prev, tr.id]
                          )
                        }
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: isMuted ? 'var(--danger)' : 'rgba(255,255,255,0.06)',
                          color: isMuted ? '#090B0F' : 'var(--text-muted)',
                        }}
                      >
                        M
                      </button>
                      <button
                        title="Solo track"
                        onClick={() => setSoloTrack((prev) => (prev === tr.id ? null : tr.id))}
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: isSolo ? 'var(--warning)' : 'rgba(255,255,255,0.06)',
                          color: isSolo ? '#090B0F' : 'var(--text-muted)',
                        }}
                      >
                        S
                      </button>
                    </span>
                  </div>

                  <div
                    onDragOver={(e) => {
                      const hasBinDrag = Boolean(draggingBinItem);
                      const hasFiles = e.dataTransfer?.types?.includes('Files');
                      if (!hasBinDrag && !hasFiles) return;
                      if (tr.id !== 'video' && tr.id !== 'text' && tr.id !== 'audio') return;
                      e.preventDefault();
                      e.stopPropagation();
                      const laneRect = e.currentTarget.getBoundingClientRect();
                      const rawSec = Math.max(0, (e.clientX - laneRect.left) / pxPerSec);
                      const snapTargets = [
                        0,
                        playhead,
                        ...clipsRef.current.flatMap((c) => [c.startSec, Number((c.startSec + c.durationSec).toFixed(2))]),
                      ];
                      const snapped = snapEnabled
                        ? snapTimeToTargets(rawSec, snapTargets, 0.3).snappedSec
                        : Number(rawSec.toFixed(1));
                      setTimelineDropPreview({
                        track: tr.id,
                        startSec: snapped,
                        durationSec: draggingBinItem?.durationSec || 5,
                        label: draggingBinItem?.name || 'Drop Media',
                      });
                    }}
                    onDragLeave={(e) => {
                      if (e.currentTarget === e.target && timelineDropPreview?.track === tr.id) {
                        setTimelineDropPreview(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (tr.id !== 'video' && tr.id !== 'text' && tr.id !== 'audio') return;
                      e.preventDefault();
                      e.stopPropagation();
                      const laneRect = e.currentTarget.getBoundingClientRect();
                      const rawSec = Math.max(0, (e.clientX - laneRect.left) / pxPerSec);
                      const snapTargets = [
                        0,
                        playhead,
                        ...clipsRef.current.flatMap((c) => [c.startSec, Number((c.startSec + c.durationSec).toFixed(2))]),
                      ];
                      const dropSec = snapEnabled
                        ? snapTimeToTargets(rawSec, snapTargets, 0.3).snappedSec
                        : Number(rawSec.toFixed(1));
                      setTimelineDropPreview(null);

                      // 1. Dropped from CapCut Media Bin or Stock Library!
                      const binId = e.dataTransfer.getData('application/x-cuttool-bin-id');
                      const binItem =
                        draggingBinItem ||
                        mediaBin.find((m) => m.id === binId) ||
                        CAPCUT_STOCK_LIBRARY.find((m) => m.id === binId);
                      if (binItem) {
                        setDraggingBinItem(null);
                        handleAddBinItemToTimeline(
                          binItem,
                          tr.id === 'text' ? 'overlay' : 'drop',
                          { track: tr.id, startSec: dropSec }
                        );
                        return;
                      }

                      // 2. Dropped raw files straight from Windows Explorer onto this exact track!
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        void ingestFilesToMediaBin(e.dataTransfer.files, true, {
                          track: tr.id,
                          startSec: dropSec,
                        });
                      }
                    }}
                    style={{
                      position: 'relative',
                      height: 27,
                      flex: 1,
                      minWidth: totalDuration * pxPerSec,
                      background:
                        timelineDropPreview?.track === tr.id
                          ? 'rgba(154, 242, 193, 0.1)'
                          : 'rgba(255, 255, 255, 0.03)',
                      border:
                        timelineDropPreview?.track === tr.id
                          ? '1.5px dashed rgba(154, 242, 193, 0.72)'
                          : '1px solid rgba(255, 255, 255, 0.05)',
                      borderRadius: 7,
                      opacity: isMuted || (soloTrack && !isSolo) ? 0.38 : 1,
                      transition: 'background 0.12s ease, border-color 0.12s ease',
                    }}
                  >
                    {/* Live Glowing CapCut Drag-and-Drop Ghost Clip */}
                    {timelineDropPreview?.track === tr.id && (
                      <div
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: timelineDropPreview.startSec * pxPerSec,
                          width: Math.max(54, timelineDropPreview.durationSec * pxPerSec),
                          top: 2,
                          bottom: 2,
                          borderRadius: 6,
                          background: 'rgba(154, 242, 193, 0.24)',
                          border: '1.5px dashed #9AF2C1',
                          boxShadow: '0 0 18px rgba(154, 242, 193, 0.45)',
                          color: '#E6FFF2',
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '0 8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          overflow: 'hidden',
                          whiteSpace: 'nowrap',
                          pointerEvents: 'none',
                          zIndex: 14,
                        }}
                      >
                        <Plus size={11} />
                        {timelineDropPreview.label.replace(/\.[^.]+$/, '')} · {formatTimecode(timelineDropPreview.startSec)}
                      </div>
                    )}
                    {trackClips.map((clip) => {
                      const selected = clip.id === selectedClipId;
                      const clipWidthPx = Math.max(38, clip.durationSec * pxPerSec);
                      const isRazorOver = timelineTool === 'razor' && razorHover?.clipId === clip.id;

                      return (
                        <div
                          key={clip.id}
                          className={`tl-clip-card${selected ? ' is-selected' : ''}`}
                          onMouseDown={(e) => startDragClip(e, clip)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            setInspectorTab('clip');
                            setClipContextMenu({
                              clipId: clip.id,
                              x: Math.min(window.innerWidth - 210, Math.max(12, e.clientX)),
                              y: Math.min(window.innerHeight - 210, Math.max(12, e.clientY)),
                            });
                          }}
                          onMouseMove={(e) => {
                            if (timelineTool !== 'razor') return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const relPx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                            setRazorHover({
                              clipId: clip.id,
                              sec: Number((clip.startSec + relPx / pxPerSec).toFixed(1)),
                            });
                          }}
                          onMouseLeave={() => {
                            if (razorHover?.clipId === clip.id) setRazorHover(null);
                          }}
                          title={
                            timelineTool === 'razor'
                              ? `Click to cut "${clip.label}" here`
                              : `${clip.label} (${clip.durationSec}s) — drag body to move, drag white edges to trim`
                          }
                          style={{
                            position: 'absolute',
                            left: clip.startSec * pxPerSec,
                            width: clipWidthPx,
                            top: 2,
                            bottom: 2,
                            borderRadius: 6,
                            background: `linear-gradient(135deg, ${clip.color}ee 0%, ${clip.color}b5 100%)`,
                            border: selected
                              ? '2px solid #FFFFFF'
                              : '1px solid rgba(255,255,255,0.22)',
                            boxShadow: selected
                              ? '0 0 0 2px rgba(154,242,193,0.42), 0 4px 12px rgba(0,0,0,0.4)'
                              : '0 2px 6px rgba(0,0,0,0.3)',
                            color: '#FFFFFF',
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '0 10px',
                            cursor: timelineTool === 'razor' ? 'crosshair' : 'grab',
                            userSelect: 'none',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {/* CapCut Left Edge Trim Handle */}
                          {timelineTool === 'select' && (
                            <div
                              onMouseDown={(e) => startTrimClipEdge(e, clip, 'left')}
                              title="Drag left edge to trim clip start"
                              style={{
                                position: 'absolute',
                                left: 0,
                                top: 0,
                                bottom: 0,
                                width: 8,
                                cursor: 'ew-resize',
                                background: selected ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.22)',
                                borderTopLeftRadius: 4,
                                borderBottomLeftRadius: 4,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <span
                                style={{
                                  width: 2,
                                  height: 10,
                                  borderRadius: 2,
                                  background: selected ? '#090C11' : 'rgba(255,255,255,0.7)',
                                }}
                              />
                            </div>
                          )}

                          {/* Dynamic Filmstrip Thumbnails for Zoomed Video Clips */}
                          {clip.track === 'video' && clip.thumbnailSrc && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                flexShrink: 0,
                              }}
                            >
                              {Array.from({
                                length: Math.min(8, Math.max(1, Math.floor(clipWidthPx / 110))),
                              }).map((_, fi) => (
                                <img
                                  key={fi}
                                  src={clip.thumbnailSrc}
                                  alt=""
                                  draggable={false}
                                  style={{
                                    width: 20,
                                    height: 18,
                                    borderRadius: 3,
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                    border: '1px solid rgba(255,255,255,0.35)',
                                  }}
                                />
                              ))}
                            </span>
                          )}

                          {/* Dynamic Zoom-Responsive Full-Width Audio Waveform */}
                          {(clip.track === 'audio' || clip.track === 'sfx') && (
                            <span
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                inset: '3px 10px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 2,
                                opacity: 0.34,
                                pointerEvents: 'none',
                                overflow: 'hidden',
                              }}
                            >
                              {Array.from({
                                length: Math.min(160, Math.max(8, Math.floor((clipWidthPx - 20) / 4))),
                              }).map((_, i) => {
                                const h = 4 + Math.round(Math.abs(Math.sin(i * 0.72 + clip.startSec) * Math.cos(i * 0.29)) * 14);
                                return (
                                  <span
                                    key={i}
                                    style={{
                                      width: 2,
                                      height: h,
                                      background: '#FFFFFF',
                                      borderRadius: 1,
                                      flexShrink: 0,
                                    }}
                                  />
                                );
                              })}
                            </span>
                          )}

                          <span
                            style={{
                              position: 'relative',
                              zIndex: 1,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              flex: 1,
                              textShadow: '0 1px 4px rgba(0,0,0,0.65)',
                            }}
                          >
                            {clip.label}
                          </span>

                          {clip.transition && clip.transition !== 'none' && (
                            <span
                              style={{
                                fontSize: 9,
                                fontWeight: 800,
                                padding: '1px 4px',
                                borderRadius: 4,
                                background: 'rgba(6, 9, 15, 0.55)',
                                textTransform: 'uppercase',
                                flexShrink: 0,
                              }}
                            >
                              {clip.transition}
                            </span>
                          )}

                          {/* CapCut Pro Draggable & Removable Keyframe Diamonds (◆) right on the clip bar! */}
                          {clip.keyframes &&
                            clip.keyframes.length > 0 &&
                            clip.keyframes.map((kf) => {
                              const isSelectedKf =
                                selectedKeyframe?.clipId === clip.id &&
                                selectedKeyframe?.kfId === kf.id;
                              const isCurrentKf =
                                isSelectedKf ||
                                Math.abs(playhead - (clip.startSec + kf.timeSec)) <= 0.14;
                              return (
                                <button
                                  key={kf.id}
                                  type="button"
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => startDragKeyframeDiamond(e, clip, kf.id, kf.timeSec)}
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveKeyframeById(clip.id, kf.id);
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                    setSelectedClipId(clip.id);
                                    setSelectedKeyframe({
                                      clipId: clip.id,
                                      kfId: kf.id,
                                      anchorX: rect.left + rect.width / 2,
                                      anchorY: rect.top,
                                    });
                                  }}
                                  title={`Keyframe ◆ at ${formatTimecode(clip.startSec + kf.timeSec)} · Scale ${Math.round(kf.scale * 100)}% (Click to select/remove · Drag to move · Double-click or Press Del to delete)`}
                                  style={{
                                    position: 'absolute',
                                    left: Math.max(6, Math.min(clipWidthPx - 16, kf.timeSec * pxPerSec - 6)),
                                    top: '50%',
                                    marginTop: -6,
                                    width: 12,
                                    height: 12,
                                    padding: 0,
                                    borderRadius: 2.5,
                                    transform: isSelectedKf ? 'rotate(45deg) scale(1.25)' : 'rotate(45deg)',
                                    border: isCurrentKf ? '2px solid #FFFFFF' : '1.5px solid #090D16',
                                    background: isCurrentKf ? '#FDE047' : '#9AF2C1',
                                    boxShadow: isSelectedKf
                                      ? '0 0 0 3px rgba(253, 224, 71, 0.35), 0 0 12px rgba(253, 224, 71, 0.95)'
                                      : isCurrentKf
                                        ? '0 0 8px rgba(253, 224, 71, 0.95)'
                                        : '0 0 6px rgba(154, 242, 193, 0.85)',
                                    cursor: 'pointer',
                                    zIndex: isSelectedKf ? 10 : 7,
                                  }}
                                />
                              );
                            })}

                          {/* Live Razor Blade Cut Line Preview */}
                          {isRazorOver && razorHover && (
                            <div
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                left: (razorHover.sec - clip.startSec) * pxPerSec,
                                top: 0,
                                bottom: 0,
                                width: 2,
                                background: '#F87171',
                                boxShadow: '0 0 8px rgba(248, 113, 113, 0.95)',
                                pointerEvents: 'none',
                              }}
                            />
                          )}

                          {/* Quick 1-Click Delete Clip Button on Hover / Selection */}
                          {timelineTool === 'select' && clipWidthPx >= 52 && (
                            <button
                              type="button"
                              className="tl-clip-del-btn"
                              title={`Delete "${clip.label || clip.name}" (Shift+Click for Ripple Delete)`}
                              aria-label={`Delete ${clip.label || clip.name}`}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteClipById(clip.id, e.shiftKey);
                              }}
                            >
                              <X size={10} />
                            </button>
                          )}

                          {/* CapCut Right Edge Trim Handle */}
                          {timelineTool === 'select' && (
                            <div
                              onMouseDown={(e) => startTrimClipEdge(e, clip, 'right')}
                              title="Drag right edge to trim clip end"
                              style={{
                                position: 'absolute',
                                right: 0,
                                top: 0,
                                bottom: 0,
                                width: 8,
                                cursor: 'ew-resize',
                                background: selected ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.22)',
                                borderTopRightRadius: 4,
                                borderBottomRightRadius: 4,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <span
                                style={{
                                  width: 2,
                                  height: 10,
                                  borderRadius: 2,
                                  background: selected ? '#090C11' : 'rgba(255,255,255,0.7)',
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* CapCut Clickable Transition Junction Diamonds `[⇄]` between adjacent Video Slices */}
                    {tr.id === 'video' &&
                      videoCutJunctions.map((j) => {
                        const hasAnim = j.transition !== 'none';
                        const isPopoverOpen = activeJunctionPopover?.nextClipId === j.nextClipId;
                        return (
                          <button
                            key={`junc-${j.prevClipId}-${j.nextClipId}`}
                            type="button"
                            title={
                              hasAnim
                                ? `Cut Animation: ${j.transition.toUpperCase()} (${j.transitionDurationSec}s) — Click to pick transition`
                                : 'Click to add CapCut Transition Animation between clips'
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setSelectedClipId(j.nextClipId);
                              setInspectorTab('clip');
                              setPlayhead(Math.max(0, Number((j.cutSec - 0.35).toFixed(2))));
                              setActiveJunctionPopover((prev) =>
                                prev?.nextClipId === j.nextClipId
                                  ? null
                                  : {
                                      prevClipId: j.prevClipId,
                                      nextClipId: j.nextClipId,
                                      cutSec: j.cutSec,
                                      anchorX: rect.left + rect.width / 2,
                                      anchorY: rect.top,
                                    }
                              );
                            }}
                            style={{
                              position: 'absolute',
                              left: Math.max(0, j.cutSec * pxPerSec - 11),
                              top: 2,
                              width: 22,
                              height: 22,
                              borderRadius: 6,
                              border: isPopoverOpen
                                ? '2px solid #FFFFFF'
                                : hasAnim
                                  ? '1.5px solid #9AF2C1'
                                  : '1px solid rgba(255,255,255,0.48)',
                              background: hasAnim || isPopoverOpen
                                ? 'linear-gradient(135deg, #10B981, #0EA5E9)'
                                : 'rgba(13, 18, 28, 0.94)',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              zIndex: 14,
                              padding: 0,
                              transform: isPopoverOpen ? 'scale(1.14)' : undefined,
                              transition: 'transform 0.14s ease, box-shadow 0.14s ease',
                              boxShadow: isPopoverOpen
                                ? '0 0 0 3px rgba(154,242,193,0.45), 0 0 18px rgba(154, 242, 193, 0.85)'
                                : hasAnim
                                  ? '0 0 12px rgba(154, 242, 193, 0.7)'
                                  : '0 2px 8px rgba(0,0,0,0.55)',
                            }}
                          >
                            <ArrowLeftRight size={11} />
                          </button>
                        );
                      })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sleek Dead-Center Frosted Empty Timeline Pill (Zero Off-Center Box!) */}
        {clips.length === 0 && !timelineDropPreview && !draggingBinItem && !isDraggingMedia && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '56%',
              transform: 'translate(-50%, -50%)',
              zIndex: 20,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 10px 8px 12px',
              borderRadius: 999,
              background: 'linear-gradient(180deg, rgba(18, 25, 39, 0.92) 0%, rgba(10, 14, 24, 0.96) 100%)',
              backdropFilter: 'blur(20px) saturate(160%)',
              border: '1px solid rgba(255, 255, 255, 0.13)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 18px 44px rgba(0, 0, 0, 0.68), 0 0 28px rgba(154, 242, 193, 0.1)',
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                background: 'linear-gradient(135deg, rgba(154,242,193,0.22), rgba(188,166,255,0.22))',
                border: '1px solid rgba(154,242,193,0.42)',
                display: 'grid',
                placeItems: 'center',
                color: '#9AF2C1',
                flexShrink: 0,
              }}
            >
              <Film size={14} />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC', lineHeight: 1.2 }}>
                Drop clips onto tracks
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
                MP4 · MOV · PNG · MP3
              </span>
            </div>
            <div style={{ width: 1, height: 22, background: 'rgba(255,255,255,0.1)' }} />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ borderRadius: 999, padding: '5px 12px', fontSize: 11 }}
              onClick={() => quickImportInputRef.current?.click()}
            >
              <Upload size={12} /> Import
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: 999, padding: '5px 11px', fontSize: 11 }}
              onClick={() => handleAddBinItemToTimeline(CAPCUT_STOCK_LIBRARY[0], 'append')}
            >
              <Plus size={12} /> Stock
            </button>
          </div>
        )}
        </div>
      </div>

      {/* CapCut Floating Transition Animation Picker anchored directly over clicked `[⇄]` Cut Junction! */}
      {activeJunctionPopover && (() => {
        const targetClip = clips.find((c) => c.id === activeJunctionPopover.nextClipId);
        if (!targetClip) return null;
        return (
          <CapCutTransitionPopover
            junction={activeJunctionPopover}
            currentTransition={targetClip.transition || 'none'}
            currentDurationSec={targetClip.transitionDurationSec ?? 0.6}
            currentEasing={targetClip.transitionEasing ?? 'smooth'}
            totalJunctionCount={Math.max(1, videoCutJunctions.length)}
            previewThumbSrc={
              targetClip.thumbnailSrc ||
              clips.find((c) => c.id === activeJunctionPopover.prevClipId)?.thumbnailSrc
            }
            onHoverPreview={setHoverPreview}
            onSelectTransition={(trId) => {
              const updated: VideoClip = {
                ...targetClip,
                transition: trId,
                transitionDurationSec: targetClip.transitionDurationSec ?? 0.65,
                transitionEasing: targetClip.transitionEasing ?? 'smooth',
              };
              commitClips(clips.map((c) => (c.id === targetClip.id ? updated : c)));
              if (trId === 'none') {
                flashCutNotice('Removed cut animation (clean hard cut).');
              } else {
                handlePreviewClipAnimation(updated);
              }
            }}
            onChangeDuration={(dur) => {
              commitClips(
                clips.map((c) =>
                  c.id === targetClip.id ? { ...c, transitionDurationSec: dur } : c
                )
              );
            }}
            onChangeEasing={(easing) => {
              commitClips(
                clips.map((c) =>
                  c.id === targetClip.id ? { ...c, transitionEasing: easing } : c
                )
              );
            }}
            onPreviewCut={() => handlePreviewClipAnimation(targetClip)}
            onApplyToAll={() => handleApplyTransitionToAllCuts(targetClip)}
            onClose={() => {
              setActiveJunctionPopover(null);
              setHoverPreview(null);
            }}
          />
        );
      })()}

      {/* Floating CapCut Keyframe Action Pill anchored over any clicked/right-clicked ◆ Diamond! */}
      {selectedKeyframe && (() => {
        const targetClip = clips.find((c) => c.id === selectedKeyframe.clipId);
        const kf = targetClip?.keyframes?.find((k) => k.id === selectedKeyframe.kfId);
        if (!targetClip || !kf) return null;
        const winW = typeof window !== 'undefined' ? window.innerWidth : 1440;
        const pillLeft = Math.max(120, Math.min(winW - 160, selectedKeyframe.anchorX));
        const pillTop = Math.max(64, selectedKeyframe.anchorY - 46);
        const totalKfs = targetClip.keyframes?.length || 0;
        return (
          <div
            role="dialog"
            aria-label="Keyframe actions"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: pillLeft,
              top: pillTop,
              transform: 'translateX(-50%)',
              zIndex: 125,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 8px',
              borderRadius: 12,
              background: 'rgba(10, 14, 24, 0.96)',
              backdropFilter: 'blur(18px)',
              border: '1px solid rgba(253, 224, 71, 0.45)',
              boxShadow: '0 14px 36px rgba(0,0,0,0.78), 0 0 22px rgba(253,224,71,0.14)',
              whiteSpace: 'nowrap',
              animation: 'popIn 0.14s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <span
              style={{
                fontSize: 10.5,
                fontFamily: 'var(--mono)',
                fontWeight: 800,
                color: '#FDE047',
                paddingRight: 4,
                borderRight: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              ◆ {formatTimecode(targetClip.startSec + kf.timeSec)} · {Math.round(kf.scale * 100)}%
            </span>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              style={{ padding: '3px 9px', fontSize: 10.5 }}
              onClick={() => handleRemoveKeyframeById(targetClip.id, kf.id)}
              title="Remove this keyframe (Delete)"
            >
              <Trash2 size={11} /> Remove ◆
            </button>
            {totalKfs > 1 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '3px 8px', fontSize: 10.5 }}
                onClick={() => handleClearAllKeyframesOnClip(targetClip.id)}
                title="Remove all keyframes on this clip"
              >
                Clear All ({totalKfs})
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22, fontSize: 12 }}
              onClick={() => setSelectedKeyframe(null)}
              aria-label="Dismiss keyframe popover"
            >
              ×
            </button>
          </div>
        );
      })()}

      {/* Right-Click Context Menu for Timeline Clips (Portal-mounted so never clipped) */}
      {clipContextMenu &&
        typeof document !== 'undefined' &&
        (() => {
          const ctxClip = clips.find((c) => c.id === clipContextMenu.clipId);
          if (!ctxClip) return null;
          const trMeta = tracks.find((t) => t.id === ctxClip.track);
          return createPortal(
            <div
              className="slide-fixed-popover"
              style={{
                left: clipContextMenu.x,
                top: clipContextMenu.y,
                width: 198,
                zIndex: 220,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  color: '#9AF2C1',
                  padding: '4px 8px 6px',
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {ctxClip.label || ctxClip.name}
              </div>
              <button
                type="button"
                className="slide-mini-menu-btn danger"
                onClick={() => handleDeleteClipById(ctxClip.id, false)}
              >
                <Trash2 size={12} /> Delete Clip (Del)
              </button>
              <button
                type="button"
                className="slide-mini-menu-btn danger"
                onClick={() => handleDeleteClipById(ctxClip.id, true)}
              >
                <Trash2 size={12} /> Ripple Delete (⇧Del)
              </button>
              <button
                type="button"
                className="slide-mini-menu-btn"
                onClick={() => {
                  setSelectedClipId(ctxClip.id);
                  setClipContextMenu(null);
                  const copy: VideoClip = {
                    ...structuredClone(ctxClip),
                    id: `clip-dup-${Date.now()}`,
                    name: `${ctxClip.name} Copy`,
                    startSec: Number((ctxClip.startSec + ctxClip.durationSec + 0.1).toFixed(1)),
                  };
                  commitClips([...clipsRef.current, copy]);
                  setSelectedClipId(copy.id);
                  flashCutNotice(`Duplicated "${ctxClip.label || ctxClip.name}".`);
                }}
              >
                <Copy size={12} /> Duplicate Clip
              </button>
              <button
                type="button"
                className="slide-mini-menu-btn"
                onClick={() => {
                  setSelectedClipId(ctxClip.id);
                  setClipContextMenu(null);
                  handleSplitAtPlayhead();
                }}
              >
                <Scissors size={12} /> Split at Playhead (S)
              </button>
              {trMeta && (
                <button
                  type="button"
                  className="slide-mini-menu-btn danger"
                  onClick={() => handleClearTrack(trMeta.id, trMeta.label)}
                >
                  <X size={12} /> Clear {trMeta.label} Track
                </button>
              )}
            </div>,
            document.body
          );
        })()}

      {/* Sleek Video Loading Popup when Opening Video Studio, Importing Video Files, Re-linking, or Opening Clips */}
      <VideoLoadingPopup
        state={videoLoadingPopup}
        onCancel={handleCancelVideoImport}
        onDismiss={dismissVideoLoadingPopup}
      />
    </div>
  );
};
