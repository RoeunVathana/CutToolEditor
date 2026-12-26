import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRightToLine,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Flag,
  FolderOpen,
  Keyboard,
  Languages,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  MousePointer2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  SkipBack,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { API_BASE_URL, apiPost, persistMediaFile } from '../../services/apiClient';
import { shouldUseCompactDrawers } from '../../utils/responsiveLayout';
import { AiSettingsModal, type CustomDramaSettingsDto } from './AiSettingsModal';
import type { VideoClip } from '../../types/studio';
import {
  computeAudioDurationFit,
  DRAMA_MODE_COMPARISON,
  DRAMA_PIPELINE_STAGES,
  formatClockShort,
  KHMER_VOICES,
  parseDramaSubtitleFile,
  SAMPLE_DRAMA_RECAP,
  SAMPLE_DRAMA_SEGMENTS,
  serializeDramaToAss,
  serializeDramaToSrt,
  serializeDramaToVtt,
  validateKhmerSegment,
  type DramaAspectRatio,
  type DramaBatchJob,
  type DramaCapabilities,
  type DramaGlossaryEntry,
  type DramaNarrationStyle,
  type DramaRecapSegment,
  type DramaSubtitleSegment,
} from '../../utils/khmerDramaEngine';
import {
  computePipelineProgressPct,
  createInitialPipelineState,
  invalidateDownstreamSteps,
  normalizeLegacyStatus,
  TEN_STEP_PIPELINE_DEFS,
  validatePipelineStepDependencies,
  type PipelineStateMap,
} from '../../utils/dramaPipelineWorkflow';
import {
  buildNarrationDirectorPlan,
  buildTriTextRepresentation,
  deduplicateRecapSceneClips,
  DEFAULT_PRONUNCIATION_RULES,
  mergeMultiEpisodeSegments,
  runDramaQaGate,
} from '../../utils/khmerDramaV2Engine';
import { CutToolLogo } from '../Brand/CutToolLogo';

interface KhmerDramaStudioProps {
  onBack: () => void;
  onSendToVideoEditor?: (payload: {
    title: string;
    clips: VideoClip[];
    aspectRatio: DramaAspectRatio;
  }) => void;
}

type LeftDockTab = 'media' | 'episodes' | 'subtitles' | 'chars' | 'voice' | 'batch' | 'setup';
type RightInspectorTab = 'settings' | 'scenes' | 'script' | 'qa';
type StudioWorkMode = 'recap' | 'dubbing';

const LEFT_RIBBON_TABS: Array<{ id: LeftDockTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Media', icon: <Upload size={14} /> },
  { id: 'episodes', label: 'Episodes', icon: <FolderOpen size={14} /> },
  { id: 'subtitles', label: 'Subs', icon: <Subtitles size={14} /> },
  { id: 'chars', label: 'Chars', icon: <Users size={14} /> },
  { id: 'voice', label: 'Voice', icon: <Volume2 size={14} /> },
  { id: 'batch', label: 'Batch', icon: <Layers size={14} /> },
  { id: 'setup', label: 'Setup', icon: <Settings size={14} /> },
];

const NARRATION_STYLES: DramaNarrationStyle[] = [
  'Auto Detect',
  'Cinematic',
  'Emotional Drama',
  'Suspense',
  'Romance',
  'Action',
  'Comedy',
  'Historical',
  'Neutral Documentary',
];

function mapContentTypeToStyle(contentType: string): DramaNarrationStyle {
  const c = contentType.toLowerCase();
  if (c === 'educational' || c === 'conversation' || c === 'documentary') return 'Neutral Documentary';
  if (c === 'romance') return 'Romance';
  if (c === 'action') return 'Action';
  if (c === 'comedy') return 'Comedy';
  if (c === 'historical_drama') return 'Historical';
  return 'Cinematic';
}

const DURATION_OPTIONS = [
  { label: '1 min', sec: 60 },
  { label: '3 min', sec: 180 },
  { label: '5 min', sec: 300 },
  { label: '10 min', sec: 600 },
  { label: '15 min', sec: 900 },
  { label: '20 min', sec: 1200 },
  { label: '30 min', sec: 1800 },
];

const DRAMA_DRAFT_KEY = 'cuttool_khmer_drama_draft_v2';

interface MediaProbeInfo {
  fileName: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string | null;
  audioCodec: string | null;
  audioSampleRate: number | null;
  hasAudio: boolean;
}

interface RenderedMp4Info {
  downloadUrl: string;
  fileName: string;
  sizeBytes: number;
  videoCodecUsed: string;
  narrationClipCount: number;
  probe: MediaProbeInfo;
}

interface AnalyzedSceneCard {
  sceneIndex: number;
  scene_id?: string;
  start_ms: number;
  end_ms: number;
  keyframeUrl: string;
  location?: string;
  on_screen_ocr_text?: string;
  visual_description?: string;
  confidence_score?: number;
}

let cachedKhmerWordSegmenter: { segment(s: string): Iterable<{ segment: string }> } | null = null;

function segmentKhmerWords(input: string): string[] {
  const clean = input.trim();
  if (!clean) return [];
  try {
    if (!cachedKhmerWordSegmenter) {
      const Seg = (Intl as unknown as {
        Segmenter?: new (
          locale: string,
          opts: { granularity: 'word' | 'grapheme' }
        ) => { segment(s: string): Iterable<{ segment: string }> };
      }).Segmenter;
      if (Seg) cachedKhmerWordSegmenter = new Seg('km', { granularity: 'word' });
    }
    if (cachedKhmerWordSegmenter) {
      const raw: string[] = [];
      for (const item of cachedKhmerWordSegmenter.segment(clean)) {
        const piece = item.segment.trim();
        if (!piece || /^[។៕៖ៗ,.;:!?'"()[\]]+$/.test(piece)) continue;
        if (
          raw.length > 0 &&
          (/^[\u17B6-\u17DD]/.test(piece) || /\u17D2$/.test(raw[raw.length - 1]!))
        ) {
          raw[raw.length - 1] += piece;
        } else {
          raw.push(piece);
        }
      }
      if (raw.length > 0) return raw;
    }
  } catch {
    // fallback below
  }
  return clean.split(/\s+/).filter(Boolean);
}

function sliceKhmerSafe(input: string, maxChars: number): string {
  const clean = input.trim();
  if (clean.length <= maxChars) return clean;
  const words = segmentKhmerWords(clean);
  let out = '';
  for (const w of words) {
    const next = out ? `${out}${/[\u1780-\u17FF]$/.test(out) && /^[\u1780-\u17FF]/.test(w) ? '' : ' '}${w}` : w;
    if (next.length > maxChars && out) break;
    out = next;
  }
  return (out || clean.slice(0, maxChars)).replace(/[\u17D2]+$/, '').trim();
}

interface SavedDramaDraft {
  pipelineProjectId?: string;
  pipelineSteps?: PipelineStateMap;
  projectTitle?: string;
  seriesName?: string;
  narrationStyle?: DramaNarrationStyle;
  selectedVoice?: string;
  targetDurationSec?: number;
  aspectRatio?: DramaAspectRatio;
  segments?: DramaSubtitleSegment[];
  recapSegments?: DramaRecapSegment[];
  mediaDurationMs?: number;
  videoFileUrl?: string;
  videoFileName?: string;
  mediaProbe?: MediaProbeInfo | null;
}

async function extractVideoThumbnails(videoUrl: string, count = 4): Promise<string[]> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.src = videoUrl;
    const thumbs: string[] = [];
    const timer = window.setTimeout(() => resolve(thumbs), 8000);
    vid.onerror = () => {
      window.clearTimeout(timer);
      resolve(thumbs);
    };
    vid.onloadedmetadata = async () => {
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 4;
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 72;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        window.clearTimeout(timer);
        resolve(thumbs);
        return;
      }
      for (let i = 0; i < count; i++) {
        const t = Math.min(Math.max(0.1, dur - 0.1), ((i + 0.5) / count) * dur);
        await new Promise<void>((resSeek) => {
          const onSeeked = () => {
            vid.removeEventListener('seeked', onSeeked);
            try {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              thumbs.push(canvas.toDataURL('image/jpeg', 0.65));
            } catch {
              // ignore tainted canvas
            }
            resSeek();
          };
          vid.addEventListener('seeked', onSeeked);
          vid.currentTime = t;
        });
      }
      window.clearTimeout(timer);
      resolve(thumbs);
    };
  });
}

function loadSavedDramaDraft(): SavedDramaDraft | null {
  try {
    const raw = localStorage.getItem(DRAMA_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as SavedDramaDraft) : null;
  } catch {
    return null;
  }
}

