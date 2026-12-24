import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  Captions,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Film,
  History,
  Loader2,
  Magnet,
  Maximize2,
  Mic,
  Minimize2,
  MousePointer2,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  Redo2,
  RotateCcw,
  Scissors,
  Search,
  SkipBack,
  Sliders,
  Snowflake,
  Sparkles,
  Square,
  Star,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ClipMotion,
  ClipTransition,
  OverlayAnimation,
  OverlayPlacement,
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
  resolveSongAudioUrl,
  searchStudioAssets,
  searchStudioSongs,
  type StudioLibraryAsset,
  type StudioSongItem,
} from '../../services/apiClient';
import {
  combineStageFilterAndEffect,
  formatSongDuration,
  getCategoryCoverGradient,
  loadCreativeFavorites,
  SONG_CATEGORIES,
  toggleCreativeFavorite,
  VIDEO_EFFECT_PRESETS,
  VIDEO_FILTER_PRESETS,
  type EffectCategory,
  type FilterCategory,
} from '../../data/videoCreativeLibrary';
import { buildWavMixBuffer, parseSubtitles } from '../../utils/subtitleParser';
import { isTextInputTarget } from '../../utils/keyboardHelpers';
import {
  clampTimelinePxPerSec,
  computeClipAnimationFrame,
  computeFocalZoomScrollLeft,
  computeOverlayAnimationFrame,
  computeRulerStepSec,
  computeSourcePlaybackTime,
  findCutTargetClip,
  findVideoCutJunctions,
  formatRulerMark,
  minutesSecondsToSec,
  rippleDeleteClip,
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
  VIDEO_DURATION_PRESETS,
} from '../../utils/videoCutEngine';
import { exportCutTimelineToWebm } from '../../utils/exportCutVideo';
import { computeKenBurnsTransform, generateScannableQrDataUrl } from '../../utils/designerToolkit';
import {
  computeEffectiveAudioVolume,
  computeFadeEnvelopeGain,
  StudioAudioPreviewEngine,
} from '../../utils/audioPreviewEngine';
import { StudioAlertToast } from '../Modals/StudioAlertToast';

interface VideoTimelineProps {
  focusMode?: 'video' | 'audio';
  clips: VideoClip[];
  projectTitle: string;
  targetDurationSec?: number;
  initialEditorState?: EditorState;
  exportHistory?: ExportSnapshot[];
  onInsertCanvasScene?: () => void;
  onChangeTargetDuration?: (sec: number | undefined) => void;
  onChangeClips: (clips: VideoClip[]) => void;
  onChangeEditorState?: (state: EditorState) => void;
  onAddExportSnapshot?: (snapshot: ExportSnapshot) => void;
}

const SFX_PRESETS = [
  { name: 'Whoosh Transition', dur: 1.0, color: '#06b6d4' },
  { name: 'Pop Notification', dur: 0.7, color: '#14b8a6' },
  { name: 'Sparkle Chime', dur: 1.4, color: '#0ea5e9' },
  { name: 'Cinematic Riser', dur: 2.0, color: '#38bdf8' },
];

const TRANSITIONS: Array<{ id: ClipTransition; label: string }> = [
  { id: 'none', label: 'Cut' },
  { id: 'fade', label: 'Fade' },
  { id: 'dissolve', label: 'Dissolve' },
  { id: 'zoom', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'slide', label: 'Slide L' },
  { id: 'slide-right', label: 'Slide R' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'slide-down', label: 'Slide Dn' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'spin', label: 'Spin' },
  { id: 'blur', label: 'Blur Whip' },
  { id: 'flash', label: 'Flash' },
  { id: 'glitch', label: 'Glitch' },
];