export const KhmerDramaStudio: React.FC<KhmerDramaStudioProps> = ({
  onBack,
  onSendToVideoEditor,
}) => {
  const [initialDraft] = useState<SavedDramaDraft | null>(loadSavedDramaDraft);
  const workMode: StudioWorkMode = 'recap';
  const [leftTab, setLeftTab] = useState<LeftDockTab>('media');
  const [subVoiceFilter, setSubVoiceFilter] = useState<'all' | 'suggested' | 'male' | 'female'>('all');
  const [rightTab, setRightTab] = useState<RightInspectorTab>('settings');
  const [bigPreview, setBigPreview] = useState(false);

  const [pipelineProjectId, setPipelineProjectId] = useState<string>(
    () => initialDraft?.pipelineProjectId || `drama-${Date.now().toString(36)}`
  );
  const [pipelineSteps, setPipelineSteps] = useState<PipelineStateMap>(
    initialDraft?.pipelineSteps || createInitialPipelineState()
  );
  const [isPipelinePaused, setIsPipelinePaused] = useState<boolean>(false);
  const [stopAtScriptReview, setStopAtScriptReview] = useState<boolean>(true);
  const [showWorkflowLogs, setShowWorkflowLogs] = useState<boolean>(false);
  const [scriptHistoryPast, setScriptHistoryPast] = useState<DramaRecapSegment[][]>([]);
  const [scriptHistoryFuture, setScriptHistoryFuture] = useState<DramaRecapSegment[][]>([]);
  const pipelinePausedRef = useRef<boolean>(false);
  const pipelineCancelledRef = useRef<boolean>(false);

  const [projectTitle, setProjectTitle] = useState(
    initialDraft?.projectTitle || 'Untitled KhmerDrama Project'
  );
  const [seriesName, setSeriesName] = useState(initialDraft?.seriesName || 'My Drama Series');
  const [narrationStyle, setNarrationStyle] = useState<DramaNarrationStyle>(
    initialDraft?.narrationStyle || 'Auto Detect'
  );
  const [selectedVoice, setSelectedVoice] = useState<string>(
    initialDraft?.selectedVoice || 'auto-gender'
  );
  const resolvedDefaultVoice =
    selectedVoice === 'auto-gender' ? 'km-KH-PisethNeural' : selectedVoice;
  const [targetDurationSec, setTargetDurationSec] = useState<number>(
    initialDraft?.targetDurationSec || 180
  );
  const [aspectRatio, setAspectRatio] = useState<DramaAspectRatio>(
    initialDraft?.aspectRatio || '16:9'
  );
  const [bgmDuckPercent, setBgmDuckPercent] = useState<number>(60);
  const [sourceAudioMode, setSourceAudioMode] = useState<'sfx_vocal_cut' | 'soft_bgm' | 'muted'>('sfx_vocal_cut');
  const [backingAudioUrl, setBackingAudioUrl] = useState<string | null>(null);
  const [segmentAudioMap, setSegmentAudioMap] = useState<Record<number, string>>({});
  const [isAutoDubRunning, setIsAutoDubRunning] = useState<boolean>(false);
  const [autoDubStatusText, setAutoDubStatusText] = useState<string>('');
  const [isExtractingBacking, setIsExtractingBacking] = useState<boolean>(false);
  const [isSynthesizingVoices, setIsSynthesizingVoices] = useState<boolean>(false);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastDubSegIdRef = useRef<number | null>(null);
  const [asrMode, setAsrMode] = useState<'local-first' | 'cloud-groq' | 'local-only'>('local-first');
  const [cloudConsent, setCloudConsent] = useState<boolean>(false);
  const [encoderChoice, setEncoderChoice] = useState<'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264'>('libx264');

  const [videoFileUrl, setVideoFileUrl] = useState<string>(initialDraft?.videoFileUrl || '');
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string>('');
  const [previewModeSource, setPreviewModeSource] = useState<'recap' | 'source' | 'compare'>('source');
  const [detectedContentType, setDetectedContentType] = useState<string>('');
  const [analyzedScenes, setAnalyzedScenes] = useState<AnalyzedSceneCard[]>([]);
  const [globalStorySummary, setGlobalStorySummary] = useState<string>('');
  const [sceneVisualProvider, setSceneVisualProvider] = useState<string>('');
  const [recapDurationMs, setRecapDurationMs] = useState<number>(0);
  const stepEpochRef = useRef<Record<number, number>>({});
  const compareSourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFileName, setVideoFileName] = useState<string>(
    initialDraft?.videoFileName || 'No video imported yet'
  );
  const [mediaProbe, setMediaProbe] = useState<MediaProbeInfo | null>(
    initialDraft?.mediaProbe || null
  );
  const [videoThumbs, setVideoThumbs] = useState<string[]>([]);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [mediaDurationMs, setMediaDurationMs] = useState<number>(
    initialDraft?.mediaDurationMs || 0
  );
  const [waveformPeaks, setWaveformPeaks] = useState<Record<string, number[]>>({});
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgressPct, setExportProgressPct] = useState<number>(0);
  const [exportResolution, setExportResolution] = useState<'720p' | '1080p' | '4k'>('720p');
  const [renderStyle, setRenderStyle] = useState<'clean' | 'cinematic' | 'vivid' | 'warm_drama' | 'cool_noir'>('cinematic');
  const [isRenderingMp4, setIsRenderingMp4] = useState<boolean>(false);
  const [renderStageText, setRenderStageText] = useState<string>('');
  const [renderElapsedSec, setRenderElapsedSec] = useState<number>(0);
  const [lastRenderedMp4, setLastRenderedMp4] = useState<RenderedMp4Info | null>(null);
  const [chineseRemoveMode, setChineseRemoveMode] = useState<'off' | 'blur' | 'delogo' | 'crop' | 'bar'>('off');
  const [chineseRemoveBottomPct, setChineseRemoveBottomPct] = useState<number>(15);
  const [chineseRemoveTopPct, setChineseRemoveTopPct] = useState<number>(0);
  const [isRemovingChineseText, setIsRemovingChineseText] = useState<boolean>(false);

  const [segments, setSegments] = useState<DramaSubtitleSegment[]>(
    Array.isArray(initialDraft?.segments) ? initialDraft.segments : []
  );
  const [recapSegments, setRecapSegments] = useState<DramaRecapSegment[]>(
    Array.isArray(initialDraft?.recapSegments) ? initialDraft.recapSegments : []
  );
  const [glossary, setGlossary] = useState<DramaGlossaryEntry[]>([]);
  const [capabilities, setCapabilities] = useState<DramaCapabilities | null>(null);
  const [cacheStats, setCacheStats] = useState<{ fileCount: number; totalMb: number } | null>(null);

  const [playheadMs, setPlayheadMs] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [stageZoom, setStageZoom] = useState<number>(1);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const [followPlayhead, setFollowPlayhead] = useState<boolean>(true);
  const [timelineTool, setTimelineTool] = useState<'select' | 'razor'>('select');
  const [timelineMarkers, setTimelineMarkers] = useState<number[]>([]);
  const [selectedTimelineItem, setSelectedTimelineItem] = useState<{
    kind: 'video' | 'narration' | 'bgm' | 'subtitle';
    id: string | number;
  } | null>(null);
  const [selectedSubIds, setSelectedSubIds] = useState<number[]>([]);
  const [bgmTrackRemoved, setBgmTrackRemoved] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>('');
  const [isSavingGeminiKey, setIsSavingGeminiKey] = useState<boolean>(false);
  const [geminiPingStatus, setGeminiPingStatus] = useState<string>('');
  const [isPingingGemini, setIsPingingGemini] = useState<boolean>(false);
  const [subtitleFontSize, setSubtitleFontSize] = useState<number>(12);
  const [subtitlePos, setSubtitlePos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [mutedTracks, setMutedTracks] = useState<Record<string, boolean>>({});
  const [activePipelineStage, setActivePipelineStage] = useState<number>(-1);
  const [pipelineMessage, setPipelineMessage] = useState<string>('');
  const [isRunningPipeline, setIsRunningPipeline] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([
    '[Studio] KhmerDrama AI Studio V2.0 ready.',
  ]);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showAiSettingsModal, setShowAiSettingsModal] = useState<boolean>(false);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [commandQuery, setCommandQuery] = useState<string>('');
  const [isFixingAllBeats, setIsFixingAllBeats] = useState<boolean>(false);
  const [processingElapsedSec, setProcessingElapsedSec] = useState<number>(0);
  const [customPronunciationRules, setCustomPronunciationRules] = useState<
    Array<{ pattern: string; spoken: string }>
  >(() => {
    try {
      const raw = localStorage.getItem('cuttool.drama.pronunciation.v1');
      const parsed = raw ? (JSON.parse(raw) as Array<{ pattern: string; spoken: string }>) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const allPronunciationRules = useMemo(
    () => [
      ...customPronunciationRules.map((r, i) => ({
        id: `custom-${i}-${r.pattern}`,
        source: r.pattern,
        spokenKhmer: r.spoken,
      })),
      ...DEFAULT_PRONUNCIATION_RULES,
    ],
    [customPronunciationRules]
  );
  const [newPronPattern, setNewPronPattern] = useState<string>('');
  const [newPronSpoken, setNewPronSpoken] = useState<string>('');
  const [isCheckingWords, setIsCheckingWords] = useState<boolean>(false);
  const [sayingWord, setSayingWord] = useState<string | null>(null);
  const [wordCheckResult, setWordCheckResult] = useState<{
    originalText: string;
    correctedText: string;
    spokenText: string;
    issues: Array<{ word: string; type: string; suggestion: string; reason: string }>;
    estimatedSec: number;
    provider: string;
  } | null>(null);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? shouldUseCompactDrawers(window.innerWidth) : false
  );
  const [mobilePane, setMobilePane] = useState<'preview' | 'left' | 'right' | 'timeline'>('preview');
  const [subSearch, setSubSearch] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Glossary form
  const [newZh, setNewZh] = useState('');
  const [newKm, setNewKm] = useState('');
  const [newRole, setNewRole] = useState('character');
  const [newGender, setNewGender] = useState<'male' | 'female' | 'neutral'>('male');
  const [newVoice, setNewVoice] = useState('km-KH-PisethNeural');

  // Voice test
  const [voiceTestText, setVoiceTestText] = useState(
    'សួស្ដី អ្នកទាំងអស់គ្នា ថ្ងៃនេះយើងនឹងមកទស្សនាសាច់រឿងភាគចិនដ៏ជក់ចិត្តមួយ។'
  );
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);

  // Batch queue
  const [batchJobs, setBatchJobs] = useState<DramaBatchJob[]>([
    {
      id: 'job-ep01',
      title: 'The Hidden Heir · Ep.01',
      seriesName: 'The Hidden Heir',
      mode: 'recap',
      status: 'completed',
      progress: 100,
      stageLabel: 'Export Ready',
      estimatedCostUsd: 0.04,
    },
    {
      id: 'job-ep02',
      title: 'The Hidden Heir · Ep.02',
      seriesName: 'The Hidden Heir',
      mode: 'dubbing',
      status: 'queued',
      progress: 0,
      stageLabel: 'Queued',
      estimatedCostUsd: 0.06,
    },
  ]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stagePreviewRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastPlayedBeatRef = useRef<string | null>(null);

  const hasStaleRequiredSteps = useMemo(
    () =>
      [2, 3, 4, 5, 6, 7, 8].some(
        (s) => normalizeLegacyStatus(pipelineSteps[s]?.status) === 'STALE'
      ),
    [pipelineSteps]
  );

  const isRecapStaleOrRunning = useMemo(() => {
    const s4 = normalizeLegacyStatus(pipelineSteps[4]?.status);
    const s6 = normalizeLegacyStatus(pipelineSteps[6]?.status);
    return s4 === 'STALE' || s4 === 'RUNNING' || s6 === 'STALE' || s6 === 'RUNNING';
  }, [pipelineSteps]);

  const activePreviewDurationMs =
    previewModeSource !== 'source' && recapDurationMs > 0 ? recapDurationMs : mediaDurationMs;

  const seekToMs = (targetMs: number) => {
    const clamped = Math.max(0, Math.min(activePreviewDurationMs, Math.round(targetMs)));
    setPlayheadMs(clamped);
    if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
      videoRef.current.currentTime = Math.min(
        Math.max(0, videoRef.current.duration - 0.05),
        clamped / 1000
      );
    }
    lastPlayedBeatRef.current = null;
  };

  const pipelineProgress = useMemo(
    () => computePipelineProgressPct(pipelineSteps),
    [pipelineSteps]
  );

  const directorPlan = useMemo(() => buildNarrationDirectorPlan(narrationStyle), [narrationStyle]);
  const qaReport = useMemo(
    () =>
      runDramaQaGate({
        subtitles: segments,
        recapBeats: recapSegments,
        mediaDurationMs,
      }),
    [segments, recapSegments, mediaDurationMs]
  );

  const appendLog = (line: string) => {
    const ts = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${ts}] ${line}`, ...prev.slice(0, 59)]);
  };

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  // Non-passive native wheel listeners so Ctrl+Wheel zooms ONLY video/timeline (never Chrome whole-page zoom!)
  useEffect(() => {
    const stageEl = stagePreviewRef.current;
    if (!stageEl) return;
    const onStageWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setStageZoom((z) => Math.max(0.5, Math.min(3, Number((z + delta).toFixed(2)))));
    };
    stageEl.addEventListener('wheel', onStageWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', onStageWheel);
  }, []);

  useEffect(() => {
    const tlEl = timelineScrollRef.current;
    if (!tlEl) return;
    const onTimelineWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        setTimelineZoom((z) => Math.max(0.5, Math.min(3, Number((z + delta).toFixed(2)))));
        return;
      }
      // Smooth instant horizontal timeline scrolling with normal vertical mouse wheel
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && tlEl.scrollWidth > tlEl.clientWidth) {
        e.preventDefault();
        tlEl.scrollLeft += e.deltaY * 1.65;
      }
    };
    tlEl.addEventListener('wheel', onTimelineWheel, { passive: false });
    return () => tlEl.removeEventListener('wheel', onTimelineWheel);
  }, []);

  // Pause media cleanly on unmount so narration never leaks when navigating away
  useEffect(() => {
    const audioEl = audioRef.current;
    const videoEl = videoRef.current;
    return () => {
      if (audioEl) audioEl.pause();
      if (videoEl) videoEl.pause();
    };
  }, []);

  // Auto-save draft for seamless resume
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          DRAMA_DRAFT_KEY,
          JSON.stringify({
            pipelineProjectId,
            pipelineSteps,
            projectTitle,
            seriesName,
            narrationStyle,
            selectedVoice,
            targetDurationSec,
            aspectRatio,
            segments,
            recapSegments,
            mediaDurationMs,
            videoFileUrl: videoFileUrl.startsWith('blob:') ? '' : videoFileUrl,
            videoFileName,
            mediaProbe,
          })
        );
      } catch {
        // ignore quota
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    pipelineProjectId,
    pipelineSteps,
    projectTitle,
    seriesName,
    narrationStyle,
    selectedVoice,
    targetDurationSec,
    aspectRatio,
    segments,
    recapSegments,
    mediaDurationMs,
    videoFileUrl,
    videoFileName,
    mediaProbe,
  ]);

  // Extract real video frame thumbnails whenever a real video is loaded
  useEffect(() => {
    if (!videoFileUrl) return;
    let cancelled = false;
    void extractVideoThumbnails(videoFileUrl, 4).then((thumbs) => {
      if (!cancelled) setVideoThumbs(thumbs);
    });
    return () => {
      cancelled = true;
    };
  }, [videoFileUrl]);

  // Initial backend probes
  useEffect(() => {
    void fetch(`${API_BASE_URL}/api/drama/capabilities`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: DramaCapabilities }) => {
        if (res.data) {
          setCapabilities(res.data);
          if (res.data.hardwareEncoders.includes('h264_nvenc')) setEncoderChoice('h264_nvenc');
        }
      })
      .catch(() => {});

    void fetch(`${API_BASE_URL}/api/drama/glossary`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: { entries: DramaGlossaryEntry[] } }) => {
        if (res.data?.entries) setGlossary(res.data.entries);
      })
      .catch(() => {});

    void fetch(`${API_BASE_URL}/api/drama/cache-stats`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: { fileCount: number; totalMb: number } }) => {
        if (res.data) setCacheStats(res.data);
      })
      .catch(() => {});

    // Resume project pipeline manifest from disk if present (including preview.mp4, scenes, and content type!)
    void fetch(`${API_BASE_URL}/api/drama/pipeline/status/${encodeURIComponent(pipelineProjectId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: {
        data?: {
          manifest?: Record<
            string,
            {
              step: number;
              status: 'completed' | 'failed';
              artifactVersionId?: string;
              provider?: string;
              model?: string;
              outputFiles: string[];
              outputUrls: string[];
              summary: string;
              durationMs?: number;
              updatedAt: string;
              data?: Record<string, unknown>;
            }
          >;
        };
      }) => {
        const manifest = res.data?.manifest;
        if (manifest && Object.keys(manifest).length > 0) {
          setPipelineSteps((prev) => {
            const next: PipelineStateMap = { ...prev };
            Object.values(manifest).forEach((art) => {
              next[art.step] = {
                status: normalizeLegacyStatus(art.status),
                artifactVersionId: art.artifactVersionId,
                provider: art.provider,
                model: art.model,
                outputFiles: art.outputFiles || [],
                outputUrls: art.outputUrls || [],
                summary: art.summary || '',
                durationMs: art.durationMs,
                updatedAt: art.updatedAt,
              };
            });
            return next;
          });

          // Restore real analyzed scenes & content type from Step 03
          const step3 = manifest['3']?.data;
          if (step3 && Array.isArray(step3.scenes)) {
            const scList = step3.scenes as AnalyzedSceneCard[];
            setAnalyzedScenes(
              scList.map((s) => ({
                ...s,
                keyframeUrl: s.keyframeUrl.startsWith('http')
                  ? s.keyframeUrl
                  : `${API_BASE_URL}${s.keyframeUrl}`,
              }))
            );
            setVideoThumbs(
              scList.map((s) =>
                s.keyframeUrl.startsWith('http') ? s.keyframeUrl : `${API_BASE_URL}${s.keyframeUrl}`
              )
            );
            if (typeof step3.contentType === 'string') setDetectedContentType(step3.contentType);
            if (typeof step3.visualProvider === 'string') setSceneVisualProvider(step3.visualProvider);
            if (typeof step3.globalStorySummary === 'string') setGlobalStorySummary(step3.globalStorySummary);
          }

          // Restore Step 02 transcribed/translated subtitles if current state is empty
          const step2 = manifest['2']?.data as
            | {
                asr?: {
                  segments?: Array<{
                    id: number;
                    start_ms: number;
                    end_ms: number;
                    source_text: string;
                    translated_text?: string;
                    speaker?: string;
                    voice?: string;
                  }>;
                };
              }
            | undefined;
          if (step2?.asr && Array.isArray(step2.asr.segments) && step2.asr.segments.length > 0) {
            const restoredSubs: DramaSubtitleSegment[] = step2.asr.segments.map((s) => ({
              id: s.id,
              start_ms: s.start_ms,
              end_ms: s.end_ms,
              source_text: s.source_text,
              translated_text: s.translated_text || '',
              speaker: s.speaker || 'Speaker 1',
              voice: s.voice || 'km-KH-PisethNeural',
              status: s.translated_text ? 'valid' : 'needs_review',
              warnings: [],
            }));
            setSegments((prev) => (prev.length === 0 ? restoredSubs : prev));
          }

          // Restore Step 04/05 Khmer Recap beats + Step 06 Edge-TTS audio URLs so Pre-Export QA passes after F5!
          const step5Beats = (manifest['5']?.data as { recapSegments?: DramaRecapSegment[] } | undefined)?.recapSegments;
          const step4Beats = (manifest['4']?.data as { recapSegments?: DramaRecapSegment[] } | undefined)?.recapSegments;
          const rawRestoredBeats =
            Array.isArray(step5Beats) && step5Beats.length > 0
              ? step5Beats
              : Array.isArray(step4Beats) && step4Beats.length > 0
                ? step4Beats
                : [];
          if (rawRestoredBeats.length > 0) {
            const step6Audios =
              (
                manifest['6']?.data as
                  | {
                      beatAudioUrls?: Array<{
                        segment_id: string;
                        audioUrl: string;
                        durationSec?: number;
                      }>;
                    }
                  | undefined
              )?.beatAudioUrls || [];
            const audioById = new Map(step6Audios.map((a) => [a.segment_id, a]));
            const hydratedBeats: DramaRecapSegment[] = rawRestoredBeats.map((b) => {
              const hit = audioById.get(b.segment_id);
              const fullAudio = hit?.audioUrl
                ? hit.audioUrl.startsWith('http')
                  ? hit.audioUrl
                  : `${API_BASE_URL}${hit.audioUrl}`
                : b.audioUrl;
              return {
                ...b,
                ...(fullAudio ? { audioUrl: fullAudio } : {}),
                estimated_duration_ms:
                  hit?.durationSec && hit.durationSec > 0.3
                    ? Math.round(hit.durationSec * 1000)
                    : b.estimated_duration_ms,
              };
            });
            setRecapSegments((prev) => (prev.length === 0 ? hydratedBeats : prev));
          }

          // Restore rendered Cut Recap preview.mp4 from Step 09 and switch monitor to Recap mode!
          const step9 = manifest['9']?.data;
          if (step9 && typeof step9.previewUrl === 'string') {
            setPreviewVideoUrl(`${API_BASE_URL}${step9.previewUrl}?t=${Date.now()}`);
            setPreviewModeSource('recap');
            const pr = step9.probe as MediaProbeInfo | undefined;
            if (pr?.durationSec) setRecapDurationMs(Math.round(pr.durationSec * 1000));
          }
        }
      })
      .catch(() => {});
  }, [pipelineProjectId]);

  // Decode real PCM audio peaks for short/medium recaps (<= 24 beats) in small batches
  // so 120-beat long-form recaps never choke the main thread or spawn 2,880 DOM bars!
  useEffect(() => {
    if (recapSegments.length > 24) return;
    const missing = recapSegments.filter((r) => r.audioUrl && !waveformPeaks[r.segment_id]).slice(0, 12);
    if (missing.length === 0 || typeof AudioContext === 'undefined') return;
    let cancelled = false;
    const ctx = new AudioContext();
    void Promise.all(
      missing.map(async (beat) => {
        try {
          const resp = await fetch(beat.audioUrl!);
          if (!resp.ok) return null;
          const buf = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf);
          const ch = decoded.getChannelData(0);
          const barCount = 24;
          const step = Math.max(1, Math.floor(ch.length / barCount));
          const bars: number[] = [];
          for (let i = 0; i < barCount; i++) {
            let maxAmp = 0;
            const start = i * step;
            const end = Math.min(ch.length, start + step);
            for (let j = start; j < end; j += 16) {
              const v = Math.abs(ch[j] || 0);
              if (v > maxAmp) maxAmp = v;
            }
            bars.push(Math.max(14, Math.min(96, Math.round(maxAmp * 115))));
          }
          return [beat.segment_id, bars] as const;
        } catch {
          return null;
        }
      })
    ).then((pairs) => {
      void ctx.close().catch(() => {});
      if (cancelled) return;
      const patch: Record<string, number[]> = {};
      pairs.forEach((p) => {
        if (p) patch[p[0]] = p[1];
      });
      if (Object.keys(patch).length > 0) {
        setWaveformPeaks((prev) => ({ ...prev, ...patch }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [recapSegments, waveformPeaks]);

  // Playback ticker:
  // - In rendered Recap Preview (preview.mp4) or Dubbing mode: frame-locked to <video> currentTime
  // - In live Recap mode on raw Source video: drives the recap timeline clock so each beat jumps <video> to its real source scene!
  const totalRecapTimelineMs = useMemo(
    () => recapSegments.reduce((sum, r) => sum + Math.max(1500, r.estimated_duration_ms || 4500), 0),
    [recapSegments]
  );

  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let rafId = 0;
    const isPlayingRenderedRecap = previewModeSource !== 'source' && Boolean(previewVideoUrl);
    const isLiveRecapJumpMode =
      workMode === 'recap' && !isPlayingRenderedRecap && recapSegments.length > 0;
    const endMs = isPlayingRenderedRecap
      ? Math.max(1000, recapDurationMs || totalRecapTimelineMs)
      : isLiveRecapJumpMode
        ? Math.max(1000, totalRecapTimelineMs)
        : Math.max(1000, mediaDurationMs);

    let lastCommitTs = 0;
    const tick = (now: number) => {
      const v = videoRef.current;
      if (!isLiveRecapJumpMode && v && (videoFileUrl || previewVideoUrl) && Number.isFinite(v.duration) && v.duration > 0) {
        const ms = Math.round(v.currentTime * 1000);
        if (v.ended || ms >= endMs) {
          setIsPlaying(false);
          setPlayheadMs(0);
          v.currentTime = 0;
          return;
        }
        // Throttle React playhead state updates to ~16 Hz (every 60ms) to cut playback CPU by ~75%
        if (now - lastCommitTs >= 60) {
          lastCommitTs = now;
          setPlayheadMs(ms);
        }
      } else {
        const dt = (now - last) * playbackRate;
        if (now - lastCommitTs >= 60) {
          last = now;
          lastCommitTs = now;
          setPlayheadMs((prev) => {
            const next = prev + dt;
            if (next >= endMs) {
              setIsPlaying(false);
              return 0;
            }
            return next;
          });
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    mediaDurationMs,
    recapDurationMs,
    totalRecapTimelineMs,
    playbackRate,
    videoFileUrl,
    previewVideoUrl,
    previewModeSource,
    workMode,
    recapSegments.length,
  ]);

  useEffect(() => {
    const v = videoRef.current;
    const cmp = compareSourceVideoRef.current;
    if (v && (videoFileUrl || previewVideoUrl)) {
      v.playbackRate = playbackRate;
      if (isPlaying && v.paused) void v.play().catch(() => {});
      else if (!isPlaying && !v.paused) v.pause();
    }
    if (cmp && previewModeSource === 'compare' && videoFileUrl) {
      cmp.playbackRate = playbackRate;
      if (isPlaying && cmp.paused) void cmp.play().catch(() => {});
      else if (!isPlaying && !cmp.paused) cmp.pause();
    }
  }, [isPlaying, videoFileUrl, previewVideoUrl, previewModeSource, playbackRate]);

  const activeSubtitle = useMemo(
    () => segments.find((s) => playheadMs >= s.start_ms && playheadMs <= s.end_ms) || null,
    [segments, playheadMs]
  );

  const activeRecapBeat = useMemo(() => {
    let cursor = 0;
    for (const r of recapSegments) {
      if (playheadMs >= cursor && playheadMs <= cursor + r.estimated_duration_ms) {
        return r;
      }
      cursor += r.estimated_duration_ms;
    }
    return recapSegments[0] || null;
  }, [recapSegments, playheadMs]);

  useEffect(() => {
    // When playing rendered Cut Recap preview.mp4, audio is ALREADY mixed inside the MP4 — never double-play <audio>!
    if (!isPlaying || mutedTracks.narration || (previewModeSource !== 'source' && Boolean(previewVideoUrl))) {
      lastPlayedBeatRef.current = null;
      if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
      if (videoRef.current && previewModeSource !== 'source' && Boolean(previewVideoUrl)) {
        videoRef.current.muted = false;
        videoRef.current.volume = 1;
      }
      return;
    }
    if (videoRef.current) {
      // Never leak raw original people's speech when AI SFX Vocal-Cut or Muted is active!
      const useRawVideoAudio = !mutedTracks.bgm && sourceAudioMode === 'soft_bgm';
      videoRef.current.muted = !useRawVideoAudio;
      videoRef.current.volume = useRawVideoAudio
        ? Math.max(0, Math.min(1, bgmDuckPercent / 100))
        : 0;
    }
    if (workMode === 'recap' && activeRecapBeat && lastPlayedBeatRef.current !== activeRecapBeat.segment_id) {
      lastPlayedBeatRef.current = activeRecapBeat.segment_id;

      // Immediately seek the raw source <video> (and AI vocal-removed SFX track) to this beat's real scene timestamp!
      if (videoRef.current && videoFileUrl && previewModeSource === 'source') {
        const targetSceneSec = Math.max(0, (activeRecapBeat.source_clips[0]?.start_ms ?? 0) / 1000);
        if (Number.isFinite(videoRef.current.duration) && targetSceneSec < videoRef.current.duration) {
          videoRef.current.currentTime = targetSceneSec;
          if (backingAudioRef.current && backingAudioUrl) {
            backingAudioRef.current.currentTime = targetSceneSec;
          }
        }
      }

      const hasRealMp3 = Boolean(activeRecapBeat.audioUrl && activeRecapBeat.audioUrl.endsWith('.mp3'));
      if (hasRealMp3 && activeRecapBeat.audioUrl && audioRef.current) {
        audioRef.current.volume = 1;
        audioRef.current.src = activeRecapBeat.audioUrl;
        void audioRef.current.play().catch(() => {});
      } else {
        // Synthesize fresh real Khmer Neural MP3 voice on-the-fly
        const beatId = activeRecapBeat.segment_id;
        const spoken = buildTriTextRepresentation(
          activeRecapBeat.narration_km,
          allPronunciationRules
        ).ttsPronunciationText;
        void apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
          text: spoken,
          voice:
            activeRecapBeat.voice ||
            (selectedVoice === 'auto-gender' ? 'km-KH-PisethNeural' : selectedVoice),
          rate: directorPlan.ratePercent,
        })
          .then((res) => {
            if (!res.data?.audioUrl) return;
            const fullUrl = `${API_BASE_URL}${res.data.audioUrl}`;
            setRecapSegments((prev) =>
              prev.map((r) => (r.segment_id === beatId ? { ...r, audioUrl: fullUrl } : r))
            );
            if (audioRef.current && lastPlayedBeatRef.current === beatId) {
              audioRef.current.volume = 1;
              audioRef.current.src = fullUrl;
              void audioRef.current.play().catch(() => {});
            }
          })
          .catch(() => {});
      }
    }
  }, [
    isPlaying,
    workMode,
    activeRecapBeat,
    bgmDuckPercent,
    sourceAudioMode,
    mutedTracks,
    selectedVoice,
    directorPlan.ratePercent,
    previewModeSource,
    previewVideoUrl,
    videoFileUrl,
    backingAudioUrl,
    allPronunciationRules,
  ]);

  const handleImportMediaFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.srt') || lower.endsWith('.vtt') || lower.endsWith('.ass')) {
        const text = await file.text();
        const parsed = parseDramaSubtitleFile(text);
        if (parsed.length > 0) {
          setSegments(parsed);
          const maxEnd = parsed.reduce((m, s) => Math.max(m, s.end_ms), 15000);
          setMediaDurationMs((prev) => Math.max(prev, maxEnd + 1000));
          appendLog(`Imported ${parsed.length} zero-drift subtitles from "${file.name}".`);
          flashToast(`Imported ${parsed.length} subtitles`);
          setLeftTab('subtitles');
        }
      } else if (
        lower.endsWith('.mp4') ||
        lower.endsWith('.webm') ||
        lower.endsWith('.mov') ||
        lower.endsWith('.mkv') ||
        lower.endsWith('.avi')
      ) {
        const blobUrl = URL.createObjectURL(file);
        // Immediately invalidate stale subtitles, narration audio, scenes, and preview from any previous video!
        setIsPlaying(false);
        setVideoFileUrl(blobUrl);
        setVideoFileName(file.name);
        setProjectTitle(file.name.replace(/\.[^/.]+$/, ''));
        setSegments([]);
        setRecapSegments([]);
        setWaveformPeaks({});
        setVideoThumbs([]);
        setPreviewVideoUrl('');
        setPreviewModeSource('source');
        setRecapDurationMs(0);
        setDetectedContentType('');
        setLastRenderedMp4(null);
        setBgmTrackRemoved(false);
        setSelectedTimelineItem(null);
        setSelectedSubIds([]);
        setPlayheadMs(0);
        setPipelineSteps(createInitialPipelineState());
        setPipelineProjectId(`drama-${Date.now().toString(36)}`);
        setIsUploadingMedia(true);
        appendLog(`Uploading "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB) to local FFmpeg server…`);
        try {
          const persisted = await persistMediaFile(file);
          if (persisted.storedIn === 'server' && persisted.playbackUrl) {
            URL.revokeObjectURL(blobUrl);
            setVideoFileUrl(persisted.playbackUrl);
            try {
              const probeRes = await apiPost<{ data: MediaProbeInfo }>('/api/drama/probe-media', {
                mediaUrl: persisted.playbackUrl,
              });
              if (probeRes.data) {
                setMediaProbe(probeRes.data);
                // Smart Auto-Setup: automatically match aspect ratio & optimal recap length to imported video
                let smartAspect: DramaAspectRatio = aspectRatio;
                if (probeRes.data.width > 0 && probeRes.data.height > 0) {
                  if (probeRes.data.height > probeRes.data.width * 1.15) {
                    smartAspect = '9:16';
                  } else if (Math.abs(probeRes.data.width - probeRes.data.height) < 80) {
                    smartAspect = '1:1';
                  } else {
                    smartAspect = '16:9';
                  }
                  setAspectRatio(smartAspect);
                }
                let smartTargetMin = Math.max(1, Math.round(targetDurationSec / 60));
                if (probeRes.data.durationSec > 0) {
                  const probedMs = Math.round(probeRes.data.durationSec * 1000);
                  setMediaDurationMs(probedMs);
                  const durMin = probeRes.data.durationSec / 60;
                  smartTargetMin = durMin <= 3 ? 1 : durMin <= 12 ? 3 : durMin <= 30 ? 5 : 10;
                  setTargetDurationSec(smartTargetMin * 60);
                }
                appendLog(
                  `Smart Setup (${file.name}): ${probeRes.data.width}x${probeRes.data.height} (${smartAspect}) · ${probeRes.data.fps}fps · ${probeRes.data.durationSec}s → recommended ${smartTargetMin}m recap + AI SFX Only.`
                );
              }
            } catch {
              appendLog(`Uploaded "${file.name}" (FFmpeg probe unavailable).`);
            }
            // Automatically extract real PCM waveform peaks + AI UVR vocal-cut SFX/BGM backing track
            void handleExtractBackingTrack(persisted.playbackUrl, true);
            flashToast(`Smart Import ready: "${file.name}" · AI SFX extracting in background`);
          } else {
            appendLog(`Loaded "${file.name}" in browser memory (backend upload unavailable).`);
            flashToast(`Loaded "${file.name}" locally`);
          }
        } finally {
          setIsUploadingMedia(false);
        }
      }
    }
  };

  const handleTranscribeVideoChinese = async () => {
    if (!videoFileUrl || !videoFileUrl.includes('/uploads/media/')) {
      flashToast('Import a local video first so FFmpeg + Whisper can transcribe its Chinese audio.');
      return;
    }
    setIsRunningPipeline(true);
    setActivePipelineStage(1);
    setPipelineMessage('Extracting 16 kHz WAV & running local Faster-Whisper Chinese ASR…');
    appendLog(`Starting Faster-Whisper Chinese ASR on "${videoFileName}"…`);
    try {
      const res = await apiPost<{
        data: {
          provider: string;
          language: string;
          languageProbability: number;
          segments: Array<{ id: number; start_ms: number; end_ms: number; source_text: string }>;
        };
      }>('/api/drama/transcribe', {
        mediaUrl: videoFileUrl,
        language: 'zh',
        model: 'base',
      });
      if (res.data?.segments && res.data.segments.length > 0) {
        const mapped: DramaSubtitleSegment[] = res.data.segments.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          translated_text: '',
          speaker: 'Speaker 1',
          voice: resolvedDefaultVoice,
          status: 'pending',
          warnings: [],
        }));
        setSegments(mapped);
        appendLog(
          `Faster-Whisper transcribed ${mapped.length} Chinese dialogue segments (${res.data.language}, conf ${(res.data.languageProbability * 100).toFixed(0)}%).`
        );
        flashToast(`Transcribed ${mapped.length} Chinese segments with Faster-Whisper!`);
        setLeftTab('subtitles');
      } else {
        appendLog('Faster-Whisper completed but detected no spoken Chinese dialogue in audio.');
        flashToast('No spoken Chinese dialogue detected in this video audio.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chinese ASR failed.';
      appendLog(`ASR error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleAnalyzeVideoScenes = async () => {
    if (!videoFileUrl || !videoFileUrl.includes('/uploads/media/')) {
      flashToast('Import a local video first to detect real scene cuts & keyframes.');
      return;
    }
    setIsRunningPipeline(true);
    setActivePipelineStage(0);
    setPipelineMessage('Detecting real shot cuts & extracting keyframes with FFmpeg…');
    appendLog(`Running FFmpeg scene detection on "${videoFileName}"…`);
    try {
      const res = await apiPost<{
        data: {
          scenes: Array<{
            sceneIndex: number;
            start_ms: number;
            end_ms: number;
            keyframeUrl: string;
            detectionMethod: string;
          }>;
          method: string;
        };
      }>('/api/drama/analyze-scenes', {
        mediaUrl: videoFileUrl,
        maxScenes: 6,
      });
      if (res.data?.scenes && res.data.scenes.length > 0) {
        const urls = res.data.scenes.map((sc) => `${API_BASE_URL}${sc.keyframeUrl}`);
        setVideoThumbs(urls);
        if (recapSegments.length === 0) {
          setRecapSegments(
            res.data.scenes.map((sc) => ({
              segment_id: `recap_${String(sc.sceneIndex).padStart(3, '0')}`,
              narration_km: `ឈុតឆាកទី ${sc.sceneIndex} (${formatClockShort(sc.start_ms)} – ${formatClockShort(sc.end_ms)})`,
              source_clips: [{ start_ms: sc.start_ms, end_ms: sc.end_ms }],
              emotion: narrationStyle.toLowerCase(),
              estimated_duration_ms: Math.max(2500, sc.end_ms - sc.start_ms),
              evidence_ids: [],
            }))
          );
        }
        appendLog(
          `FFmpeg detected ${res.data.scenes.length} scenes & extracted ${urls.length} real keyframes (${res.data.method}).`
        );
        flashToast(`Detected ${res.data.scenes.length} real scenes with FFmpeg keyframes!`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FFmpeg scene detection failed.';
      appendLog(`Scene analysis error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleTranslateAllSubtitles = async (nested = false) => {
    if (!nested) {
      setIsRunningPipeline(true);
      setPipelineMessage('Translating Chinese subtitles -> Khmer (Zero-Drift + Glossary)…');
    }
    setActivePipelineStage(2);
    try {
      const res = await apiPost<{
        data: { translations: DramaSubtitleSegment[]; provider: string; repairedCount: number };
      }>('/api/drama/translate-subtitles', {
        segments: segments.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          speaker: s.speaker,
        })),
        glossary,
        style: narrationStyle,
      });
      if (res.data?.translations) {
        setSegments((prev) =>
          res.data.translations.map((tr) => {
            const orig = prev.find((p) => p.id === tr.id);
            const matchedGloss = glossary.find((g) => g.zh === tr.speaker);
            return {
              ...tr,
              start_ms: orig ? orig.start_ms : tr.start_ms,
              end_ms: orig ? orig.end_ms : tr.end_ms,
              voice: matchedGloss?.voice || orig?.voice || resolvedDefaultVoice,
            };
          })
        );
        appendLog(`Translated ${res.data.translations.length} lines (${res.data.provider}).`);
        if (!nested) flashToast('Translated all Chinese subtitles to Khmer!');
      }
    } catch {
      if (!nested) flashToast('Translation failed — check backend server.');
    } finally {
      if (!nested) setIsRunningPipeline(false);
    }
  };

  const handleRunFullRecapPipeline = async () => {
    const hasUploadedVideo = Boolean(videoFileUrl && videoFileUrl.includes('/uploads/media/'));
    if (!hasUploadedVideo && segments.length === 0) {
      flashToast('Import a drama video first to generate a real AI Story Recap.');
      return;
    }

    // If a real uploaded video is loaded, delegate directly to the real 10-Step Pipeline
    // (automatically resumes from Step 04 if Steps 01–03 are already COMPLETED so re-generating with a new duration/style is fast!).
    if (hasUploadedVideo) {
      const s1Done = normalizeLegacyStatus(pipelineSteps[1]?.status) === 'COMPLETED';
      const s2Done = normalizeLegacyStatus(pipelineSteps[2]?.status) === 'COMPLETED';
      const s3Done = normalizeLegacyStatus(pipelineSteps[3]?.status) === 'COMPLETED';
      const startStep = s1Done && s2Done && s3Done ? 4 : !s1Done ? 1 : !s2Done ? 2 : 3;
      await handleRunAllPipelineSteps(startStep);
      return;
    }

    // Subtitle-only fallback (when user imported an .SRT without a video)
    setIsRunningPipeline(true);
    try {
      setActivePipelineStage(2);
      setPipelineMessage('Generating Khmer Story Recap from imported subtitles…');
      const hasPendingSubs = segments.some((s) => s.status === 'pending' || !s.translated_text.trim());
      if (hasPendingSubs && segments.length > 0) {
        await handleTranslateAllSubtitles(true);
      }

      const recapRes = await apiPost<{
        data: { recapSegments: DramaRecapSegment[]; provider: string };
      }>('/api/drama/generate-recap', {
        title: projectTitle,
        style: narrationStyle,
        targetDurationSec,
        mediaDurationMs,
        segments: segments.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          speaker: s.speaker,
        })),
        glossary,
      });

      const lockedMap = new Map(
        recapSegments.filter((r) => r.lockedScene).map((r) => [r.segment_id, r])
      );
      const nextRecap = (recapRes.data?.recapSegments || []).map((beat) => {
        const locked = lockedMap.get(beat.segment_id);
        return locked ? { ...beat, source_clips: locked.source_clips, lockedScene: true } : beat;
      });
      if (nextRecap.length === 0) {
        throw new Error('Recap generator returned 0 beats.');
      }

      setActivePipelineStage(3);
      setPipelineMessage(`Synthesizing Khmer voice (${selectedVoice})…`);
      const withAudio: DramaRecapSegment[] = [...nextRecap];
      const CONCURRENCY = 6;
      for (let i = 0; i < nextRecap.length; i += CONCURRENCY) {
        const batch = nextRecap.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          batch.map(async (beat) => {
            const spoken = buildTriTextRepresentation(
              beat.narration_km,
              allPronunciationRules
            ).ttsPronunciationText;
            const tts = await apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
              text: spoken,
              voice: beat.voice || resolvedDefaultVoice,
              rate: directorPlan.ratePercent,
            });
            return {
              ...beat,
              audioUrl: tts.data?.audioUrl ? `${API_BASE_URL}${tts.data.audioUrl}` : undefined,
            };
          })
        );
        results.forEach((b, offset) => {
          withAudio[i + offset] = b;
        });
      }
      setRecapSegments(withAudio);
      setActivePipelineStage(5);
      setPipelineMessage('Khmer Story Recap ready!');
      appendLog(`Generated ${withAudio.length}-beat Khmer Recap from subtitles.`);
      flashToast(`Generated ${withAudio.length}-beat Khmer Story Recap!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Recap pipeline encountered an error.';
      appendLog(`Generate Recap error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleAddRecapBeat = () => {
    const idx = recapSegments.length + 1;
    const startMs = Math.min(Math.max(0, mediaDurationMs - 3000), playheadMs);
    const endMs = Math.min(mediaDurationMs, startMs + 4000);
    const newBeat: DramaRecapSegment = {
      segment_id: `recap_${String(idx).padStart(3, '0')}`,
      narration_km: 'ឈុតឆាកថ្មីនេះបង្ហាញពីការផ្លាស់ប្ដូរដ៏សំខាន់ក្នុងសាច់រឿង។',
      source_clips: [{ start_ms: startMs, end_ms: Math.max(startMs + 1000, endMs) }],
      emotion: narrationStyle.toLowerCase(),
      estimated_duration_ms: 4500,
      evidence_ids: activeSubtitle ? [activeSubtitle.id] : [],
    };
    setRecapSegments((prev) => [...prev, newBeat]);
    setRightTab('script');
    flashToast(`Added Scene ${idx} beat`);
  };

  const handleDeleteSelectedItem = () => {
    if (selectedSubIds.length > 0) {
      const toRemove = new Set(selectedSubIds);
      setSegments((prev) => prev.filter((s) => !toRemove.has(s.id)));
      setSelectedSubIds([]);
      flashToast(`Deleted ${toRemove.size} selected subtitle(s).`);
      return;
    }
    if (selectedTimelineItem) {
      if (selectedTimelineItem.kind === 'video') {
        handleDeleteBeatById(String(selectedTimelineItem.id));
        setSelectedTimelineItem(null);
        return;
      }
      if (selectedTimelineItem.kind === 'narration') {
        const segId = String(selectedTimelineItem.id);
        setRecapSegments((prev) =>
          prev.map((r) => (r.segment_id === segId ? { ...r, audioUrl: undefined } : r))
        );
        setWaveformPeaks((prev) => {
          const next = { ...prev };
          delete next[segId];
          return next;
        });
        setSelectedTimelineItem(null);
        flashToast(`Removed narration audio from ${segId}.`);
        return;
      }
      if (selectedTimelineItem.kind === 'bgm') {
        setBgmTrackRemoved(true);
        setBgmDuckPercent(0);
        setSourceAudioMode('muted');
        setSelectedTimelineItem(null);
        flashToast('Deleted BG Audio / Source Audio container.');
        return;
      }
      if (selectedTimelineItem.kind === 'subtitle') {
        handleDeleteSubtitleById(Number(selectedTimelineItem.id));
        setSelectedTimelineItem(null);
        return;
      }
    }
    handleDeleteActiveBeat();
  };

  const handleRemoveVideoContainer = () => {
    setIsPlaying(false);
    if (videoRef.current) videoRef.current.pause();
    if (compareSourceVideoRef.current) compareSourceVideoRef.current.pause();
    if (videoFileUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(videoFileUrl);
      } catch {
        // ignore
      }
    }
    setVideoFileUrl('');
    setPreviewVideoUrl('');
    setPreviewModeSource('source');
    setVideoFileName('No video imported yet');
    setMediaProbe(null);
    setVideoThumbs([]);
    setRecapDurationMs(0);
    setMediaDurationMs(0);
    setPlayheadMs(0);
    flashToast('Deleted video container from preview.');
  };

  const handleDeleteActiveBeat = () => {
    const target = activeRecapBeat || recapSegments[recapSegments.length - 1];
    if (!target) {
      flashToast('No recap scenes left to delete.');
      return;
    }
    setRecapSegments((prev) => prev.filter((r) => r.segment_id !== target.segment_id));
    flashToast(`Deleted ${target.segment_id}`);
  };

  const handleDeleteBeatById = (segmentId: string) => {
    setRecapSegments((prev) => prev.filter((r) => r.segment_id !== segmentId));
    flashToast(`Deleted ${segmentId}`);
  };

  const handleDeleteSubtitleById = (subId: number) => {
    setSegments((prev) => prev.filter((s) => s.id !== subId));
    flashToast(`Deleted subtitle #${subId}`);
  };

  const handleRunSinglePipelineStep = async (
    stepNum: number,
    overrideState?: PipelineStateMap
  ): Promise<{ ok: boolean; nextState: PipelineStateMap }> => {
    const currentMap = overrideState || pipelineSteps;
    const depCheck = validatePipelineStepDependencies(stepNum, currentMap, {
      hasVideo: Boolean(videoFileUrl && videoFileUrl.includes('/uploads/media/')),
      hasRecapBeats: recapSegments.length > 0,
    });
    if (!depCheck.ok) {
      flashToast(depCheck.reason);
      appendLog(`[Step 0${stepNum}] Blocked: ${depCheck.reason}`);
      return { ok: false, nextState: currentMap };
    }

    const def = TEN_STEP_PIPELINE_DEFS.find((d) => d.step === stepNum);
    const myEpoch = (stepEpochRef.current[stepNum] || 0) + 1;
    stepEpochRef.current[stepNum] = myEpoch;

    setPipelineSteps((prev) => ({
      ...prev,
      [stepNum]: {
        ...(prev[stepNum] || { outputFiles: [], outputUrls: [], summary: '' }),
        status: 'RUNNING',
        error: undefined,
      },
    }));
    setPipelineMessage(`Step ${def?.code || stepNum}/10 · ${def?.title || 'Processing'}…`);
    setActivePipelineStage(Math.min(5, Math.floor(((stepNum - 1) / 10) * 6)));
    appendLog(`[Step ${def?.code || stepNum}] Running ${def?.title}…`);

    try {
      const res = await apiPost<{
        data: {
          step: number;
          status: 'completed' | 'failed';
          artifactVersionId?: string;
          provider?: string;
          model?: string;
          outputFiles: string[];
          outputUrls: string[];
          summary: string;
          durationMs?: number;
          updatedAt: string;
          data?: Record<string, unknown>;
        };
      }>('/api/drama/pipeline/step', {
        projectId: pipelineProjectId,
        step: stepNum,
        title: projectTitle,
        sourceVideoUrl: videoFileUrl.includes('/uploads/media/') ? videoFileUrl : undefined,
        narrationStyle,
        selectedVoice,
        targetDurationSec,
        aspectRatio,
        resolution: exportResolution,
        bgmDuckPercent,
        sourceAudioMode,
        showSubtitles: !mutedTracks.subtitles,
        subtitlePosition: subtitlePos,
        subtitleFontSize,
        chineseTextRemoval: {
          mode: chineseRemoveMode,
          bottomPct: chineseRemoveBottomPct,
          topPct: chineseRemoveTopPct,
        },
        segments: segments.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          speaker: s.speaker,
        })),
        recapSegments,
        glossary,
      });

      // Prevent cancelled or outdated in-flight jobs from overwriting newer results!
      if (stepEpochRef.current[stepNum] !== myEpoch || pipelineCancelledRef.current) {
        appendLog(`[Step ${def?.code || stepNum}] Discarded outdated/cancelled job result.`);
        return { ok: false, nextState: currentMap };
      }

      const art = res.data;
      // Sync live workspace state from real backend outputs
      if (stepNum === 1 && art.data?.probe) {
        const pr = art.data.probe as MediaProbeInfo;
        setMediaProbe(pr);
        if (pr.durationSec > 0) {
          setMediaDurationMs(Math.round(pr.durationSec * 1000));
          const maxSensibleTarget = Math.max(60, Math.round(pr.durationSec * 1.8));
          setTargetDurationSec((prev) =>
            prev > maxSensibleTarget ? Math.max(30, Math.round(pr.durationSec)) : prev
          );
        }
      } else if (stepNum === 2 && art.data?.asr) {
        const asr = art.data.asr as {
          segments?: Array<{
            id: number;
            start_ms: number;
            end_ms: number;
            source_text: string;
            translated_text?: string;
            speaker?: string;
            status?: 'valid' | 'needs_review' | 'pending';
            warnings?: string[];
          }>;
        };
        if (Array.isArray(asr.segments) && asr.segments.length > 0) {
          setSegments(
            asr.segments.map((s) => ({
              id: s.id,
              start_ms: s.start_ms,
              end_ms: s.end_ms,
              source_text: s.source_text,
              translated_text: s.translated_text || '',
              speaker: s.speaker || 'Speaker 1',
              voice: resolvedDefaultVoice,
              status: s.status || (s.translated_text ? 'valid' : 'pending'),
              warnings: Array.isArray(s.warnings) ? s.warnings : [],
            }))
          );
        }
      } else if (stepNum === 3 && Array.isArray(art.data?.scenes)) {
        const scList = art.data.scenes as Array<{
          sceneIndex: number;
          scene_id?: string;
          start_ms: number;
          end_ms: number;
          keyframeUrl: string;
          location?: string;
          on_screen_ocr_text?: string;
          visual_description?: string;
          confidence_score?: number;
          transcript_segment_ids?: number[];
        }>;
        setVideoThumbs(scList.map((s) => `${API_BASE_URL}${s.keyframeUrl}`));
        setAnalyzedScenes(
          scList.map((s) => ({
            sceneIndex: s.sceneIndex,
            scene_id: s.scene_id,
            start_ms: s.start_ms,
            end_ms: s.end_ms,
            keyframeUrl: `${API_BASE_URL}${s.keyframeUrl}`,
            location: s.location,
            on_screen_ocr_text: s.on_screen_ocr_text,
            visual_description: s.visual_description,
            confidence_score: s.confidence_score,
          }))
        );
        if (typeof art.data?.visualProvider === 'string') {
          setSceneVisualProvider(art.data.visualProvider);
        }
        if (typeof art.data?.globalStorySummary === 'string') {
          setGlobalStorySummary(art.data.globalStorySummary);
        }
        if (Array.isArray(art.data?.segmentsWithSpeakers)) {
          const spById = new Map<number, { speaker?: string; voice?: string }>();
          for (const spSeg of art.data.segmentsWithSpeakers as Array<{
            id: number;
            speaker?: string;
            voice?: string;
          }>) {
            spById.set(spSeg.id, { speaker: spSeg.speaker, voice: spSeg.voice });
          }
          setSegments((prev) =>
            prev.map((seg) => {
              const hit = spById.get(seg.id);
              return hit
                ? {
                    ...seg,
                    speaker: hit.speaker || seg.speaker,
                    voice: hit.voice || seg.voice,
                  }
                : seg;
            })
          );
        }
        if (typeof art.data?.contentType === 'string') {
          setDetectedContentType(art.data.contentType);
          if (narrationStyle === 'Auto Detect') {
            setNarrationStyle(mapContentTypeToStyle(art.data.contentType));
          }
        }
        // Rebuild scene slots from real analyzed scenes if Step 04 hasn't generated a newer script
        if (normalizeLegacyStatus(currentMap[4]?.status) !== 'COMPLETED') {
          setWaveformPeaks({});
          setRecapSegments(
            scList.map((sc) => ({
              segment_id: sc.scene_id || `scene_${String(sc.sceneIndex).padStart(3, '0')}`,
              narration_km: sc.visual_description || `ឈុតទី ${sc.sceneIndex}`,
              source_clips: [{ start_ms: sc.start_ms, end_ms: sc.end_ms }],
              emotion: typeof art.data?.contentType === 'string' ? art.data.contentType : 'scene',
              estimated_duration_ms: Math.max(3000, Math.min(15000, sc.end_ms - sc.start_ms)),
              evidence_ids: Array.isArray(sc.transcript_segment_ids) ? sc.transcript_segment_ids : [],
            }))
          );
        }
      } else if (stepNum === 4 && Array.isArray(art.data?.recapSegments)) {
        // Invalidate stale narration audio & waveforms whenever new recap beats are generated
        setWaveformPeaks({});
        setPreviewVideoUrl('');
        setPreviewModeSource('source');
        setRecapSegments(
          (art.data.recapSegments as DramaRecapSegment[]).map((b) => ({
            ...b,
            audioUrl: undefined,
          }))
        );
        if (typeof art.data?.contentType === 'string') {
          setDetectedContentType(art.data.contentType);
        }
      } else if (stepNum === 6 && Array.isArray(art.data?.beatAudioUrls)) {
        const audioMap = new Map(
          (
            art.data.beatAudioUrls as Array<{
              segment_id: string;
              audioUrl: string;
              durationSec?: number;
              voice?: string;
              gender?: 'male' | 'female';
              voiceReason?: string;
            }>
          ).map((a) => [
            a.segment_id,
            {
              url: `${API_BASE_URL}${a.audioUrl}`,
              durMs: a.durationSec ? Math.round(a.durationSec * 1000) : undefined,
              voice: a.voice,
              gender: a.gender,
              voiceReason: a.voiceReason,
            },
          ])
        );
        setRecapSegments((prev) =>
          prev.map((r) => {
            const hit = audioMap.get(r.segment_id);
            return hit
              ? {
                  ...r,
                  audioUrl: hit.url,
                  ...(hit.durMs ? { estimated_duration_ms: hit.durMs } : {}),
                  ...(hit.voice ? { voice: hit.voice } : {}),
                  ...(hit.gender ? { gender: hit.gender } : {}),
                  ...(hit.voiceReason ? { voiceReason: hit.voiceReason } : {}),
                }
              : r;
          })
        );
        if (typeof art.data?.narrationDurationSec === 'number') {
          setRecapDurationMs(Math.round(art.data.narrationDurationSec * 1000));
        }
      } else if (stepNum === 9 && typeof art.data?.previewUrl === 'string') {
        const cacheBust = `${API_BASE_URL}${art.data.previewUrl}?t=${Date.now()}`;
        setPreviewVideoUrl(cacheBust);
        setPreviewModeSource('recap');
        const pr = art.data.probe as MediaProbeInfo | undefined;
        if (pr?.durationSec) setRecapDurationMs(Math.round(pr.durationSec * 1000));
        flashToast('Switched monitor to Cut Recap Preview (preview.mp4)!');
      } else if (stepNum === 10 && typeof art.data?.finalMp4Url === 'string') {
        const pr = art.data.probe as MediaProbeInfo | undefined;
        if (pr) {
          setLastRenderedMp4({
            downloadUrl: art.data.finalMp4Url,
            fileName: 'final.mp4',
            sizeBytes: Number(art.data.sizeBytes) || pr.sizeBytes,
            videoCodecUsed: pr.videoCodec || 'h264',
            narrationClipCount: recapSegments.length,
            probe: pr,
          });
        }
      }

      const updatedStep = {
        status: 'COMPLETED' as const,
        artifactVersionId: art.artifactVersionId,
        provider: art.provider,
        model: art.model,
        outputFiles: art.outputFiles || [],
        outputUrls: art.outputUrls || [],
        summary: art.summary || '',
        durationMs: art.durationMs,
        updatedAt: art.updatedAt,
      };
      const nextState = invalidateDownstreamSteps(stepNum, {
        ...currentMap,
        [stepNum]: updatedStep,
      });
      setPipelineSteps((prev) =>
        invalidateDownstreamSteps(stepNum, { ...prev, [stepNum]: updatedStep })
      );
      appendLog(
        `[Step ${def?.code || stepNum}] ✓ ${art.summary}${art.durationMs ? ` (${(art.durationMs / 1000).toFixed(1)}s)` : ''}`
      );
      return { ok: true, nextState };
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Step ${stepNum} failed.`;
      const failedStep = {
        ...(currentMap[stepNum] || { outputFiles: [], outputUrls: [], summary: '' }),
        status: 'FAILED' as const,
        error: msg,
      };
      const nextState: PipelineStateMap = { ...currentMap, [stepNum]: failedStep };
      setPipelineSteps((prev) => ({ ...prev, [stepNum]: failedStep }));
      appendLog(`[Step ${def?.code || stepNum}] ✗ ${msg}`);
      flashToast(`Step ${def?.code || stepNum} failed: ${msg}`);
      return { ok: false, nextState };
    }
  };

  const handleRunAllPipelineSteps = async (startFromStep = 1) => {
    if (!videoFileUrl || !videoFileUrl.includes('/uploads/media/')) {
      flashToast('Step 01 requires importing a local Chinese drama video first.');
      fileInputRef.current?.click();
      return;
    }
    pipelineCancelledRef.current = false;
    pipelinePausedRef.current = false;
    setIsPipelinePaused(false);
    setIsRunningPipeline(true);
    let stateCursor: PipelineStateMap = { ...pipelineSteps };

    try {
      for (let s = startFromStep; s <= 10; s++) {
        if (pipelineCancelledRef.current) {
          stateCursor = {
            ...stateCursor,
            [s]: {
              ...(stateCursor[s] || { outputFiles: [], outputUrls: [], summary: '' }),
              status: 'CANCELLED',
            },
          };
          setPipelineSteps(stateCursor);
          appendLog('Pipeline cancelled by user.');
          flashToast('Pipeline cancelled.');
          break;
        }
        while (pipelinePausedRef.current && !pipelineCancelledRef.current) {
          await new Promise((r) => setTimeout(r, 250));
        }
        if (pipelineCancelledRef.current) {
          appendLog('Pipeline cancelled by user.');
          flashToast('Pipeline cancelled.');
          break;
        }
        // Smart Resume: reuse already-COMPLETED upstream Import/ASR/Scene Analysis steps (1-3) for 5x faster re-runs!
        if (
          startFromStep === 1 &&
          s <= 3 &&
          normalizeLegacyStatus(stateCursor[s]?.status) === 'COMPLETED'
        ) {
          appendLog(`[Step 0${s}] Reusing verified artifact (already completed).`);
          continue;
        }
        // Stop automatically at Step 05 (Script Review) when manual approval gate is enabled
        if (s === 5 && stopAtScriptReview && normalizeLegacyStatus(stateCursor[5]?.status) !== 'COMPLETED') {
          stateCursor = {
            ...stateCursor,
            5: {
              ...(stateCursor[5] || { outputFiles: [], outputUrls: [], summary: '' }),
              status: 'REVIEW_REQUIRED',
              summary: 'Paused for manual Script Review — edit Khmer beats and click Approve & Continue.',
            },
          };
          setPipelineSteps(stateCursor);
          setRightTab('script');
          appendLog('[Step 05] REVIEW_REQUIRED — paused for manual script approval.');
          flashToast('Paused at Step 05 (Script Review) — edit or approve to continue.');
          break;
        }
        const res = await handleRunSinglePipelineStep(s, stateCursor);
        stateCursor = res.nextState;
        if (!res.ok) {
          appendLog(`Pipeline stopped at Step ${s} due to error. Use Retry to continue.`);
          break;
        }
      }
      if (!pipelineCancelledRef.current && normalizeLegacyStatus(stateCursor[10]?.status) === 'COMPLETED') {
        flashToast('All 10 Pipeline Steps completed! final.mp4 + WAV/SRT/JSON ready.');
      }
    } finally {
      setIsRunningPipeline(false);
      setIsPipelinePaused(false);
      pipelinePausedRef.current = false;
    }
  };

  const updateRecapWithUndo = (updater: (prev: DramaRecapSegment[]) => DramaRecapSegment[]) => {
    setScriptHistoryPast((h) => [...h.slice(-19), recapSegments]);
    setScriptHistoryFuture([]);
    setRecapSegments(updater);
    setPipelineSteps((prev) => invalidateDownstreamSteps(5, prev));
  };

  const handleSplitActiveBeat = (explicitTarget?: DramaRecapSegment) => {
    const target = explicitTarget || activeRecapBeat || recapSegments[0];
    if (!target) {
      flashToast('No scene beat to split — add or generate a scene first.');
      return;
    }
    const halfDur = Math.max(1500, Math.round(target.estimated_duration_ms / 2));
    const clip = target.source_clips[0] || { start_ms: 0, end_ms: 4000 };
    const midSrc = Math.round((clip.start_ms + clip.end_ms) / 2);
    const words = target.narration_km.trim().split(/\s+/);
    const midWord = Math.max(1, Math.floor(words.length / 2));
    const firstText = words.length > 1 ? words.slice(0, midWord).join(' ') : target.narration_km;
    const secondText = words.length > 1 ? words.slice(midWord).join(' ') : target.narration_km;

    const partA: DramaRecapSegment = {
      ...target,
      estimated_duration_ms: halfDur,
      narration_km: firstText,
      source_clips: [{ start_ms: clip.start_ms, end_ms: Math.max(clip.start_ms + 500, midSrc) }],
    };
    const partB: DramaRecapSegment = {
      ...target,
      segment_id: `${target.segment_id}_b_${Date.now().toString(36).slice(-3)}`,
      estimated_duration_ms: halfDur,
      narration_km: secondText,
      source_clips: [{ start_ms: midSrc, end_ms: Math.max(midSrc + 500, clip.end_ms) }],
      audioUrl: undefined,
    };

    updateRecapWithUndo((prev) => {
      const idx = prev.findIndex((r) => r.segment_id === target.segment_id);
      if (idx < 0) return prev;
      return [...prev.slice(0, idx), partA, partB, ...prev.slice(idx + 1)];
    });
    flashToast(`Split ${target.segment_id} into 2 clips (CapCut Ctrl+B)`);
  };

  const handleTrimLeftQ = () => {
    const target = activeRecapBeat || recapSegments[0];
    if (!target) return;
    const clip = target.source_clips[0] || { start_ms: 0, end_ms: 4000 };
    const nextStart = Math.min(clip.end_ms - 800, Math.max(clip.start_ms + 500, playheadMs));
    updateRecapWithUndo((prev) =>
      prev.map((r) =>
        r.segment_id === target.segment_id
          ? {
              ...r,
              source_clips: [{ start_ms: nextStart, end_ms: clip.end_ms }],
              estimated_duration_ms: Math.max(1500, r.estimated_duration_ms - 600),
            }
          : r
      )
    );
    flashToast(`Trim Left (Q) on ${target.segment_id}`);
  };

  const handleTrimRightW = () => {
    const target = activeRecapBeat || recapSegments[0];
    if (!target) return;
    const clip = target.source_clips[0] || { start_ms: 0, end_ms: 4000 };
    const nextEnd = Math.max(clip.start_ms + 800, Math.min(clip.end_ms - 500, playheadMs || clip.end_ms - 500));
    updateRecapWithUndo((prev) =>
      prev.map((r) =>
        r.segment_id === target.segment_id
          ? {
              ...r,
              source_clips: [{ start_ms: clip.start_ms, end_ms: nextEnd }],
              estimated_duration_ms: Math.max(1500, r.estimated_duration_ms - 600),
            }
          : r
      )
    );
    flashToast(`Trim Right (W) on ${target.segment_id}`);
  };

  const handleToggleBeatMarker = () => {
    const snapped = Math.round(playheadMs / 100) * 100;
    const exists = timelineMarkers.some((m) => Math.abs(m - snapped) < 400);
    if (exists) {
      setTimelineMarkers((prev) => prev.filter((m) => Math.abs(m - snapped) >= 400));
      flashToast(`Removed Marker at ${formatClockShort(snapped)} (M)`);
    } else {
      setTimelineMarkers((prev) => [...prev, snapped].sort((a, b) => a - b));
      flashToast(`Added Marker at ${formatClockShort(snapped)} (M)`);
    }
  };

  // Global CapCut / Premiere Pro Keyboard Shortcuts (Matches Video Editor 1:1!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (e.code === 'Space' || (!mod && !e.shiftKey && key === 'k')) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (!mod && key === 'v') {
        e.preventDefault();
        setTimelineTool('select');
        flashToast('Select Tool (V)');
      } else if (!mod && key === 'b') {
        e.preventDefault();
        setTimelineTool((t) => {
          const next = t === 'razor' ? 'select' : 'razor';
          flashToast(next === 'razor' ? 'Razor Cut Blade Active (B) — click any clip to split' : 'Select Tool (V)');
          return next;
        });
      } else if ((mod && key === 'b') || (!mod && key === 's')) {
        e.preventDefault();
        handleSplitActiveBeat();
      } else if (!mod && (key === 'q' || e.key === '[')) {
        e.preventDefault();
        handleTrimLeftQ();
      } else if (!mod && (key === 'w' || e.key === ']')) {
        e.preventDefault();
        handleTrimRightW();
      } else if (!mod && !e.shiftKey && key === 'm') {
        e.preventDefault();
        handleToggleBeatMarker();
      } else if (!mod && e.shiftKey && key === 'm') {
        e.preventDefault();
        setMutedTracks((prev) => ({ ...prev, narration: !prev.narration }));
        flashToast('Toggled Narration Mute (Shift+M)');
      } else if (!mod && key === 'c') {
        e.preventDefault();
        setMutedTracks((prev) => ({ ...prev, subtitles: !prev.subtitles }));
        flashToast('Toggled Khmer Captions (C)');
      } else if (!mod && key === 'j') {
        e.preventDefault();
        seekToMs(playheadMs - 1000);
      } else if (!mod && key === 'l') {
        e.preventDefault();
        seekToMs(playheadMs + 1000);
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? 0.1 : -0.1;
        setStageZoom((z) => {
          const next = Number(Math.max(0.5, Math.min(3, z + delta)).toFixed(2));
          flashToast(`Video Zoom ${Math.round(next * 100)}% (Alt+↑/↓)`);
          return next;
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekToMs(playheadMs - (e.shiftKey ? 1000 : 100));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekToMs(playheadMs + (e.shiftKey ? 1000 : 100));
      } else if (e.key === 'Home') {
        e.preventDefault();
        seekToMs(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        seekToMs(mediaDurationMs);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelectedItem();
      } else if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        const prevSnap = scriptHistoryPast[scriptHistoryPast.length - 1];
        if (prevSnap) {
          setScriptHistoryPast((h) => h.slice(0, -1));
          setScriptHistoryFuture((f) => [recapSegments, ...f.slice(0, 19)]);
          setRecapSegments(prevSnap);
          flashToast('Undo (Ctrl+Z)');
        }
      } else if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        const nextSnap = scriptHistoryFuture[0];
        if (nextSnap) {
          setScriptHistoryFuture((f) => f.slice(1));
          setScriptHistoryPast((h) => [...h.slice(-19), recapSegments]);
          setRecapSegments(nextSnap);
          flashToast('Redo (Ctrl+Y)');
        }
      } else if (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd') {
        e.preventDefault();
        setTimelineZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))));
      } else if (e.key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        setTimelineZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))));
      } else if (mod && e.key === '0') {
        e.preventDefault();
        setTimelineZoom(1);
        setStageZoom(1);
        flashToast('Reset Zoom 100% (Ctrl+0)');
      } else if (!mod && e.shiftKey && key === 'z') {
        e.preventDefault();
        setTimelineZoom(1);
        setStageZoom(1);
        flashToast('Fit Zoom 100% (Shift+Z)');
      } else if (!mod && key === 'f') {
        e.preventDefault();
        setBigPreview((v) => !v);
      } else if (mod && key === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        setCommandQuery('');
      } else if (mod && key === 'e') {
        e.preventDefault();
        setShowExportModal(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.key === 'Escape') {
        setShowShortcutsModal(false);
        setShowExportModal(false);
        setShowCommandPalette(false);
        setTimelineTool('select');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleClearEverything = () => {
    setIsPlaying(false);
    if (audioRef.current) audioRef.current.pause();
    if (videoRef.current) videoRef.current.pause();
    if (videoFileUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(videoFileUrl);
      } catch {
        // ignore
      }
    }
    setVideoFileUrl('');
    setVideoFileName('No video imported yet');
    setMediaProbe(null);
    setVideoThumbs([]);
    setLastRenderedMp4(null);
    setSegments([]);
    setRecapSegments([]);
    setSelectedTimelineItem(null);
    setSelectedSubIds([]);
    setBgmTrackRemoved(false);
    setPreviewVideoUrl('');
    setPreviewModeSource('source');
    setRecapDurationMs(0);
    setPipelineSteps(createInitialPipelineState());
    setPipelineProjectId(`drama-${Date.now().toString(36)}`);
    setMediaDurationMs(0);
    setPlayheadMs(0);
    setActivePipelineStage(-1);
    setPipelineMessage('');
    appendLog('Cleared all video, scenes, narration, and subtitles.');
    flashToast('Cleared everything — workspace is now empty.');
  };

  const handleSynthesizePreview = async (id: string, text: string, voice: string) => {
    setTtsLoadingId(id);
    try {
      const res = await apiPost<{ data: { audioUrl: string; cached?: boolean } }>('/api/drama/tts', {
        text,
        voice,
        rate: directorPlan.ratePercent,
      });
      if (res.data?.audioUrl && audioRef.current) {
        audioRef.current.volume = 1;
        audioRef.current.src = `${API_BASE_URL}${res.data.audioUrl}`;
        void audioRef.current.play().catch(() => {});
        flashToast(`Playing ${voice}${res.data.cached ? ' (cached)' : ''}`);
      }
    } catch {
      flashToast('Voice synthesis failed.');
    } finally {
      setTtsLoadingId(null);
    }
  };

  const handleAddGlossaryEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZh.trim() || !newKm.trim()) return;
    try {
      const res = await apiPost<{ data: { entry: DramaGlossaryEntry } }>('/api/drama/glossary', {
        seriesName,
        zh: newZh.trim(),
        km: newKm.trim(),
        gender: newGender,
        role: newRole,
        voice: newVoice,
      });
      if (res.data?.entry) {
        setGlossary((prev) => [...prev, res.data.entry]);
        setNewZh('');
        setNewKm('');
        flashToast(`Saved "${res.data.entry.zh}" → "${res.data.entry.km}"`);
      }
    } catch {
      flashToast('Failed to save character.');
    }
  };

  const handleRunBatchQueue = async () => {
    const queued = batchJobs.filter((j) => j.status === 'queued' || j.status === 'failed');
    if (queued.length === 0) {
      flashToast('All queue jobs are already completed.');
      return;
    }
    for (const job of queued) {
      setBatchJobs((prev) =>
        prev.map((j) =>
          j.id === job.id ? { ...j, status: 'running', progress: 35, stageLabel: 'Analyzing…' } : j
        )
      );
      try {
        await apiPost('/api/drama/generate-recap', {
          title: job.title,
          style: narrationStyle,
          targetDurationSec,
          mediaDurationMs,
          segments: segments.map((s) => ({
            id: s.id,
            start_ms: s.start_ms,
            end_ms: s.end_ms,
            source_text: s.source_text,
            speaker: s.speaker,
          })),
          glossary,
        });
        setBatchJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: 'completed', progress: 100, stageLabel: 'Export Ready' } : j
          )
        );
      } catch {
        setBatchJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: 'failed', stageLabel: 'Retry needed' } : j))
        );
      }
    }
    flashToast('Batch queue completed!');
  };

  const activeBeatNarrationText = activeRecapBeat?.narration_km || '';
  const activeBeatWordChips = useMemo(
    () => (activeBeatNarrationText ? segmentKhmerWords(activeBeatNarrationText).slice(0, 48) : []),
    [activeBeatNarrationText]
  );

  const downloadTextFile = (content: string, filename: string, mime = 'text/plain;charset=utf-8') => {
    // Prepend UTF-8 BOM for .srt/.ass/.vtt so Windows apps (CapCut/VLC/Notepad) never mangle Khmer Unicode
    const needsBom = /\.(srt|ass|vtt)$/i.test(filename) && !content.startsWith('\uFEFF');
    const blob = new Blob([needsBom ? `\uFEFF${content}` : content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  };

  const buildForcedDownloadUrl = (serverUrl: string, fileName?: string) => {
    const params = new URLSearchParams({ url: serverUrl });
    if (fileName) params.set('name', fileName);
    return `${API_BASE_URL}/api/drama/download-export?${params.toString()}`;
  };

  const [isDownloadingMp4, setIsDownloadingMp4] = useState<boolean>(false);

  const triggerServerFileDownload = async (serverUrl: string, fileName?: string) => {
    const forcedUrl = buildForcedDownloadUrl(serverUrl, fileName);
    const saveName = fileName || serverUrl.split('/').pop()?.split('?')[0] || 'khmer-drama-export.mp4';
    setIsDownloadingMp4(true);
    try {
      // Fetch as same-origin Blob so Chrome/Edge ALWAYS triggers Save-As (bypasses cross-origin download blocks!)
      const resp = await fetch(forcedUrl, { mode: 'cors', credentials: 'omit' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = saveName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }, 4000);
      flashToast(`✓ Saved "${saveName}" (${(blob.size / 1024 / 1024).toFixed(2)} MB) to Downloads!`);
    } catch {
      // Fallback: open direct attachment URL in new tab so browser native downloader handles it
      window.open(forcedUrl, '_blank', 'noopener,noreferrer');
      flashToast(`Opened direct download for "${saveName}"!`);
    } finally {
      setIsDownloadingMp4(false);
    }
  };

  // Live elapsed timer while FFmpeg MP4 render is running
  useEffect(() => {
    if (!isRenderingMp4) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      setRenderElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRenderingMp4]);

  const handleRenderRealMp4 = async () => {
    setRenderElapsedSec(0);
    setIsRenderingMp4(true);
    setLastRenderedMp4(null);
    setRenderStageText(`Preparing ${recapSegments.length} Khmer Neural voice clips…`);
    appendLog(`Starting real FFmpeg H.264 MP4 render (${aspectRatio}, ${exportResolution}, style=${renderStyle})…`);
    try {
      // Ensure every narration beat has a real synthesized Edge-TTS audio file before rendering
      const audioUrls: string[] = [];
      for (let idx = 0; idx < recapSegments.length; idx++) {
        const beat = recapSegments[idx]!;
        if (beat.audioUrl && beat.audioUrl.includes('/uploads/drama-tts/')) {
          audioUrls.push(beat.audioUrl);
        } else if (beat.narration_km.trim()) {
          setRenderStageText(`Synthesizing Khmer voice ${idx + 1}/${recapSegments.length}…`);
          const spoken = buildTriTextRepresentation(
            beat.narration_km,
            allPronunciationRules
          ).ttsPronunciationText;
          const tts = await apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
            text: spoken,
            voice:
              beat.voice ||
              (selectedVoice === 'auto-gender' ? 'km-KH-PisethNeural' : selectedVoice),
            rate: directorPlan.ratePercent,
          });
          if (tts.data?.audioUrl) {
            const full = `${API_BASE_URL}${tts.data.audioUrl}`;
            audioUrls.push(full);
          }
        }
      }

      const serverVideoUrl =
        videoFileUrl && videoFileUrl.includes('/uploads/media/') ? videoFileUrl : undefined;

      // Build exact cut clips + burned-in Noto Sans Khmer captions synced to beats
      let capCursor = 0;
      const burnCaptions: Array<{ startSec: number; endSec: number; text: string }> = [];
      const recapCutClips = recapSegments.map((b, i) => {
        const durSec = Math.max(2.5, (b.estimated_duration_ms || 6000) / 1000);
        const startSec = Math.max(0, (b.source_clips[0]?.start_ms ?? i * 8000) / 1000);
        const windowEndSec = Math.max(startSec + durSec, (b.source_clips[0]?.end_ms ?? (startSec + durSec) * 1000) / 1000);
        burnCaptions.push({
          startSec: Number(capCursor.toFixed(2)),
          endSec: Number((capCursor + durSec).toFixed(2)),
          text: b.narration_km,
        });
        capCursor += durSec;
        return { startSec, durationSec: durSec, windowEndSec };
      });

      setRenderStageText(
        `Encoding ${exportResolution.toUpperCase()} H.264 MP4 (${renderStyle} grade · ${
          mutedTracks.subtitles ? 'clean video' : 'Noto Sans Khmer captions'
        } · ${sourceAudioMode === 'muted' || bgmDuckPercent === 0 ? 'SFX muted' : `AI SFX ${bgmDuckPercent}%`})…`
      );

      const res = await apiPost<{ data: RenderedMp4Info }>('/api/drama/render-mp4', {
        title: projectTitle,
        ...(serverVideoUrl ? { sourceVideoUrl: serverVideoUrl } : {}),
        narrationAudioUrls: audioUrls,
        ...(recapCutClips.length > 0 ? { recapCutClips } : {}),
        ...(!mutedTracks.subtitles && burnCaptions.length > 0 ? { burnCaptions } : {}),
        subtitlePosition: subtitlePos,
        subtitleFontSize,
        chineseTextRemoval: {
          mode: chineseRemoveMode,
          bottomPct: chineseRemoveBottomPct,
          topPct: chineseRemoveTopPct,
        },
        renderStyle,
        aspectRatio,
        resolution: exportResolution,
        bgmDuckPercent,
        sourceAudioMode,
        fallbackDurationSec: Math.max(4, Math.round(mediaDurationMs / 1000) || 8),
      });

      if (res.data?.downloadUrl) {
        setLastRenderedMp4(res.data);
        void triggerServerFileDownload(res.data.downloadUrl, res.data.fileName);
        appendLog(
          `Rendered real MP4 "${res.data.fileName}" (${(res.data.sizeBytes / 1024 / 1024).toFixed(2)} MB · ${res.data.probe.width}x${res.data.probe.height} · ${res.data.probe.videoCodec}/${res.data.probe.audioCodec}).`
        );
        flashToast(`Exported real H.264 MP4 (${(res.data.sizeBytes / 1024 / 1024).toFixed(2)} MB)!`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FFmpeg MP4 render failed.';
      appendLog(`FFmpeg MP4 render error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRenderingMp4(false);
    }
  };

  const handleRenderRealDubbingMp4 = async () => {
    const serverVideoUrl =
      videoFileUrl && videoFileUrl.includes('/uploads/media/') ? videoFileUrl : undefined;
    if (!serverVideoUrl) {
      flashToast('Import a video first to render AI Character Dubbing MP4.');
      return;
    }
    const dubSegments = segments
      .filter((s) => s.translated_text.trim().length > 0)
      .map((s) => ({
        id: s.id,
        start_ms: s.start_ms,
        end_ms: s.end_ms,
        translated_text: s.translated_text.trim(),
        voice: s.voice || (selectedVoice === 'auto-gender' ? 'km-KH-PisethNeural' : selectedVoice),
      }));
    if (dubSegments.length === 0) {
      flashToast('Translate subtitles to Khmer first (Step 02 or Translate Subs) before AI Dubbing.');
      return;
    }
    setRenderElapsedSec(0);
    setIsRenderingMp4(true);
    setLastRenderedMp4(null);
    setRenderStageText(`Synthesizing & mixing ${dubSegments.length} character voices (${exportResolution.toUpperCase()} · ${renderStyle})…`);
    appendLog(
      `Starting real FFmpeg AI Character Dubbing MP4 render (${dubSegments.length} timestamp-synced lines · ${aspectRatio} · ${exportResolution} · ${renderStyle})…`
    );
    try {
      const res = await apiPost<{ data: RenderedMp4Info }>('/api/drama/render-dubbing-mp4', {
        title: `${projectTitle}-dubbed`,
        sourceVideoUrl: serverVideoUrl,
        dubSegments,
        ...(!mutedTracks.subtitles
          ? {
              burnCaptions: dubSegments.map((s) => ({
                startSec: Number((s.start_ms / 1000).toFixed(2)),
                endSec: Number((Math.max(s.end_ms, s.start_ms + 800) / 1000).toFixed(2)),
                text: s.translated_text,
              })),
            }
          : {}),
        subtitlePosition: subtitlePos,
        subtitleFontSize,
        chineseTextRemoval: {
          mode: chineseRemoveMode,
          bottomPct: chineseRemoveBottomPct,
          topPct: chineseRemoveTopPct,
        },
        renderStyle,
        aspectRatio,
        resolution: exportResolution,
        bgmDuckPercent,
        sourceAudioMode,
      });
      if (res.data?.downloadUrl) {
        setLastRenderedMp4(res.data);
        void triggerServerFileDownload(res.data.downloadUrl, res.data.fileName);
        appendLog(
          `Rendered AI Dubbing MP4 "${res.data.fileName}" (${(res.data.sizeBytes / 1024 / 1024).toFixed(2)} MB · ${res.data.probe.width}x${res.data.probe.height} · ${res.data.probe.videoCodec}/${res.data.probe.audioCodec}).`
        );
        flashToast(
          `Exported AI Dubbing MP4 (${(res.data.sizeBytes / 1024 / 1024).toFixed(2)} MB)!`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FFmpeg AI Dubbing MP4 render failed.';
      appendLog(`FFmpeg AI Dubbing render error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRenderingMp4(false);
    }
  };

  const handleRemoveChineseTextNow = async () => {
    const serverVideoUrl =
      videoFileUrl && videoFileUrl.includes('/uploads/media/') ? videoFileUrl : undefined;
    if (!serverVideoUrl) {
      flashToast('Import a video first to remove Chinese text/title.');
      return;
    }
    const activeMode = chineseRemoveMode === 'off' ? 'blur' : chineseRemoveMode;
    if (chineseRemoveMode === 'off') setChineseRemoveMode('blur');
    setIsRemovingChineseText(true);
    appendLog(
      `Removing Chinese text/title with FFmpeg (mode=${activeMode}, bottom=${chineseRemoveBottomPct}%, top=${chineseRemoveTopPct}%)…`
    );
    try {
      const res = await apiPost<{
        data: {
          cleanedVideoUrl: string;
          fileName: string;
          mode: string;
          probe: MediaProbeInfo;
        };
      }>('/api/drama/remove-chinese-text', {
        sourceVideoUrl: serverVideoUrl,
        mode: activeMode,
        bottomPct: chineseRemoveBottomPct,
        topPct: chineseRemoveTopPct,
      });
      if (res.data?.cleanedVideoUrl) {
        const cleanFull = `${API_BASE_URL}${res.data.cleanedVideoUrl}`;
        setVideoFileUrl(cleanFull);
        setVideoFileName(res.data.fileName);
        setMediaProbe(res.data.probe);
        setPreviewModeSource('source');
        // Turn off live overlay since pixels are now permanently cleaned in the new source MP4
        setChineseRemoveMode('off');
        appendLog(
          `Cleaned Chinese text/title → ${res.data.fileName} (${res.data.probe.width}×${res.data.probe.height} · ${(res.data.probe.sizeBytes / 1024 / 1024).toFixed(1)} MB).`
        );
        flashToast(`Removed Chinese text (${activeMode})! Clean video loaded on stage.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to remove Chinese text.';
      appendLog(`Remove Chinese text error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsRemovingChineseText(false);
    }
  };

  const handleRenderDirectVideo = async () => {
    if (typeof MediaRecorder === 'undefined') {
      flashToast('Browser MediaRecorder unavailable — use Video Editor export.');
      return;
    }
    setIsExportingVideo(true);
    setExportProgressPct(5);
    try {
      const targetW = aspectRatio === '9:16' ? 720 : aspectRatio === '1:1' ? 720 : aspectRatio === '4:5' ? 720 : 1280;
      const targetH = aspectRatio === '9:16' ? 1280 : aspectRatio === '1:1' ? 720 : aspectRatio === '4:5' ? 900 : 720;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');

      const renderMs = Math.min(30000, Math.max(4000, mediaDurationMs));
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const v = videoRef.current;
      if (v && videoFileUrl) {
        v.currentTime = 0;
        await v.play().catch(() => {});
      }

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });
      recorder.start(200);

      const startTime = performance.now();
      while (performance.now() - startTime < renderMs) {
        const elapsed = performance.now() - startTime;
        setExportProgressPct(Math.min(96, Math.round((elapsed / renderMs) * 100)));

        ctx.fillStyle = '#090D16';
        ctx.fillRect(0, 0, targetW, targetH);

        if (v && videoFileUrl && v.readyState >= 2) {
          const vw = v.videoWidth || targetW;
          const vh = v.videoHeight || targetH;
          const scale = Math.max(targetW / vw, targetH / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          ctx.drawImage(v, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        }

        // Burn in real Khmer subtitle text
        let cursor = 0;
        let caption = '';
        for (const r of recapSegments) {
          if (elapsed >= cursor && elapsed <= cursor + r.estimated_duration_ms) {
            caption = r.narration_km;
            break;
          }
          cursor += r.estimated_duration_ms;
        }
        if (caption) {
          ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
          const boxH = 88;
          const boxY = targetH - boxH - 36;
          ctx.fillRect(32, boxY, targetW - 64, boxH);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 24px "Noto Sans Khmer", "Kantumruy Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(sliceKhmerSafe(caption, 68), targetW / 2, boxY + 52);
        }

        await new Promise((r) => setTimeout(r, 33));
      }

      if (v && videoFileUrl) v.pause();
      recorder.stop();
      const blob = await donePromise;
      setExportProgressPct(100);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectTitle.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}_khmer_recap.webm`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1500);
      flashToast(`Rendered & downloaded playable video (${(blob.size / 1024 / 1024).toFixed(2)} MB)!`);
    } catch {
      flashToast('Direct render failed — try Video Editor MP4 export.');
    } finally {
      setIsExportingVideo(false);
    }
  };

  const handlePushToVideoEditor = () => {
    if (!onSendToVideoEditor) return;
    let cursorSec = 0;
    const builtClips: VideoClip[] = [];
    recapSegments.forEach((beat, idx) => {
      const dur = Number((beat.estimated_duration_ms / 1000).toFixed(1));
      builtClips.push({
        id: `drama-vid-${idx}-${Date.now()}`,
        name: `Scene ${idx + 1}`,
        track: 'video',
        startSec: Number(cursorSec.toFixed(1)),
        durationSec: dur,
        transition: idx === 0 ? 'fade' : 'dissolve',
        color: '#3B82F6',
        label: `Scene ${idx + 1}`,
        mediaUrl: videoFileUrl || undefined,
      });
      builtClips.push({
        id: `drama-nar-${idx}-${Date.now()}`,
        name: `Khmer Narration ${idx + 1}`,
        track: 'audio',
        startSec: Number(cursorSec.toFixed(1)),
        durationSec: dur,
        color: '#10B981',
        label: sliceKhmerSafe(beat.narration_km, 36),
        mediaUrl: beat.audioUrl,
        volume: 100,
      });
      builtClips.push({
        id: `drama-sub-${idx}-${Date.now()}`,
        name: `Khmer Sub ${idx + 1}`,
        track: 'caption',
        startSec: Number(cursorSec.toFixed(1)),
        durationSec: dur,
        color: '#F59E0B',
        label: beat.narration_km,
      });
      cursorSec += dur;
    });
    onSendToVideoEditor({ title: projectTitle, clips: builtClips, aspectRatio });
  };

  const handleExtractBackingTrack = async (overrideUrl?: string, silent = false) => {
    const srcUrl = overrideUrl || videoFileUrl;
    if (!srcUrl || !srcUrl.includes('/uploads/media/')) {
      if (!silent) flashToast('Open a video first to extract the SFX & BGM backing track.');
      return null;
    }
    setIsExtractingBacking(true);
    try {
      const res = await apiPost<{
        data: {
          backingAudioUrl: string | null;
          waveformPeaks: number[];
          durationSec: number;
          hasAudio: boolean;
          cached: boolean;
        };
      }>('/api/drama/extract-backing', {
        sourceVideoUrl: srcUrl,
        mode: sourceAudioMode === 'soft_bgm' ? 'soft_bgm' : 'sfx_vocal_cut',
        peakBars: 220,
      });
      if (res.data) {
        if (res.data.backingAudioUrl) {
          const full = `${API_BASE_URL}${res.data.backingAudioUrl}`;
          setBackingAudioUrl(full);
          if (!silent) {
            flashToast(
              `Backing track ready (${res.data.cached ? 'cached' : 'Vocal Cut SFX + BGM'})!`
            );
          }
          return full;
        }
      }
      return null;
    } catch (err) {
      if (!silent) {
        flashToast(err instanceof Error ? err.message : 'Backing extraction failed.');
      }
      return null;
    } finally {
      setIsExtractingBacking(false);
    }
  };

  const handleRunAutoVoice = async (overrideSegments?: DramaSubtitleSegment[]) => {
    const targetSegs = overrideSegments || segments;
    if (targetSegs.length === 0) {
      flashToast('Transcribe & translate dialogue lines first.');
      return;
    }
    setIsSynthesizingVoices(true);
    setAutoDubStatusText(`Analyzing scenes & audio for Male/Female voices (${targetSegs.length} lines)…`);
    try {
      const res = await apiPost<{
        data: {
          provider: string;
          synthesizedCount: number;
          totalCount: number;
          maleCount?: number;
          femaleCount?: number;
          suggestedCount?: number;
          items: Array<{
            id: number;
            speaker: string;
            voice: string;
            gender?: 'male' | 'female';
            confidence?: number;
            suggested?: boolean;
            evidence?: string;
            audioUrl?: string;
          }>;
        };
      }>('/api/drama/auto-voices', {
        sourceVideoUrl: videoFileUrl.includes('/uploads/media/') ? videoFileUrl : undefined,
        segments: targetSegs.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          translated_text: s.translated_text,
          speaker: s.speaker,
          voice: s.voice,
        })),
        glossary,
        rate: directorPlan.ratePercent,
        assignSpeakers: true,
      });
      if (res.data?.items) {
        const byId = new Map(res.data.items.map((it) => [it.id, it]));
        setSegments((prev) =>
          prev.map((s) => {
            const m = byId.get(s.id);
            return m
              ? {
                  ...s,
                  speaker: m.speaker,
                  voice: m.voice,
                  gender: m.gender,
                  voiceConfidence: m.confidence,
                  voiceSuggested: m.suggested,
                  speakerEvidence: m.evidence,
                }
              : s;
          })
        );
        const nextAudio: Record<number, string> = {};
        for (const it of res.data.items) {
          if (it.audioUrl) {
            nextAudio[it.id] = `${API_BASE_URL}${it.audioUrl}`;
          }
        }
        setSegmentAudioMap((prev) => ({ ...prev, ...nextAudio }));
        appendLog(
          `Scene+Audio Gender Detection (${res.data.provider}): ${res.data.maleCount ?? 0} Male (Piseth), ${res.data.femaleCount ?? 0} Female (Sreymom), ${res.data.suggestedCount ?? 0} suggested · Synthesized ${res.data.synthesizedCount}/${res.data.totalCount} voices.`
        );
        flashToast(
          `Detected ${res.data.maleCount ?? 0} Male + ${res.data.femaleCount ?? 0} Female voices (${res.data.synthesizedCount}/${res.data.totalCount} TTS ready)!`
        );
      }
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Auto voice synthesis failed.');
    } finally {
      setIsSynthesizingVoices(false);
    }
  };

  const handleRunOneClickAutoDub = async () => {
    if (!videoFileUrl || !videoFileUrl.includes('/uploads/media/')) {
      flashToast('Open a local Chinese drama video first, then click Auto Dub.');
      fileInputRef.current?.click();
      return;
    }
    setIsAutoDubRunning(true);
    try {
      // 1/5 Extract vocal-cut SFX/BGM backing track
      setAutoDubStatusText('1/5 Extracting vocal-cut SFX & BGM backing track…');
      await handleExtractBackingTrack(videoFileUrl, true);

      // 2/5 Transcribe Chinese speech (reusing existing lines if already transcribed!)
      let workingSegs: DramaSubtitleSegment[] = segments.filter((s) => s.source_text.trim().length > 0);
      if (workingSegs.length === 0) {
        setAutoDubStatusText('2/5 Transcribing Mandarin dialogue with AI Speech Recognition…');
        const step2Res = await apiPost<{
          data: {
            data?: {
              asr?: {
                segments?: Array<{
                  id: number;
                  start_ms: number;
                  end_ms: number;
                  source_text: string;
                  translated_text?: string;
                  speaker?: string;
                }>;
              };
            };
          };
        }>('/api/drama/pipeline/step', {
          projectId: pipelineProjectId,
          step: 2,
          title: projectTitle,
          sourceVideoUrl: videoFileUrl,
          glossary,
        });

        const asrSegs = step2Res.data?.data?.asr?.segments || [];
        workingSegs = asrSegs.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          translated_text: s.translated_text || '',
          speaker: s.speaker || 'Speaker 1',
          voice: 'km-KH-PisethNeural',
          status: (s.translated_text ? 'valid' : 'pending') as 'valid' | 'pending',
          warnings: [],
        }));
      }

      if (workingSegs.length === 0) {
        throw new Error('No spoken dialogue detected in this video.');
      }
      setSegments(workingSegs);

      // 3/5 Translate every Chinese line into natural conversational Khmer (Zero-Drift timestamps)
      const needsTranslation = workingSegs.some((s) => !s.translated_text.trim());
      if (needsTranslation) {
        setAutoDubStatusText(`3/5 Translating ${workingSegs.length} Chinese lines into natural Khmer…`);
        const trRes = await apiPost<{
          data: {
            translations: Array<{ id: number; translated_text: string }>;
            provider: string;
          };
        }>('/api/drama/translate', {
          segments: workingSegs.map((s) => ({
            id: s.id,
            start_ms: s.start_ms,
            end_ms: s.end_ms,
            source_text: s.source_text,
            speaker: s.speaker,
          })),
          glossary,
        });

        if (Array.isArray(trRes.data?.translations)) {
          const trMap = new Map(trRes.data.translations.map((t) => [t.id, t.translated_text]));
          workingSegs = workingSegs.map((s) => {
            const km = trMap.get(s.id) || s.translated_text;
            return {
              ...s,
              translated_text: km,
              status: km.trim() ? ('valid' as const) : ('needs_review' as const),
            };
          });
          setSegments(workingSegs);
        }
      }

      // 4/5 Multimodal Scene + Audio Male/Female Voice Casting (Piseth / Sreymom) + Edge-TTS Synthesis
      setAutoDubStatusText(`4/5 Detecting Male/Female speakers & generating ${workingSegs.length} Khmer voices…`);
      const voiceRes = await apiPost<{
        data: {
          provider: string;
          synthesizedCount: number;
          totalCount: number;
          maleCount?: number;
          femaleCount?: number;
          suggestedCount?: number;
          items: Array<{
            id: number;
            speaker: string;
            voice: string;
            gender?: 'male' | 'female';
            confidence?: number;
            suggested?: boolean;
            evidence?: string;
            audioUrl?: string;
          }>;
        };
      }>('/api/drama/auto-voices', {
        sourceVideoUrl: videoFileUrl,
        segments: workingSegs.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          translated_text: s.translated_text,
          speaker: s.speaker,
          voice: s.voice,
        })),
        glossary,
        rate: directorPlan.ratePercent,
        assignSpeakers: true,
      });

      if (voiceRes.data?.items) {
        const byId = new Map(voiceRes.data.items.map((it) => [it.id, it]));
        workingSegs = workingSegs.map((s) => {
          const m = byId.get(s.id);
          return m
            ? {
                ...s,
                speaker: m.speaker,
                voice: m.voice,
                gender: m.gender,
                voiceConfidence: m.confidence,
                voiceSuggested: m.suggested,
                speakerEvidence: m.evidence,
              }
            : s;
        });
        setSegments(workingSegs);
        const nextAudio: Record<number, string> = {};
        for (const it of voiceRes.data.items) {
          if (it.audioUrl) nextAudio[it.id] = `${API_BASE_URL}${it.audioUrl}`;
        }
        setSegmentAudioMap((prev) => ({ ...prev, ...nextAudio }));
      }

      // 5/5 Render Real Timestamp-Synced Khmer-Dubbed MP4 (Male/Female Voices + Vocal-Cut SFX + Khmer Captions!)
      setAutoDubStatusText(
        `5/5 Rendering Khmer AI Dubbed MP4 (${voiceRes.data?.maleCount ?? 0}♂ / ${voiceRes.data?.femaleCount ?? 0}♀ + SFX Backing)…`
      );
      const dubRes = await apiPost<{ data: RenderedMp4Info }>('/api/drama/render-dubbing-mp4', {
        title: `${projectTitle}-autodub`,
        sourceVideoUrl: videoFileUrl,
        dubSegments: workingSegs
          .filter((s) => s.translated_text.trim().length > 0)
          .map((s) => ({
            id: s.id,
            start_ms: s.start_ms,
            end_ms: s.end_ms,
            translated_text: s.translated_text.trim(),
            voice: s.voice || 'km-KH-PisethNeural',
          })),
        ...(!mutedTracks.subtitles
          ? {
              burnCaptions: workingSegs
                .filter((s) => s.translated_text.trim().length > 0)
                .map((s) => ({
                  startSec: Number((s.start_ms / 1000).toFixed(2)),
                  endSec: Number((Math.max(s.end_ms, s.start_ms + 800) / 1000).toFixed(2)),
                  text: s.translated_text.trim(),
                })),
            }
          : {}),
        subtitlePosition: subtitlePos,
        subtitleFontSize,
        chineseTextRemoval: {
          mode: chineseRemoveMode,
          bottomPct: chineseRemoveBottomPct,
          topPct: chineseRemoveTopPct,
        },
        renderStyle,
        aspectRatio,
        resolution: exportResolution,
        bgmDuckPercent,
        sourceAudioMode,
      });

      if (dubRes.data?.downloadUrl) {
        setLastRenderedMp4(dubRes.data);
        setPreviewVideoUrl(`${API_BASE_URL}${dubRes.data.downloadUrl}?t=${Date.now()}`);
        setPreviewModeSource('recap');
        if (dubRes.data.probe?.durationSec) {
          setRecapDurationMs(Math.round(dubRes.data.probe.durationSec * 1000));
        }
        appendLog(
          `Auto Dub MP4 ready: "${dubRes.data.fileName}" (${(dubRes.data.sizeBytes / 1024 / 1024).toFixed(2)} MB · ${voiceRes.data?.maleCount ?? 0}♂ / ${voiceRes.data?.femaleCount ?? 0}♀ + SFX Backing).`
        );
        flashToast(
          `Auto Dub MP4 Ready (${voiceRes.data?.maleCount ?? 0}♂ / ${voiceRes.data?.femaleCount ?? 0}♀ · ${(dubRes.data.sizeBytes / 1024 / 1024).toFixed(1)} MB) — Press Play or Export!`
        );
      } else {
        flashToast(`Auto Dub complete (${workingSegs.length} lines) — ready to preview!`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto Dub failed.';
      appendLog(`Auto Dub error: ${msg}`);
      flashToast(msg);
    } finally {
      setIsAutoDubRunning(false);
      setAutoDubStatusText('');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('cuttool.drama.pronunciation.v1', JSON.stringify(customPronunciationRules));
    } catch {
      // ignore storage quota
    }
  }, [customPronunciationRules]);

  // Only foreground user-triggered jobs show the main Processing HUD & elapsed timer
  // (background preview backing extraction runs quietly on its own button without hijacking the HUD!)
  const isAnyAiJobActive =
    isRunningPipeline || isAutoDubRunning || isSynthesizingVoices || isRemovingChineseText || isFixingAllBeats;

  useEffect(() => {
    if (!isAnyAiJobActive) return;
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setProcessingElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isAnyAiJobActive]);
  const displayedElapsedSec = isAnyAiJobActive ? processingElapsedSec : 0;

  // Smart Timeline Auto-Follow: smoothly keeps playhead centered in view when zoomed & playing
  useEffect(() => {
    if (!followPlayhead || !isPlaying || timelineZoom <= 1.05) return;
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const dur = Math.max(1000, activePreviewDurationMs);
    const ratio = Math.max(0, Math.min(1, playheadMs / dur));
    const targetX = ratio * Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    if (Math.abs(scroller.scrollLeft - targetX) > 48) {
      scroller.scrollLeft = targetX;
    }
  }, [followPlayhead, isPlaying, timelineZoom, playheadMs, activePreviewDurationMs]);

  const beatsWithWordIssues = useMemo(
    () =>
      recapSegments.filter((b) =>
        /[\u4E00-\u9FFF\u0E00-\u0E7F]|[A-Za-z]{2,}|\d/.test(b.narration_km || '')
      ),
    [recapSegments]
  );

  const handleFixAllKhmerBeats = async () => {
    const targets = beatsWithWordIssues.length > 0 ? beatsWithWordIssues : recapSegments;
    if (targets.length === 0) {
      flashToast('No recap beats to check.');
      return;
    }
    setIsFixingAllBeats(true);
    let fixedCount = 0;
    try {
      const updatedMap = new Map<string, string>();
      const BATCH = 3;
      for (let i = 0; i < targets.length; i += BATCH) {
        const chunk = targets.slice(i, i + BATCH);
        await Promise.all(
          chunk.map(async (beat) => {
            try {
              const res = await apiPost<{
                data: { correctedText: string; spokenText: string };
              }>('/api/drama/check-khmer-words', {
                text: beat.narration_km,
                customRules: customPronunciationRules,
              });
              const nextText = (res.data?.correctedText || '').trim();
              if (nextText && nextText !== beat.narration_km.trim()) {
                updatedMap.set(beat.segment_id, nextText);
                fixedCount++;
              }
            } catch {
              // continue other beats
            }
          })
        );
      }
      if (updatedMap.size > 0) {
        updateRecapWithUndo((prev) =>
          prev.map((r) => {
            const fixed = updatedMap.get(r.segment_id);
            return fixed ? { ...r, narration_km: fixed, audioUrl: undefined } : r;
          })
        );
        appendLog(`Smart Khmer Proofreader fixed ${fixedCount}/${targets.length} beat(s) cleanly.`);
        flashToast(`✨ Auto-fixed Khmer words in ${fixedCount} beat(s)!`);
      } else {
        flashToast('✓ All Khmer beats are already clean!');
      }
    } finally {
      setIsFixingAllBeats(false);
    }
  };

  const handleAutoFixQaSubtitles = async () => {
    const flagged = segments.filter(
      (s) => s.status !== 'valid' || /[\u4E00-\u9FFF\u0E00-\u0E7F]|[A-Za-z]{2,}|\d/.test(s.translated_text || '')
    );
    if (flagged.length === 0) {
      flashToast('✓ All subtitles already pass Strict Khmer Language Gate!');
      return;
    }
    setIsFixingAllBeats(true);
    let fixedCount = 0;
    try {
      const updates = new Map<number, string>();
      const BATCH = 3;
      for (let i = 0; i < flagged.length; i += BATCH) {
        const chunk = flagged.slice(i, i + BATCH);
        await Promise.all(
          chunk.map(async (seg) => {
            try {
              const res = await apiPost<{ data: { correctedText: string } }>('/api/drama/check-khmer-words', {
                text: seg.translated_text || seg.source_text,
                customRules: customPronunciationRules,
              });
              const clean = (res.data?.correctedText || '').trim();
              if (clean) {
                updates.set(seg.id, clean);
                fixedCount++;
              }
            } catch {
              // skip failed line
            }
          })
        );
      }
      if (updates.size > 0) {
        setSegments((prev) =>
          prev.map((s) => {
            const fixed = updates.get(s.id);
            return fixed ? { ...s, translated_text: fixed, status: 'valid', warnings: [] } : s;
          })
        );
        appendLog(`Auto-fixed ${fixedCount} flagged Khmer subtitle(s) for Pre-Export QA.`);
        flashToast(`✨ Auto-fixed ${fixedCount} Khmer subtitle(s)!`);
      }
    } finally {
      setIsFixingAllBeats(false);
    }
  };

  const handleAutoShortenLongLines = () => {
    let shortenedCount = 0;
    setSegments((prev) =>
      prev.map((s) => {
        const slotMs = Math.max(800, s.end_ms - s.start_ms);
        const estMs = Math.max(800, (s.translated_text || '').length * 65);
        const fit = computeAudioDurationFit(slotMs, estMs);
        if (fit.atempo > 1.55 && s.translated_text.trim().length > 18) {
          const maxChars = Math.max(14, Math.floor((slotMs * 1.48) / 65));
          const shorter = sliceKhmerSafe(s.translated_text, maxChars);
          if (shorter && shorter.length < s.translated_text.length) {
            shortenedCount++;
            return { ...s, translated_text: shorter };
          }
        }
        return s;
      })
    );
    if (shortenedCount > 0) {
      appendLog(`Auto-shortened ${shortenedCount} fast subtitle line(s) to fit under 1.5x natural speech speed.`);
      flashToast(`✂ Shortened ${shortenedCount} long line(s) to fit natural speed!`);
    } else {
      flashToast('✓ All lines already fit natural speech speed!');
    }
  };

  const handleCheckKhmerWords = async (text: string) => {
    const clean = text.trim();
    if (!clean) {
      flashToast('No Khmer script text to check.');
      return;
    }
    setIsCheckingWords(true);
    try {
      const res = await apiPost<{
        data: {
          originalText: string;
          correctedText: string;
          spokenText: string;
          issues: Array<{ word: string; type: string; suggestion: string; reason: string }>;
          estimatedSec: number;
          provider: string;
        };
      }>('/api/drama/check-khmer-words', {
        text: clean,
        customRules: customPronunciationRules,
      });
      if (res.data) {
        setWordCheckResult(res.data);
        flashToast(
          res.data.issues.length > 0
            ? `Found ${res.data.issues.length} word issue(s) — AI fix ready!`
            : `All Khmer words checked cleanly (~${res.data.estimatedSec}s spoken)!`
        );
      }
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Word check failed.');
    } finally {
      setIsCheckingWords(false);
    }
  };

  const handleSayWordOrPhrase = async (word: string, voiceOverride?: string) => {
    const clean = word.trim();
    if (!clean) return;
    setSayingWord(clean);
    try {
      const spoken = buildTriTextRepresentation(clean, allPronunciationRules).ttsPronunciationText;
      const v = voiceOverride || resolvedDefaultVoice;
      const res = await apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
        text: spoken || clean,
        voice: v,
        rate: directorPlan.ratePercent,
      });
      if (res.data?.audioUrl && audioRef.current) {
        audioRef.current.volume = 1;
        audioRef.current.src = `${API_BASE_URL}${res.data.audioUrl}`;
        void audioRef.current.play().catch(() => {});
      }
    } catch {
      flashToast('Could not pronounce word.');
    } finally {
      setSayingWord(null);
    }
  };

  // Track responsive viewport breakpoint (< 1024px tablet/mobile compact navigation vs desktop 3-pane)
  useEffect(() => {
    const onResize = () => {
      setIsCompactViewport(shouldUseCompactDrawers(window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Load persisted custom AI settings on mount so user defaults apply automatically
  useEffect(() => {
    let active = true;
    void fetch(`${API_BASE_URL}/api/drama/settings`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: CustomDramaSettingsDto } | null) => {
        if (!active || !json?.data) return;
        const d = json.data;
        if (d.defaultVoice) {
          setSelectedVoice((prev) => (prev === 'auto-gender' ? prev : d.defaultVoice));
        }
        setSourceAudioMode(d.backingMode);
        setBgmDuckPercent(d.backingVolumePct);
        setRenderStyle(d.renderStyle);
        setChineseRemoveMode(d.chineseRemoveMode);
        setChineseRemoveBottomPct(d.chineseRemoveBottomPct);
        setChineseRemoveTopPct(d.chineseRemoveTopPct);
        setExportResolution(d.defaultResolution);
        setEncoderChoice(d.encoderChoice);
        setCloudConsent(d.allowCloudUpload);
        setAsrMode(
          d.asrMode === 'cloud-groq'
            ? 'cloud-groq'
            : d.asrMode === 'local-faster-whisper'
              ? 'local-only'
              : 'local-first'
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Auto-load vocal-cut SFX/BGM backing track ONLY once when an existing uploaded video is restored from draft
  const autoBackingRequestedForRef = useRef<string>('');
  useEffect(() => {
    if (!videoFileUrl || !videoFileUrl.includes('/uploads/media/')) return;
    if (backingAudioUrl || isUploadingMedia || isExtractingBacking) return;
    if (autoBackingRequestedForRef.current === videoFileUrl) return;
    autoBackingRequestedForRef.current = videoFileUrl;
    let active = true;
    void apiPost<{
      data: { backingAudioUrl: string | null };
    }>('/api/drama/extract-backing', {
      sourceVideoUrl: videoFileUrl,
      mode: 'sfx_vocal_cut',
      peakBars: 120,
    })
      .then((res) => {
        if (!active || !res.data?.backingAudioUrl) return;
        setBackingAudioUrl(`${API_BASE_URL}${res.data.backingAudioUrl}`);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [videoFileUrl, backingAudioUrl, isUploadingMedia, isExtractingBacking]);

  // Sync AI vocal-removed SFX/BGM backing track (0% original speech!) for BOTH Recap & Auto Dub in live Source preview
  useEffect(() => {
    const hasDubLines = Object.keys(segmentAudioMap).length > 0;
    const hasKhmerVoiceTrack = recapSegments.length > 0 || hasDubLines;
    if (!isPlaying || previewModeSource !== 'source' || !hasKhmerVoiceTrack) {
      if (backingAudioRef.current && !backingAudioRef.current.paused) {
        backingAudioRef.current.pause();
      }
      lastDubSegIdRef.current = null;
      return;
    }
    const backVol =
      mutedTracks.bgm || sourceAudioMode === 'muted'
        ? 0
        : Math.max(0, Math.min(1, (bgmDuckPercent / 100) * 1.4));
    if (sourceAudioMode === 'sfx_vocal_cut' && videoRef.current) {
      // Always mute raw video speech so only AI-separated SFX/BGM + Khmer voice are heard!
      videoRef.current.muted = true;
      if (backingAudioUrl && backingAudioRef.current) {
        backingAudioRef.current.volume = backVol;
        if (backVol > 0) {
          if (Math.abs(backingAudioRef.current.currentTime - videoRef.current.currentTime) > 0.45) {
            backingAudioRef.current.currentTime = videoRef.current.currentTime;
          }
          if (backingAudioRef.current.paused) {
            void backingAudioRef.current.play().catch(() => {});
          }
        } else if (!backingAudioRef.current.paused) {
          backingAudioRef.current.pause();
        }
      }
    } else if (backingAudioRef.current && !backingAudioRef.current.paused) {
      backingAudioRef.current.pause();
    }
    if (hasDubLines && recapSegments.length === 0) {
      const hit = segments.find((s) => playheadMs >= s.start_ms && playheadMs <= s.end_ms);
      if (hit && lastDubSegIdRef.current !== hit.id && segmentAudioMap[hit.id] && audioRef.current) {
        lastDubSegIdRef.current = hit.id;
        audioRef.current.volume = 1;
        audioRef.current.src = segmentAudioMap[hit.id]!;
        void audioRef.current.play().catch(() => {});
      }
    }
  }, [
    isPlaying,
    previewModeSource,
    playheadMs,
    segments,
    recapSegments.length,
    segmentAudioMap,
    backingAudioUrl,
    bgmDuckPercent,
    sourceAudioMode,
    mutedTracks.bgm,
  ]);

  const stageAspectDims: Record<DramaAspectRatio, { w: number; h: number }> = {
    '16:9': { w: 720, h: 405 },
    '9:16': { w: 232, h: 412 },
    '1:1': { w: 376, h: 376 },
    '4:5': { w: 312, h: 390 },
  };
  const stageDims = stageAspectDims[aspectRatio];

  const toggleTrackMute = (trackKey: string) =>
    setMutedTracks((prev) => ({ ...prev, [trackKey]: !prev[trackKey] }));

  return (
    <div className="kd-shell">
      <audio ref={audioRef} hidden />
      <audio ref={backingAudioRef} src={backingAudioUrl || undefined} preload="auto" hidden />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp4,.mkv,.mov,.avi,.webm,.wav,.mp3,.aac,.srt,.vtt,.ass"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleImportMediaFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* 1. Clean Unified Top Studio Header (Responsive Desktop / Laptop / Tablet / Mobile) */}
      <header className="editor-topbar editor-topbar-aurora kd-topbar-responsive">
        <div className="editor-topbar-left" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, justifySelf: 'start' }}>
          <CutToolLogo size={26} glow={false} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> <span className="editor-btn-label">Projects</span>
          </button>
          <span className="kd-topbar-title" style={{ fontWeight: 700, fontSize: 13.5, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 210 }}>
            {projectTitle}
          </span>
          <span className="badge editor-save-badge" style={{ color: '#8DE9B8', background: 'rgba(141, 233, 184, 0.1)' }}>
            ● Saved
          </span>
        </div>

        <div className="editor-topbar-center kd-topbar-center-badge" style={{ display: 'flex', alignItems: 'center', gap: 6, justifySelf: 'center' }}>
          <div className="kd-brand-capsule">
            <span className="kd-live-pulse-dot" />
            <Sparkles size={13} color="#9AF2C1" />
            <span className="kd-brand-capsule-text">KhmerDrama AI Studio</span>
            <span className="kd-brand-capsule-sub">Recap &amp; Auto Dub</span>
          </div>
        </div>

        <div className="editor-topbar-right" style={{ display: 'flex', alignItems: 'center', gap: 6, justifySelf: 'end' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm kd-hide-mobile"
            style={{ padding: '4px 8px', fontSize: 10.5, fontFamily: 'var(--mono)', gap: 5 }}
            onClick={() => {
              setCommandQuery('');
              setShowCommandPalette(true);
            }}
            title="Smart Command Palette (Ctrl+K)"
          >
            <Search size={12} color="#9AF2C1" />
            <span>⌘K</span>
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAiSettingsModal(true)} title="AI Settings">
            <Settings size={13} color={capabilities?.geminiConfigured ? '#9AF2C1' : '#94A3B8'} /> <span className="editor-btn-label">AI Settings</span>
          </button>
          {onSendToVideoEditor && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handlePushToVideoEditor} title="Video Editor">
              <Film size={13} color="#BCA6FF" /> <span className="editor-btn-label">Video Editor</span>
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowExportModal(true)}>
            <Download size={14} /> Export
          </button>
        </div>
      </header>

      {/* 2. Responsive Workspace Body (3-Pane on Desktop/Laptop · Full-Width Active Pane on Tablet/Mobile) */}
      {(!isCompactViewport || mobilePane !== 'timeline') && (
      <div className="kd-workspace-body">
        {/* Left Symmetrical Creative Dock */}
        {!bigPreview && (!isCompactViewport || mobilePane === 'left') && (
          <aside className="capcut-browser kd-left-dock">
            <div className="capcut-ribbon">
              {LEFT_RIBBON_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`capcut-ribbon-btn${leftTab === t.id ? ' active' : ''}`}
                  onClick={() => setLeftTab(t.id)}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <div className="kd-sidebar-scroll">
              {/* MEDIA IMPORT */}
              {leftTab === 'media' && (
                <>
                  <label
                    className="upload-dropzone"
                    style={{ padding: '16px 12px', textAlign: 'center', cursor: 'pointer', borderRadius: 15 }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleImportMediaFiles(e.dataTransfer.files);
                    }}
                  >
                    <input
                      type="file"
                      multiple
                      hidden
                      accept=".mp4,.mkv,.mov,.avi,.webm,.wav,.mp3,.aac,.srt,.ass,.vtt"
                      onChange={(e) => void handleImportMediaFiles(e.target.files)}
                    />
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        background: 'rgba(154, 242, 193, 0.14)',
                        border: '1px solid rgba(154, 242, 193, 0.3)',
                        display: 'grid',
                        placeItems: 'center',
                        margin: '0 auto 8px',
                      }}
                    >
                      <Upload size={17} color="#9AF2C1" />
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#F8FAFC' }}>Import Drama Video or SRT</div>
                    <div style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 3 }}>
                      Drop MP4, MKV, WebM or click to browse
                    </div>
                  </label>

                  {/* Clean Compact Source Card */}
                  <div className="studio-card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: videoFileUrl ? '#34D399' : '#475569',
                            boxShadow: videoFileUrl ? '0 0 8px rgba(52,211,153,0.7)' : 'none',
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ fontWeight: 700, fontSize: 12.5, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {videoFileName}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                        <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10, padding: '2px 6px' }}>
                          {formatClockShort(mediaDurationMs)}
                        </span>
                        {(videoFileUrl || segments.length > 0 || recapSegments.length > 0) && (
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            title="Clear video, subtitles, and timeline"
                            onClick={handleClearEverything}
                          >
                            <Trash2 size={12} color="#FCA5A5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: '#94A3B8' }}>
                      {isUploadingMedia
                        ? 'Uploading & inspecting with FFprobe…'
                        : mediaProbe
                          ? `${mediaProbe.width}×${mediaProbe.height} · ${mediaProbe.fps || 30}fps · ${(mediaProbe.sizeBytes / 1024 / 1024).toFixed(1)} MB`
                          : 'Import a video above to start AI processing'}
                    </div>
                    {videoFileUrl && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 10.5, padding: '5px 8px' }}
                          disabled={isRunningPipeline}
                          onClick={() => void handleTranscribeVideoChinese()}
                          title="Run Step 02 AI Transcription & Khmer Translation"
                        >
                          <Mic size={11} color="#9AF2C1" /> Transcribe
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 10.5, padding: '5px 8px' }}
                          disabled={isRunningPipeline}
                          onClick={() => void handleAnalyzeVideoScenes()}
                          title="Run Step 03 Parallel Audio + Visual Scene Analysis"
                        >
                          <Film size={11} color="#BCA6FF" /> Analyze Scenes
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Sleek AI Processing Pipeline Card */}
                  <div className={`kd-pipeline-card${isRunningPipeline ? ' is-active-run' : ''}`} style={{ marginTop: 2 }}>
                    {/* Card Header */}
                    <div
                      style={{
                        padding: '11px 12px',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#F8FAFC' }}>
                          <Sparkles size={13} color="#9AF2C1" />
                          AI Processing Pipeline
                        </span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontFamily: 'var(--mono)',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: pipelineProgress.percent === 100 ? 'rgba(52, 211, 153, 0.18)' : 'rgba(154, 242, 193, 0.12)',
                            border: '1px solid rgba(154, 242, 193, 0.28)',
                            color: pipelineProgress.percent === 100 ? '#34D399' : '#9AF2C1',
                          }}
                        >
                          {pipelineProgress.completedCount}/10 · {pipelineProgress.percent}%
                        </span>
                      </div>
                      {/* 10-Segment Glowing Pipeline Health Bar */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 3 }}>
                        {TEN_STEP_PIPELINE_DEFS.map((d) => {
                          const sNorm = normalizeLegacyStatus(pipelineSteps[d.step]?.status);
                          const segBg =
                            sNorm === 'COMPLETED'
                              ? 'linear-gradient(90deg, #34D399, #9AF2C1)'
                              : sNorm === 'RUNNING'
                                ? 'linear-gradient(90deg, #38BDF8, #9AF2C1)'
                                : sNorm === 'FAILED'
                                  ? '#F87171'
                                  : sNorm === 'REVIEW_REQUIRED' || sNorm === 'STALE'
                                    ? '#FBBF24'
                                    : 'rgba(255, 255, 255, 0.08)';
                          return (
                            <span
                              key={d.step}
                              title={`${d.code}. ${d.title} (${sNorm})`}
                              style={{
                                height: 5,
                                borderRadius: 999,
                                background: segBg,
                                boxShadow:
                                  sNorm === 'COMPLETED'
                                    ? '0 0 8px rgba(52, 211, 153, 0.45)'
                                    : sNorm === 'RUNNING'
                                      ? '0 0 10px rgba(56, 189, 248, 0.7)'
                                      : 'none',
                                transition: 'background 220ms ease',
                              }}
                            />
                          );
                        })}
                      </div>

                      {/* Run All / Pause / Cancel Controls */}
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1, fontSize: 10.5 }}
                          disabled={isRunningPipeline}
                          onClick={() => {
                            const firstPending =
                              TEN_STEP_PIPELINE_DEFS.find(
                                (d) => normalizeLegacyStatus(pipelineSteps[d.step]?.status) !== 'COMPLETED'
                              )?.step ?? 1;
                            void handleRunAllPipelineSteps(firstPending);
                          }}
                        >
                          {isRunningPipeline ? <Loader2 size={11} className="spin" /> : <Play size={11} />}
                          {pipelineProgress.completedCount > 0 && pipelineProgress.completedCount < 10
                            ? 'Resume All'
                            : 'Run All'}
                        </button>
                        {isRunningPipeline ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: 10.5 }}
                              onClick={() => {
                                const next = !pipelinePausedRef.current;
                                pipelinePausedRef.current = next;
                                setIsPipelinePaused(next);
                                flashToast(next ? 'Paused after current step' : 'Resumed pipeline');
                              }}
                            >
                              {isPipelinePaused ? 'Resume' : 'Pause'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: 10.5, color: '#FCA5A5' }}
                              onClick={() => {
                                pipelineCancelledRef.current = true;
                                pipelinePausedRef.current = false;
                                setIsPipelinePaused(false);
                              }}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 10 }}
                            onClick={() => setShowWorkflowLogs((v) => !v)}
                          >
                            {showWorkflowLogs ? 'Hide Log' : 'Console'}
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10, color: '#94A3B8' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={stopAtScriptReview}
                            onChange={(e) => setStopAtScriptReview(e.target.checked)}
                          />
                          Pause at Step 05 Review
                        </label>
                        <span style={{ fontFamily: 'var(--mono)' }}>
                          {pipelineProgress.estimatedRemainingSec > 0 ? `~${pipelineProgress.estimatedRemainingSec}s` : 'Done'}
                        </span>
                      </div>
                    </div>

                    {showWorkflowLogs && (
                      <div
                        style={{
                          padding: '8px 10px',
                          maxHeight: 110,
                          overflowY: 'auto',
                          fontFamily: 'var(--mono)',
                          fontSize: 9.5,
                          color: '#94A3B8',
                          background: 'rgba(6, 9, 15, 0.9)',
                          borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
                        }}
                      >
                        {logs.map((l, idx) => (
                          <div key={idx}>{l}</div>
                        ))}
                      </div>
                    )}

                    {/* Clean Hairline-Divided 10-Step Rows */}
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {TEN_STEP_PIPELINE_DEFS.map((def, idx) => {
                        const st = pipelineSteps[def.step] || {
                          status: 'PENDING' as const,
                          outputFiles: [],
                          outputUrls: [],
                          summary: '',
                        };
                        const depCheck = validatePipelineStepDependencies(def.step, pipelineSteps, {
                          hasVideo: Boolean(videoFileUrl && videoFileUrl.includes('/uploads/media/')),
                          hasRecapBeats: recapSegments.length > 0,
                        });
                        const normStatus = normalizeLegacyStatus(st.status);
                        const displayStatus =
                          normStatus === 'PENDING' && depCheck.ok ? 'READY' : normStatus;
                        const isDone = displayStatus === 'COMPLETED';
                        const isRunning = displayStatus === 'RUNNING';
                        const isFailed = displayStatus === 'FAILED';
                        const isStale = displayStatus === 'STALE';
                        const isReview = displayStatus === 'REVIEW_REQUIRED';

                        const statusLabel = isDone
                          ? 'Done'
                          : isRunning
                            ? 'Live'
                            : isFailed
                              ? 'Failed'
                              : isReview
                                ? 'Review'
                                : isStale
                                  ? 'Stale'
                                  : displayStatus === 'READY'
                                    ? 'Ready'
                                    : 'Wait';

                        const statusColor = isDone
                          ? '#34D399'
                          : isRunning
                            ? '#5EEAD4'
                            : isFailed
                              ? '#FCA5A5'
                              : isReview || isStale
                                ? '#FDE68A'
                                : '#94A3B8';

                        const statusBg = isDone
                          ? 'rgba(16, 185, 129, 0.14)'
                          : isRunning
                            ? 'rgba(56, 189, 248, 0.18)'
                            : isFailed
                              ? 'rgba(239, 68, 68, 0.16)'
                              : isReview || isStale
                                ? 'rgba(245, 158, 11, 0.16)'
                                : 'rgba(255, 255, 255, 0.04)';

                        return (
                          <div
                            key={def.step}
                            className={`kd-step-row${isRunning ? ' is-running' : isDone ? ' is-done' : isFailed ? ' is-failed' : ''}`}
                            style={{
                              position: 'relative',
                              padding: '8px 10px 8px 12px',
                              borderBottom:
                                idx < TEN_STEP_PIPELINE_DEFS.length - 1
                                  ? '1px solid rgba(255, 255, 255, 0.055)'
                                  : 'none',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 5,
                            }}
                          >
                            {/* Connected vertical progress rail linking Step 01 -> Step 10 */}
                            {idx < TEN_STEP_PIPELINE_DEFS.length - 1 && (
                              <span
                                aria-hidden="true"
                                style={{
                                  position: 'absolute',
                                  left: 21,
                                  top: 26,
                                  bottom: -10,
                                  width: 2,
                                  borderRadius: 99,
                                  background: isDone
                                    ? 'linear-gradient(180deg, rgba(52, 211, 153, 0.65), rgba(52, 211, 153, 0.2))'
                                    : 'rgba(255, 255, 255, 0.07)',
                                  pointerEvents: 'none',
                                }}
                              />
                            )}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <span
                                  className={`kd-step-node${isRunning ? ' is-running' : isDone ? ' is-done' : ''}`}
                                  style={{
                                    width: 20,
                                    height: 20,
                                    borderRadius: '50%',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                    position: 'relative',
                                    zIndex: 1,
                                    background: isDone
                                      ? 'rgba(16, 185, 129, 0.22)'
                                      : isRunning
                                        ? 'rgba(56, 189, 248, 0.24)'
                                        : isFailed
                                          ? 'rgba(239, 68, 68, 0.2)'
                                          : 'rgba(15, 23, 42, 0.9)',
                                    border: `1px solid ${
                                      isDone
                                        ? 'rgba(52, 211, 153, 0.65)'
                                        : isRunning
                                          ? 'rgba(94, 234, 212, 0.85)'
                                          : isFailed
                                            ? 'rgba(248, 113, 113, 0.65)'
                                            : 'rgba(255, 255, 255, 0.14)'
                                    }`,
                                  }}
                                >
                                  {isDone ? (
                                    <CheckCircle2 size={12} color="#34D399" />
                                  ) : isRunning ? (
                                    <Loader2 size={11} color="#5EEAD4" className="spin" />
                                  ) : isFailed || isReview || isStale ? (
                                    <AlertTriangle size={11} color={statusColor} />
                                  ) : (
                                    <span style={{ fontSize: 8.5, fontFamily: 'var(--mono)', fontWeight: 700, color: '#64748B' }}>
                                      {def.code}
                                    </span>
                                  )}
                                </span>
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: isRunning || isDone ? 600 : 500,
                                    color: isRunning ? '#FFFFFF' : isDone ? '#F1F5F9' : '#CBD5E1',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {def.title}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                                <span
                                  style={{
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    fontFamily: 'var(--mono)',
                                    color: statusColor,
                                    background: statusBg,
                                    border: `1px solid ${statusColor}33`,
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                  }}
                                >
                                  {statusLabel}
                                </span>
                                {def.step === 2 && isDone && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ padding: '1px 5px', fontSize: 9.5 }}
                                    onClick={() => setLeftTab('subtitles')}
                                    title="Inspect real Chinese ASR & Khmer subtitles"
                                  >
                                    Subs
                                  </button>
                                )}
                                {def.step === 3 && isDone && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ padding: '1px 5px', fontSize: 9.5 }}
                                    onClick={() => setRightTab('scenes')}
                                    title="Inspect real Gemini Multimodal visual scenes & OCR"
                                  >
                                    Scenes
                                  </button>
                                )}
                                {def.manualReview && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ padding: '1px 5px', fontSize: 9.5 }}
                                    onClick={() => setRightTab('script')}
                                    title="Edit Khmer recap script"
                                  >
                                    Edit
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 6,
                                    background: isFailed || isReview ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)',
                                    color: isFailed ? '#FCA5A5' : isReview ? '#FDE68A' : '#CBD5E1',
                                  }}
                                  disabled={isRunningPipeline}
                                  title={depCheck.ok ? `Run Step ${def.code}` : depCheck.reason}
                                  onClick={() => {
                                    if (def.step === 1 && !videoFileUrl) {
                                      fileInputRef.current?.click();
                                      return;
                                    }
                                    setIsRunningPipeline(true);
                                    void handleRunSinglePipelineStep(def.step).finally(() =>
                                      setIsRunningPipeline(false)
                                    );
                                  }}
                                >
                                  {isFailed || isStale ? <RefreshCw size={11} /> : <Play size={10} />}
                                </button>
                              </div>
                            </div>

                            {/* Active Step Animated Aurora Progress Bar */}
                            {isRunning && (
                              <div style={{ paddingLeft: 28, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <div className="kd-render-shimmer-track">
                                  <div className="kd-render-shimmer-bar" />
                                </div>
                                <div style={{ fontSize: 10.5, color: '#A7F3D0' }}>
                                  {pipelineMessage || `Processing ${def.title}…`}
                                </div>
                              </div>
                            )}

                            {/* Completed Artifacts / Error Details */}
                            {isDone && st.outputUrls.length > 0 && (
                              <div style={{ paddingLeft: 22, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
                                {st.outputFiles.map((fname, fIdx) => {
                                  const rawArtifactUrl = st.outputUrls[fIdx] || '';
                                  const isDownloadableExport = def.step === 10 && rawArtifactUrl.startsWith('/uploads/');
                                  return (
                                    <a
                                      key={fname}
                                      href={
                                        isDownloadableExport
                                          ? buildForcedDownloadUrl(rawArtifactUrl, fname)
                                          : `${API_BASE_URL}${rawArtifactUrl}`
                                      }
                                      {...(isDownloadableExport ? { download: fname } : { target: '_blank', rel: 'noreferrer' })}
                                      style={{
                                        fontSize: 9.5,
                                        fontFamily: 'var(--mono)',
                                        padding: '1px 6px',
                                        borderRadius: 5,
                                        background: 'rgba(34, 197, 94, 0.14)',
                                        color: '#86EFAC',
                                        textDecoration: 'none',
                                      }}
                                    >
                                      {isDownloadableExport ? `↓ ${fname}` : fname}
                                    </a>
                                  );
                                })}
                                {typeof st.durationMs === 'number' && st.durationMs > 0 && (
                                  <span style={{ fontSize: 9.5, fontFamily: 'var(--mono)', color: '#64748B' }}>
                                    {(st.durationMs / 1000).toFixed(1)}s
                                  </span>
                                )}
                                {showWorkflowLogs && st.provider && (
                                  <span style={{ fontSize: 9, fontFamily: 'var(--mono)', color: '#64748B', width: '100%' }}>
                                    {st.provider}{st.model ? ` · ${st.model}` : ''}{st.artifactVersionId ? ` (${st.artifactVersionId})` : ''}
                                  </span>
                                )}
                              </div>
                            )}

                            {isFailed && st.error && (
                              <div style={{ paddingLeft: 22, fontSize: 10, color: '#FCA5A5' }}>
                                {st.error}
                              </div>
                            )}
                            {(isReview || isStale) && st.summary && (
                              <div style={{ paddingLeft: 22, fontSize: 10, color: '#FDE68A' }}>
                                {st.summary}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* EPISODES & PRESETS */}
              {leftTab === 'episodes' && (
                <>
                  <div>
                    <label className="prop-field-label">Active Series Name</label>
                    <input className="input" value={seriesName} onChange={(e) => setSeriesName(e.target.value)} />
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#F4C56B', letterSpacing: '0.04em' }}>
                    ISOLATED DEMO TEMPLATES (NON-PRODUCTION)
                  </div>
                  {[
                    { title: 'The Hidden Heir · 隐藏继承人 Ep.01', series: 'The Hidden Heir', style: 'Cinematic' as DramaNarrationStyle, voice: 'km-KH-PisethNeural' },
                    { title: 'Imperial Palace Secret · 宫廷秘事 Ep.12', series: 'Imperial Palace Secret', style: 'Historical' as DramaNarrationStyle, voice: 'km-KH-SreymomNeural' },
                    { title: 'CEO Secret Contract · 总裁契约 Ep.05', series: 'CEO Secret Contract', style: 'Romance' as DramaNarrationStyle, voice: 'km-KH-PisethNeural' },
                  ].map((ep) => (
                    <button
                      key={ep.title}
                      type="button"
                      className="studio-card"
                      style={{ textAlign: 'left', padding: 10, display: 'flex', flexDirection: 'column', gap: 4 }}
                      onClick={() => {
                        setProjectTitle(ep.title);
                        setSeriesName(ep.series);
                        setNarrationStyle(ep.style);
                        setSelectedVoice(ep.voice);
                        if (!videoFileUrl) setVideoFileName('No video imported yet (preset script)');
                        setSegments(SAMPLE_DRAMA_SEGMENTS);
                        setRecapSegments(SAMPLE_DRAMA_RECAP);
                        flashToast(`Loaded "${ep.title}"`);
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC' }}>{ep.title}</span>
                      <span style={{ fontSize: 10.5, color: '#9AF2C1' }}>{ep.style} · {ep.voice === 'km-KH-SreymomNeural' ? 'Sreymom' : 'Piseth'}</span>
                    </button>
                  ))}

                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginTop: 4 }}>RECAP vs DUBBING</div>
                  <div className="studio-card" style={{ padding: 8, fontSize: 10.5 }}>
                    {DRAMA_MODE_COMPARISON.slice(0, 6).map((row) => (
                      <div key={row.featureKh} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <span style={{ fontFamily: "'Noto Sans Khmer', var(--sans)" }}>{row.featureKh}</span>
                        <span style={{ color: '#9AF2C1' }}>{row.recap} / {row.dubbing}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* ZERO-DRIFT SUBTITLES */}
              {leftTab === 'subtitles' && (
                <>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input
                        className="input"
                        value={subSearch}
                        onChange={(e) => setSubSearch(e.target.value)}
                        placeholder="Filter subs…"
                        style={{ paddingLeft: 26, fontSize: 11.5 }}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isRunningPipeline}
                      onClick={() => void handleTranslateAllSubtitles()}
                      title="Batch Translate Chinese -> Khmer"
                    >
                      <Languages size={13} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, fontSize: 10.5 }}
                      disabled={!videoFileUrl || isAutoDubRunning || isRunningPipeline}
                      onClick={() => void handleRunOneClickAutoDub()}
                      title="1-Click Auto Dub: Backing Vocal Cut + ASR + Translate + Male/Female Voices"
                    >
                      {isAutoDubRunning ? <Loader2 size={11} className="spin" /> : <Sparkles size={11} />}
                      Auto Dub
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1, fontSize: 10.5 }}
                      disabled={segments.length === 0 || isSynthesizingVoices}
                      onClick={() => void handleRunAutoVoice()}
                      title="Analyze video scenes & audio to detect Male (Piseth) vs Female (Sreymom) speakers"
                    >
                      {isSynthesizingVoices ? <Loader2 size={11} className="spin" /> : <Mic size={11} />}
                      Male / Female
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1, fontSize: 10 }}
                      onClick={() => {
                        if (selectedSubIds.length === segments.length && segments.length > 0) {
                          setSelectedSubIds([]);
                        } else {
                          setSelectedSubIds(segments.map((s) => s.id));
                        }
                      }}
                    >
                      {selectedSubIds.length === segments.length && segments.length > 0 ? 'Unselect All' : 'Select All'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1, fontSize: 10, color: '#FCA5A5' }}
                      disabled={selectedSubIds.length === 0}
                      onClick={() => {
                        const toRemove = new Set(selectedSubIds);
                        setSegments((prev) => prev.filter((s) => !toRemove.has(s.id)));
                        setSelectedSubIds([]);
                        flashToast(`Deleted ${toRemove.size} selected subtitle(s).`);
                      }}
                    >
                      <Trash2 size={10} /> Del ({selectedSubIds.length})
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 10, color: '#F87171', padding: '3px 6px' }}
                      disabled={segments.length === 0}
                      onClick={() => {
                        setSegments([]);
                        setSelectedSubIds([]);
                        flashToast('Cleared all subtitles.');
                      }}
                    >
                      Clear
                    </button>
                  </div>

                  {isAutoDubRunning && autoDubStatusText && (
                    <div style={{ padding: '6px 8px', borderRadius: 7, background: 'rgba(154,242,193,0.1)', border: '1px solid rgba(154,242,193,0.28)', fontSize: 10.5, color: '#9AF2C1' }}>
                      {autoDubStatusText}
                    </div>
                  )}

                  {/* Live Translation & Gender Coverage Bar */}
                  {segments.length > 0 && (() => {
                    const translatedCnt = segments.filter((s) => s.translated_text.trim().length > 0).length;
                    const femaleCnt = segments.filter((s) => (s.voice || '').toLowerCase().includes('sreymom')).length;
                    const maleCnt = segments.length - femaleCnt;
                    const pct = Math.round((translatedCnt / segments.length) * 100);
                    return (
                      <div style={{ padding: '6px 9px', borderRadius: 9, background: 'rgba(8, 12, 22, 0.78)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, fontFamily: 'var(--mono)' }}>
                          <span style={{ color: '#9AF2C1', fontWeight: 700 }}>Translated {translatedCnt}/{segments.length} ({pct}%)</span>
                          <span style={{ color: '#CBD5E1' }}>{maleCnt}♂ · {femaleCnt}♀</span>
                        </div>
                        <div style={{ height: 3.5, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 99, background: 'linear-gradient(90deg, #34D399, #9AF2C1)' }} />
                        </div>
                      </div>
                    );
                  })()}

                  {/* Male / Female / Suggested Filter Strip */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                    {([
                      { id: 'all', label: `All (${segments.length})` },
                      { id: 'suggested', label: `Sugg (${segments.filter((s) => s.voiceSuggested).length})` },
                      { id: 'male', label: 'Male' },
                      { id: 'female', label: 'Female' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`kd-dur-pill${subVoiceFilter === f.id ? ' active' : ''}`}
                        style={{ fontSize: 9.5, padding: '4px 2px' }}
                        onClick={() => setSubVoiceFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {segments
                    .filter((s) => {
                      if (subVoiceFilter === 'suggested' && !s.voiceSuggested) return false;
                      if (subVoiceFilter === 'male' && (s.voice || '').toLowerCase().includes('sreymom')) return false;
                      if (subVoiceFilter === 'female' && !(s.voice || '').toLowerCase().includes('sreymom')) return false;
                      const q = subSearch.trim().toLowerCase();
                      return !q || s.source_text.toLowerCase().includes(q) || s.translated_text.toLowerCase().includes(q);
                    })
                    .map((seg) => {
                      const fit = computeAudioDurationFit(seg.end_ms - seg.start_ms, Math.max(1000, seg.translated_text.length * 65));
                      const isSubSelected = selectedSubIds.includes(seg.id);
                      const isLiveActiveSub = activeSubtitle?.id === seg.id;
                      const isFemale = (seg.voice || '').toLowerCase().includes('sreymom');
                      return (
                        <div
                          key={seg.id}
                          className="studio-card"
                          style={{
                            padding: 9,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                            borderColor: isLiveActiveSub
                              ? 'rgba(154, 242, 193, 0.75)'
                              : isSubSelected
                                ? 'rgba(188, 166, 255, 0.7)'
                                : undefined,
                            boxShadow: isLiveActiveSub
                              ? 'inset 3px 0 0 #9AF2C1, 0 8px 22px rgba(52, 211, 153, 0.14)'
                              : undefined,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, fontFamily: 'var(--mono)' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#9AF2C1', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={isSubSelected}
                                onChange={(e) => {
                                  setSelectedSubIds((prev) =>
                                    e.target.checked
                                      ? [...prev, seg.id]
                                      : prev.filter((id) => id !== seg.id)
                                  );
                                }}
                              />
                              <span
                                onClick={(ev) => {
                                  ev.preventDefault();
                                  seekToMs(seg.start_ms);
                                }}
                                title="Click to jump video to this timestamp"
                                style={{ textDecoration: 'underline', textDecorationColor: 'rgba(154,242,193,0.35)' }}
                              >
                                #{seg.id} · {formatClockShort(seg.start_ms)}
                              </span>
                              {seg.voiceSuggested && (
                                <span
                                  title={seg.speakerEvidence || 'Suggested gender — confirm Male or Female'}
                                  style={{
                                    fontSize: 8.5,
                                    padding: '1px 4px',
                                    borderRadius: 4,
                                    background: 'rgba(245, 158, 11, 0.18)',
                                    border: '1px solid rgba(245, 158, 11, 0.45)',
                                    color: '#FCD34D',
                                  }}
                                >
                                  Suggested
                                </span>
                              )}
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span style={{ color: seg.status === 'valid' ? '#8DE9B8' : '#F4C56B' }}>
                                {seg.status === 'valid' ? '✓' : '⚠'} {fit.atempo}x
                              </span>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 20, height: 20 }}
                                title="Delete subtitle"
                                onClick={() => handleDeleteSubtitleById(seg.id)}
                              >
                                <X size={11} color="#FCA5A5" />
                              </button>
                            </div>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{seg.source_text}</div>
                          <textarea
                            className="input"
                            rows={2}
                            style={{ fontSize: 11.5, fontFamily: "'Noto Sans Khmer', var(--sans)", padding: '5px 7px' }}
                            value={seg.translated_text}
                            onChange={(e) => {
                              const val = e.target.value;
                              const check = validateKhmerSegment(seg.source_text, val);
                              setSegments((prev) =>
                                prev.map((it) =>
                                  it.id === seg.id
                                    ? { ...it, translated_text: val, status: check.valid ? 'valid' : 'needs_review', warnings: check.warnings }
                                    : it
                                )
                              );
                            }}
                          />
                          {/* Male (Piseth) / Female (Sreymom) Voice Selector + Audition Play */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <select
                              className={`sd-voice-select ${isFemale ? 'female' : 'male'}`}
                              value={isFemale ? 'km-KH-SreymomNeural' : 'km-KH-PisethNeural'}
                              title={seg.speakerEvidence || 'Select Male (Piseth) or Female (Sreymom)'}
                              onChange={(e) => {
                                const nextVoice = e.target.value;
                                const nextFemale = nextVoice.includes('Sreymom');
                                setSegments((prev) =>
                                  prev.map((it) =>
                                    it.id === seg.id
                                      ? {
                                          ...it,
                                          voice: nextVoice,
                                          gender: nextFemale ? 'female' : 'male',
                                          speaker: nextFemale ? 'Sreymom' : 'Piseth',
                                          voiceSuggested: false,
                                          voiceConfidence: 1,
                                          speakerEvidence: 'Confirmed by user',
                                        }
                                      : it
                                  )
                                );
                                if (seg.translated_text.trim()) {
                                  void apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
                                    text: seg.translated_text.trim(),
                                    voice: nextVoice,
                                    rate: directorPlan.ratePercent,
                                  })
                                    .then((r) => {
                                      if (r.data?.audioUrl) {
                                        setSegmentAudioMap((prev) => ({
                                          ...prev,
                                          [seg.id]: `${API_BASE_URL}${r.data.audioUrl}`,
                                        }));
                                      }
                                    })
                                    .catch(() => {});
                                }
                              }}
                            >
                              <option value="km-KH-PisethNeural">
                                {seg.voiceSuggested && !isFemale ? '♂ Piseth?' : '♂ Piseth (Male)'}
                              </option>
                              <option value="km-KH-SreymomNeural">
                                {seg.voiceSuggested && isFemale ? '♀ Sreymom?' : '♀ Sreymom (Female)'}
                              </option>
                            </select>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 24, height: 24, borderRadius: 6, background: 'rgba(255,255,255,0.06)' }}
                              disabled={ttsLoadingId === `seg-${seg.id}` || !seg.translated_text.trim()}
                              onClick={() =>
                                void handleSynthesizePreview(
                                  `seg-${seg.id}`,
                                  seg.translated_text || seg.source_text,
                                  seg.voice || selectedVoice
                                )
                              }
                              title="Play Khmer voice for this line"
                            >
                              {ttsLoadingId === `seg-${seg.id}` ? <Loader2 size={11} className="spin" /> : <Play size={11} />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </>
              )}

              {/* CHARACTERS GLOSSARY */}
              {leftTab === 'chars' && (
                <>
                  <form onSubmit={(e) => void handleAddGlossaryEntry(e)} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <input className="input" value={newZh} onChange={(e) => setNewZh(e.target.value)} placeholder="Chinese (林凡)" style={{ fontSize: 11.5 }} />
                      <input className="input" value={newKm} onChange={(e) => setNewKm(e.target.value)} placeholder="Khmer (លីន ហ្វាន)" style={{ fontSize: 11.5 }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <input className="input" value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="Role" style={{ fontSize: 11.5 }} />
                      <select className="select" value={newGender} onChange={(e) => setNewGender(e.target.value as 'male' | 'female' | 'neutral')} style={{ fontSize: 11.5 }}>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="neutral">Neutral</option>
                      </select>
                    </div>
                    <select className="select" value={newVoice} onChange={(e) => setNewVoice(e.target.value)} style={{ fontSize: 11.5 }}>
                      {KHMER_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                    </select>
                    <button type="submit" className="btn btn-primary btn-sm">
                      <Plus size={13} /> Save to Series Glossary
                    </button>
                  </form>

                  {glossary.map((g) => {
                    const isFemChar = g.gender === 'female' || g.voice.toLowerCase().includes('sreymom');
                    return (
                      <div key={g.id} className="studio-card" style={{ padding: 9, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 8,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 12,
                              fontWeight: 800,
                              flexShrink: 0,
                              background: isFemChar ? 'rgba(139, 92, 246, 0.2)' : 'rgba(16, 185, 129, 0.2)',
                              border: `1px solid ${isFemChar ? 'rgba(188, 166, 255, 0.45)' : 'rgba(154, 242, 193, 0.45)'}`,
                              color: isFemChar ? '#DDD6FE' : '#9AF2C1',
                            }}
                          >
                            {isFemChar ? '♀' : '♂'}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {g.zh} → <span style={{ color: '#9AF2C1' }}>{g.km}</span>
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {g.role || 'Character'} · {isFemChar ? 'Sreymom' : 'Piseth'}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            title={`Hear AI say "${g.km}"`}
                            onClick={() => void handleSayWordOrPhrase(g.km, g.voice || resolvedDefaultVoice)}
                          >
                            <Volume2 size={11} color="#9AF2C1" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            title="Delete character"
                            onClick={() => {
                              void fetch(`${API_BASE_URL}/api/drama/glossary/${encodeURIComponent(g.id)}`, { method: 'DELETE' });
                              setGlossary((prev) => prev.filter((it) => it.id !== g.id));
                            }}
                          >
                            <Trash2 size={11} color="#FCA5A5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {/* VOICE STUDIO */}
              {leftTab === 'voice' && (
                <>
                  <div className="studio-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#9AF2C1', letterSpacing: '0.04em' }}>KHMER VOICE LAB</span>
                      <span style={{ fontSize: 9.5, fontFamily: 'var(--mono)', color: '#94A3B8' }}>Edge Neural TTS</span>
                    </div>
                    <textarea
                      className="input"
                      rows={3}
                      style={{ fontFamily: "'Noto Sans Khmer', 'Kantumruy Pro', sans-serif", fontSize: 12, letterSpacing: 0 }}
                      value={voiceTestText}
                      onChange={(e) => setVoiceTestText(e.target.value)}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {[
                        { tag: 'Action', txt: 'នៅពេលនោះ សង្គ្រាមដ៏ខ្លាំងក្លាបានផ្ទុះឡើងភ្លាមៗ!' },
                        { tag: 'Romance', txt: 'ទោះបីឆ្លងកាត់ឧបសគ្គប៉ុណ្ណា ក៏ពួកគេនៅតែមិនបោះបង់គ្នាឡើយ។' },
                        { tag: 'Suspense', txt: 'ប៉ុន្តែអាថ៌កំបាំងពិតប្រាកដ ទើបតែចាប់ផ្តើមបើកកកាយប៉ុណ្ណោះ!' },
                      ].map((sample) => (
                        <button
                          key={sample.tag}
                          type="button"
                          className="kd-dur-pill"
                          style={{ padding: '2px 8px', height: 22, fontSize: 9.5 }}
                          onClick={() => setVoiceTestText(sample.txt)}
                        >
                          {sample.tag}
                        </button>
                      ))}
                    </div>
                  </div>
                  {KHMER_VOICES.map((v) => {
                    const isFem = v.id.toLowerCase().includes('sreymom');
                    const isSelected = selectedVoice === v.id;
                    return (
                      <div key={v.id} className="studio-card" style={{ padding: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderColor: isSelected ? 'rgba(154,242,193,0.55)' : undefined }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 10,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 14,
                              fontWeight: 800,
                              background: isFem ? 'rgba(139, 92, 246, 0.22)' : 'rgba(16, 185, 129, 0.22)',
                              border: `1px solid ${isFem ? 'rgba(188, 166, 255, 0.45)' : 'rgba(154, 242, 193, 0.45)'}`,
                              color: isFem ? '#DDD6FE' : '#9AF2C1',
                              flexShrink: 0,
                            }}
                          >
                            {isFem ? '♀' : '♂'}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC' }}>{isFem ? 'Sreymom Neural' : 'Piseth Neural'}</div>
                            <div style={{ fontSize: 10, color: '#94A3B8' }}>{isFem ? 'Female · Soft & Clear' : 'Male · Deep & Natural'}</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: 10 }}
                            disabled={ttsLoadingId === v.id}
                            onClick={() =>
                              void handleSynthesizePreview(
                                v.id,
                                buildTriTextRepresentation(voiceTestText, allPronunciationRules).ttsPronunciationText,
                                v.id
                              )
                            }
                          >
                            {ttsLoadingId === v.id ? <Loader2 size={11} className="spin" /> : <Volume2 size={11} color="#9AF2C1" />}
                            Play
                          </button>
                          <button
                            type="button"
                            className={isSelected ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                            style={{ padding: '4px 7px', fontSize: 10 }}
                            onClick={() => {
                              setSelectedVoice(v.id);
                              flashToast(`Default voice set to ${isFem ? '♀ Sreymom' : '♂ Piseth'}`);
                            }}
                          >
                            {isSelected ? 'Active' : 'Use'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {/* BATCH QUEUE */}
              {leftTab === 'batch' && (
                <>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() =>
                        setBatchJobs((prev) => [
                          ...prev,
                          {
                            id: `job-${Date.now()}`,
                            title: `${seriesName} · Ep.0${prev.length + 1}`,
                            seriesName,
                            mode: 'recap',
                            status: 'queued',
                            progress: 0,
                            stageLabel: 'Queued',
                            estimatedCostUsd: 0.05,
                          },
                        ])
                      }
                    >
                      <Plus size={12} /> Add Ep
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => void handleRunBatchQueue()}>
                      <Play size={12} /> Run Queue
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const merged = mergeMultiEpisodeSegments(
                        batchJobs.slice(0, 4).map((_j, idx) => ({
                          episodeLabel: `Ep.0${idx + 1}`,
                          durationMs: 22000,
                          segments: SAMPLE_DRAMA_SEGMENTS,
                        }))
                      );
                      setProjectTitle(`${seriesName} · Combined ${Math.min(4, batchJobs.length)}-Ep Recap`);
                      setSegments(merged.combinedSegments);
                      setMediaDurationMs(merged.totalDurationMs);
                      flashToast(`Combined ${Math.min(4, batchJobs.length)} episodes into 1 Recap!`);
                    }}
                  >
                    <Sparkles size={12} color="#9AF2C1" /> Combine Episodes Recap
                  </button>
                  {batchJobs.map((job) => (
                    <div key={job.id} className="studio-card" style={{ padding: 9, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.title}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{job.stageLabel}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        <span className="badge" style={{ fontSize: 9.5, color: job.status === 'completed' ? '#8DE9B8' : '#BCA6FF' }}>
                          {job.progress}%
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 22, height: 22 }}
                          title="Delete job"
                          onClick={() => setBatchJobs((prev) => prev.filter((j) => j.id !== job.id))}
                        >
                          <Trash2 size={11} color="#FCA5A5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* SETUP & ENGINE */}
              {leftTab === 'setup' && (
                <>
                  <div>
                    <label className="prop-field-label">ASR Provider</label>
                    <select className="select" value={asrMode} onChange={(e) => setAsrMode(e.target.value as 'local-first' | 'cloud-groq' | 'local-only')}>
                      <option value="local-first">Local-First (SenseVoice / Whisper)</option>
                      <option value="local-only">Strict Local-Only</option>
                      <option value="cloud-groq">Cloud Groq Whisper</option>
                    </select>
                  </div>
                  <div>
                    <label className="prop-field-label">Hardware Encoder</label>
                    <select className="select" value={encoderChoice} onChange={(e) => setEncoderChoice(e.target.value as 'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264')}>
                      <option value="h264_nvenc">NVIDIA NVENC</option>
                      <option value="h264_qsv">Intel QSV</option>
                      <option value="h264_amf">AMD AMF</option>
                      <option value="libx264">CPU libx264</option>
                    </select>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
                    <input type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
                    Allow explicit cloud fallback
                  </label>
                  {capabilities && (
                    <div className="studio-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#9AF2C1', letterSpacing: '0.04em' }}>ENGINE DIAGNOSTICS</span>
                        <span style={{ fontSize: 9.5, fontFamily: 'var(--mono)', color: '#94A3B8' }}>
                          {capabilities.system.cpuCount}c · {capabilities.system.totalRamGb}GB
                        </span>
                      </div>
                      {[
                        { label: 'FFmpeg Video', ok: capabilities.ffmpegAvailable, val: capabilities.ffmpegAvailable ? 'Ready' : 'Missing' },
                        { label: 'Faster-Whisper', ok: capabilities.fasterWhisperAvailable, val: capabilities.fasterWhisperAvailable ? 'Local ASR' : 'Missing' },
                        { label: 'Edge-TTS Khmer', ok: capabilities.edgeTtsAvailable, val: capabilities.edgeTtsAvailable ? 'Neural' : 'Missing' },
                        { label: 'AI SFX UVR-MDX', ok: Boolean(capabilities.pythonVersion), val: '0% Speech' },
                        { label: 'Gemini Live AI', ok: capabilities.geminiConfigured, val: capabilities.geminiConfigured ? 'Connected' : 'No Key' },
                      ].map((row) => (
                        <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, padding: '3px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.025)' }}>
                          <span style={{ color: '#CBD5E1' }}>{row.label}</span>
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 9.5, fontWeight: 700, color: row.ok ? '#34D399' : '#FCA5A5' }}>
                            {row.ok ? '● ' : '○ '}{row.val}
                          </span>
                        </div>
                      ))}
                      <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 2, fontSize: 10.5 }} onClick={() => setShowAiSettingsModal(true)}>
                        <Settings size={11} color="#9AF2C1" /> Configure API Keys &amp; Models
                      </button>
                    </div>
                  )}
                  <div className="studio-card" style={{ padding: 8, maxHeight: 130, overflowY: 'auto', fontFamily: 'var(--mono)', fontSize: 10, color: '#94A3B8' }}>
                    {logs.map((l, i) => <div key={i}>{l}</div>)}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}

        {/* Center Cinematic Monitor */}
        {(!isCompactViewport || mobilePane === 'preview') && (
        <div className="studio-stage" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', overflow: 'hidden', position: 'relative' }}>
          {/* Flush 54px Horizon Header */}
          <div className="video-monitor-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div className="pill-tabs kd-segmented-tray">
                {(['9:16', '16:9', '1:1', '4:5'] as DramaAspectRatio[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    className={`pill-tab${aspectRatio === ar ? ' active' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 11, fontFamily: 'var(--mono)' }}
                    onClick={() => setAspectRatio(ar)}
                  >
                    {ar}
                  </button>
                ))}
              </div>
              <div className="video-dock-divider" />
              <button
                type="button"
                className={bigPreview ? 'btn btn-primary btn-sm' : 'icon-btn'}
                style={bigPreview ? { padding: '4px 8px', fontSize: 10.5 } : { width: 28, height: 28, borderRadius: 9 }}
                onClick={() => setBigPreview((v) => !v)}
                title={bigPreview ? 'Exit Big Preview (F)' : 'Big Preview (F)'}
              >
                {bigPreview ? <Minimize2 size={12} /> : <Maximize2 size={13} />}
                {bigPreview && 'Exit'}
              </button>
              <button
                type="button"
                className="icon-btn kd-hide-mobile"
                style={{ width: 28, height: 28, borderRadius: 9 }}
                onClick={() => setShowShortcutsModal(true)}
                title="Keyboard Shortcuts (?)"
              >
                <Keyboard size={13} color="#9AF2C1" />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginLeft: 'auto' }}>
              {previewVideoUrl && (
                <div className="pill-tabs kd-segmented-tray">
                  <button
                    type="button"
                    className={`pill-tab${previewModeSource === 'recap' ? ' active' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    onClick={() => setPreviewModeSource('recap')}
                    title={`Play generated cut-scene Recap Preview (${recapDurationMs > 0 ? formatClockShort(recapDurationMs) : 'preview.mp4'})`}
                  >
                    Recap
                  </button>
                  <button
                    type="button"
                    className={`pill-tab${previewModeSource === 'source' ? ' active' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    onClick={() => setPreviewModeSource('source')}
                    title={`Play original unedited source video (${formatClockShort(mediaDurationMs)})`}
                  >
                    Source
                  </button>
                  <button
                    type="button"
                    className={`pill-tab${previewModeSource === 'compare' ? ' active' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    onClick={() => setPreviewModeSource('compare')}
                    title="Side-by-side comparison: Original Source vs Cut Recap"
                  >
                    Compare
                  </button>
                </div>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '5px 10px', fontSize: 11 }}
                disabled={!videoFileUrl || isAutoDubRunning || isRunningPipeline}
                onClick={() => {
                  setLeftTab('subtitles');
                  void handleRunOneClickAutoDub();
                }}
                title="1-Click Auto Dub: Backing SFX Vocal Cut + Chinese ASR + Khmer Translate + Male/Female Voices"
              >
                {isAutoDubRunning ? <Loader2 size={12} className="spin" /> : <Mic size={12} color="#9AF2C1" />}
                {isAutoDubRunning ? 'Dubbing…' : 'Auto Dub'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ padding: '5px 11px', fontSize: 11 }}
                disabled={isRunningPipeline || isAutoDubRunning}
                onClick={() => void handleRunFullRecapPipeline()}
              >
                {isRunningPipeline ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                {isRunningPipeline ? 'Running…' : 'Generate Recap'}
              </button>
            </div>
          </div>

          {/* Sleek Live Processing HUD Banner OR Context-Aware Smart AI Coach Strip */}
          {isAnyAiJobActive ? (
            <div
              style={{
                width: '100%',
                padding: '7px 14px',
                background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.15), rgba(11, 17, 30, 0.96))',
                borderBottom: '1px solid rgba(154, 242, 193, 0.34)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 11.5, color: '#ECFDF5' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <span className="kd-render-dot" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                    {autoDubStatusText ||
                      pipelineMessage ||
                      (isFixingAllBeats
                        ? 'Smart AI fixing Khmer words & pronunciation across beats…'
                        : isExtractingBacking
                          ? 'AI UVR-MDX-Net separating pure SFX & BGM (0% speech)…'
                          : isRemovingChineseText
                            ? 'Cleaning hardcoded Chinese text/title with FFmpeg…'
                            : 'Processing AI Drama Studio pipeline…')}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'var(--mono)', fontSize: 10, color: '#94A3B8' }}>
                    <Clock size={11} color="#9AF2C1" />
                    {String(Math.floor(displayedElapsedSec / 60)).padStart(2, '0')}:{String(displayedElapsedSec % 60).padStart(2, '0')}
                  </span>
                  {isRunningPipeline && (
                    <>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, fontWeight: 700, color: '#9AF2C1' }}>
                        {pipelineProgress.completedCount}/10 ({pipelineProgress.percent}%)
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '2px 7px', fontSize: 10, color: '#FCA5A5' }}
                        onClick={() => {
                          pipelineCancelledRef.current = true;
                          pipelinePausedRef.current = false;
                          setIsPipelinePaused(false);
                        }}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="kd-render-shimmer-track">
                <div
                  className={isRunningPipeline && pipelineProgress.percent > 5 ? undefined : 'kd-render-shimmer-bar'}
                  style={
                    isRunningPipeline && pipelineProgress.percent > 5
                      ? {
                          width: `${Math.max(8, pipelineProgress.percent)}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'linear-gradient(90deg, #34D399, #9AF2C1)',
                          transition: 'width 280ms ease',
                        }
                      : undefined
                  }
                />
              </div>
              {/* Visual 6-Stage Live Process Stepper */}
              <div className="kd-live-stepper">
                {[
                  { label: 'Import', done: normalizeLegacyStatus(pipelineSteps[1]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[1]?.status) === 'RUNNING' },
                  { label: 'ASR', done: normalizeLegacyStatus(pipelineSteps[2]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[2]?.status) === 'RUNNING' },
                  { label: 'Vision', done: normalizeLegacyStatus(pipelineSteps[3]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[3]?.status) === 'RUNNING' },
                  { label: 'Recap', done: normalizeLegacyStatus(pipelineSteps[4]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[4]?.status) === 'RUNNING' || isFixingAllBeats },
                  { label: 'Voice · SFX', done: normalizeLegacyStatus(pipelineSteps[6]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[6]?.status) === 'RUNNING' || isSynthesizingVoices || isExtractingBacking },
                  { label: 'Render', done: normalizeLegacyStatus(pipelineSteps[9]?.status) === 'COMPLETED', active: normalizeLegacyStatus(pipelineSteps[9]?.status) === 'RUNNING' || normalizeLegacyStatus(pipelineSteps[10]?.status) === 'RUNNING' || isAutoDubRunning },
                ].map((stg) => (
                  <span
                    key={stg.label}
                    className={`kd-live-stepper-pill${stg.active ? ' is-active' : stg.done ? ' is-done' : ''}`}
                  >
                    {stg.done ? '✓' : stg.active ? '●' : '○'} {stg.label}
                  </span>
                ))}
              </div>
            </div>
          ) : videoFileUrl ? (
            <div className="kd-smart-coach-bar">
              {beatsWithWordIssues.length > 0 ? (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#FDE68A', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <AlertTriangle size={12} color="#FBBF24" />
                    <span>
                      <strong>{beatsWithWordIssues.length}</strong> beat(s) have foreign/number leaks — fix for crystal-clear Khmer TTS
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 9px', fontSize: 10.5, flexShrink: 0 }}
                    onClick={() => void handleFixAllKhmerBeats()}
                  >
                    <Sparkles size={11} /> Auto-Fix All Beats
                  </button>
                </>
              ) : normalizeLegacyStatus(pipelineSteps[5]?.status) === 'REVIEW_REQUIRED' ? (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#A7F3D0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <CheckCircle2 size={12} color="#34D399" />
                    <span>
                      <strong>Step 05 Review:</strong> {recapSegments.length} clean Khmer beats ready — approve to generate Voice + AI SFX Preview
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 9px', fontSize: 10.5, flexShrink: 0 }}
                    onClick={() => void handleRunFullRecapPipeline()}
                  >
                    <Sparkles size={11} /> Approve &amp; Continue
                  </button>
                </>
              ) : previewVideoUrl ? (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#A7F3D0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <CheckCircle2 size={12} color="#34D399" />
                    <span>
                      <strong>Smart Ready:</strong> {recapSegments.length > 0 ? `${recapSegments.length} beats · ` : ''}AI SFX (0% Speech) · Warm Export Cache Active
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 9px', fontSize: 10.5, flexShrink: 0 }}
                    onClick={() => setShowExportModal(true)}
                  >
                    <Download size={11} /> Export Final MP4
                  </button>
                </>
              ) : (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#CBD5E1', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <Sparkles size={12} color="#9AF2C1" />
                    <span>
                      <strong>Smart Setup:</strong> {aspectRatio} · {Math.max(1, Math.round(targetDurationSec / 60))}m target · {backingAudioUrl ? 'AI SFX Ready' : 'AI SFX Active'}
                    </span>
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '3px 8px', fontSize: 10.5 }}
                      onClick={() => {
                        setLeftTab('subtitles');
                        void handleRunOneClickAutoDub();
                      }}
                    >
                      <Mic size={11} color="#9AF2C1" /> Auto Dub
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ padding: '3px 9px', fontSize: 10.5 }}
                      onClick={() => void handleRunFullRecapPipeline()}
                    >
                      <Sparkles size={11} /> Smart Recap
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {/* Centered Preview Frame (Non-passive Ctrl+Wheel zooms ONLY video inside frame) */}
          <div
            ref={stagePreviewRef}
            style={{ flex: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 14, gap: 12, overflow: 'hidden' }}
          >
            <div
              className="artboard-stage-frame"
              style={{
                aspectRatio: aspectRatio.replace(':', ' / '),
                height: isCompactViewport ? 'auto' : `min(${stageDims.h}px, calc(100% - 74px))`,
                width: isCompactViewport ? `min(100%, ${stageDims.w}px)` : 'auto',
                maxWidth: `min(100%, ${stageDims.w}px)`,
                maxHeight: 'calc(100% - 74px)',
                borderRadius: 18,
                overflow: 'hidden',
                position: 'relative',
                background:
                  'radial-gradient(ellipse 72% 58% at 50% 24%, rgba(52, 211, 153, 0.13), transparent 64%), radial-gradient(ellipse 62% 52% at 84% 84%, rgba(167, 139, 250, 0.13), transparent 66%), linear-gradient(165deg, #10182B 0%, #0A0F1D 62%, #060912 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Inner Media Layer — Only the video/content zooms inside the fixed frame (CapCut style) */}
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: `scale(${stageZoom})`,
                  transformOrigin: 'center center',
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
              >
                {previewModeSource === 'compare' && previewVideoUrl && videoFileUrl ? (
                  <div style={{ width: '100%', height: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, background: '#05080F' }}>
                    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
                      <span style={{ position: 'absolute', top: 6, left: 6, zIndex: 2, fontSize: 9.5, fontFamily: 'var(--mono)', padding: '2px 6px', borderRadius: 5, background: 'rgba(0,0,0,0.68)', color: '#CBD5E1' }}>
                        ORIGINAL ({formatClockShort(mediaDurationMs)})
                      </span>
                      <video
                        ref={compareSourceVideoRef}
                        src={videoFileUrl}
                        muted
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
                      <span style={{ position: 'absolute', top: 6, left: 6, zIndex: 2, fontSize: 9.5, fontFamily: 'var(--mono)', padding: '2px 6px', borderRadius: 5, background: 'rgba(16,185,129,0.78)', color: '#FFFFFF' }}>
                        RECAP ({formatClockShort(recapDurationMs)})
                      </span>
                      <video
                        ref={videoRef}
                        src={previewVideoUrl}
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                  </div>
                ) : (previewModeSource === 'recap' && previewVideoUrl) || videoFileUrl ? (
                  <video
                    ref={videoRef}
                    src={previewModeSource === 'recap' && previewVideoUrl ? previewVideoUrl : videoFileUrl}
                    poster={videoThumbs[0] || undefined}
                    muted={previewModeSource === 'recap' ? false : Boolean(mutedTracks.bgm)}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) {
                        if (previewModeSource === 'recap' && previewVideoUrl) {
                          setRecapDurationMs(Math.round(d * 1000));
                        } else {
                          setMediaDurationMs(Math.round(d * 1000));
                        }
                      }
                    }}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ textAlign: 'center', padding: 26, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, maxWidth: 440 }}>
                    <div
                      className="kd-empty-orb"
                      style={{
                        width: 62,
                        height: 62,
                        borderRadius: 20,
                        background: 'linear-gradient(140deg, rgba(154, 242, 193, 0.24), rgba(188, 166, 255, 0.22))',
                        border: '1px solid rgba(154, 242, 193, 0.48)',
                        display: 'grid',
                        placeItems: 'center',
                        boxShadow:
                          'inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 14px 36px rgba(52, 211, 153, 0.24), 0 0 28px rgba(188, 166, 255, 0.18)',
                      }}
                    >
                      <Film size={28} color="#9AF2C1" />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div className="gradient-text" style={{ fontWeight: 800, fontSize: 19, letterSpacing: 0 }}>
                        {workMode === 'recap' ? 'KhmerDrama AI Story Recap' : 'KhmerDrama AI Character Dubbing'}
                      </div>
                      <div style={{ fontSize: 12, color: '#94A3B8', lineHeight: 1.5 }}>
                        {workMode === 'recap'
                          ? 'Import any Chinese drama or clip — AI transcribes, analyzes scenes, writes natural Khmer narration, and exports a synced MP4.'
                          : 'Import any video — AI transcribes dialogue, assigns character voices, and dubs into Khmer at exact original timestamps.'}
                      </div>
                    </div>
                    <div className="kd-recipe-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7, width: '100%', maxWidth: 420 }}>
                      <button
                        type="button"
                        className="kd-recipe-card"
                        onClick={() => {
                          setAspectRatio('9:16');
                          setTargetDurationSec(60);
                          setNarrationStyle('Suspense');
                          setSelectedVoice('auto-gender');
                          setSourceAudioMode('sfx_vocal_cut');
                          setRenderStyle('vivid');
                          flashToast('Recipe applied: TikTok 9:16 Viral Recap — select your video!');
                          fileInputRef.current?.click();
                        }}
                      >
                        <span className="kd-recipe-badge" style={{ color: '#9AF2C1' }}>9:16 · 1m</span>
                        <span className="kd-recipe-title">TikTok Viral</span>
                        <span className="kd-recipe-sub">Suspense · Vivid · AI SFX</span>
                      </button>
                      <button
                        type="button"
                        className="kd-recipe-card"
                        onClick={() => {
                          setAspectRatio('16:9');
                          setTargetDurationSec(300);
                          setNarrationStyle('Cinematic');
                          setSelectedVoice('auto-gender');
                          setSourceAudioMode('sfx_vocal_cut');
                          setRenderStyle('cinematic');
                          flashToast('Recipe applied: YouTube 16:9 Cinema Recap — select your video!');
                          fileInputRef.current?.click();
                        }}
                      >
                        <span className="kd-recipe-badge" style={{ color: '#BCA6FF' }}>16:9 · 5m</span>
                        <span className="kd-recipe-title">YouTube Recap</span>
                        <span className="kd-recipe-sub">Cinematic · Auto ♂/♀</span>
                      </button>
                      <button
                        type="button"
                        className="kd-recipe-card"
                        onClick={() => {
                          setAspectRatio('16:9');
                          setSelectedVoice('auto-gender');
                          setSourceAudioMode('sfx_vocal_cut');
                          setRenderStyle('clean');
                          flashToast('Recipe applied: Auto Dub (♂/♀ + AI SFX) — select your video!');
                          fileInputRef.current?.click();
                        }}
                      >
                        <span className="kd-recipe-badge" style={{ color: '#5EEAD4' }}>♂/♀ Dub</span>
                        <span className="kd-recipe-title">Auto Dub AI</span>
                        <span className="kd-recipe-sub">0% Speech · Pure SFX</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ borderRadius: 12, padding: '8px 18px', fontSize: 12, fontWeight: 700, boxShadow: '0 10px 26px rgba(52, 211, 153, 0.28)' }}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} /> Import Video (MP4 · MKV · WebM)
                    </button>
                  </div>
                )}
              </div>

              {/* Live Visual Guide / Preview Mask for Chinese Text & Title Removal */}
              {chineseRemoveMode !== 'off' && (videoFileUrl || previewVideoUrl) && previewModeSource === 'source' && (
                <>
                  {chineseRemoveBottomPct >= 2 && (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: `${chineseRemoveBottomPct}%`,
                        pointerEvents: 'none',
                        zIndex: 5,
                        background:
                          chineseRemoveMode === 'bar'
                            ? 'rgba(7, 11, 20, 0.92)'
                            : chineseRemoveMode === 'crop'
                              ? 'rgba(239, 68, 68, 0.24)'
                              : 'rgba(15, 23, 42, 0.26)',
                        backdropFilter:
                          chineseRemoveMode === 'blur' || chineseRemoveMode === 'delogo'
                            ? 'blur(12px)'
                            : 'none',
                        borderTop: '1px dashed rgba(154, 242, 193, 0.72)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontFamily: 'var(--mono)',
                        color: 'rgba(154, 242, 193, 0.9)',
                      }}
                    >
                      {chineseRemoveMode === 'crop'
                        ? `CROP BOTTOM ${chineseRemoveBottomPct}%`
                        : `REMOVE ZH SUB (${chineseRemoveMode.toUpperCase()} · ${chineseRemoveBottomPct}%)`}
                    </div>
                  )}
                  {chineseRemoveTopPct >= 2 && (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: 0,
                        height: `${chineseRemoveTopPct}%`,
                        pointerEvents: 'none',
                        zIndex: 5,
                        background:
                          chineseRemoveMode === 'bar'
                            ? 'rgba(7, 11, 20, 0.92)'
                            : chineseRemoveMode === 'crop'
                              ? 'rgba(239, 68, 68, 0.24)'
                              : 'rgba(15, 23, 42, 0.26)',
                        backdropFilter:
                          chineseRemoveMode === 'blur' || chineseRemoveMode === 'delogo'
                            ? 'blur(12px)'
                            : 'none',
                        borderBottom: '1px dashed rgba(154, 242, 193, 0.72)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontFamily: 'var(--mono)',
                        color: 'rgba(154, 242, 193, 0.9)',
                      }}
                    >
                      {`REMOVE TOP TITLE (${chineseRemoveMode.toUpperCase()} · ${chineseRemoveTopPct}%)`}
                    </div>
                  )}
                </>
              )}

              {/* Floating Cinema Live Beat HUD Pill (top-left of Preview Monitor) */}
              {(videoFileUrl || previewVideoUrl) && activeRecapBeat && previewModeSource !== 'compare' && (
                <div className="kd-stage-live-hud" aria-hidden="true">
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: isPlaying ? '#34D399' : '#94A3B8',
                      boxShadow: isPlaying ? '0 0 8px #34D399' : 'none',
                    }}
                  />
                  <span style={{ color: '#F8FAFC', fontWeight: 700 }}>
                    Scene {Math.max(1, recapSegments.findIndex((r) => r.segment_id === activeRecapBeat.segment_id) + 1)}/{recapSegments.length}
                  </span>
                  <span style={{ color: 'rgba(255,255,255,0.22)' }}>·</span>
                  <span style={{ color: (activeRecapBeat.voice || '').includes('Sreymom') ? '#DDD6FE' : '#9AF2C1', fontWeight: 600 }}>
                    {(activeRecapBeat.voice || '').includes('Sreymom') ? '♀ Sreymom' : '♂ Piseth'}
                  </span>
                  {activeRecapBeat.emotion && (
                    <>
                      <span style={{ color: 'rgba(255,255,255,0.22)' }}>·</span>
                      <span style={{ color: '#94A3B8', textTransform: 'capitalize' }}>{activeRecapBeat.emotion}</span>
                    </>
                  )}
                </div>
              )}

              {/* Floating Delete Video Container button right on the Preview Monitor */}
              {(videoFileUrl || previewVideoUrl) && (
                <button
                  type="button"
                  className="kd-stage-delete-btn"
                  onClick={handleRemoveVideoContainer}
                  title="Delete video container from stage"
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    zIndex: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={12} /> Delete Video
                </button>
              )}

              {/* Live Khmer Subtitle Overlay — instant 0ms Show/Hide, Font Size & Position on both Source & Recap Preview! */}
              {(() => {
                const liveCaptionText =
                  workMode === 'recap'
                    ? activeRecapBeat?.narration_km?.trim() || ''
                    : (activeSubtitle?.translated_text || activeSubtitle?.source_text || '').trim();
                if (
                  previewModeSource === 'compare' ||
                  !liveCaptionText ||
                  mutedTracks.subtitles ||
                  isRecapStaleOrRunning ||
                  normalizeLegacyStatus(pipelineSteps[2]?.status) === 'RUNNING' ||
                  normalizeLegacyStatus(pipelineSteps[2]?.status) === 'STALE'
                ) {
                  return null;
                }
                return (
                  <div
                    style={{
                      position: 'absolute',
                      left: aspectRatio === '9:16' ? 10 : 18,
                      right: aspectRatio === '9:16' ? 10 : 18,
                      ...(subtitlePos === 'top'
                        ? { top: 14 }
                        : subtitlePos === 'center'
                          ? { top: '50%', transform: 'translateY(-50%)' }
                          : { bottom: 14 }),
                      padding: aspectRatio === '9:16' ? '7px 10px' : '9px 15px',
                      borderRadius: 11,
                      background: 'rgba(6, 10, 18, 0.84)',
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(154, 242, 193, 0.32)',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                      color: '#FFFFFF',
                      fontSize: aspectRatio === '9:16' ? Math.max(10, subtitleFontSize - 1) : subtitleFontSize,
                      fontWeight: 600,
                      textAlign: 'center',
                      lineHeight: 1.52,
                      letterSpacing: 0,
                      fontFamily: "'Noto Sans Khmer', 'Kantumruy Pro', 'Battambang', sans-serif",
                    }}
                  >
                    {liveCaptionText}
                  </div>
                );
              })()}
            </div>

            {/* Clean Single-Row Pro Transport Pill Bar */}
            <div className="kd-transport-capsule">
              <button
                type="button"
                className="icon-btn"
                style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0 }}
                onClick={() => seekToMs(0)}
                title="Jump to start"
              >
                <SkipBack size={12} />
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ borderRadius: 999, padding: '5px 12px', fontSize: 11.5, flexShrink: 0 }}
                onClick={() => setIsPlaying((p) => !p)}
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, whiteSpace: 'nowrap', flexShrink: 0 }}>
                <span style={{ color: '#F8FAFC', fontWeight: 700 }}>{formatClockShort(playheadMs)}</span>
                <span style={{ color: '#475569', margin: '0 3px' }}>/</span>
                <span style={{ color: '#94A3B8' }}>{formatClockShort(activePreviewDurationMs)}</span>
              </span>
              <input
                type="range"
                aria-label="Preview scrubber"
                min={0}
                max={Math.max(1000, activePreviewDurationMs)}
                value={Math.min(playheadMs, Math.max(1000, activePreviewDurationMs))}
                onChange={(e) => seekToMs(Number(e.target.value))}
                style={{
                  width: 'clamp(56px, 8.5vw, 112px)',
                  minWidth: 52,
                  accentColor: '#9AF2C1',
                  cursor: 'pointer',
                  height: 4,
                  flexShrink: 1,
                }}
                title="Drag to scrub playback"
              />
              <div className="pill-tabs kd-segmented-tray" style={{ borderRadius: 999, flexShrink: 0 }}>
                {[0.5, 1, 1.5, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`pill-tab${playbackRate === spd ? ' active' : ''}`}
                    style={{ padding: '2px 6px', fontSize: 10, fontFamily: 'var(--mono)', borderRadius: 999 }}
                    onClick={() => setPlaybackRate(spd)}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
              <div className="video-dock-divider kd-transport-divider" />
              <div
                className="kd-segmented-tray"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 1, borderRadius: 999, flexShrink: 0 }}
              >
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'transparent' }}
                  title="Zoom Out Video Inside Frame (Ctrl+Wheel)"
                  onClick={() => setStageZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                >
                  <ZoomOut size={11} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '1px 5px', fontSize: 10, fontFamily: 'var(--mono)', minWidth: 36 }}
                  title="Reset Video Zoom to 100% (Shift+Z)"
                  onClick={() => setStageZoom(1)}
                >
                  {Math.round(stageZoom * 100)}%
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'transparent' }}
                  title="Zoom In Video Inside Frame (Ctrl+Wheel)"
                  onClick={() => setStageZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                >
                  <ZoomIn size={11} />
                </button>
              </div>
            </div>

            {/* Compact Live Studio Telemetry Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: 6,
                marginTop: 5,
                fontSize: 10,
                fontFamily: 'var(--mono)',
                color: '#94A3B8',
              }}
            >
              {detectedContentType && (
                <span className="badge" style={{ fontSize: 9.5, color: '#BCA6FF', background: 'rgba(188, 166, 255, 0.1)', textTransform: 'capitalize' }}>
                  {detectedContentType.replace(/_/g, ' ')}
                </span>
              )}
              {mediaProbe && (
                <span className="badge" style={{ fontSize: 9.5, color: '#CBD5E1', background: 'rgba(255,255,255,0.05)' }}>
                  {mediaProbe.width}×{mediaProbe.height} · {mediaProbe.fps}fps
                </span>
              )}
              <span
                className="badge"
                style={{ fontSize: 9.5, color: '#9AF2C1', background: 'rgba(154,242,193,0.1)', cursor: 'pointer' }}
                onClick={() => setShowAiSettingsModal(true)}
                title="Click to customize AI Settings"
              >
                {selectedVoice === 'auto-gender'
                  ? `Auto ♂/♀${recapSegments.some((r) => r.gender) ? ` (${recapSegments.filter((r) => r.gender !== 'female').length}♂/${recapSegments.filter((r) => r.gender === 'female').length}♀)` : ''}`
                  : selectedVoice.includes('Sreymom')
                    ? '♀ Sreymom'
                    : '♂ Piseth'}
              </span>
              <span
                className="badge"
                style={{ fontSize: 9.5, color: sourceAudioMode === 'muted' ? '#64748B' : '#A7F3D0', background: 'rgba(255,255,255,0.05)' }}
              >
                {sourceAudioMode === 'muted' || bgmDuckPercent === 0
                  ? 'SFX Muted'
                  : sourceAudioMode === 'sfx_vocal_cut'
                    ? `AI SFX Only ${bgmDuckPercent}%`
                    : `Orig Audio ${bgmDuckPercent}%`}
              </span>
              {renderStyle !== 'clean' && (
                <span className="badge" style={{ fontSize: 9.5, color: '#C4B5FD', background: 'rgba(196,181,253,0.1)', textTransform: 'capitalize' }}>
                  Grade: {renderStyle.replace('_', ' ')}
                </span>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Right Symmetrical Inspector */}
        {!bigPreview && (!isCompactViewport || mobilePane === 'right') && (
          <aside className="video-right-inspector kd-right-dock">
            <div className="video-inspector-header">
              <div className="pill-tabs" style={{ width: '100%' }}>
                <button type="button" className={`pill-tab${rightTab === 'settings' ? ' active' : ''}`} style={{ flex: 1, fontSize: 10.5, padding: '6px 3px' }} onClick={() => setRightTab('settings')}>
                  AI Recap
                </button>
                <button type="button" className={`pill-tab${rightTab === 'scenes' ? ' active' : ''}`} style={{ flex: 1, fontSize: 10.5, padding: '6px 3px' }} onClick={() => setRightTab('scenes')}>
                  Scenes{analyzedScenes.length > 0 ? ` (${analyzedScenes.length})` : ''}
                </button>
                <button type="button" className={`pill-tab${rightTab === 'script' ? ' active' : ''}`} style={{ flex: 1, fontSize: 10.5, padding: '6px 3px' }} onClick={() => setRightTab('script')}>
                  Script
                </button>
                <button type="button" className={`pill-tab${rightTab === 'qa' ? ' active' : ''}`} style={{ flex: 1, fontSize: 10.5, padding: '6px 3px' }} onClick={() => setRightTab('qa')}>
                  QA
                </button>
              </div>
            </div>

            <div className="kd-sidebar-scroll" style={{ gap: 11 }}>
              {rightTab === 'settings' && (
                <>
                  <div className="panel-section">
                    <div className="panel-title">
                      <span>AI RECAP SETTINGS</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span className="badge" style={{ color: capabilities?.geminiConfigured ? '#9AF2C1' : '#F4C56B', fontSize: 9.5 }}>
                          {capabilities?.geminiConfigured ? 'Gemini Live' : 'Local Mode'}
                        </span>
                        {capabilities?.geminiConfigured && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '1px 6px', fontSize: 9.5 }}
                            disabled={isPingingGemini}
                            onClick={() => {
                              setIsPingingGemini(true);
                              void apiPost<{ data: { ok: boolean; model: string; latencyMs: number } }>(
                                '/api/drama/ping-gemini',
                                {}
                              )
                                .then((r) => {
                                  const msg = `Verified ${r.data.model} (${r.data.latencyMs}ms)`;
                                  setGeminiPingStatus(msg);
                                  flashToast(`Live Gemini API OK: ${msg}`);
                                })
                                .catch((err: unknown) => {
                                  const msg = err instanceof Error ? err.message : 'Ping failed';
                                  setGeminiPingStatus(`Error: ${msg}`);
                                  flashToast(msg);
                                })
                                .finally(() => setIsPingingGemini(false));
                            }}
                          >
                            {isPingingGemini ? '…' : 'Test API'}
                          </button>
                        )}
                      </div>
                    </div>
                    {geminiPingStatus && (
                      <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: geminiPingStatus.startsWith('Error') ? '#FCA5A5' : '#8DE9B8' }}>
                        {geminiPingStatus}
                      </div>
                    )}
                    {capabilities && !capabilities.geminiConfigured && (
                      <div style={{ fontSize: 10.5, lineHeight: 1.4, color: '#FDE68A', background: 'rgba(245, 158, 11, 0.09)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: 10, padding: '8px 9px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div>
                          <strong>Connect Gemini API:</strong> Paste your key from{' '}
                          <a
                            href="https://aistudio.google.com/apikey"
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: '#9AF2C1', textDecoration: 'underline' }}
                          >
                            Google AI Studio
                          </a>{' '}
                          to activate live Gemini 3.5 Flash Lite recap &amp; translation.
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <input
                            type="password"
                            className="input"
                            placeholder="AIzaSy…"
                            value={geminiKeyInput}
                            onChange={(e) => setGeminiKeyInput(e.target.value)}
                            style={{ flex: 1, fontSize: 11, padding: '4px 8px' }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: 10.5, padding: '4px 9px', flexShrink: 0 }}
                            disabled={isSavingGeminiKey || !geminiKeyInput.trim()}
                            onClick={() => {
                              setIsSavingGeminiKey(true);
                              void apiPost<{ data: { configured: boolean; message: string } }>(
                                '/api/drama/configure-gemini',
                                { apiKey: geminiKeyInput.trim() }
                              )
                                .then((r) => {
                                  setGeminiKeyInput('');
                                  setCapabilities((prev) =>
                                    prev ? { ...prev, geminiConfigured: true } : prev
                                  );
                                  appendLog(r.data?.message || 'Gemini Live API activated!');
                                  flashToast('Gemini Live activated! (Saved to backend/.env)');
                                })
                                .catch((err: unknown) => {
                                  const msg =
                                    err instanceof Error ? err.message : 'Invalid Gemini API key.';
                                  flashToast(msg);
                                })
                                .finally(() => setIsSavingGeminiKey(false));
                            }}
                          >
                            {isSavingGeminiKey ? <Loader2 size={11} className="spin" /> : 'Activate'}
                          </button>
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="prop-field-label">Narration Style</label>
                      <select className="select" value={narrationStyle} onChange={(e) => setNarrationStyle(e.target.value as DramaNarrationStyle)}>
                        {NARRATION_STYLES.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="prop-field-label">
                        <span>Khmer Recap Voice</span>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: '#9AF2C1' }}>
                          {selectedVoice === 'auto-gender'
                            ? 'Auto ♂ / ♀'
                            : selectedVoice.includes('Sreymom')
                              ? '♀ Sreymom'
                              : '♂ Piseth'}
                        </span>
                      </label>
                      <button
                        type="button"
                        className={`kd-voice-card${selectedVoice === 'auto-gender' ? ' active' : ''}`}
                        style={{ width: '100%', marginBottom: 6 }}
                        onClick={() => setSelectedVoice('auto-gender')}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: selectedVoice === 'auto-gender' ? '#A7F3D0' : '#F1F5F9' }}>
                          <Sparkles size={12} color={selectedVoice === 'auto-gender' ? '#9AF2C1' : '#94A3B8'} />
                          Auto Male / Female per Scene
                        </span>
                        <span style={{ fontSize: 10, color: '#94A3B8' }}>
                          AI detects ♂ Piseth &amp; ♀ Sreymom from video scenes + audio
                        </span>
                      </button>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                        {KHMER_VOICES.map((v) => {
                          const isSelected = selectedVoice === v.id;
                          const shortName = v.id.includes('Sreymom') ? 'Sreymom' : 'Piseth';
                          const roleTag = v.id.includes('Sreymom') ? 'Female · Soft' : 'Male · Natural';
                          return (
                            <button
                              key={v.id}
                              type="button"
                              className={`kd-voice-card${isSelected ? ' active' : ''}`}
                              onClick={() => setSelectedVoice(v.id)}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: isSelected ? '#A7F3D0' : '#F1F5F9' }}>
                                <Volume2 size={12} color={isSelected ? '#9AF2C1' : '#94A3B8'} />
                                {shortName}
                              </span>
                              <span style={{ fontSize: 10, color: '#94A3B8' }}>{roleTag}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="prop-field-label">
                        <span>Target Recap Length</span>
                        <span style={{ fontFamily: 'var(--mono)', color: '#9AF2C1' }}>
                          {Math.max(1, Math.round(targetDurationSec / 60))} min
                        </span>
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                        {DURATION_OPTIONS.map((opt) => (
                          <button
                            key={opt.sec}
                            type="button"
                            className={`kd-dur-pill${targetDurationSec === opt.sec ? ' active' : ''}`}
                            onClick={() => setTargetDurationSec(opt.sec)}
                            title={opt.label}
                          >
                            {opt.label.replace(' min', 'm')}
                          </button>
                        ))}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, height: 28, background: 'rgba(12,18,32,0.85)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, padding: '0 6px' }}>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            aria-label="Custom recap minutes"
                            value={Math.max(1, Math.round(targetDurationSec / 60))}
                            onChange={(e) => {
                              const mins = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                              setTargetDurationSec(mins * 60);
                            }}
                            style={{ width: 26, background: 'transparent', border: 'none', color: '#9AF2C1', fontWeight: 700, fontSize: 11, fontFamily: 'var(--mono)', textAlign: 'center', outline: 'none' }}
                            title="Custom length (1–60 minutes)"
                          />
                          <span style={{ fontSize: 10, color: '#64748B', fontFamily: 'var(--mono)' }}>m</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="prop-field-label">
                        <span>Sound Effects &amp; BGM</span>
                        <span style={{ fontFamily: 'var(--mono)', color: sourceAudioMode === 'muted' || bgmDuckPercent === 0 ? '#94A3B8' : '#9AF2C1' }}>
                          {sourceAudioMode === 'muted' || bgmDuckPercent === 0
                            ? 'Muted (0%)'
                            : sourceAudioMode === 'sfx_vocal_cut'
                              ? `SFX Only · ${bgmDuckPercent}%`
                              : `Original · ${bgmDuckPercent}%`}
                        </span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={sourceAudioMode === 'muted' ? 0 : bgmDuckPercent}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setBgmDuckPercent(v);
                          if (v === 0) setSourceAudioMode('muted');
                          else if (sourceAudioMode === 'muted') setSourceAudioMode('sfx_vocal_cut');
                        }}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4, marginTop: 4 }}>
                        <button
                          type="button"
                          className={sourceAudioMode === 'sfx_vocal_cut' && bgmDuckPercent > 0 ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ fontSize: 9.5, padding: '4px 5px' }}
                          title="Keeps punches, explosions, sword SFX & BGM while removing Chinese speech via AI UVR"
                          onClick={() => {
                            setSourceAudioMode('sfx_vocal_cut');
                            setBgmDuckPercent((prev) => (prev < 30 ? 60 : prev));
                          }}
                        >
                          SFX + BGM
                        </button>
                        <button
                          type="button"
                          className={sourceAudioMode === 'soft_bgm' && bgmDuckPercent > 0 ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ fontSize: 9.5, padding: '4px 5px' }}
                          title="Keeps soft original video audio ducked under Khmer narrator"
                          onClick={() => {
                            setSourceAudioMode('soft_bgm');
                            setBgmDuckPercent(18);
                          }}
                        >
                          Soft Orig
                        </button>
                        <button
                          type="button"
                          className={sourceAudioMode === 'muted' || bgmDuckPercent === 0 ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ fontSize: 9.5, padding: '4px 5px' }}
                          title="Mute original sound completely (Khmer narrator only)"
                          onClick={() => {
                            setSourceAudioMode('muted');
                            setBgmDuckPercent(0);
                          }}
                        >
                          Mute (0%)
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 5, marginTop: 5 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, fontSize: 10 }}
                          disabled={!videoFileUrl || isExtractingBacking}
                          onClick={() => void handleExtractBackingTrack()}
                        >
                          {isExtractingBacking ? (
                            <Loader2 size={11} className="spin" />
                          ) : (
                            <Volume2 size={11} color="#9AF2C1" />
                          )}
                          {backingAudioUrl ? 'AI SFX ✓ Ready' : 'Extract AI SFX'}
                        </button>
                        {backingAudioUrl && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: 10 }}
                            title="Audition pure AI-separated SFX + BGM track (0% speech)"
                            onClick={() => {
                              if (!backingAudioRef.current) return;
                              if (!backingAudioRef.current.paused) {
                                backingAudioRef.current.pause();
                                flashToast('Paused SFX audition.');
                              } else {
                                backingAudioRef.current.volume = Math.max(0.25, Math.min(1, (bgmDuckPercent / 100) * 1.4));
                                backingAudioRef.current.currentTime = Math.max(0, playheadMs / 1000);
                                void backingAudioRef.current.play().catch(() => {});
                                flashToast('Playing pure AI SFX + BGM track (0% speech)…');
                              }
                            }}
                          >
                            <Play size={10} color="#9AF2C1" /> Test SFX
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">
                      <span>REMOVE CHINESE TEXT / TITLE</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: chineseRemoveMode === 'off' ? '#64748B' : '#9AF2C1', textTransform: 'uppercase' }}>
                        {chineseRemoveMode}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 }}>
                      {([
                        { id: 'off', label: 'Off' },
                        { id: 'blur', label: 'Blur' },
                        { id: 'delogo', label: 'Delogo' },
                        { id: 'crop', label: 'Crop' },
                        { id: 'bar', label: 'Bar' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`kd-dur-pill${chineseRemoveMode === opt.id ? ' active' : ''}`}
                          style={{ fontSize: 10 }}
                          onClick={() => setChineseRemoveMode(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {chineseRemoveMode !== 'off' && (
                      <>
                        <div>
                          <label className="prop-field-label">
                            <span>Bottom Chinese Subtitle Zone</span>
                            <span style={{ fontFamily: 'var(--mono)', color: '#9AF2C1' }}>{chineseRemoveBottomPct}%</span>
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={35}
                            value={chineseRemoveBottomPct}
                            onChange={(e) => setChineseRemoveBottomPct(Number(e.target.value))}
                          />
                        </div>
                        <div>
                          <label className="prop-field-label">
                            <span>Top Chinese Title Zone</span>
                            <span style={{ fontFamily: 'var(--mono)', color: '#9AF2C1' }}>{chineseRemoveTopPct}%</span>
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={20}
                            value={chineseRemoveTopPct}
                            onChange={(e) => setChineseRemoveTopPct(Number(e.target.value))}
                          />
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '100%', fontSize: 11 }}
                      disabled={isRemovingChineseText || !videoFileUrl}
                      onClick={() => void handleRemoveChineseTextNow()}
                      title="Clean hardcoded Chinese subtitles/titles directly on the video using FFmpeg"
                    >
                      {isRemovingChineseText ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} color="#9AF2C1" />}
                      {isRemovingChineseText ? 'Removing Chinese Text (FFmpeg)…' : 'Clean Video Now (Remove ZH Text)'}
                    </button>
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">
                      <span>SUBTITLE / TITLE</span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: mutedTracks.subtitles ? '#64748B' : '#9AF2C1' }}>
                          {mutedTracks.subtitles ? 'HIDDEN' : `${subtitleFontSize}px`}
                        </span>
                        <div className="pill-tabs" style={{ padding: 2 }}>
                          <button
                            type="button"
                            className={`pill-tab${!mutedTracks.subtitles ? ' active' : ''}`}
                            style={{ padding: '2px 7px', fontSize: 10 }}
                            onClick={() => {
                              setMutedTracks((prev) => ({ ...prev, subtitles: false }));
                              flashToast('Subtitles / Title: SHOWN (Preview & Export)');
                            }}
                          >
                            Show
                          </button>
                          <button
                            type="button"
                            className={`pill-tab${mutedTracks.subtitles ? ' active' : ''}`}
                            style={{ padding: '2px 7px', fontSize: 10 }}
                            onClick={() => {
                              setMutedTracks((prev) => ({ ...prev, subtitles: true }));
                              flashToast('Subtitles / Title: HIDDEN (Clean Video Export)');
                            }}
                          >
                            Hide
                          </button>
                        </div>
                      </div>
                    </div>
                    {mutedTracks.subtitles ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 2px' }}>
                        <div style={{ fontSize: 10.5, color: '#94A3B8' }}>
                          Subtitle &amp; title overlay is hidden in Preview and will NOT be burned into exported MP4.
                        </div>
                        {previewVideoUrl && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 10, padding: '4px 8px' }}
                            disabled={isRunningPipeline}
                            onClick={() => {
                              setIsRunningPipeline(true);
                              void handleRunSinglePipelineStep(9).finally(() => setIsRunningPipeline(false));
                            }}
                          >
                            <RefreshCw size={11} color="#9AF2C1" /> Refresh Clean Preview (No Text)
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <input type="range" min={10} max={24} value={subtitleFontSize} onChange={(e) => setSubtitleFontSize(Number(e.target.value))} />
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                          {(['top', 'center', 'bottom'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              className={subtitlePos === pos ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                              style={{ padding: '4px 6px', fontSize: 10.5, textTransform: 'capitalize' }}
                              onClick={() => setSubtitlePos(pos)}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">
                      <span>NARRATION DIRECTOR</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: '#9AF2C1' }}>{directorPlan.ratePercent}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{directorPlan.rhythmNote}</div>
                    <div style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)' }}>
                      Pause: {directorPlan.pauseMs}ms · Intensity: {directorPlan.intensity}/10
                    </div>
                  </div>
                </>
              )}

              {rightTab === 'scenes' && (
                <>
                  <div className="panel-section">
                    <div className="panel-title">
                      <span>AI SCENE ANALYSIS</span>
                      <span className="badge" style={{ fontSize: 9, color: sceneVisualProvider === 'gemini-multimodal' ? '#8DE9B8' : '#F4C56B' }}>
                        {sceneVisualProvider || 'Not Run'}
                      </span>
                    </div>
                    {detectedContentType && (
                      <div style={{ fontSize: 11, color: '#BCA6FF' }}>
                        Content Type: <strong style={{ textTransform: 'capitalize' }}>{detectedContentType.replace(/_/g, ' ')}</strong>
                      </div>
                    )}
                    {globalStorySummary && (
                      <div style={{ fontSize: 11, color: '#CBD5E1', lineHeight: 1.45 }}>
                        {globalStorySummary}
                      </div>
                    )}
                    {analyzedScenes.length === 0 && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Run Step 03 (AI Scene Analysis) to inspect real keyframes, on-screen OCR, locations, and Gemini visual descriptions.
                      </div>
                    )}
                  </div>

                  {analyzedScenes.map((sc) => {
                    const isActiveSceneCard = playheadMs >= sc.start_ms && playheadMs <= sc.end_ms;
                    return (
                    <div
                      key={sc.scene_id || sc.sceneIndex}
                      className="studio-card"
                      style={{
                        padding: 8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        cursor: 'pointer',
                        borderColor: isActiveSceneCard ? 'rgba(154, 242, 193, 0.72)' : undefined,
                        boxShadow: isActiveSceneCard ? '0 0 0 1px rgba(154,242,193,0.35), 0 10px 26px rgba(52,211,153,0.16)' : undefined,
                      }}
                      onClick={() => seekToMs(sc.start_ms)}
                    >
                      <div style={{ position: 'relative', borderRadius: 9, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
                        <img
                          src={sc.keyframeUrl}
                          alt={`Scene ${sc.sceneIndex}`}
                          style={{ width: '100%', height: 98, objectFit: 'cover', display: 'block' }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            top: 6,
                            left: 6,
                            fontSize: 9.5,
                            fontFamily: 'var(--mono)',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: isActiveSceneCard ? 'rgba(16, 185, 129, 0.88)' : 'rgba(6, 10, 18, 0.78)',
                            backdropFilter: 'blur(8px)',
                            color: isActiveSceneCard ? '#FFFFFF' : '#9AF2C1',
                          }}
                        >
                          Scene {sc.sceneIndex} · {formatClockShort(sc.start_ms)}
                        </span>
                        {typeof sc.confidence_score === 'number' && (
                          <span
                            style={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              fontSize: 9.5,
                              fontFamily: 'var(--mono)',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 999,
                              background: 'rgba(6, 10, 18, 0.78)',
                              backdropFilter: 'blur(8px)',
                              color: '#8DE9B8',
                            }}
                          >
                            {Math.round(sc.confidence_score * 100)}%
                          </span>
                        )}
                      </div>
                      {sc.location && (
                        <div style={{ fontSize: 10.5, color: '#BCA6FF', fontWeight: 600 }}>{sc.location}</div>
                      )}
                      {sc.on_screen_ocr_text && (
                        <div style={{ fontSize: 10, color: '#FDE68A', fontFamily: 'var(--mono)', padding: '3px 6px', borderRadius: 6, background: 'rgba(245, 158, 11, 0.09)', border: '1px solid rgba(245, 158, 11, 0.22)' }}>
                          OCR: {sc.on_screen_ocr_text}
                        </div>
                      )}
                      {sc.visual_description && (
                        <div style={{ fontSize: 11, color: '#CBD5E1', lineHeight: 1.42 }}>
                          {sc.visual_description}
                        </div>
                      )}
                    </div>
                    );
                  })}
                </>
              )}

              {rightTab === 'script' && activeRecapBeat && (
                <div className="panel-section">
                  <div className="panel-title">
                    <span>{activeRecapBeat.segment_id.toUpperCase()}</span>
                    <button
                      type="button"
                      className={activeRecapBeat.lockedScene ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      style={{ padding: '2px 7px', fontSize: 10 }}
                      onClick={() =>
                        setRecapSegments((prev) =>
                          prev.map((r) => (r.segment_id === activeRecapBeat.segment_id ? { ...r, lockedScene: !r.lockedScene } : r))
                        )
                      }
                    >
                      {activeRecapBeat.lockedScene ? 'Locked' : 'Lock Scene'}
                    </button>
                  </div>
                  <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 5px', fontSize: 10, fontFamily: 'var(--mono)' }}
                      title="Jump video preview to source footage"
                      onClick={() => {
                        const startMs = activeRecapBeat.source_clips[0]?.start_ms ?? 0;
                        setPreviewModeSource('source');
                        seekToMs(startMs);
                      }}
                    >
                      Source: {formatClockShort(activeRecapBeat.source_clips[0]?.start_ms ?? 0)}–{formatClockShort(activeRecapBeat.source_clips[0]?.end_ms ?? 4000)} ↗
                    </button>
                    <span>Est: {(activeRecapBeat.estimated_duration_ms / 1000).toFixed(1)}s</span>
                  </div>
                  {(() => {
                    const evIds = activeRecapBeat.evidence_ids || [];
                    const evLines = segments.filter((s) => evIds.includes(s.id)).slice(0, 3);
                    if (evLines.length === 0) return null;
                    return (
                      <div style={{ padding: 7, borderRadius: 8, background: 'rgba(15, 23, 42, 0.75)', border: '1px solid rgba(148,163,184,0.18)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 9.5, fontWeight: 700, color: '#9AF2C1', letterSpacing: '0.03em' }}>
                          SOURCE EVIDENCE ({evLines.length} DIALOGUE LINE{evLines.length > 1 ? 'S' : ''})
                        </div>
                        {evLines.map((ev) => (
                          <div key={ev.id} style={{ fontSize: 10.5, lineHeight: 1.35, borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 3 }}>
                            <div style={{ color: '#CBD5E1' }}>
                              <span style={{ color: '#94A3B8', fontFamily: 'var(--mono)', marginRight: 4 }}>#{ev.id}</span>
                              {ev.source_text}
                            </div>
                            {ev.translated_text && (
                              <div style={{ color: '#9AF2C1', fontFamily: "'Noto Sans Khmer', var(--sans)" }}>
                                → {ev.translated_text}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  <textarea
                    className="input"
                    rows={5}
                    style={{ fontFamily: "'Noto Sans Khmer', var(--sans)", fontSize: 12.5, lineHeight: 1.5 }}
                    value={activeRecapBeat.narration_km}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateRecapWithUndo((prev) =>
                        prev.map((r) => (r.segment_id === activeRecapBeat.segment_id ? { ...r, narration_km: val } : r))
                      );
                    }}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 10, padding: '3px 4px' }}
                      disabled={scriptHistoryPast.length === 0}
                      onClick={() => {
                        const prevSnap = scriptHistoryPast[scriptHistoryPast.length - 1];
                        if (!prevSnap) return;
                        setScriptHistoryPast((h) => h.slice(0, -1));
                        setScriptHistoryFuture((f) => [recapSegments, ...f.slice(0, 19)]);
                        setRecapSegments(prevSnap);
                      }}
                    >
                      Undo
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 10, padding: '3px 4px' }}
                      disabled={scriptHistoryFuture.length === 0}
                      onClick={() => {
                        const nextSnap = scriptHistoryFuture[0];
                        if (!nextSnap) return;
                        setScriptHistoryFuture((f) => f.slice(1));
                        setScriptHistoryPast((h) => [...h.slice(-19), recapSegments]);
                        setRecapSegments(nextSnap);
                      }}
                    >
                      Redo
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 10, padding: '3px 4px' }}
                      onClick={() => {
                        const cur = activeRecapBeat.narration_km.trim();
                        const shorter = cur.length > 48 ? `${sliceKhmerSafe(cur, Math.round(cur.length * 0.72)).replace(/។+$/, '')}។` : cur;
                        updateRecapWithUndo((prev) =>
                          prev.map((r) => (r.segment_id === activeRecapBeat.segment_id ? { ...r, narration_km: shorter } : r))
                        );
                      }}
                    >
                      Shorten
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 10, padding: '3px 4px' }}
                      onClick={() => {
                        const cur = activeRecapBeat.narration_km.trim().replace(/។$/, '');
                        const expanded = `${cur} ដែលនាំឱ្យសាច់រឿងកាន់តែតានតឹង និងគួរឱ្យចាប់អារម្មណ៍។`;
                        updateRecapWithUndo((prev) =>
                          prev.map((r) => (r.segment_id === activeRecapBeat.segment_id ? { ...r, narration_km: expanded } : r))
                        );
                      }}
                    >
                      Expand
                    </button>
                  </div>
                  {/* Live Beat Intelligence Meter (Word count · Est. Duration · Clean Khmer Score) */}
                  {(() => {
                    const txt = activeRecapBeat.narration_km || '';
                    const issueHits = (txt.match(/[\u4E00-\u9FFF]+|[\u0E00-\u0E7F]+|[A-Za-z]{2,}|\d[\d,.]*/g) || []).length;
                    const purity = Math.max(0, Math.min(100, 100 - issueHits * 15));
                    const estSec = Math.max(1, Number((activeRecapBeat.estimated_duration_ms / 1000).toFixed(1)));
                    return (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          padding: '7px 9px',
                          borderRadius: 9,
                          background: 'rgba(8, 12, 22, 0.78)',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10, fontFamily: 'var(--mono)' }}>
                          <span style={{ color: '#94A3B8' }}>
                            {activeBeatWordChips.length} words · ~{estSec}s
                          </span>
                          <span style={{ color: purity === 100 ? '#34D399' : '#FBBF24', fontWeight: 700 }}>
                            {purity === 100 ? '✓ 100% Clean Khmer' : `⚠ ${issueHits} issue(s) · ${purity}%`}
                          </span>
                        </div>
                        <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${purity}%`,
                              height: '100%',
                              borderRadius: 999,
                              background:
                                purity === 100
                                  ? 'linear-gradient(90deg, #34D399, #9AF2C1)'
                                  : 'linear-gradient(90deg, #F59E0B, #FDE68A)',
                              transition: 'width 220ms ease',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isRunningPipeline}
                    onClick={() => {
                      setIsRunningPipeline(true);
                      void handleRunSinglePipelineStep(5).then((r) => {
                        if (r.ok && normalizeLegacyStatus(pipelineSteps[5]?.status) === 'REVIEW_REQUIRED') {
                          void handleRunAllPipelineSteps(6);
                        } else {
                          setIsRunningPipeline(false);
                        }
                      });
                    }}
                  >
                    <CheckCircle2 size={12} /> Approve Script (approved_script.json)
                  </button>
                  {/* Per-Beat Male (Piseth) / Female (Sreymom) Voice Switcher */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>Beat Voice:</span>
                    <select
                      className={`sd-voice-select ${(activeRecapBeat.voice || '').includes('Sreymom') ? 'female' : 'male'}`}
                      value={(activeRecapBeat.voice || '').includes('Sreymom') ? 'km-KH-SreymomNeural' : 'km-KH-PisethNeural'}
                      title={activeRecapBeat.voiceReason || 'Choose Male (Piseth) or Female (Sreymom) for this recap scene'}
                      onChange={(e) => {
                        const nextVoice = e.target.value;
                        const nextFem = nextVoice.includes('Sreymom');
                        setRecapSegments((prev) =>
                          prev.map((r) =>
                            r.segment_id === activeRecapBeat.segment_id
                              ? {
                                  ...r,
                                  voice: nextVoice,
                                  gender: nextFem ? 'female' : 'male',
                                  voiceReason: 'Selected by user',
                                }
                              : r
                          )
                        );
                        const spoken = buildTriTextRepresentation(
                          activeRecapBeat.narration_km,
                          allPronunciationRules
                        ).ttsPronunciationText;
                        void apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
                          text: spoken,
                          voice: nextVoice,
                          rate: directorPlan.ratePercent,
                        })
                          .then((res) => {
                            if (res.data?.audioUrl) {
                              setRecapSegments((prev) =>
                                prev.map((r) =>
                                  r.segment_id === activeRecapBeat.segment_id
                                    ? { ...r, audioUrl: `${API_BASE_URL}${res.data.audioUrl}` }
                                    : r
                                )
                              );
                              flashToast(`Updated ${activeRecapBeat.segment_id} to ${nextFem ? '♀ Sreymom' : '♂ Piseth'}!`);
                            }
                          })
                          .catch(() => {});
                      }}
                    >
                      <option value="km-KH-PisethNeural">♂ Piseth (Male)</option>
                      <option value="km-KH-SreymomNeural">♀ Sreymom (Female)</option>
                    </select>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={ttsLoadingId === activeRecapBeat.segment_id}
                      onClick={() =>
                        void handleSynthesizePreview(
                          activeRecapBeat.segment_id,
                          buildTriTextRepresentation(activeRecapBeat.narration_km, allPronunciationRules).ttsPronunciationText,
                          activeRecapBeat.voice || resolvedDefaultVoice
                        )
                      }
                    >
                      <Volume2 size={12} /> Preview
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={ttsLoadingId === `regen-${activeRecapBeat.segment_id}`}
                      onClick={() => {
                        setTtsLoadingId(`regen-${activeRecapBeat.segment_id}`);
                        void apiPost<{ data: { narration_km: string; audioUrl: string; cached: boolean } }>('/api/drama/regenerate-beat', {
                          segmentId: activeRecapBeat.segment_id,
                          currentNarration: activeRecapBeat.narration_km,
                          style: narrationStyle,
                          voice: activeRecapBeat.voice || resolvedDefaultVoice,
                          rate: directorPlan.ratePercent,
                        })
                          .then((res) => {
                            if (res.data) {
                              setRecapSegments((prev) =>
                                prev.map((r) =>
                                  r.segment_id === activeRecapBeat.segment_id
                                    ? { ...r, narration_km: res.data.narration_km, audioUrl: `${API_BASE_URL}${res.data.audioUrl}` }
                                    : r
                                )
                              );
                              flashToast(`Regenerated ${activeRecapBeat.segment_id}`);
                            }
                          })
                          .finally(() => setTtsLoadingId(null));
                      }}
                    >
                      <RefreshCw size={12} /> Regen Beat
                    </button>
                  </div>

                  {/* CHECK WORDS & SAY (Word-by-Word Pronunciation Check + AI Khmer Fix + Custom Say-As Dictionary) */}
                  <div
                    style={{
                      marginTop: 4,
                      padding: 9,
                      borderRadius: 10,
                      background: 'rgba(8, 12, 22, 0.85)',
                      border: '1px solid rgba(154, 242, 193, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#9AF2C1', letterSpacing: '0.04em' }}>
                        CHECK WORDS &amp; SAY
                      </span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {recapSegments.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 7px', fontSize: 10 }}
                            disabled={isFixingAllBeats || isCheckingWords}
                            onClick={() => void handleFixAllKhmerBeats()}
                            title="AI check & fix all recap beats at once"
                          >
                            {isFixingAllBeats ? <Loader2 size={10} className="spin" /> : <CheckCircle2 size={10} color="#9AF2C1" />}
                            Fix All{beatsWithWordIssues.length > 0 ? ` (${beatsWithWordIssues.length})` : ''}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 8px', fontSize: 10 }}
                          disabled={isCheckingWords || isFixingAllBeats}
                          onClick={() => void handleCheckKhmerWords(activeRecapBeat.narration_km)}
                        >
                          {isCheckingWords ? <Loader2 size={11} className="spin" /> : <Sparkles size={11} />}
                          Check Beat
                        </button>
                      </div>
                    </div>

                    {/* Clickable Word Chips — click ANY word to hear Edge-TTS say it aloud! */}
                    <div style={{ fontSize: 9.5, color: '#94A3B8' }}>
                      Click any word to hear AI say it ({(activeRecapBeat.voice || resolvedDefaultVoice).includes('Sreymom') ? '♀ Sreymom' : '♂ Piseth'}):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 96, overflowY: 'auto' }}>
                      {activeBeatWordChips.map((token, tIdx) => {
                          const hasAlert = /[\u4E00-\u9FFF\u0E00-\u0E7F]|[A-Za-z]{2,}|\d/.test(token);
                          const isSayingThis = sayingWord === token;
                          return (
                            <button
                              key={`${token}-${tIdx}`}
                              type="button"
                              onClick={() =>
                                void handleSayWordOrPhrase(
                                  token,
                                  activeRecapBeat.voice || resolvedDefaultVoice
                                )
                              }
                              title={hasAlert ? 'Needs check (foreign/number) — click to hear AI say it' : 'Click to hear AI say this word'}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '2px 7px',
                                borderRadius: 6,
                                fontSize: 11.5,
                                letterSpacing: 0,
                                fontFamily: "'Noto Sans Khmer', 'Kantumruy Pro', sans-serif",
                                cursor: 'pointer',
                                background: isSayingThis
                                  ? 'rgba(154, 242, 193, 0.28)'
                                  : hasAlert
                                    ? 'rgba(245, 158, 11, 0.16)'
                                    : 'rgba(255, 255, 255, 0.05)',
                                border: isSayingThis
                                  ? '1px solid #9AF2C1'
                                  : hasAlert
                                    ? '1px solid rgba(245, 158, 11, 0.45)'
                                    : '1px solid rgba(255, 255, 255, 0.1)',
                                color: hasAlert ? '#FDE68A' : '#E2E8F0',
                              }}
                            >
                              {isSayingThis ? <Loader2 size={9} className="spin" /> : <Volume2 size={9} color="#9AF2C1" />}
                              {token}
                            </button>
                          );
                        })}
                    </div>

                    {/* AI Word Check Findings & 1-Click Apply */}
                    {wordCheckResult && (
                      <div
                        style={{
                          padding: 7,
                          borderRadius: 8,
                          background: 'rgba(16, 185, 129, 0.09)',
                          border: '1px solid rgba(154, 242, 193, 0.28)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          fontSize: 10.5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9AF2C1', fontWeight: 700 }}>
                          <span>
                            {wordCheckResult.issues.length > 0
                              ? `${wordCheckResult.issues.length} Issue(s) Found`
                              : '✓ Clean Khmer Words'}
                          </span>
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 9.5 }}>
                            ~{wordCheckResult.estimatedSec}s · {wordCheckResult.provider}
                          </span>
                        </div>
                        {wordCheckResult.issues.slice(0, 4).map((iss, idx) => (
                          <div key={idx} style={{ fontSize: 10, color: '#FDE68A', lineHeight: 1.35 }}>
                            • <strong>{iss.word}</strong> → {iss.suggestion} <span style={{ color: '#94A3B8' }}>({iss.reason})</span>
                          </div>
                        ))}
                        <div style={{ fontSize: 11, color: '#F1F5F9', fontFamily: "'Noto Sans Khmer', var(--sans)", lineHeight: 1.45 }}>
                          {wordCheckResult.correctedText}
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, fontSize: 10, padding: '3px 6px' }}
                            onClick={() => {
                              updateRecapWithUndo((prev) =>
                                prev.map((r) =>
                                  r.segment_id === activeRecapBeat.segment_id
                                    ? { ...r, narration_km: wordCheckResult.correctedText }
                                    : r
                                )
                              );
                              flashToast('Applied checked & polished Khmer words!');
                            }}
                          >
                            Apply Fixed Khmer
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 10, padding: '3px 7px' }}
                            onClick={() =>
                              void handleSayWordOrPhrase(
                                wordCheckResult.spokenText,
                                activeRecapBeat.voice || resolvedDefaultVoice
                              )
                            }
                          >
                            <Volume2 size={11} /> Say Fixed
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Custom Word Pronunciation Override (Word -> Say As) */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 6 }}>
                      <span style={{ fontSize: 9.5, color: '#94A3B8', fontWeight: 600 }}>
                        Custom Pronunciation (teach AI how to say any word):
                      </span>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 4 }}>
                        <input
                          className="input"
                          value={newPronPattern}
                          onChange={(e) => setNewPronPattern(e.target.value)}
                          placeholder="Word (e.g. CEO)"
                          style={{ fontSize: 10.5, padding: '4px 6px' }}
                        />
                        <input
                          className="input"
                          value={newPronSpoken}
                          onChange={(e) => setNewPronSpoken(e.target.value)}
                          placeholder="Say as (ស៊ីអ៊ីអូ)"
                          style={{ fontSize: 10.5, padding: '4px 6px', fontFamily: "'Noto Sans Khmer', var(--sans)" }}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 10, padding: '4px 7px' }}
                          disabled={!newPronPattern.trim() || !newPronSpoken.trim()}
                          onClick={() => {
                            const pat = newPronPattern.trim();
                            const spk = newPronSpoken.trim();
                            setCustomPronunciationRules((prev) => [
                              { pattern: pat, spoken: spk },
                              ...prev.filter((r) => r.pattern !== pat),
                            ]);
                            setNewPronPattern('');
                            setNewPronSpoken('');
                            void handleSayWordOrPhrase(spk, activeRecapBeat.voice || resolvedDefaultVoice);
                            flashToast(`Saved pronunciation: "${pat}" → "${spk}"`);
                          }}
                        >
                          + Say
                        </button>
                      </div>
                      {customPronunciationRules.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {customPronunciationRules.map((rule) => (
                            <span
                              key={rule.pattern}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 9.5,
                                padding: '2px 6px',
                                borderRadius: 5,
                                background: 'rgba(154,242,193,0.1)',
                                border: '1px solid rgba(154,242,193,0.28)',
                                color: '#A7F3D0',
                              }}
                            >
                              {rule.pattern} → {rule.spoken}
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPronunciationRules((prev) =>
                                    prev.filter((r) => r.pattern !== rule.pattern)
                                  )
                                }
                                style={{ background: 'transparent', border: 'none', color: '#FCA5A5', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                                title="Remove rule"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'qa' && (
                <>
                  <div className="panel-section">
                    <div className="panel-title">
                      <span><ShieldCheck size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />QA GATE</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: qaReport.canExport ? '#8DE9B8' : '#FCA5A5' }}>
                        {qaReport.overall}
                      </span>
                    </div>
                    {qaReport.items.map((it) => (
                      <div key={it.code} style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingBottom: 4, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 11 }}>
                          <span style={{ color: 'var(--text-secondary)' }}>{it.label}</span>
                          <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: it.severity === 'FAILED' ? '#FCA5A5' : it.severity === 'WARNING' ? '#F4C56B' : '#8DE9B8' }}>
                            {it.severity}
                          </span>
                        </div>
                        {it.severity !== 'PASS' && it.detail && (
                          <div style={{ fontSize: 10, color: it.severity === 'FAILED' ? '#FCA5A5' : '#FDE68A', lineHeight: 1.35 }}>
                            {it.detail}
                          </div>
                        )}
                        {it.code === 'SCENE_CONFIDENCE' && it.severity !== 'PASS' && recapSegments.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ marginTop: 4, fontSize: 10.5, padding: '4px 8px', alignSelf: 'flex-start' }}
                            onClick={() => {
                              const cleaned = deduplicateRecapSceneClips(recapSegments, segments, mediaDurationMs);
                              updateRecapWithUndo(() => cleaned);
                              appendLog(`Auto-fixed Scene Evidence Matching: deduplicated ${recapSegments.length} -> ${cleaned.length} disjoint beats.`);
                              flashToast(`Fixed scene clips (${cleaned.length} clean non-overlapping beats)!`);
                            }}
                          >
                            <Sparkles size={11} color="#9AF2C1" /> Auto-Fix Scene Clips
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">
                      <span>SMART CACHE</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>
                        {cacheStats ? `${cacheStats.fileCount} files · ${cacheStats.totalMb}MB` : 'Ready'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        void apiPost<{ data: { removedCount: number } }>('/api/drama/cache-clear', {})
                          .then((r) => {
                            setCacheStats({ fileCount: 0, totalMb: 0 });
                            flashToast(`Cleared ${r.data?.removedCount ?? 0} cached files`);
                          });
                      }}
                    >
                      <Trash2 size={12} /> Clear TTS Cache
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
      )}

      {/* 3. Pro CapCut-Style Bottom Multi-Track Timeline */}
      {(!isCompactViewport || mobilePane === 'timeline') && (
      <div className="kd-timeline-dock kd-timeline-responsive">
        <div className="timeline-toolbar-aurora video-tl-toolbar" style={{ padding: '6px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', overflowX: 'auto' }}>
            <button
              type="button"
              className={timelineTool === 'select' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ padding: '4px 7px', fontSize: 11 }}
              onClick={() => setTimelineTool('select')}
              title="Select Tool (V)"
            >
              <MousePointer2 size={12} /> Select
            </button>
            <button
              type="button"
              className={timelineTool === 'razor' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ padding: '4px 7px', fontSize: 11 }}
              onClick={() => setTimelineTool((t) => (t === 'razor' ? 'select' : 'razor'))}
              title="Razor Cut Blade (B) — click any clip to slice"
            >
              <Scissors size={12} /> Razor (B)
            </button>
            <div className="video-dock-divider" />
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11 }} onClick={() => handleSplitActiveBeat()} title="Split clip at playhead (S / Ctrl+B)">
              <Scissors size={12} color="#60A5FA" /> Split
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11 }} onClick={handleTrimLeftQ} title="Trim Left (Q / [)">
              <ArrowLeftToLine size={12} /> Trim L
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11 }} onClick={handleTrimRightW} title="Trim Right (W / ])">
              <ArrowRightToLine size={12} /> Trim R
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11 }} onClick={handleToggleBeatMarker} title="Add/Remove Timeline Marker (M)">
              <Flag size={12} color="#FBBF24" /> Marker
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11 }} onClick={handleAddRecapBeat}>
              <Plus size={12} color="#9AF2C1" /> + Scene
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11, color: '#FCA5A5' }} onClick={handleDeleteSelectedItem} title="Delete selected container / clip (Del)">
              <Trash2 size={12} /> Delete{selectedSubIds.length > 0 ? ` (${selectedSubIds.length})` : selectedTimelineItem ? ` ${selectedTimelineItem.kind}` : ''}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px', fontSize: 11, color: '#F87171' }} onClick={handleClearEverything} title="Delete all scenes, narration, subtitles & video">
              <X size={12} /> Clear All
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="kd-hide-laptop-lg" style={{ display: 'flex', gap: 4 }}>
              {DRAMA_PIPELINE_STAGES.map((st, idx) => (
                <span
                  key={st.id}
                  title={`${st.step}. ${st.title}`}
                  style={{
                    fontSize: 9.5,
                    fontFamily: 'var(--mono)',
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: activePipelineStage >= idx ? 'rgba(154, 242, 193, 0.16)' : 'rgba(255,255,255,0.04)',
                    color: activePipelineStage >= idx ? '#9AF2C1' : '#64748B',
                  }}
                >
                  {st.step}
                </span>
              ))}
            </div>
            <span className="kd-hide-xl" style={{ fontSize: 9.5, fontFamily: 'var(--mono)', color: '#64748B', paddingRight: 6, borderRight: '1px solid rgba(255,255,255,0.08)' }}>
              Space Play · B Cut · S Split · Del
            </span>
            <button
              type="button"
              className={followPlayhead ? 'btn btn-secondary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{
                padding: '2px 7px',
                fontSize: 10,
                color: followPlayhead ? '#9AF2C1' : '#94A3B8',
                borderColor: followPlayhead ? 'rgba(154, 242, 193, 0.35)' : undefined,
              }}
              title="Auto-follow playhead while playing zoomed timeline"
              onClick={() => setFollowPlayhead((v) => !v)}
            >
              Follow
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 6px', fontSize: 10 }}
              title="Fit Timeline Zoom (Shift+Z)"
              onClick={() => setTimelineZoom(1)}
            >
              Fit
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              title="Zoom Out Timeline (Ctrl+-)"
              onClick={() => setTimelineZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
            >
              <ZoomOut size={12} />
            </button>
            <input type="range" min={0.5} max={3.0} step={0.1} value={timelineZoom} onChange={(e) => setTimelineZoom(Number(e.target.value))} style={{ width: 84 }} />
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              title="Zoom In Timeline (Ctrl+=)"
              onClick={() => setTimelineZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
            >
              <ZoomIn size={12} />
            </button>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: '#94A3B8', minWidth: 36 }}>
              {Math.round(timelineZoom * 100)}%
            </span>
          </div>
        </div>

        {/* Synchronized Ruler + Tracks (Scrollbar NEVER triggers seek; only Ruler & Playhead scrub!) */}
        <div
          ref={timelineScrollRef}
          className="kd-timeline-scroll"
          style={{ flex: 1, overflow: 'auto', position: 'relative', padding: '0 12px 6px 0', display: 'flex', flexDirection: 'column', userSelect: 'none' }}
        >
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              width: `${Math.max(100, Math.round(timelineZoom * 100))}%`,
              minWidth: `${Math.max(760, Math.round((Math.max(recapSegments.length, 6) * 92 + 150) * Math.max(0.75, timelineZoom)))}px`,
            }}
          >
            {/* Zoom-Synchronized Ruler (Click or Drag anywhere on Ruler to scrub playhead at 120fps) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0 6px', borderBottom: '1px solid rgba(255,255,255,0.08)', fontSize: 10, fontFamily: 'var(--mono)', color: '#64748B', position: 'sticky', top: 0, zIndex: 32, background: '#0A0F1C' }}>
              <div style={{ width: 126, flexShrink: 0, paddingLeft: 12, paddingRight: 10, color: '#9AF2C1', fontWeight: 700, position: 'sticky', left: 0, background: '#0A0F1C', borderRight: '1px solid rgba(255,255,255,0.09)', boxShadow: '6px 0 14px rgba(0,0,0,0.45)', zIndex: 38 }}>
                {formatClockShort(playheadMs)}
              </div>
              <div
                data-kd-tracks-area="true"
                className="kd-ruler-ticks"
                style={{ flex: 1, display: 'flex', justifyContent: 'space-between', minWidth: 320, paddingBottom: 4, cursor: 'ew-resize', touchAction: 'none' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  const trackContent = e.currentTarget;
                  const scrubDurMs = Math.max(1000, activePreviewDurationMs);
                  let scrubRaf = 0;
                  let pendingX = e.clientX;
                  const updateFromClientX = (clientX: number) => {
                    const rect = trackContent.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
                    seekToMs(Math.round(ratio * scrubDurMs));
                  };
                  updateFromClientX(e.clientX);
                  const onMove = (ev: PointerEvent) => {
                    ev.preventDefault();
                    pendingX = ev.clientX;
                    if (!scrubRaf) {
                      scrubRaf = window.requestAnimationFrame(() => {
                        scrubRaf = 0;
                        updateFromClientX(pendingX);
                      });
                    }
                  };
                  const onUp = () => {
                    if (scrubRaf) window.cancelAnimationFrame(scrubRaf);
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                  window.addEventListener('pointercancel', onUp);
                }}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f}>{formatClockShort(Math.round(Math.max(1000, activePreviewDurationMs) * f))}</span>)}
              </div>
            </div>

          {[
            { key: 'video', label: 'Video', dot: '#6366F1' },
            { key: 'narration', label: 'Narration', dot: '#10B981' },
            { key: 'bgm', label: 'BG Audio', dot: '#8B5CF6' },
            { key: 'subtitles', label: 'Subtitles', dot: '#F59E0B' },
          ].map((track) => (
            <div key={track.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 126, height: 32, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: '#CBD5E1', position: 'sticky', left: 0, zIndex: 35, background: 'linear-gradient(90deg, rgba(13, 19, 34, 0.98), rgba(9, 13, 24, 0.98))', paddingLeft: 10, paddingRight: 10, borderLeft: `3px solid ${track.dot}`, borderRight: '1px solid rgba(255,255,255,0.09)', boxShadow: '6px 0 14px rgba(0,0,0,0.45)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: track.dot, boxShadow: `0 0 8px ${track.dot}` }} />
                  {track.label}
                </span>
                <button
                  type="button"
                  onPointerDown={(ev) => ev.stopPropagation()}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    toggleTrackMute(track.key);
                  }}
                  style={{
                    padding: '1px 5px',
                    borderRadius: 4,
                    fontSize: 9.5,
                    fontFamily: 'var(--mono)',
                    background: mutedTracks[track.key] ? 'rgba(248,113,113,0.22)' : 'rgba(255,255,255,0.06)',
                    color: mutedTracks[track.key] ? '#FCA5A5' : '#94A3B8',
                  }}
                  title={`Mute ${track.label}`}
                >
                  M
                </button>
              </div>

              <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320, opacity: mutedTracks[track.key] ? 0.35 : 1 }}>
                {track.key === 'video' &&
                  recapSegments.map((r, i) => {
                    const thumbUrl = videoThumbs[i % Math.max(1, videoThumbs.length)];
                    return (
                      <div
                        key={r.segment_id}
                        className={`kd-clip-bar${
                          (selectedTimelineItem?.kind === 'video' && selectedTimelineItem.id === r.segment_id) ||
                          activeRecapBeat?.segment_id === r.segment_id
                            ? ' is-active'
                            : ''
                        }`}
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedTimelineItem({ kind: 'video', id: r.segment_id });
                          seekToMs(r.source_clips[0]?.start_ms ?? i * 4000);
                          if (timelineTool === 'razor') {
                            handleSplitActiveBeat(r);
                          } else {
                            setRightTab('script');
                          }
                        }}
                        style={{
                          flex: '1 0 84px',
                          minWidth: 84,
                          cursor: timelineTool === 'razor' ? 'crosshair' : 'pointer',
                          background:
                            thumbUrl && recapSegments.length <= 24
                              ? `linear-gradient(90deg, rgba(15,23,42,0.72), rgba(30,58,138,0.68)), url(${thumbUrl}) center/cover`
                              : 'linear-gradient(90deg, #4338CA, #2563EB)',
                          color: '#FFFFFF',
                        }}
                      >
                        <span>Scene {i + 1}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ fontSize: 9.5, opacity: 0.82 }}>{r.emotion}</span>
                          <button
                            type="button"
                            onPointerDown={(ev) => ev.stopPropagation()}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              handleDeleteBeatById(r.segment_id);
                            }}
                            title="Delete scene"
                            style={{
                              width: 18,
                              height: 18,
                              padding: 0,
                              margin: 0,
                              border: '1px solid rgba(255,255,255,0.14)',
                              borderRadius: '50%',
                              background: 'rgba(15,18,28,0.72)',
                              color: '#FCA5A5',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              lineHeight: 0,
                              flexShrink: 0,
                              cursor: 'pointer',
                            }}
                          >
                            <X size={10} strokeWidth={2.4} style={{ display: 'block' }} />
                          </button>
                        </span>
                      </div>
                    );
                  })}

                {track.key === 'narration' &&
                  recapSegments.map((r, i) => {
                    const realPeaks = waveformPeaks[r.segment_id];
                    const isNarSel =
                      selectedTimelineItem?.kind === 'narration' && selectedTimelineItem.id === r.segment_id;
                    const isFemaleBeat =
                      r.gender === 'female' || (r.voice || '').toLowerCase().includes('sreymom');
                    return (
                      <div
                        key={`nar-${r.segment_id}`}
                        className={`kd-clip-bar${isNarSel ? ' is-active' : ''}`}
                        title={`${isFemaleBeat ? '♀ Sreymom' : '♂ Piseth'}${r.voiceReason ? ` · ${r.voiceReason}` : ''}\n${r.narration_km}`}
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedTimelineItem({ kind: 'narration', id: r.segment_id });
                          seekToMs(r.source_clips[0]?.start_ms ?? i * 4000);
                          setRightTab('script');
                        }}
                        style={{
                          flex: '1 0 84px',
                          minWidth: 84,
                          background: isFemaleBeat
                            ? 'linear-gradient(135deg, rgba(91, 33, 182, 0.94), rgba(139, 92, 246, 0.86))'
                            : 'linear-gradient(135deg, rgba(6, 95, 70, 0.95), rgba(16, 185, 129, 0.85))',
                          color: isFemaleBeat ? '#F5F3FF' : '#ECFDF5',
                        }}
                      >
                        {realPeaks && recapSegments.length <= 24 ? (
                          <span
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              inset: '4px 6px 2px',
                              display: 'flex',
                              alignItems: 'flex-end',
                              gap: 2,
                              opacity: 0.36,
                              pointerEvents: 'none',
                            }}
                          >
                            {realPeaks.map((pct, bIdx) => (
                              <span
                                key={bIdx}
                                style={{
                                  flex: 1,
                                  height: `${Math.max(18, Math.round(pct * 0.85))}%`,
                                  borderRadius: '3px 3px 0 0',
                                  background: 'linear-gradient(180deg, #FFFFFF 0%, rgba(167,243,208,0.55) 100%)',
                                }}
                              />
                            ))}
                          </span>
                        ) : (
                          <span aria-hidden="true" className="kd-waveform-bg" />
                        )}
                        <span
                          style={{
                            position: 'relative',
                            zIndex: 1,
                            padding: '1px 7px',
                            borderRadius: 99,
                            background: 'rgba(6, 18, 16, 0.72)',
                            fontSize: 10.5,
                          }}
                        >
                          {isFemaleBeat ? '♀' : '♂'} #{i + 1} {isFemaleBeat ? 'Sreymom' : 'Piseth'}
                        </span>
                        <button
                          type="button"
                          onPointerDown={(ev) => ev.stopPropagation()}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setRecapSegments((prev) =>
                              prev.map((it) => (it.segment_id === r.segment_id ? { ...it, audioUrl: undefined } : it))
                            );
                            setWaveformPeaks((prev) => {
                              const next = { ...prev };
                              delete next[r.segment_id];
                              return next;
                            });
                            flashToast(`Removed narration audio ${i + 1}`);
                          }}
                          title="Delete narration audio"
                          style={{
                            position: 'relative',
                            zIndex: 2,
                            width: 18,
                            height: 18,
                            padding: 0,
                            margin: 0,
                            border: '1px solid rgba(255,255,255,0.14)',
                            borderRadius: '50%',
                            background: 'rgba(15,18,28,0.72)',
                            color: '#FCA5A5',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            lineHeight: 0,
                            flexShrink: 0,
                            cursor: 'pointer',
                          }}
                        >
                          <X size={10} strokeWidth={2.4} style={{ display: 'block' }} />
                        </button>
                      </div>
                    );
                  })}

                {track.key === 'bgm' && !bgmTrackRemoved && (
                  <div
                    className={`kd-clip-bar${selectedTimelineItem?.kind === 'bgm' ? ' is-active' : ''}`}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedTimelineItem({ kind: 'bgm', id: 'bgm-main' });
                    }}
                    style={{ flex: 1, height: 26, background: videoFileUrl ? 'linear-gradient(135deg, rgba(76, 29, 149, 0.92), rgba(124, 58, 237, 0.8))' : 'rgba(255,255,255,0.035)', color: videoFileUrl ? '#F3E8FF' : '#94A3B8', justifyContent: 'space-between' }}
                  >
                    <span style={{ position: 'relative', zIndex: 1 }}>
                      {videoFileUrl
                        ? `Source Audio / SFX · ${
                            sourceAudioMode === 'muted' || bgmDuckPercent === 0
                              ? 'Muted (0%)'
                              : sourceAudioMode === 'sfx_vocal_cut'
                                ? `AI SFX Only (${bgmDuckPercent}% · No Speech)`
                                : `Soft Original (${bgmDuckPercent}%)`
                          }`
                        : 'Import a video to load source audio track'}
                    </span>
                    {videoFileUrl && (
                      <button
                        type="button"
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setBgmTrackRemoved(true);
                          setBgmDuckPercent(0);
                          flashToast('Deleted BG Audio container.');
                        }}
                        title="Delete BG Audio container"
                        style={{
                          width: 18,
                          height: 18,
                          padding: 0,
                          margin: 0,
                          border: '1px solid rgba(255,255,255,0.14)',
                          borderRadius: '50%',
                          background: 'rgba(15,18,28,0.72)',
                          color: '#FCA5A5',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          lineHeight: 0,
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <X size={10} strokeWidth={2.4} style={{ display: 'block' }} />
                      </button>
                    )}
                  </div>
                )}

                {track.key === 'subtitles' &&
                  segments.slice(0, 24).map((s, i) => (
                    <div
                      key={s.id}
                      className={`kd-clip-bar${
                        (selectedTimelineItem?.kind === 'subtitle' && selectedTimelineItem.id === s.id) ||
                        selectedSubIds.includes(s.id) ||
                        activeSubtitle?.id === s.id
                          ? ' is-active'
                          : ''
                      }`}
                      onPointerDown={(ev) => ev.stopPropagation()}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedTimelineItem({ kind: 'subtitle', id: s.id });
                        if (ev.ctrlKey || ev.metaKey || ev.shiftKey) {
                          setSelectedSubIds((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          );
                        }
                        seekToMs(s.start_ms);
                        setLeftTab('subtitles');
                      }}
                      style={{ flex: 1, height: 26, background: 'linear-gradient(135deg, rgba(146, 64, 14, 0.9), rgba(217, 119, 6, 0.78))', color: '#FEF3C7' }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        Sub {i + 1}: {s.translated_text || s.source_text}
                      </span>
                      <button
                        type="button"
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDeleteSubtitleById(s.id);
                        }}
                        title="Delete subtitle"
                        style={{
                          width: 18,
                          height: 18,
                          padding: 0,
                          margin: 0,
                          border: '1px solid rgba(255,255,255,0.14)',
                          borderRadius: '50%',
                          background: 'rgba(15,18,28,0.72)',
                          color: '#FCA5A5',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          lineHeight: 0,
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <X size={10} strokeWidth={2.4} style={{ display: 'block' }} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          ))}

          {/* Exact Track-Aligned Overlay for Markers & Directly Grabbable Playhead (floats above ruler zIndex:32, below sticky left header zIndex:38) */}
          <div
            style={{
              position: 'absolute',
              top: 3,
              bottom: 2,
              left: 136,
              right: 0,
              pointerEvents: 'none',
              zIndex: 34,
            }}
          >
            {timelineMarkers.map((mMs) => (
              <div
                key={mMs}
                title={`Marker ${formatClockShort(mMs)} (M)`}
                style={{
                  position: 'absolute',
                  top: 18,
                  bottom: 0,
                  left: `${(mMs / Math.max(1000, activePreviewDurationMs)) * 100}%`,
                  width: 2,
                  background: 'rgba(251, 191, 36, 0.85)',
                }}
              />
            ))}
            {/* Directly Grabbable 24px-wide Playhead Hitbox (CapCut-style 120fps rAF scrub handle) */}
            <div
              className="kd-playhead-handle"
              role="slider"
              aria-label="Timeline playhead"
              aria-valuemin={0}
              aria-valuemax={Math.max(1000, activePreviewDurationMs)}
              aria-valuenow={playheadMs}
              tabIndex={0}
              title="Drag playhead left/right to scrub"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${Math.max(0, Math.min(100, (playheadMs / Math.max(1000, activePreviewDurationMs)) * 100))}%`,
                width: 24,
                transform: 'translate3d(-50%, 0, 0)',
                pointerEvents: 'auto',
                cursor: 'ew-resize',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                touchAction: 'none',
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                const container = timelineScrollRef.current;
                const trackContent = container?.querySelector('[data-kd-tracks-area]') as HTMLElement | null;
                const scrubDurMs = Math.max(1000, activePreviewDurationMs);
                let scrubRaf = 0;
                let pendingX = e.clientX;
                const updateFromClientX = (clientX: number) => {
                  if (trackContent) {
                    const rect = trackContent.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
                    seekToMs(Math.round(ratio * scrubDurMs));
                  }
                };
                updateFromClientX(e.clientX);
                const onMove = (ev: PointerEvent) => {
                  ev.preventDefault();
                  pendingX = ev.clientX;
                  if (!scrubRaf) {
                    scrubRaf = window.requestAnimationFrame(() => {
                      scrubRaf = 0;
                      updateFromClientX(pendingX);
                    });
                  }
                };
                const onUp = () => {
                  if (scrubRaf) window.cancelAnimationFrame(scrubRaf);
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              }}
            >
              {/* Floating Hover/Scrub Timecode Capsule */}
              <div className="kd-playhead-tooltip" aria-hidden="true">
                {formatClockShort(playheadMs)}
              </div>
              {/* Tactile Top CapCut Playhead Head */}
              <div
                className="kd-playhead-cap"
                style={{
                  width: 12,
                  height: 14,
                  borderRadius: '4px 4px 2px 2px',
                  background: '#9AF2C1',
                  boxShadow: '0 0 10px rgba(154,242,193,0.75)',
                  clipPath: 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)',
                  flexShrink: 0,
                }}
              />
              {/* Crisp Vertical Needle */}
              <div
                style={{
                  width: 2,
                  flex: 1,
                  background: '#9AF2C1',
                  boxShadow: '0 0 8px rgba(154,242,193,0.55)',
                }}
              />
            </div>
          </div>
          </div>
        </div>
      </div>
      )}

      {/* 4. Mobile & Tablet Responsive Bottom Navigation Bar (< 1024px only) */}
      {isCompactViewport && (
        <nav className="kd-mobile-nav" aria-label="Studio workspace sections">
          <button
            type="button"
            className={`kd-mobile-nav-btn${mobilePane === 'preview' ? ' active' : ''}`}
            onClick={() => setMobilePane('preview')}
          >
            <Play size={16} />
            <span>Preview</span>
          </button>
          <button
            type="button"
            className={`kd-mobile-nav-btn${mobilePane === 'left' ? ' active' : ''}`}
            onClick={() => setMobilePane('left')}
          >
            <Layers size={16} />
            <span>Steps &amp; Subs</span>
          </button>
          <button
            type="button"
            className={`kd-mobile-nav-btn${mobilePane === 'right' ? ' active' : ''}`}
            onClick={() => setMobilePane('right')}
          >
            <Sparkles size={16} />
            <span>AI Studio</span>
          </button>
          <button
            type="button"
            className={`kd-mobile-nav-btn${mobilePane === 'timeline' ? ' active' : ''}`}
            onClick={() => setMobilePane('timeline')}
          >
            <Scissors size={16} />
            <span>Timeline</span>
          </button>
        </nav>
      )}

      {/* Custom AI Settings Modal (API Keys, Models, ASR, Voice, Video & Export Defaults) */}
      <AiSettingsModal
        open={showAiSettingsModal}
        onClose={() => setShowAiSettingsModal(false)}
        onSaved={(d) => {
          setSelectedVoice(d.defaultVoice);
          setSourceAudioMode(d.backingMode);
          setBgmDuckPercent(d.backingVolumePct);
          setRenderStyle(d.renderStyle);
          setChineseRemoveMode(d.chineseRemoveMode);
          setChineseRemoveBottomPct(d.chineseRemoveBottomPct);
          setChineseRemoveTopPct(d.chineseRemoveTopPct);
          setExportResolution(d.defaultResolution);
          setEncoderChoice(d.encoderChoice);
          setCloudConsent(d.allowCloudUpload);
          setAsrMode(
            d.asrMode === 'cloud-groq'
              ? 'cloud-groq'
              : d.asrMode === 'local-faster-whisper'
                ? 'local-only'
                : 'local-first'
          );
          setCapabilities((prev) =>
            prev
              ? {
                  ...prev,
                  geminiConfigured: d.geminiConfigured,
                  groqConfigured: d.groqConfigured,
                }
              : prev
          );
          appendLog(
            `Saved custom AI settings (Gemini=${d.geminiModel}, ASR=${d.asrMode}, Style=${d.renderStyle}, Backing=${d.backingMode} ${d.backingVolumePct}%).`
          );
          flashToast('Saved custom AI & Studio settings!');
        }}
      />

      {/* Export Modal with Automated Pre-Export QA Gate */}
      {showExportModal && (
        <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="modal-card kd-export-modal" style={{ width: 520, maxWidth: '94vw', padding: '16px 18px', gap: 11, maxHeight: '92dvh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 15.5, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={15} color="#9AF2C1" />
                <span>Export KhmerDrama Deliverables</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowExportModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ padding: '10px 11px', borderRadius: 11, background: 'rgba(9,13,22,0.88)', border: `1px solid ${qaReport.overall === 'PASS' ? 'rgba(52,211,153,0.34)' : qaReport.overall === 'WARNING' ? 'rgba(245,158,11,0.36)' : 'rgba(248,113,113,0.4)'}`, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700, gap: 8 }}>
                <span>Pre-Export QA Gate</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {qaReport.overall === 'WARNING' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10 }}
                      disabled={isFixingAllBeats}
                      onClick={() => {
                        handleAutoShortenLongLines();
                        void handleAutoFixQaSubtitles();
                        if (recapSegments.length > 0) {
                          updateRecapWithUndo((prev) => deduplicateRecapSceneClips(prev, segments, mediaDurationMs));
                        }
                      }}
                    >
                      {isFixingAllBeats ? <Loader2 size={10} className="spin" /> : <Sparkles size={10} color="#9AF2C1" />}
                      Fix All Warnings
                    </button>
                  )}
                  <span
                    style={{
                      color: qaReport.overall === 'PASS' ? '#8DE9B8' : qaReport.overall === 'WARNING' ? '#F4C56B' : '#FCA5A5',
                      fontFamily: 'var(--mono)',
                      fontSize: 11,
                    }}
                  >
                    {qaReport.overall}
                  </span>
                </div>
              </div>
              {qaReport.items.map((item) => (
                <div key={item.code} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                    <span>{item.label}</span>
                    <span style={{ fontFamily: 'var(--mono)', color: item.severity === 'FAILED' ? '#FCA5A5' : item.severity === 'WARNING' ? '#F4C56B' : '#8DE9B8' }}>{item.severity}</span>
                  </div>
                  {item.severity !== 'PASS' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, color: item.severity === 'FAILED' ? '#FCA5A5' : '#FDE68A', opacity: 0.92 }}>
                        {item.detail}
                      </span>
                      {item.code === 'KHMER_VALIDATION' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 9.5, padding: '2px 7px' }}
                          disabled={isFixingAllBeats}
                          onClick={() => void handleAutoFixQaSubtitles()}
                        >
                          {isFixingAllBeats ? <Loader2 size={10} className="spin" /> : <Sparkles size={10} color="#9AF2C1" />}
                          Auto-Fix Khmer
                        </button>
                      )}
                      {item.code === 'AUDIO_SPEED_FIT' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 9.5, padding: '2px 7px' }}
                          onClick={handleAutoShortenLongLines}
                        >
                          <Scissors size={10} color="#9AF2C1" /> Auto-Shorten
                        </button>
                      )}
                      {item.code === 'SCENE_CONFIDENCE' && recapSegments.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 9.5, padding: '2px 7px' }}
                          onClick={() => {
                            const cleaned = deduplicateRecapSceneClips(recapSegments, segments, mediaDurationMs);
                            updateRecapWithUndo(() => cleaned);
                            appendLog(`Auto-fixed Scene Evidence Matching: deduplicated ${recapSegments.length} -> ${cleaned.length} disjoint beats.`);
                            flashToast(`Fixed scene clips (${cleaned.length} clean non-overlapping beats)!`);
                          }}
                        >
                          <Sparkles size={10} color="#9AF2C1" /> Auto-Fix Clips
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {recapSegments.length === 0 && videoFileUrl && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: 4, fontSize: 11 }}
                  disabled={isRunningPipeline}
                  onClick={() => {
                    setShowExportModal(false);
                    void handleRunSinglePipelineStep(4);
                  }}
                >
                  <Sparkles size={12} color="#9AF2C1" /> Generate Recap Script (Step 04)
                </button>
              )}
            </div>
            <div className="kd-export-files-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 4px', fontSize: 11 }} disabled={segments.length === 0} onClick={() => downloadTextFile(serializeDramaToSrt(segments, true), 'khmer_subtitles.srt')}>
                <Download size={12} /> .SRT
              </button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 4px', fontSize: 11 }} disabled={segments.length === 0} onClick={() => downloadTextFile(serializeDramaToVtt(segments, true), 'khmer_subtitles.vtt')}>
                <Download size={12} /> .VTT
              </button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 4px', fontSize: 11 }} disabled={segments.length === 0} onClick={() => downloadTextFile(serializeDramaToAss(segments, projectTitle, true), 'khmer_subtitles.ass')}>
                <Download size={12} /> .ASS
              </button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 4px', fontSize: 11 }} disabled={recapSegments.length === 0} onClick={() => downloadTextFile(JSON.stringify({ projectTitle, narrationStyle, aspectRatio, directorPlan, recapSegments }, null, 2), 'khmer_recap_plan.json', 'application/json')}>
                <Download size={12} /> .JSON
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>Render Visual Style</span>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: '#9AF2C1', textTransform: 'uppercase' }}>{renderStyle.replace('_', ' ')}</span>
              </div>
              <div className="kd-export-styles-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                {([
                  { id: 'clean', label: 'Clean', swatch: 'linear-gradient(135deg, #CBD5E1, #64748B)' },
                  { id: 'cinematic', label: 'Cinematic', swatch: 'linear-gradient(135deg, #0EA5E9, #1E293B)' },
                  { id: 'vivid', label: 'Vivid', swatch: 'linear-gradient(135deg, #34D399, #F59E0B)' },
                  { id: 'warm_drama', label: 'Warm', swatch: 'linear-gradient(135deg, #FB923C, #B45309)' },
                  { id: 'cool_noir', label: 'Noir', swatch: 'linear-gradient(135deg, #6366F1, #0F172A)' },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`kd-dur-pill${renderStyle === st.id ? ' active' : ''}`}
                    style={{ fontSize: 10.5, padding: '6px 4px', gap: 5 }}
                    disabled={isRenderingMp4}
                    onClick={() => setRenderStyle(st.id)}
                  >
                    <span className="kd-swatch-dot" style={{ background: st.swatch }} />
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>FFmpeg Output Resolution ({aspectRatio})</span>
              <div className="pill-tabs kd-segmented-tray">
                {(['720p', '1080p', '4k'] as const).map((resOpt) => (
                  <button
                    key={resOpt}
                    type="button"
                    className={`pill-tab${exportResolution === resOpt ? ' active' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11, fontFamily: 'var(--mono)', textTransform: 'uppercase' }}
                    onClick={() => setExportResolution(resOpt)}
                  >
                    {resOpt}
                  </button>
                ))}
              </div>
            </div>
            {/* Live Export Spec Summary Chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 10, fontFamily: 'var(--mono)' }}>
              <span className="badge" style={{ color: '#9AF2C1', background: 'rgba(154,242,193,0.09)' }}>
                {aspectRatio} · {exportResolution.toUpperCase()}
              </span>
              <span className="badge" style={{ color: '#CBD5E1', background: 'rgba(255,255,255,0.05)' }}>
                {sourceAudioMode === 'muted' || bgmDuckPercent === 0 ? 'SFX Muted' : `AI SFX ${bgmDuckPercent}%`}
              </span>
              <span className="badge" style={{ color: mutedTracks.subtitles ? '#94A3B8' : '#FDE68A', background: 'rgba(255,255,255,0.05)' }}>
                {mutedTracks.subtitles ? 'Subtitles Hidden' : `Subtitles ${subtitlePos} (${subtitleFontSize}px)`}
              </span>
              <span className="badge" style={{ color: '#BCA6FF', background: 'rgba(188,166,255,0.09)' }}>
                {encoderChoice}
              </span>
            </div>
            {isRenderingMp4 && (
              <div className="kd-render-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: '#ECFDF5' }}>
                    <span className="kd-render-dot" />
                    <span>FFmpeg Studio Render Engine</span>
                  </div>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 700, color: '#9AF2C1' }}>
                    {formatClockShort(renderElapsedSec * 1000)}
                  </span>
                </div>
                <div className="kd-render-shimmer-track">
                  <div className="kd-render-shimmer-bar" />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 10.5, color: '#94A3B8' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {renderStageText || 'Encoding H.264/AAC MP4…'}
                  </span>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 9.5, color: '#A7F3D0', flexShrink: 0, textTransform: 'uppercase' }}>
                    {exportResolution} · {renderStyle.replace('_', ' ')}
                  </span>
                </div>
              </div>
            )}
            {hasStaleRequiredSteps && (
              <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#FDE68A', fontSize: 11 }}>
                <strong>Recap export blocked — STALE artifacts detected:</strong> Re-run stale pipeline steps so final Recap MP4 uses fresh narration, scenes, and mixed audio.
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={hasStaleRequiredSteps || isRenderingMp4 || isExportingVideo || (!videoFileUrl && recapSegments.length === 0)}
              onClick={() => void handleRenderRealMp4()}
            >
              {isRenderingMp4 ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
              {isRenderingMp4
                ? 'Rendering AI Story Recap MP4 with FFmpeg + Khmer Voice…'
                : `Render AI Story Recap MP4 (${exportResolution} · Cut Scenes + Narrator)`}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isRenderingMp4 || isExportingVideo || !videoFileUrl || !segments.some((s) => s.translated_text.trim().length > 0)}
              onClick={() => void handleRenderRealDubbingMp4()}
            >
              <Mic size={15} />
              {`Render AI Dubbing MP4 (${exportResolution} · Male/Female Voices + SFX)`}
            </button>
            {lastRenderedMp4 && (
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontWeight: 700, color: '#8DE9B8', wordBreak: 'break-all' }}>
                  ✓ Verified MP4: {lastRenderedMp4.fileName}
                </div>
                <div style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: '#CBD5E1' }}>
                  {lastRenderedMp4.probe.width}×{lastRenderedMp4.probe.height} · {lastRenderedMp4.probe.durationSec}s · {lastRenderedMp4.probe.videoCodec}/{lastRenderedMp4.probe.audioCodec} · {(lastRenderedMp4.sizeBytes / 1024 / 1024).toFixed(2)} MB
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1, fontSize: 11.5, padding: '6px 10px' }}
                    disabled={isDownloadingMp4}
                    onClick={() => {
                      void triggerServerFileDownload(lastRenderedMp4.downloadUrl, lastRenderedMp4.fileName);
                    }}
                  >
                    {isDownloadingMp4 ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                    {isDownloadingMp4 ? 'Saving MP4 to Downloads…' : 'Download MP4 to Computer'}
                  </button>
                  <a
                    href={buildForcedDownloadUrl(lastRenderedMp4.downloadUrl, lastRenderedMp4.fileName)}
                    download={lastRenderedMp4.fileName}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '6px 9px', textDecoration: 'none' }}
                    title="Direct browser download link"
                  >
                    Direct
                  </a>
                  <a
                    href={`${API_BASE_URL}${lastRenderedMp4.downloadUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '6px 10px', textDecoration: 'none' }}
                  >
                    <Play size={12} /> Watch
                  </a>
                </div>
              </div>
            )}
            <div className="kd-export-secondary-grid" style={{ display: 'grid', gridTemplateColumns: onSendToVideoEditor ? '1fr 1fr' : '1fr', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '7px 10px', fontSize: 11 }}
                disabled={!qaReport.canExport || isExportingVideo || isRenderingMp4}
                onClick={() => void handleRenderDirectVideo()}
              >
                {isExportingVideo ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                {isExportingVideo ? `WebM (${exportProgressPct}%)…` : 'Quick Preview (.WebM)'}
              </button>
              {onSendToVideoEditor && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '7px 10px', fontSize: 11 }}
                  disabled={!qaReport.canExport || isExportingVideo}
                  onClick={() => { setShowExportModal(false); handlePushToVideoEditor(); }}
                >
                  <Film size={13} color="#BCA6FF" /> Open in Video Editor
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showCommandPalette && (
        <div className="modal-backdrop" onClick={() => setShowCommandPalette(false)}>
          <div
            className="modal-card kd-command-palette"
            style={{ width: 480, maxWidth: '94vw', padding: 14, gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 10, background: 'rgba(8, 12, 22, 0.9)', border: '1px solid rgba(154, 242, 193, 0.35)' }}>
              <Search size={15} color="#9AF2C1" />
              <input
                type="text"
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Type a smart action (Recap, Auto Dub, Fix Words, 9:16, Export…)"
                style={{ flex: 1, background: 'transparent', border: 'none', color: '#F8FAFC', fontSize: 12.5, outline: 'none' }}
              />
              <kbd style={{ fontFamily: 'var(--mono)', fontSize: 10, color: '#94A3B8', padding: '1px 5px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.12)' }}>
                ESC
              </kbd>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 320, overflowY: 'auto' }}>
              {[
                {
                  id: 'import',
                  label: 'Import Chinese Drama Video or SRT',
                  hint: 'Upload',
                  icon: <Upload size={13} color="#9AF2C1" />,
                },
                {
                  id: 'recap',
                  label: 'Run Smart AI Story Recap Pipeline (10 Steps)',
                  hint: 'AI Recap',
                  icon: <Sparkles size={13} color="#9AF2C1" />,
                },
                {
                  id: 'autodub',
                  label: 'Run 1-Click Auto Dub (AI SFX + Male/Female Khmer)',
                  hint: 'Auto Dub',
                  icon: <Mic size={13} color="#9AF2C1" />,
                },
                {
                  id: 'fixwords',
                  label: `Smart AI Fix All Khmer Words (${beatsWithWordIssues.length} flagged)`,
                  hint: 'Script',
                  icon: <CheckCircle2 size={13} color="#34D399" />,
                },
                {
                  id: 'subs',
                  label: mutedTracks.subtitles ? 'Show Subtitles & Title on Video' : 'Hide Subtitles & Title on Video',
                  hint: 'C',
                  icon: <Subtitles size={13} color="#FBBF24" />,
                },
                {
                  id: 'tiktok',
                  label: 'Switch Aspect Ratio to 9:16 (TikTok / Reels)',
                  hint: '9:16',
                  icon: <Film size={13} color="#BCA6FF" />,
                },
                {
                  id: 'youtube',
                  label: 'Switch Aspect Ratio to 16:9 (YouTube / Facebook)',
                  hint: '16:9',
                  icon: <Film size={13} color="#BCA6FF" />,
                },
                {
                  id: 'settings',
                  label: 'Open AI Settings (API Keys, Models, Voices, GPU)',
                  hint: 'Config',
                  icon: <Settings size={13} color="#9AF2C1" />,
                },
                {
                  id: 'export',
                  label: 'Export Final MP4 / SRT / ASS / JSON',
                  hint: 'Ctrl+E',
                  icon: <Download size={13} color="#9AF2C1" />,
                },
              ]
                .filter(
                  (cmd) =>
                    !commandQuery.trim() ||
                    cmd.label.toLowerCase().includes(commandQuery.trim().toLowerCase()) ||
                    cmd.hint.toLowerCase().includes(commandQuery.trim().toLowerCase())
                )
                .map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    className="kd-cmd-item"
                    onClick={() => {
                      setShowCommandPalette(false);
                      if (cmd.id === 'import') fileInputRef.current?.click();
                      else if (cmd.id === 'recap') void handleRunFullRecapPipeline();
                      else if (cmd.id === 'autodub') {
                        setLeftTab('subtitles');
                        void handleRunOneClickAutoDub();
                      } else if (cmd.id === 'fixwords') void handleFixAllKhmerBeats();
                      else if (cmd.id === 'subs') toggleTrackMute('subtitles');
                      else if (cmd.id === 'tiktok') setAspectRatio('9:16');
                      else if (cmd.id === 'youtube') setAspectRatio('16:9');
                      else if (cmd.id === 'settings') setShowAiSettingsModal(true);
                      else if (cmd.id === 'export') setShowExportModal(true);
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      {cmd.icon}
                      <span>{cmd.label}</span>
                    </span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: '#64748B' }}>{cmd.hint}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {showShortcutsModal && (
        <div className="modal-backdrop" onClick={() => setShowShortcutsModal(false)}>
          <div className="modal-card" style={{ width: 460, maxWidth: '94vw', padding: 20, gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Keyboard size={16} color="#9AF2C1" /> CapCut Keyboard Shortcuts
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowShortcutsModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
              {[
                ['Space  or  K', 'Play / Pause'],
                ['V  /  B', 'Select Tool / Razor Cut Blade (click clip to slice)'],
                ['S  or  Ctrl + B', 'Split Active Scene Beat at Playhead'],
                ['Q ([)  /  W (])', 'Trim Left / Trim Right'],
                ['M', 'Add / Remove Timeline Marker'],
                ['Shift + M  /  C', 'Mute Narration / Toggle Khmer Captions'],
                ['J  /  L', 'Seek -1s / +1s'],
                ['← / → (Shift)', 'Step ±0.1s (±1s with Shift)'],
                ['Home  /  End', 'Jump to Start / End'],
                ['Alt + ↑ / ↓', 'Video Zoom ±10% inside frame'],
                ['+ / -  (or Ctrl+Wheel)', 'Timeline Zoom In / Zoom Out'],
                ['Shift + Z  /  Ctrl + 0', 'Fit / Reset Zoom 100%'],
                ['Delete / Backspace', 'Delete Active Scene Beat'],
                ['Ctrl + Z / Ctrl + Y', 'Undo / Redo Script & Beats'],
                ['F  /  Ctrl + E  /  ?', 'Big Preview / Export MP4 / Shortcuts'],
              ].map(([keys, desc]) => (
                <div
                  key={keys}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '5px 8px',
                    borderRadius: 7,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <span style={{ color: '#CBD5E1' }}>{desc}</span>
                  <kbd
                    style={{
                      fontFamily: 'var(--mono)',
                      fontSize: 10.5,
                      padding: '2px 7px',
                      borderRadius: 5,
                      background: 'rgba(154, 242, 193, 0.14)',
                      color: '#9AF2C1',
                      border: '1px solid rgba(154, 242, 193, 0.3)',
                    }}
                  >
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="kd-toast-pill" role="status" aria-live="polite">
          <span className="kd-toast-icon">
            <Sparkles size={12} color="#9AF2C1" />
          </span>
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