const OUT_TRANSITIONS: Array<{ id: ClipTransition; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade Out' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'slide', label: 'Slide Out' },
  { id: 'slide-up', label: 'Push Up' },
  { id: 'blur', label: 'Blur Out' },
  { id: 'flash', label: 'Flash' },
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
): Promise<{ durationSec: number; thumbnailSrc?: string }> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.muted = true;
    vid.playsInline = true;
    let settled = false;
    const finish = (durationSec: number, thumbnailSrc?: string) => {
      if (settled) return;
      settled = true;
      resolve({
        durationSec: Number.isFinite(durationSec) && durationSec > 0.3 ? Number(durationSec.toFixed(1)) : 6,
        thumbnailSrc,
      });
    };
    vid.onloadeddata = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = Math.max(135, Math.round((vid.videoHeight / Math.max(1, vid.videoWidth)) * 240));
        const ctx = c.getContext('2d');
        if (ctx && vid.videoWidth > 0) {
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          finish(vid.duration, c.toDataURL('image/jpeg', 0.72));
          return;
        }
      } catch {
        // Ignore thumbnail capture failure
      }
      finish(vid.duration);
    };
    vid.onerror = () => finish(6);
    vid.src = url;
    setTimeout(() => finish(vid.duration || 6), 2500);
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
  clips,
  projectTitle,
  targetDurationSec,
  initialEditorState,
  exportHistory = [],
  onInsertCanvasScene,
  onChangeTargetDuration,
  onChangeClips,
  onChangeEditorState,
  onAddExportSnapshot,
}) => {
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
  const clipsRef = useRef(clips);
  useEffect(() => {
    clipsRef.current = clips;
  }, [clips]);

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
  const monitorWrapRef = useRef<HTMLDivElement | null>(null);
  const [monitorBounds, setMonitorBounds] = useState({ w: 860, h: 480 });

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
  const [leftDockTab, setLeftDockTab] = useState<
    'media' | 'audio' | 'stickers' | 'effects' | 'filters' | 'animate'
  >(() => (focusMode === 'audio' ? 'audio' : 'media'));
  const [studioStickers, setStudioStickers] = useState<StudioLibraryAsset[]>([]);
  const [stickerQuery, setStickerQuery] = useState('');
  const [stickerCat, setStickerCat] = useState<string>('all');
  const [studioSongs, setStudioSongs] = useState<StudioSongItem[]>([]);
  const [songQuery, setSongQuery] = useState('');
  const [songCat, setSongCat] = useState<string>('all');
  const [previewingSongId, setPreviewingSongId] = useState<string | null>(null);
  const songPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [effectQuery, setEffectQuery] = useState('');
  const [effectCat, setEffectCat] = useState<EffectCategory>('All');
  const [filterQuery, setFilterQuery] = useState('');
  const [filterCat, setFilterCat] = useState<FilterCategory>('All');
  const [creativeFavs, setCreativeFavs] = useState<string[]>(loadCreativeFavorites);
  const [videoQrInput, setVideoQrInput] = useState('https://cuttool.studio');
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);

  const handleToggleFav = (key: string) => {
    setCreativeFavs((prev) => toggleCreativeFavorite(prev, key));
  };

  useEffect(() => {
    if (leftDockTab !== 'stickers') return;
    let active = true;
    const t = setTimeout(() => {
      void searchStudioAssets(stickerQuery, stickerCat === 'favorites' ? 'all' : stickerCat)
        .then((res) => {
          if (active) setStudioStickers(res.assets || []);
        })
        .catch(() => {});
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [leftDockTab, stickerQuery, stickerCat]);

  useEffect(() => {
    if (leftDockTab !== 'audio') return;
    let active = true;
    const t = setTimeout(() => {
      void searchStudioSongs(songQuery, songCat === 'favorites' ? 'all' : songCat)
        .then((res) => {
          if (active) setStudioSongs(res.songs || []);
        })
        .catch(() => {});
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [leftDockTab, songQuery, songCat]);

  useEffect(() => {
    return () => {
      if (songPreviewAudioRef.current) {
        songPreviewAudioRef.current.pause();
        songPreviewAudioRef.current = null;
      }
    };
  }, []);

  const handleToggleSongPreview = (song: StudioSongItem) => {
    if (previewingSongId === song.id && songPreviewAudioRef.current) {
      songPreviewAudioRef.current.pause();
      setPreviewingSongId(null);
      return;
    }
    if (songPreviewAudioRef.current) {
      songPreviewAudioRef.current.pause();
    }
    const audio = new Audio(resolveSongAudioUrl(song.audioUrl));
    audio.crossOrigin = 'anonymous';
    audio.onended = () => setPreviewingSongId(null);
    audio.onerror = () => {
      setPreviewingSongId(null);
      flashCutNotice(`Could not audition "${song.title}".`);
    };
    songPreviewAudioRef.current = audio;
    setPreviewingSongId(song.id);
    void audio.play().catch(() => setPreviewingSongId(null));
  };

  const handleAddStudioSongToTimeline = (song: StudioSongItem) => {
    if (songPreviewAudioRef.current) {
      songPreviewAudioRef.current.pause();
      setPreviewingSongId(null);
    }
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
  const [selectedClipId, setSelectedClipId] = useState<string | null>(clips[0]?.id || null);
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
    const onMove = (ev: MouseEvent) => {
      const maxOffset = Math.round(280 * (monitorZoom - 1));
      setMonitorPan({
        x: Math.max(-maxOffset, Math.min(maxOffset, orig.x + (ev.clientX - startX))),
        y: Math.max(-maxOffset, Math.min(maxOffset, orig.y + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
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

  const handleRippleDelete = () => {
    if (!selectedClip) {
      flashCutNotice('Select a clip to Ripple Delete.');
      return;
    }
    const name = selectedClip.label;
    commitClips(rippleDeleteClip(clips, selectedClip.id));
    setSelectedClipId(null);
    flashCutNotice(`Ripple deleted "${name}" — gap closed.`);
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

  const handleAddVideoQrOverlay = async () => {
    try {
      const qrDataUrl = await generateScannableQrDataUrl(videoQrInput, '#0F172A', '#FFFFFF');
      handleAddOverlaySticker(
        `QR: ${videoQrInput.replace(/^https?:\/\//, '').slice(0, 18) || 'Scan'}`,
        qrDataUrl,
        'bottom-right'
      );
    } catch {
      flashCutNotice('Could not generate QR overlay.');
    }
  };

  const ingestTimelineMediaFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    let currentClips = [...clipsRef.current];
    let addedCount = 0;
    let firstAdded: VideoClip | null = null;

    for (const file of files) {
      const isVideo = file.type.startsWith('video/');
      const isAudio = file.type.startsWith('audio/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isAudio && !isImage) continue;

      const url = URL.createObjectURL(file);
      const track: VideoClip['track'] = isAudio ? 'audio' : 'video';
      const existingEnd = currentClips
        .filter((c) => c.track === track)
        .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);

      let durationSec = 5;
      let sourceDurationSec: number | undefined;
      let thumbnailSrc: string | undefined = isImage ? url : undefined;
      let finalMediaUrl: string | undefined = isVideo || isAudio ? url : undefined;

      if (isVideo) {
        const probed = await probeVideoFile(url);
        durationSec = probed.durationSec;
        sourceDurationSec = probed.durationSec;
        thumbnailSrc = probed.thumbnailSrc;
      } else if (isAudio) {
        const dur = await probeAudioFile(url);
        durationSec = dur;
        sourceDurationSec = dur;
        if (file.size < 4 * 1024 * 1024) {
          finalMediaUrl = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || url));
            r.onerror = () => resolve(url);
            r.readAsDataURL(file);
          });
        }
      }

      const newClip: VideoClip = {
        id: `clip-up-${Date.now()}-${addedCount}`,
        name: file.name,
        track,
        startSec: Number(existingEnd.toFixed(1)),
        durationSec,
        sourceStartSec: 0,
        sourceDurationSec,
        transition: 'none',
        color: isAudio ? '#10b981' : '#6366f1',
        label: file.name.replace(/\.[^.]+$/, ''),
        mediaUrl: finalMediaUrl,
        thumbnailSrc,
        speed: 1,
        volume: 100,
      };
      currentClips = [...currentClips, newClip];
      if (!firstAdded) firstAdded = newClip;
      addedCount += 1;
    }

    if (addedCount === 0) {
      flashCutNotice('Choose MP4, WebM, MP3, WAV, PNG, or JPG files.');
      return;
    }
    commitClips(currentClips);
    if (firstAdded) {
      setSelectedClipId(firstAdded.id);
      setPlayhead(firstAdded.startSec);
    }
    setInspectorTab('clip');
    flashCutNotice(
      addedCount === 1 && firstAdded
        ? `Added "${firstAdded.name}" (${firstAdded.durationSec}s) — ready to Cut, Trim & Play!`
        : `Added ${addedCount} media files to timeline!`
    );
  };

  const handleUploadTimelineMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await ingestTimelineMediaFiles(files);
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

  const handleExportCutWebm = async () => {
    if (exportingVideoPct !== null) return;
    setIsPlaying(false);
    setExportingVideoPct(1);
    try {
      const fileName = await exportCutTimelineToWebm({
        clips,
        editorState: liveDraft,
        aspectRatio,
        filterCss: activeStageFilterCss,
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

  // CapCut / Premiere Pro Keyboard Shortcuts (V, B, S/Ctrl+B, Q, W, F, N, Shift+Del, Ctrl+Z/Y, Space, J/K/L)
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
      } else if (e.code === 'Space' || (!mod && lower === 'k')) {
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
      } else if (!mod && lower === 'j') {
        e.preventDefault();
        setPlayhead((p) => Math.max(0, Number((p - 1).toFixed(1))));
      } else if (!mod && lower === 'l') {
        e.preventDefault();
        setPlayhead((p) => Math.min(totalDuration, Number((p + 1).toFixed(1))));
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
      } else if (!mod && lower === 'm') {
        e.preventDefault();
        commitEdit({ ...liveDraft, voiceoverMuted: !liveDraft.voiceoverMuted });
      } else if (!mod && lower === 'c') {
        e.preventDefault();
        commitEdit({ ...liveDraft, captionsEnabled: !liveDraft.captionsEnabled });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClip) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRippleDelete();
        } else {
          commitClips(clips.filter((c) => c.id !== selectedClip.id));
          setSelectedClipId(null);
          flashCutNotice(`Deleted "${selectedClip.label}".`);
        }
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        stepTimelineZoom('in');
      } else if (e.key === '-') {
        e.preventDefault();
        stepTimelineZoom('out');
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
    const targets: number[] = [0, playhead];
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
    const onMove = (ev: MouseEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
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
    const snapshotBefore = structuredClone(clipsRef.current);
    const snapTargets = collectSnapTargets(clip.id);
    let moved = false;

    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (Math.abs(deltaSec) < 0.06) return;
      moved = true;
      const rawStart = Math.max(0, origStart + deltaSec);
      let nextStart = Number(rawStart.toFixed(1));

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

      setDragHudText(`Move · ${formatTimecode(nextStart)}`);
      onChangeClips(
        clipsRef.current.map((c) => (c.id === clip.id ? { ...c, startSec: nextStart } : c))
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setSnapGuideSec(null);
      setDragHudText(null);
      if (moved) {
        setClipPast((prev) => [...prev.slice(-39), snapshotBefore]);
        setClipFuture([]);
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
    const snapshotBefore = structuredClone(clipsRef.current);
    const snapTargets = collectSnapTargets(clip.id);
    let trimmed = false;

    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (Math.abs(deltaSec) < 0.04) return;
      trimmed = true;

      if (edge === 'left') {
        const rawStart = origStart + deltaSec;
        const snap = snapEnabled ? snapTimeToTargets(rawStart, snapTargets, 0.22) : { snappedSec: rawStart, snappedTo: null };
        setSnapGuideSec(snap.snappedTo);
        const updated = trimClipLeft(snapshotBefore, clip.id, snap.snappedSec);
        const nextClip = updated.find((c) => c.id === clip.id);
        if (nextClip) {
          setDragHudText(`Trim In · ${formatTimecode(nextClip.startSec)} (${nextClip.durationSec}s)`);
        }
        onChangeClips(updated);
      } else {
        const rawEnd = origStart + origDur + deltaSec;
        const snap = snapEnabled ? snapTimeToTargets(rawEnd, snapTargets, 0.22) : { snappedSec: rawEnd, snappedTo: null };
        setSnapGuideSec(snap.snappedTo);
        const desiredDur = snap.snappedSec - origStart;
        const updated = trimClipRight(snapshotBefore, clip.id, desiredDur);
        const nextClip = updated.find((c) => c.id === clip.id);
        if (nextClip) {
          setDragHudText(`Trim Out · ${nextClip.durationSec}s`);
        }
        onChangeClips(updated);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setSnapGuideSec(null);
      setDragHudText(null);
      if (trimmed) {
        setClipPast((prev) => [...prev.slice(-39), snapshotBefore]);
        setClipFuture([]);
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

  const activeEffectPreset = VIDEO_EFFECT_PRESETS.find((e) => e.id === stageEffectId);
  const activeStageFilterCss = combineStageFilterAndEffect(stageFilterId, stageEffectId);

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
      {/* Upper 3-Column Studio Workspace: Media/Stickers/FX Dock | Cinematic Monitor | Inspector */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', minHeight: 0 }}>
        {/* Left Creative Media Hub: Media | Audio | Stickers | Effects | Filters | Animate */}
        {!theaterMode && (
        <aside
          className="video-left-dock"
          style={{
            width: 282,
            borderRight: '1px solid var(--border)',
            background: 'var(--bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <div style={{ padding: '8px 8px 8px', borderBottom: '1px solid var(--border)' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 4,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 3,
              }}
            >
              {(
                [
                  { id: 'media', label: 'Media', icon: <Film size={11} /> },
                  { id: 'audio', label: 'Audio', icon: <Music size={11} /> },
                  { id: 'stickers', label: 'Stickers', icon: <Sticker size={11} /> },
                  { id: 'effects', label: 'Effects', icon: <Sparkles size={11} /> },
                  { id: 'filters', label: 'Filters', icon: <Sliders size={11} /> },
                  { id: 'animate', label: 'Animate', icon: <Wand2 size={11} /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`pill-tab${leftDockTab === t.id ? ' active' : ''}`}
                  style={{ fontSize: 10.5, padding: '5px 3px', justifyContent: 'center' }}
                  onClick={() => setLeftDockTab(t.id)}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {leftDockTab === 'media' ? (
              <>
                <label className="btn btn-primary btn-sm" style={{ width: '100%', cursor: 'pointer', padding: '8px 10px' }}>
                  <Upload size={13} /> Import Videos / Audio / Photos
                  <input
                    type="file"
                    multiple
                    accept="video/*,audio/*,image/*"
                    hidden
                    onChange={handleUploadTimelineMedia}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: onInsertCanvasScene ? '1fr 1fr' : '1fr', gap: 6 }}>
                  <button
                    className={isRecordingMic ? 'btn btn-danger btn-sm' : 'btn btn-ai btn-sm'}
                    style={{ fontSize: 11, padding: '7px 6px' }}
                    onClick={() => void handleToggleMicRecord()}
                    title="Record real voiceover audio from your microphone onto the Audio track"
                  >
                    {isRecordingMic ? (
                      <>
                        <Square size={11} fill="currentColor" /> {micRecordSec.toFixed(1)}s
                      </>
                    ) : (
                      <>
                        <Mic size={12} color="var(--accent)" /> Record Mic
                      </>
                    )}
                  </button>
                  {onInsertCanvasScene && (
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11, padding: '7px 6px' }}
                      onClick={onInsertCanvasScene}
                      title="Capture your current Design Mode canvas page and add it as a Video scene"
                    >
                      <Plus size={12} color="var(--accent-secondary)" /> Canvas Page
                    </button>
                  )}
                </div>

                <div className="panel-section">
                  <div className="panel-title">Quick Add to Tracks</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('video')}>
                      <Film size={12} color="#818cf8" /> Scene
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('text')}>
                      <Type size={12} color="#f472b6" /> Title
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('caption')}>
                      <Captions size={12} color="#fbbf24" /> Subtitle
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('audio')}>
                      <Music size={12} color="#34d399" /> Music
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ai btn-sm"
                    style={{ width: '100%', fontSize: 11, marginTop: 4 }}
                    onClick={handleAddCreditsRoll}
                    title="Add animated scrolling Cinema End Credits onto the timeline"
                  >
                    <Clapperboard size={12} color="var(--accent)" /> + Add Credits Roll Animation
                  </button>
                </div>

                <div className="panel-section">
                  <div className="panel-title">
                    <span>CapCut Shortcuts</span>
                    <span className="badge" style={{ fontSize: 9.5 }}>Fast Cut</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 8px', fontSize: 11, color: 'var(--text-secondary)' }}>
                    <span>Blade / Razor Cut</span><kbd className="badge" style={{ fontFamily: 'var(--mono)' }}>B</kbd>
                    <span>Split at Playhead</span><kbd className="badge" style={{ fontFamily: 'var(--mono)' }}>S</kbd>
                    <span>Trim Left / Right</span><kbd className="badge" style={{ fontFamily: 'var(--mono)' }}>Q / W</kbd>
                    <span>Freeze Frame</span><kbd className="badge" style={{ fontFamily: 'var(--mono)' }}>F</kbd>
                    <span>Ripple Delete</span><kbd className="badge" style={{ fontFamily: 'var(--mono)' }}>⇧Del</kbd>
                    <span>Drag Clip Edges</span><span style={{ color: 'var(--accent)', fontSize: 10.5 }}>Trim</span>
                  </div>
                </div>

                <div className="panel-section">
                  <div className="panel-title">
                    <span>Audio/Sub History</span>
                    <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>
                      {history.past.length}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={!canUndo}
                      onClick={undo}
                      title="Undo Audio/Caption Edit"
                    >
                      <Undo2 size={12} /> Undo
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={!canRedo}
                      onClick={redo}
                      title="Redo Audio/Caption Edit"
                    >
                      <Redo2 size={12} /> Redo
                    </button>
                  </div>
                  {latestExport && (
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={!isDraftModifiedSinceExport}
                      onClick={resetToLastExport}
                      style={{ width: '100%', fontSize: 11 }}
                    >
                      <RotateCcw size={12} /> Reset to Export v{latestExport.version}
                    </button>
                  )}
                  <div
                    className="badge"
                    style={{
                      justifyContent: 'center',
                      background: isDraftModifiedSinceExport
                        ? 'rgba(245, 158, 11, 0.14)'
                        : 'rgba(154, 242, 193, 0.12)',
                      color: isDraftModifiedSinceExport ? 'var(--warning)' : 'var(--accent)',
                    }}
                  >
                    {isDraftModifiedSinceExport
                      ? 'Draft · Unexported changes'
                      : latestExport
                        ? `Synced with Export v${latestExport.version}`
                        : 'Initial Draft'}
                  </div>
                </div>
              </>
            ) : leftDockTab === 'audio' ? (
              <>
                {/* CapCut-Style PostgreSQL Song & SFX Audio Library */}
                <div style={{ position: 'relative' }}>
                  <Search
                    size={12}
                    style={{
                      position: 'absolute',
                      left: 9,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Search songs, artists, vlog, chill…"
                    style={{ paddingLeft: 28, fontSize: 11.5, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {SONG_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`aurora-chip${songCat === c.id ? ' active' : ''}`}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                      onClick={() => setSongCat(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {studioSongs
                    .filter((s) =>
                      songCat === 'favorites' ? creativeFavs.includes(`song:${s.id}`) : true
                    )
                    .map((song) => {
                      const isPrev = previewingSongId === song.id;
                      const isFav = creativeFavs.includes(`song:${song.id}`);
                      return (
                        <div
                          key={song.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: 7,
                            borderRadius: 11,
                            background: isPrev
                              ? 'rgba(154, 242, 193, 0.1)'
                              : 'rgba(255, 255, 255, 0.03)',
                            border: isPrev
                              ? '1px solid rgba(154, 242, 193, 0.42)'
                              : '1px solid var(--border)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSongPreview(song)}
                            title={isPrev ? 'Pause song preview' : 'Play song preview'}
                            style={{
                              position: 'relative',
                              width: 38,
                              height: 38,
                              borderRadius: 9,
                              border: 'none',
                              cursor: 'pointer',
                              flexShrink: 0,
                              padding: 0,
                              overflow: 'hidden',
                              background: song.coverUrl
                                ? `url(${song.coverUrl}) center/cover`
                                : getCategoryCoverGradient(song.category),
                              display: 'grid',
                              placeItems: 'center',
                            }}
                          >
                            <span
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                background: 'rgba(6, 10, 18, 0.72)',
                                display: 'grid',
                                placeItems: 'center',
                                color: '#FFFFFF',
                              }}
                            >
                              {isPrev ? <Pause size={11} /> : <Play size={11} />}
                            </span>
                          </button>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: '#F8FAFC',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {song.title}
                            </div>
                            <div
                              style={{
                                fontSize: 10,
                                color: 'var(--text-muted)',
                                fontFamily: 'var(--mono)',
                              }}
                            >
                              {song.artist} · {formatSongDuration(song.durationSec)}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24, color: isFav ? '#FACC15' : 'var(--text-muted)' }}
                            onClick={() => handleToggleFav(`song:${song.id}`)}
                            title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                          >
                            <Star size={12} fill={isFav ? '#FACC15' : 'none'} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 7px', fontSize: 10.5 }}
                            onClick={() => handleAddStudioSongToTimeline(song)}
                            title="Add song onto timeline"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      );
                    })}
                  {studioSongs.filter((s) =>
                    songCat === 'favorites' ? creativeFavs.includes(`song:${s.id}`) : true
                  ).length === 0 && (
                    <div style={{ padding: 14, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                      No songs match this filter. Admins can upload MP3/WAV tracks in Admin → Songs &amp; Audio.
                    </div>
                  )}
                </div>

                <label className="btn btn-secondary btn-sm" style={{ width: '100%', cursor: 'pointer', fontSize: 11 }}>
                  <Upload size={12} /> Import Song from PC (MP3/WAV)
                  <input
                    type="file"
                    multiple
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                    hidden
                    onChange={handleUploadTimelineMedia}
                  />
                </label>
              </>
            ) : leftDockTab === 'stickers' ? (
              <>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={12}
                    style={{
                      position: 'absolute',
                      left: 9,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    value={stickerQuery}
                    onChange={(e) => setStickerQuery(e.target.value)}
                    placeholder="Search stickers, icons, badges…"
                    style={{ paddingLeft: 28, fontSize: 11.5, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {[
                    ['all', 'All'],
                    ['favorites', '★ Favs'],
                    ['icon', 'Icons'],
                    ['badge', 'Badges'],
                    ['logo', 'Logos'],
                    ['image', 'Images'],
                  ].map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      className={`aurora-chip${stickerCat === id ? ' active' : ''}`}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                      onClick={() => setStickerCat(id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                  {studioStickers
                    .filter((item) =>
                      stickerCat === 'favorites' ? creativeFavs.includes(`sticker:${item.id}`) : true
                    )
                    .slice(0, 20)
                    .map((item) => {
                      const isFav = creativeFavs.includes(`sticker:${item.id}`);
                      return (
                        <div
                          key={item.id}
                          className="asset-tile"
                          style={{ padding: 5, gap: 4, position: 'relative' }}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleFav(`sticker:${item.id}`)}
                            title={isFav ? 'Unfavorite sticker' : 'Favorite sticker'}
                            style={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              zIndex: 3,
                              width: 20,
                              height: 20,
                              borderRadius: 999,
                              border: 'none',
                              background: 'rgba(6, 10, 18, 0.72)',
                              color: isFav ? '#FACC15' : '#CBD5E1',
                              display: 'grid',
                              placeItems: 'center',
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <Star size={10} fill={isFav ? '#FACC15' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddOverlaySticker(item.name, item.dataUrl, 'top-right')}
                            title={`Add "${item.name}" overlay onto video`}
                            style={{
                              width: '100%',
                              border: 'none',
                              background: 'transparent',
                              padding: 0,
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                              color: 'inherit',
                            }}
                          >
                            <div className="asset-preview-well" style={{ height: 52, padding: 6 }}>
                              <img
                                src={item.dataUrl}
                                alt={item.name}
                                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                              />
                            </div>
                            <span
                              style={{
                                width: '100%',
                                fontSize: 9.5,
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.name}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                </div>

                <label className="btn btn-primary btn-sm" style={{ width: '100%', cursor: 'pointer' }}>
                  <Upload size={12} /> Add Logo / PIP Photo Overlay
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        handleAddOverlaySticker(
                          f.name.replace(/\.[^.]+$/, ''),
                          String(reader.result || ''),
                          'center'
                        );
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>

                <div className="panel-section">
                  <div className="panel-title">
                    <span>Scannable Video QR</span>
                    <QrCode size={12} color="var(--accent)" />
                  </div>
                  <input
                    className="input"
                    value={videoQrInput}
                    onChange={(e) => setVideoQrInput(e.target.value)}
                    placeholder="https://t.me/yourshop"
                    style={{ fontSize: 11.5, padding: '6px 8px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-ai btn-sm"
                    style={{ width: '100%', fontSize: 11 }}
                    onClick={() => void handleAddVideoQrOverlay()}
                  >
                    <QrCode size={12} color="var(--accent)" /> Add QR onto Video
                  </button>
                </div>
              </>
            ) : leftDockTab === 'effects' ? (
              <>
                {/* CapCut-Style Video Effects Grid */}
                <div style={{ position: 'relative' }}>
                  <Search
                    size={12}
                    style={{
                      position: 'absolute',
                      left: 9,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    value={effectQuery}
                    onChange={(e) => setEffectQuery(e.target.value)}
                    placeholder="Search video effects (Retro, Neon)…"
                    style={{ paddingLeft: 28, fontSize: 11.5, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(['All', 'Favorites', 'Trending', 'Light', 'Retro', 'Glitch', 'Frame'] as EffectCategory[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`aurora-chip${effectCat === c ? ' active' : ''}`}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                      onClick={() => setEffectCat(c)}
                    >
                      {c === 'Favorites' ? '★ Favs' : c}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 }}>
                  {VIDEO_EFFECT_PRESETS.filter((ef) => {
                    if (effectCat === 'Favorites' && !creativeFavs.includes(`effect:${ef.id}`)) return false;
                    if (effectCat !== 'All' && effectCat !== 'Favorites' && ef.category !== effectCat) return false;
                    if (effectQuery.trim() && !ef.label.toLowerCase().includes(effectQuery.trim().toLowerCase())) return false;
                    return true;
                  }).map((ef) => {
                    const active = stageEffectId === ef.id;
                    const isFav = creativeFavs.includes(`effect:${ef.id}`);
                    return (
                      <div
                        key={ef.id}
                        style={{
                          position: 'relative',
                          borderRadius: 11,
                          padding: 5,
                          background: active ? 'rgba(154, 242, 193, 0.14)' : 'rgba(255,255,255,0.03)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleFav(`effect:${ef.id}`)}
                          title={isFav ? 'Unfavorite effect' : 'Favorite effect'}
                          style={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            zIndex: 3,
                            width: 20,
                            height: 20,
                            borderRadius: 999,
                            border: 'none',
                            background: 'rgba(6, 10, 18, 0.68)',
                            color: isFav ? '#FACC15' : '#CBD5E1',
                            display: 'grid',
                            placeItems: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <Star size={10} fill={isFav ? '#FACC15' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStageEffectId(ef.id);
                            flashCutNotice(`Video Effect: ${ef.label}`);
                          }}
                          style={{
                            width: '100%',
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                            color: 'inherit',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: 54,
                              borderRadius: 8,
                              background: ef.previewGradient,
                              display: 'grid',
                              placeItems: 'center',
                              border: ef.overlayStyle === 'star-frame'
                                ? '2px dashed #FDE68A'
                                : ef.overlayStyle === 'neon-border'
                                  ? '2px solid #9AF2C1'
                                  : '1px solid rgba(255,255,255,0.12)',
                            }}
                          >
                            <Sparkles size={16} color={ef.accentColor} />
                          </div>
                          <span style={{ fontSize: 10.5, fontWeight: 700, textAlign: 'center' }}>
                            {ef.label}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : leftDockTab === 'filters' ? (
              <>
                {/* CapCut-Style Color Grading Filters Grid */}
                <div style={{ position: 'relative' }}>
                  <Search
                    size={12}
                    style={{
                      position: 'absolute',
                      left: 9,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Search color filters (Warm, Cinema)…"
                    style={{ paddingLeft: 28, fontSize: 11.5, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(['All', 'Favorites', 'Featured', 'Cinema', 'Warm', 'Cool', 'Retro', 'Mono'] as FilterCategory[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`aurora-chip${filterCat === c ? ' active' : ''}`}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                      onClick={() => setFilterCat(c)}
                    >
                      {c === 'Favorites' ? '★ Favs' : c}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 }}>
                  {VIDEO_FILTER_PRESETS.filter((f) => {
                    if (filterCat === 'Favorites' && !creativeFavs.includes(`filter:${f.id}`)) return false;
                    if (filterCat !== 'All' && filterCat !== 'Favorites' && f.category !== filterCat) return false;
                    if (filterQuery.trim() && !f.label.toLowerCase().includes(filterQuery.trim().toLowerCase())) return false;
                    return true;
                  }).map((f) => {
                    const active = stageFilterId === f.id;
                    const isFav = creativeFavs.includes(`filter:${f.id}`);
                    return (
                      <div
                        key={f.id}
                        style={{
                          position: 'relative',
                          borderRadius: 11,
                          padding: 5,
                          background: active ? 'rgba(154, 242, 193, 0.14)' : 'rgba(255,255,255,0.03)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleFav(`filter:${f.id}`)}
                          title={isFav ? 'Unfavorite filter' : 'Favorite filter'}
                          style={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            zIndex: 3,
                            width: 20,
                            height: 20,
                            borderRadius: 999,
                            border: 'none',
                            background: 'rgba(6, 10, 18, 0.68)',
                            color: isFav ? '#FACC15' : '#CBD5E1',
                            display: 'grid',
                            placeItems: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <Star size={10} fill={isFav ? '#FACC15' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStageFilterId(f.id);
                            flashCutNotice(`Color Filter: ${f.label}`);
                          }}
                          style={{
                            width: '100%',
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                            color: 'inherit',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: 52,
                              borderRadius: 8,
                              background: f.previewGradient,
                              filter: f.css !== 'none' ? f.css : undefined,
                              border: '1px solid rgba(255,255,255,0.12)',
                            }}
                          />
                          <span style={{ fontSize: 10.5, fontWeight: 700, textAlign: 'center' }}>
                            {f.label}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="panel-section">
                  <div className="panel-title">
                    <span>Cut &amp; Scene Animations</span>
                    <Sparkles size={12} color="var(--accent)" />
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    Apply animated transitions when switching scenes or slices ({videoCutJunctions.length} cut
                    {videoCutJunctions.length === 1 ? '' : 's'} detected).
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                    {TRANSITIONS.filter((t) => t.id !== 'none').map((tr) => {
                      const targetVid =
                        selectedClip?.track === 'video'
                          ? selectedClip
                          : activeVideoClip || clips.find((c) => c.track === 'video');
                      const isActive = (targetVid?.transition || 'none') === tr.id;
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className={isActive ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ fontSize: 10.5, padding: '5px 4px' }}
                          onClick={() => {
                            if (!targetVid) {
                              flashCutNotice('Add or select a video scene first.');
                              return;
                            }
                            const nextDur = targetVid.transitionDurationSec ?? 0.65;
                            const updated = { ...targetVid, transition: tr.id, transitionDurationSec: nextDur };
                            commitClips(clips.map((c) => (c.id === targetVid.id ? updated : c)));
                            handlePreviewClipAnimation(updated);
                          }}
                        >
                          {tr.label}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-ai btn-sm"
                      style={{ flex: 1, fontSize: 10.5 }}
                      onClick={handleAddCreditsRoll}
                    >
                      <Clapperboard size={12} color="var(--accent)" /> Credits Roll
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1, fontSize: 10.5 }}
                      onClick={() => {
                        const targetVid =
                          selectedClip?.track === 'video'
                            ? selectedClip
                            : activeVideoClip || clips.find((c) => c.track === 'video');
                        if (!targetVid) return;
                        handleApplyTransitionToAllCuts(targetVid);
                      }}
                    >
                      All Cuts
                    </button>
                  </div>
                </div>

                <div className="panel-section">
                  <div className="panel-title">1-Click Sound Effects</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {SFX_PRESETS.map((sfx) => (
                      <button
                        key={sfx.name}
                        className="btn btn-secondary btn-sm"
                        style={{ justifyContent: 'space-between', fontSize: 11.5 }}
                        onClick={() => {
                          audioEngine.unlock();
                          audioEngine.triggerSfx(sfx.name, 0.75);
                          handleAddClip('sfx', sfx.name, sfx.dur, sfx.color);
                        }}
                      >
                        <span>+ {sfx.name}</span>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text-muted)' }}>
                          {sfx.dur}s
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
        )}

        {/* Center Cinematic Video Preview Stage */}
        <div
          className="studio-stage"
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 16px 10px',
            gap: 8,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Top Compact Monitor Strip */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
              <button
                className={theaterMode ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setTheaterMode((v) => !v)}
                title={theaterMode ? 'Show Side Panels' : 'Theater Mode — Expand Preview Container'}
              >
                {theaterMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                {theaterMode ? 'Exit Big' : 'Big Preview'}
              </button>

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
                  className={showDurationMenu ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{ padding: '4px 9px', fontSize: 11, fontFamily: 'var(--mono)' }}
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

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className="glass-pill" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                VO {liveDraft.voiceoverMuted ? 'MUTE' : `${liveDraft.voiceoverVolume}%`}
              </span>
              <span className="glass-pill" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                BGM {liveDraft.backgroundMusicMuted ? 'MUTE' : `${liveDraft.backgroundMusicVolume}%`}
              </span>
              <button className="btn btn-secondary btn-sm" onClick={handleDownloadWavMix} title="Export WAV audio mix">
                <Music size={12} /> WAV
              </button>
              <button
                className="btn btn-ai btn-sm"
                disabled={exportingVideoPct !== null}
                onClick={() => void handleExportCutWebm()}
                title="Render your exact cut timeline, filters, transitions & captions to WebM video"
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
              <button className="btn btn-primary btn-sm" onClick={handleExportVersion}>
                <Download size={12} /> Export v{exportHistory.length + 1}
              </button>
            </div>
          </div>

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
            onMouseDown={startMonitorPan}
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
              style={{
                width: stageDims.width,
                height: stageDims.height,
                background: 'linear-gradient(180deg, #131B2B 0%, #0A0F1A 100%)',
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
              {activeAudioClip?.mediaUrl && (
                <audio
                  ref={audioRef}
                  src={activeAudioClip.mediaUrl}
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

              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: activeAnimationVisual.opacity,
                  filter:
                    activeAnimationVisual.blurPx > 0.05
                      ? `blur(${activeAnimationVisual.blurPx}px)`
                      : undefined,
                  clipPath:
                    activeAnimationVisual.wipeRevealPercent < 99.5
                      ? `inset(0 ${Math.max(0, 100 - activeAnimationVisual.wipeRevealPercent)}% 0 0)`
                      : undefined,
                  transform: `translate(${activeAnimationVisual.translateXPercent + activeMotionVisual.translateXPercent}%, ${activeAnimationVisual.translateYPercent + activeMotionVisual.translateYPercent}%) scale(${Number((activeAnimationVisual.scale * activeMotionVisual.scale).toFixed(4))}) rotate(${activeAnimationVisual.rotateDeg}deg)`,
                }}
              >
                {activeVideoClip?.mediaUrl && !activeVideoClip.isFrozen && !expiredClipIds.includes(activeVideoClip.id) ? (
                  <video
                    ref={videoRef}
                    src={activeVideoClip.mediaUrl}
                    playsInline
                    onLoadedData={(e) => {
                      const vid = e.currentTarget;
                      try {
                        vid.currentTime = computeSourcePlaybackTime(activeVideoClip, playhead);
                      } catch {
                        // ignore
                      }
                      if (isPlaying && !activeVideoClip.isReversed) {
                        vid.play().catch(() => {});
                      }
                    }}
                    onError={() => {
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
                      transform:
                        activeVideoClip.videoScale && activeVideoClip.videoScale !== 1
                          ? `scale(${activeVideoClip.videoScale})`
                          : undefined,
                      filter: activeStageFilterCss,
                    }}
                  />
                ) : activeVideoClip && expiredClipIds.includes(activeVideoClip.id) ? (
                  <div style={{ textAlign: 'center', padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <Film size={28} color="var(--warning)" />
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#F8FAFC' }}>
                      Video file link expired after browser refresh
                    </div>
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={12} /> Re-link &ldquo;{activeVideoClip.name}&rdquo;
                      <input
                        type="file"
                        accept="video/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const nextUrl = URL.createObjectURL(f);
                          commitClips(
                            clips.map((c) =>
                              c.id === activeVideoClip.id ? { ...c, mediaUrl: nextUrl } : c
                            )
                          );
                          setExpiredClipIds((prev) => prev.filter((id) => id !== activeVideoClip.id));
                          flashCutNotice(`Re-linked "${f.name}" with full video & sound!`);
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
                      transform:
                        activeVideoClip.videoScale && activeVideoClip.videoScale !== 1
                          ? `scale(${activeVideoClip.videoScale})`
                          : undefined,
                      filter: activeStageFilterCss,
                      padding: activeVideoClip.isFrozen || activeVideoClip.videoFit === 'cover' ? 0 : 14,
                    }}
                  />
                ) : (
                  <div style={{ textAlign: 'center', padding: 16 }}>
                    <Film size={32} color="var(--text-muted)" style={{ marginBottom: 6 }} />
                    <div className="subtext-meta">
                      {activeVideoClip?.label || `Blank Gap · ${formatTimecode(playhead)}`}
                    </div>
                  </div>
                )}
              </div>

              {activeEffectPreset?.overlayStyle && activeEffectPreset.overlayStyle !== 'none' && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    zIndex: 4,
                    ...(activeEffectPreset.overlayStyle === 'vignette'
                      ? {
                          background:
                            'radial-gradient(circle at center, transparent 50%, rgba(0,0,0,0.68) 100%)',
                        }
                      : activeEffectPreset.overlayStyle === 'star-frame'
                        ? {
                            border: '8px solid rgba(239, 68, 68, 0.85)',
                            boxShadow: 'inset 0 0 0 3px rgba(253, 230, 138, 0.9), inset 0 0 28px rgba(245, 158, 11, 0.45)',
                            borderRadius: 16,
                          }
                        : activeEffectPreset.overlayStyle === 'neon-border'
                          ? {
                              boxShadow:
                                'inset 0 0 0 3px rgba(154, 242, 193, 0.85), inset 0 0 36px rgba(188, 166, 255, 0.42)',
                              borderRadius: 16,
                            }
                          : activeEffectPreset.overlayStyle === 'scanlines'
                            ? {
                                background:
                                  'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 2px, transparent 2px, transparent 5px)',
                              }
                            : activeEffectPreset.overlayStyle === 'prism'
                              ? {
                                  background:
                                    'linear-gradient(125deg, rgba(236,72,153,0.22) 0%, transparent 45%, rgba(56,189,248,0.22) 100%)',
                                  mixBlendMode: 'screen',
                                }
                              : activeEffectPreset.overlayStyle === 'warm-flare'
                                ? {
                                    background:
                                      'radial-gradient(circle at 18% 18%, rgba(253, 224, 71, 0.36) 0%, rgba(249, 115, 22, 0.16) 34%, transparent 68%)',
                                  }
                                : activeEffectPreset.overlayStyle === 'mist'
                                  ? {
                                      background:
                                        'radial-gradient(circle at 50% 45%, rgba(233, 213, 255, 0.18) 0%, rgba(147, 197, 253, 0.16) 70%, rgba(255,255,255,0.08) 100%)',
                                    }
                                  : {
                                      backgroundImage:
                                        'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 0)',
                                      backgroundSize: '6px 6px',
                                      opacity: 0.35,
                                    }),
                  }}
                />
              )}

              {activeAnimationVisual.flashOpacity > 0.01 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: '#FFFFFF',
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

              {activeOverlayClips.map((ov) => {
                const ovAnim = computeOverlayAnimationFrame(
                  ov.overlayAnimation,
                  playhead - ov.startSec,
                  ov.durationSec
                );
                const place = ov.overlayPlacement || (ov.overlaySrc ? 'top-right' : 'top');
                const scaleFactor = ov.overlayScale || 1;

                // Scrolling Cinema Credits Roll Animation
                if (ov.overlayAnimation === 'credits-roll') {
                  const lines =
                    ov.creditsLines && ov.creditsLines.length > 0
                      ? ov.creditsLines
                      : ov.label.split('\n');
                  return (
                    <div
                      key={ov.id}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: Math.max(4, Math.round(stageDims.height * 0.02)),
                        padding: '0 24px',
                        textAlign: 'center',
                        opacity: ovAnim.opacity,
                        transform: `translateY(${ovAnim.translateYPercent}%)`,
                        fontFamily:
                          ov.overlayFontFamily ||
                          "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
                        color: ov.overlayColor || '#F8FAFC',
                        pointerEvents: 'none',
                        zIndex: 5,
                      }}
                    >
                      {lines.map((line, i) => {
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
                      })}
                    </div>
                  );
                }

                const animTransform = `translate(${ovAnim.translateXPercent}%, ${ovAnim.translateYPercent}%) scale(${ovAnim.scale})`;
                const posStyle: React.CSSProperties =
                  place === 'top-left'
                    ? { top: 14, left: 14, transform: animTransform }
                    : place === 'top-right'
                      ? { top: 14, right: 14, transform: animTransform }
                      : place === 'bottom-left'
                        ? { bottom: 52, left: 14, transform: animTransform }
                        : place === 'bottom-right'
                          ? { bottom: 52, right: 14, transform: animTransform }
                          : place === 'center'
                            ? {
                                top: '50%',
                                left: '50%',
                                transform: `translate(-50%, -50%) ${animTransform}`,
                              }
                            : place === 'bottom'
                              ? { bottom: 56, left: 16, right: 16, textAlign: 'center', transform: animTransform }
                              : { top: 20, left: 16, right: 16, textAlign: 'center', transform: animTransform };

                if (ov.overlaySrc) {
                  const baseSize = Math.round(Math.min(stageDims.width, stageDims.height) * 0.24 * scaleFactor);
                  return (
                    <img
                      key={ov.id}
                      src={ov.overlaySrc}
                      alt={ov.name}
                      style={{
                        position: 'absolute',
                        ...posStyle,
                        opacity: ovAnim.opacity,
                        width: baseSize,
                        height: baseSize,
                        objectFit: 'contain',
                        pointerEvents: 'none',
                        filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.65))',
                      }}
                    />
                  );
                }

                return (
                  <div
                    key={ov.id}
                    style={{
                      position: 'absolute',
                      ...posStyle,
                      opacity: ovAnim.opacity,
                      fontFamily:
                        ov.overlayFontFamily ||
                        "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
                      fontWeight: 800,
                      fontSize: Math.max(15, Math.round(stageDims.height * 0.055 * scaleFactor)),
                      letterSpacing: '0.02em',
                      color: ov.overlayColor || '#FFFFFF',
                      textShadow: '0 2px 14px rgba(0,0,0,0.88)',
                      pointerEvents: 'none',
                    }}
                  >
                    {ov.label}
                  </div>
                );
              })}

              {liveDraft.captionsEnabled && (
                <div
                  className="subtitle-stage-pill"
                  style={{
                    position: 'absolute',
                    left: 18,
                    right: 18,
                    ...captionPositionStyle,
                    display: 'flex',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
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
                    }}
                  >
                    {activeCaption?.label || liveDraft.captionText}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Sleek Transport Control Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'rgba(14, 19, 30, 0.92)',
              backdropFilter: 'blur(12px)',
              border: '1px solid var(--border-strong)',
              borderRadius: 999,
              padding: '5px 12px',
              boxShadow: '0 12px 32px rgba(0,0,0,0.48)',
            }}
          >
            <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPlayhead(0)} title="Start (Home)">
              <SkipBack size={14} />
            </button>
            <button
              className="btn btn-primary btn-sm"
              style={{ borderRadius: 999, padding: '6px 15px' }}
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
            <span
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 12,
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

        {/* Right Inspector: Audio & Sub | Clip | Exports */}
        {!theaterMode && (
        <aside
          className="video-right-inspector"
          style={{
            width: 332,
            borderLeft: '1px solid var(--border)',
            background: 'var(--bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <div style={{ padding: 10, borderBottom: '1px solid var(--border)' }}>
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
                    value={liveDraft.captionText}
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
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Clip Speed ({selectedClip.speed || 1}x)
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, marginTop: 4 }}>
                        {[0.5, 1, 1.5, 2].map((sp) => (
                          <button
                            key={sp}
                            className={
                              (selectedClip.speed || 1) === sp
                                ? 'btn btn-primary btn-sm'
                                : 'btn btn-secondary btn-sm'
                            }
                            style={{ fontSize: 11, padding: '4px 2px', fontFamily: 'var(--mono)' }}
                            onClick={() =>
                              commitClips(
                                clips.map((c) => (c.id === selectedClip.id ? { ...c, speed: sp } : c))
                              )
                            }
                          >
                            {sp}x
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedClip.track === 'video' && (
                      <>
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
                        onClick={() => {
                          commitClips(clips.filter((c) => c.id !== selectedClip.id));
                          setSelectedClipId(null);
                          flashCutNotice(`Removed "${selectedClip.label}".`);
                        }}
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
          height: 274,
          borderTop: '1px solid var(--border-strong)',
          background: 'linear-gradient(180deg, #0E131E 0%, #0A0E16 100%)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}
      >
        {/* CapCut Timeline Cutting Action Bar */}
        <div
          style={{
            padding: '7px 12px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'nowrap',
            overflowX: 'auto',
          }}
        >
          {/* Select vs Razor Blade Tool */}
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

          <button className="btn btn-secondary btn-sm" onClick={handleSplitAtPlayhead} title="Split clip at playhead (S / Ctrl+B)">
            <Scissors size={12} /> Split
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleTrimLeftQ} title="CapCut Trim Left to playhead & close gap (Q)">
            <ArrowLeftToLine size={12} /> Trim L
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleTrimRightW} title="CapCut Trim Right to playhead & close gap (W)">
            <ArrowRightToLine size={12} /> Trim R
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleFreezeFrame} title="Insert 2s Freeze Frame at playhead (F)">
            <Snowflake size={12} color="#38bdf8" /> Freeze
          </button>
          <button
            className="btn btn-secondary btn-sm"
            disabled={!selectedClip}
            onClick={handleRippleDelete}
            title="Ripple Delete selected clip & close gap (Shift+Del)"
          >
            <Trash2 size={12} color="#FCA5A5" /> Ripple Del
          </button>

          <div style={{ width: 1, height: 18, background: 'var(--border)', flexShrink: 0 }} />

          <button
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            disabled={clipPast.length === 0}
            onClick={handleUndoClips}
            title="Undo timeline cut (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            className="icon-btn"
            style={{ width: 28, height: 28 }}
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

          <div style={{ width: 1, height: 18, background: 'var(--border)', flexShrink: 0 }} />

          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('video')}>
            <Plus size={11} /> Video
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('text')}>
            <Plus size={11} /> Text
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('audio')}>
            <Music size={11} /> Audio
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleGenerateCaptions}
            disabled={generatingCaptions}
          >
            <Captions size={12} />
            <Sparkles size={10} />
            {generatingCaptions ? '…' : 'AI Sub'}
          </button>

          {/* CapCut / Premiere Pro Focal-Point Timeline Zoom Cluster */}
          <div
            style={{
              marginLeft: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              flexShrink: 0,
              padding: '2px 6px',
              borderRadius: 9,
              background: 'rgba(255,255,255,0.035)',
              border: '1px solid var(--border)',
            }}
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
              style={{ width: 96 }}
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

        {/* Scrollable 5-Track Canvas */}
        <div
          ref={timelineScrollRef}
          style={{
            flex: 1,
            overflow: 'auto',
            position: 'relative',
            padding: '6px 14px 10px',
            cursor: timelineTool === 'razor' ? 'crosshair' : 'default',
          }}
        >
          {/* Sticky Ruler Row: Live Timecode Corner + Adaptive Sub-Second Precision Time Ruler */}
          <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: 5, width: 132 + totalDuration * pxPerSec }}>
            <div
              style={{
                position: 'sticky',
                left: 0,
                zIndex: 18,
                width: 132,
                height: 24,
                flexShrink: 0,
                background: 'var(--bg-panel)',
                borderBottom: '1px solid var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingRight: 10,
                fontSize: 10,
                fontFamily: 'var(--mono)',
                color: 'var(--accent)',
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
                width: totalDuration * pxPerSec,
                height: 24,
                position: 'relative',
                borderBottom: '1px solid var(--border-strong)',
                cursor: 'ew-resize',
                userSelect: 'none',
                flexShrink: 0,
              }}
            >
              {(() => {
                const { majorSec, minorSec } = computeRulerStepSec(pxPerSec);
                const showTenths = majorSec < 1;
                const majorSteps = Math.max(1, Math.round(majorSec / minorSec));
                const totalSteps = Math.min(2400, Math.floor(totalDuration / minorSec));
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
              gap: 4,
              position: 'relative',
              width: 132 + totalDuration * pxPerSec,
            }}
          >
            {/* Continuous Mint Playhead Line */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 132 + playhead * pxPerSec,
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
                  left: 132 + snapGuideSec * pxPerSec,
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
                <div key={tr.id} style={{ display: 'flex', alignItems: 'center', height: 30 }}>
                  <div
                    style={{
                      position: 'sticky',
                      left: 0,
                      zIndex: 15,
                      width: 132,
                      height: 30,
                      background: 'var(--bg-panel)',
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: isMuted ? 'var(--text-muted)' : 'var(--text-secondary)',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 10,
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
                    style={{
                      position: 'relative',
                      height: 27,
                      width: totalDuration * pxPerSec,
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.045)',
                      borderRadius: 7,
                      opacity: isMuted || (soloTrack && !isSolo) ? 0.38 : 1,
                    }}
                  >
                    {trackClips.map((clip) => {
                      const selected = clip.id === selectedClipId;
                      const clipWidthPx = Math.max(38, clip.durationSec * pxPerSec);
                      const isRazorOver = timelineTool === 'razor' && razorHover?.clipId === clip.id;

                      return (
                        <div
                          key={clip.id}
                          onMouseDown={(e) => startDragClip(e, clip)}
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
                        return (
                          <button
                            key={`junc-${j.prevClipId}-${j.nextClipId}`}
                            type="button"
                            title={
                              hasAnim
                                ? `Cut Animation: ${j.transition.toUpperCase()} (${j.transitionDurationSec}s) — Click to change`
                                : 'Add Cut / Scene Animation between clips'
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(j.nextClipId);
                              setInspectorTab('clip');
                              setPlayhead(Math.max(0, Number((j.cutSec - 0.3).toFixed(2))));
                              flashCutNotice(
                                hasAnim
                                  ? `Editing "${j.transition}" cut animation at ${formatRulerMark(j.cutSec)}`
                                  : `Select a Cut Animation on the right for cut at ${formatRulerMark(j.cutSec)}`
                              );
                            }}
                            style={{
                              position: 'absolute',
                              left: Math.max(0, j.cutSec * pxPerSec - 10),
                              top: 3,
                              width: 20,
                              height: 20,
                              borderRadius: 6,
                              border: hasAnim
                                ? '1.5px solid #9AF2C1'
                                : '1px solid rgba(255,255,255,0.42)',
                              background: hasAnim
                                ? 'linear-gradient(135deg, #10B981, #0EA5E9)'
                                : 'rgba(13, 18, 28, 0.92)',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              zIndex: 8,
                              padding: 0,
                              boxShadow: hasAnim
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
      </div>
    </div>
  );
};
