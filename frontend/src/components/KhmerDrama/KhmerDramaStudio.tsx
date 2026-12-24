import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  FolderOpen,
  Languages,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiPost } from '../../services/apiClient';
import type { VideoClip } from '../../types/studio';
import {
  computeAudioDurationFit,
  DRAMA_10_STEP_WORKFLOW,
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
  type DramaSectionId,
  type DramaSubtitleSegment,
} from '../../utils/khmerDramaEngine';
import {
  buildNarrationDirectorPlan,
  buildTriTextRepresentation,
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

const SIDEBAR_ITEMS: Array<{ id: DramaSectionId; label: string; icon: React.ReactNode }> = [
  { id: 'projects', label: 'Projects', icon: <FolderOpen size={15} /> },
  { id: 'import', label: 'Import Media', icon: <Upload size={15} /> },
  { id: 'recap', label: 'AI Story Recap', icon: <Sparkles size={15} /> },
  { id: 'dubbing', label: 'AI Dubbing', icon: <Mic size={15} /> },
  { id: 'subtitles', label: 'Subtitles', icon: <Subtitles size={15} /> },
  { id: 'characters', label: 'Characters', icon: <Users size={15} /> },
  { id: 'voice', label: 'Voice Studio', icon: <Volume2 size={15} /> },
  { id: 'batch', label: 'Batch Queue', icon: <Layers size={15} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={15} /> },
];

const NARRATION_STYLES: DramaNarrationStyle[] = [
  'Cinematic',
  'Emotional Drama',
  'Suspense',
  'Romance',
  'Action',
  'Comedy',
  'Historical',
  'Neutral Documentary',
];

const DURATION_OPTIONS = [
  { label: '1 minute', sec: 60 },
  { label: '3 minutes', sec: 180 },
  { label: '5 minutes', sec: 300 },
  { label: '8 minutes', sec: 480 },
  { label: '10 minutes', sec: 600 },
  { label: '15 minutes', sec: 900 },
];

const DRAMA_DRAFT_KEY = 'cuttool_khmer_drama_draft_v2';

interface SavedDramaDraft {
  projectTitle?: string;
  seriesName?: string;
  narrationStyle?: DramaNarrationStyle;
  selectedVoice?: string;
  targetDurationSec?: number;
  aspectRatio?: DramaAspectRatio;
  segments?: DramaSubtitleSegment[];
  recapSegments?: DramaRecapSegment[];
  mediaDurationMs?: number;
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
  const [section, setSection] = useState<DramaSectionId>('recap');
  const [projectTitle, setProjectTitle] = useState(
    initialDraft?.projectTitle || 'The Hidden Heir · 隐藏继承人 Ep.01'
  );
  const [seriesName, setSeriesName] = useState(initialDraft?.seriesName || 'The Hidden Heir');
  const [narrationStyle, setNarrationStyle] = useState<DramaNarrationStyle>(
    initialDraft?.narrationStyle || 'Cinematic'
  );
  const [selectedVoice, setSelectedVoice] = useState<string>(
    initialDraft?.selectedVoice || 'km-KH-PisethNeural'
  );
  const [targetDurationSec, setTargetDurationSec] = useState<number>(
    initialDraft?.targetDurationSec || 480
  );
  const [aspectRatio, setAspectRatio] = useState<DramaAspectRatio>(
    initialDraft?.aspectRatio || '9:16'
  );
  const [bgmDuckPercent, setBgmDuckPercent] = useState<number>(18);
  const [asrMode, setAsrMode] = useState<'local-first' | 'cloud-groq' | 'local-only'>('local-first');
  const [cloudConsent, setCloudConsent] = useState<boolean>(false);
  const [encoderChoice, setEncoderChoice] = useState<'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264'>('libx264');

  const [videoFileUrl, setVideoFileUrl] = useState<string>('');
  const [videoFileName, setVideoFileName] = useState<string>('hidden_heir_ep01_sample.mp4');
  const [mediaDurationMs, setMediaDurationMs] = useState<number>(
    initialDraft?.mediaDurationMs || 22000
  );

  const [segments, setSegments] = useState<DramaSubtitleSegment[]>(
    initialDraft?.segments && initialDraft.segments.length > 0
      ? initialDraft.segments
      : SAMPLE_DRAMA_SEGMENTS
  );
  const [recapSegments, setRecapSegments] = useState<DramaRecapSegment[]>(
    initialDraft?.recapSegments && initialDraft.recapSegments.length > 0
      ? initialDraft.recapSegments
      : SAMPLE_DRAMA_RECAP
  );
  const [glossary, setGlossary] = useState<DramaGlossaryEntry[]>([]);
  const [capabilities, setCapabilities] = useState<DramaCapabilities | null>(null);

  const [playheadMs, setPlayheadMs] = useState<number>(1500);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const [activePipelineStage, setActivePipelineStage] = useState<number>(-1);
  const [isRunningPipeline, setIsRunningPipeline] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([
    '[Studio] KhmerDrama AI Studio ready · Loaded sample episode "The Hidden Heir Ep.01".',
  ]);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [subSearch, setSubSearch] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // New character glossary form
  const [newZh, setNewZh] = useState('');
  const [newKm, setNewKm] = useState('');
  const [newRole, setNewRole] = useState('character');
  const [newGender, setNewGender] = useState<'male' | 'female' | 'neutral'>('male');
  const [newVoice, setNewVoice] = useState('km-KH-PisethNeural');

  // Voice Studio test text
  const [voiceTestText, setVoiceTestText] = useState(
    'សួស្ដី អ្នកទាំងអស់គ្នា ថ្ងៃនេះយើងនឹងមកទស្សនាសាច់រឿងភាគចិនដ៏ជក់ចិត្តមួយ។'
  );
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [cacheStats, setCacheStats] = useState<{ fileCount: number; totalMb: number } | null>(null);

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

  // Auto-save unfinished KhmerDrama project so reloading resumes right where the user left off
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          DRAMA_DRAFT_KEY,
          JSON.stringify({
            projectTitle,
            seriesName,
            narrationStyle,
            selectedVoice,
            targetDurationSec,
            aspectRatio,
            segments,
            recapSegments,
            mediaDurationMs,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    projectTitle,
    seriesName,
    narrationStyle,
    selectedVoice,
    targetDurationSec,
    aspectRatio,
    segments,
    recapSegments,
    mediaDurationMs,
  ]);

  // Batch queue state
  const [batchJobs, setBatchJobs] = useState<DramaBatchJob[]>([
    {
      id: 'job-ep01',
      title: 'The Hidden Heir · Ep.01',
      seriesName: 'The Hidden Heir',
      mode: 'recap',
      status: 'completed',
      progress: 100,
      stageLabel: 'Final Export Ready',
      estimatedCostUsd: 0.04,
    },
    {
      id: 'job-ep02',
      title: 'The Hidden Heir · Ep.02',
      seriesName: 'The Hidden Heir',
      mode: 'dubbing',
      status: 'queued',
      progress: 0,
      stageLabel: 'Waiting for GPU / Gemini worker',
      estimatedCostUsd: 0.06,
    },
  ]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stagePreviewRef = useRef<HTMLDivElement | null>(null);

  const appendLog = (line: string) => {
    const ts = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${ts}] ${line}`, ...prev.slice(0, 79)]);
  };

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  useEffect(() => {
    void fetch(`${API_BASE_URL}/api/drama/capabilities`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: DramaCapabilities }) => {
        if (res.data) {
          setCapabilities(res.data);
          if (res.data.hardwareEncoders.includes('h264_nvenc')) {
            setEncoderChoice('h264_nvenc');
          }
          appendLog(
            `Probed system: ${res.data.system.cpuCount} CPU cores, ${res.data.system.totalRamGb} GB RAM, Gemini=${res.data.geminiConfigured ? 'Live' : 'Demo'}`
          );
        }
      })
      .catch(() => {
        // Offline fallback
      });

    void fetch(`${API_BASE_URL}/api/drama/glossary`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: { entries: DramaGlossaryEntry[] } }) => {
        if (res.data?.entries) setGlossary(res.data.entries);
      })
      .catch(() => {
        // Ignore
      });

    void fetch(`${API_BASE_URL}/api/drama/cache-stats`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: { data?: { fileCount: number; totalMb: number } }) => {
        if (res.data) setCacheStats(res.data);
      })
      .catch(() => {
        // Ignore
      });
  }, []);

  // Playback loop for preview player & playhead
  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setPlayheadMs((prev) => {
        const next = prev + dt;
        if (next >= mediaDurationMs) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, mediaDurationMs]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoFileUrl) return;
    if (isPlaying && v.paused) {
      void v.play().catch(() => {});
    } else if (!isPlaying && !v.paused) {
      v.pause();
    }
  }, [isPlaying, videoFileUrl]);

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

  const lastPlayedBeatRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      lastPlayedBeatRef.current = null;
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      return;
    }
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, bgmDuckPercent / 100));
    }
    if (section === 'recap' && activeRecapBeat?.audioUrl && lastPlayedBeatRef.current !== activeRecapBeat.segment_id) {
      lastPlayedBeatRef.current = activeRecapBeat.segment_id;
      if (audioRef.current) {
        audioRef.current.src = activeRecapBeat.audioUrl;
        void audioRef.current.play().catch(() => {});
      }
    }
  }, [isPlaying, section, activeRecapBeat, bgmDuckPercent]);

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
          appendLog(`Imported ${parsed.length} zero-drift subtitle segments from "${file.name}".`);
          flashToast(`Imported ${parsed.length} subtitles from ${file.name}`);
          setSection('subtitles');
        }
      } else if (
        lower.endsWith('.mp4') ||
        lower.endsWith('.webm') ||
        lower.endsWith('.mov') ||
        lower.endsWith('.mkv') ||
        lower.endsWith('.avi')
      ) {
        const blobUrl = URL.createObjectURL(file);
        setVideoFileUrl(blobUrl);
        setVideoFileName(file.name);
        setProjectTitle(file.name.replace(/\.[^/.]+$/, ''));
        appendLog(`Loaded video "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB).`);
        flashToast(`Loaded video "${file.name}"`);
      }
    }
  };

  const handleTranslateAllSubtitles = async () => {
    setIsRunningPipeline(true);
    setActivePipelineStage(2);
    appendLog(`Translating ${segments.length} Chinese segments -> Khmer (Zero-Drift + Glossary)...`);
    try {
      const res = await apiPost<{
        data: {
          translations: DramaSubtitleSegment[];
          provider: string;
          repairedCount: number;
        };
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
              voice: matchedGloss?.voice || orig?.voice || selectedVoice,
            };
          })
        );
        appendLog(
          `Translated ${res.data.translations.length} lines via ${res.data.provider} (Repaired: ${res.data.repairedCount}).`
        );
        flashToast('Translated all Chinese subtitles to natural Khmer!');
      }
    } catch (err) {
      appendLog(`Translation error: ${err instanceof Error ? err.message : 'Unknown error'}`);
      flashToast('Translation request failed — check backend server.');
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleRunFullRecapPipeline = async () => {
    setIsRunningPipeline(true);
    try {
      setActivePipelineStage(0);
      appendLog('Stage 01: Analyzing media metadata & scene boundaries...');
      await new Promise((r) => setTimeout(r, 120));

      setActivePipelineStage(1);
      appendLog(`Stage 02: Verifying ${segments.length} transcript segments (${asrMode})...`);

      setActivePipelineStage(2);
      // Auto-translate any pending Chinese segments first so Recap has full Khmer context
      const hasPendingSubs = segments.some((s) => s.status === 'pending' || !s.translated_text.trim());
      if (hasPendingSubs && segments.length > 0) {
        appendLog('Stage 03a: Translating pending Chinese subtitles -> Khmer...');
        const trRes = await apiPost<{
          data: { translations: DramaSubtitleSegment[] };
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
        if (trRes.data?.translations) {
          setSegments((prev) =>
            trRes.data.translations.map((tr) => {
              const orig = prev.find((p) => p.id === tr.id);
              return {
                ...tr,
                start_ms: orig ? orig.start_ms : tr.start_ms,
                end_ms: orig ? orig.end_ms : tr.end_ms,
                voice: orig?.voice || selectedVoice,
              };
            })
          );
        }
      }

      appendLog('Stage 03b: Generating Gemini Khmer Story Recap & matching source clips...');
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
      const nextRecap = (recapRes.data?.recapSegments || SAMPLE_DRAMA_RECAP).map((beat) => {
        const locked = lockedMap.get(beat.segment_id);
        return locked ? { ...beat, source_clips: locked.source_clips, lockedScene: true } : beat;
      });

      setActivePipelineStage(3);
      appendLog(
        `Stage 04: Synthesizing Khmer voice (${selectedVoice}) with bounded 3-worker pool...`
      );

      // Bounded 3-worker parallel TTS synthesis pool
      const withAudio: DramaRecapSegment[] = [...nextRecap];
      const CONCURRENCY = 3;
      for (let i = 0; i < nextRecap.length; i += CONCURRENCY) {
        const batch = nextRecap.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          batch.map(async (beat) => {
            try {
              const tts = await apiPost<{ data: { audioUrl: string; provider: string } }>(
                '/api/drama/tts',
                { text: beat.narration_km, voice: selectedVoice }
              );
              return {
                ...beat,
                audioUrl: tts.data?.audioUrl ? `${API_BASE_URL}${tts.data.audioUrl}` : undefined,
              };
            } catch {
              return beat;
            }
          })
        );
        results.forEach((resBeat, offset) => {
          withAudio[i + offset] = resBeat;
        });
      }
      setRecapSegments(withAudio);

      setActivePipelineStage(4);
      appendLog(`Stage 05: Assembling timeline with ${bgmDuckPercent}% sidechain audio ducking...`);
      await new Promise((r) => setTimeout(r, 120));

      setActivePipelineStage(5);
      appendLog(`Stage 06: Recap ready (${withAudio.length} scenes · ${aspectRatio} · ${narrationStyle}).`);
      flashToast(`Generated ${withAudio.length}-scene Khmer Story Recap!`);
    } catch (err) {
      appendLog(`Pipeline error: ${err instanceof Error ? err.message : 'Failed'}`);
      flashToast('Recap pipeline encountered an error.');
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleRunBatchQueue = async () => {
    const queued = batchJobs.filter((j) => j.status === 'queued' || j.status === 'failed');
    if (queued.length === 0) {
      flashToast('All jobs in the batch queue are already completed.');
      return;
    }
    for (const job of queued) {
      setBatchJobs((prev) =>
        prev.map((j) =>
          j.id === job.id ? { ...j, status: 'running', progress: 25, stageLabel: 'Translating & Analyzing…' } : j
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
            j.id === job.id ? { ...j, progress: 70, stageLabel: 'Synthesizing Khmer Voice…' } : j
          )
        );
        await apiPost('/api/drama/tts', {
          text: `សង្ខេបរឿង ${job.title}`,
          voice: selectedVoice,
        });
        setBatchJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: 'completed', progress: 100, stageLabel: 'Export Ready' } : j
          )
        );
        appendLog(`Batch job completed: ${job.title}`);
      } catch {
        setBatchJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: 'failed', stageLabel: 'Error — click Run Queue to retry' } : j
          )
        );
      }
    }
    flashToast('Batch queue processing finished!');
  };

  const handleSynthesizePreview = async (id: string, text: string, voice: string) => {
    setTtsLoadingId(id);
    try {
      const res = await apiPost<{ data: { audioUrl: string; provider: string } }>('/api/drama/tts', {
        text,
        voice,
      });
      if (res.data?.audioUrl) {
        const fullUrl = `${API_BASE_URL}${res.data.audioUrl}`;
        if (audioRef.current) {
          audioRef.current.src = fullUrl;
          void audioRef.current.play().catch(() => {});
        }
        appendLog(`Synthesized voice (${voice} via ${res.data.provider}).`);
        flashToast(`Playing ${voice} preview`);
      }
    } catch {
      flashToast('Could not synthesize preview audio.');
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
        appendLog(`Saved glossary entry: ${res.data.entry.zh} -> ${res.data.entry.km}`);
        flashToast(`Added "${res.data.entry.zh}" to Series Glossary`);
      }
    } catch {
      flashToast('Failed to save glossary entry.');
    }
  };

  const handleDeleteGlossary = async (id: string) => {
    try {
      await fetch(`${API_BASE_URL}/api/drama/glossary/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setGlossary((prev) => prev.filter((g) => g.id !== id));
    } catch {
      // ignore
    }
  };

  const downloadTextFile = (content: string, filename: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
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
        label: beat.narration_km.slice(0, 36),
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

  const previewAspectCss: Record<DramaAspectRatio, { w: number; h: number }> = {
    '9:16': { w: 204, h: 356 },
    '16:9': { w: 420, h: 236 },
    '1:1': { w: 300, h: 300 },
    '4:5': { w: 256, h: 320 },
  };
  const stageSize = previewAspectCss[aspectRatio];

  const validSubCount = segments.filter((s) => s.status === 'valid').length;
  const reviewSubCount = segments.filter((s) => s.status === 'needs_review').length;

  return (
    <div className="kd-shell">
      <audio ref={audioRef} hidden />

      {/* Top Studio Bar */}
      <header className="kd-topbar admin-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> Studio
          </button>
          <CutToolLogo size={28} glow={false} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              KhmerDrama <span className="gradient-text-mint">AI Studio</span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {projectTitle} · {validSubCount}/{segments.length} Validated
            </div>
          </div>
        </div>

        {/* 6-Stage Pipeline Indicator */}
        <div className="kd-pipeline-pill">
          {DRAMA_PIPELINE_STAGES.map((st, idx) => {
            const active = activePipelineStage === idx;
            const done = activePipelineStage > idx;
            return (
              <div
                key={st.id}
                title={`${st.step}. ${st.title} (${st.tech})`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 9px',
                  borderRadius: 999,
                  fontSize: 10.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  background: active
                    ? 'linear-gradient(135deg, rgba(154, 242, 193, 0.22), rgba(94, 234, 212, 0.1))'
                    : done
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'transparent',
                  border: `1px solid ${
                    active ? 'rgba(154, 242, 193, 0.55)' : done ? 'rgba(16, 185, 129, 0.35)' : 'transparent'
                  }`,
                  color: active ? '#9AF2C1' : done ? '#6EE7B7' : '#94A3B8',
                }}
              >
                <span style={{ fontFamily: 'var(--mono)' }}>{st.step}</span>
                <span className="editor-btn-label">{st.title.split(' ')[0]}</span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {onSendToVideoEditor && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePushToVideoEditor}
              title="Open generated recap & narration tracks inside CutTool Video Editor"
            >
              <Film size={13} color="#BCA6FF" /> <span className="editor-btn-label">Video Editor</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowExportModal(true)}
          >
            <Download size={14} /> Export
          </button>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="editor-body-shell" style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Left Navigation Rail */}
        <aside className="kd-sidebar">
          {SIDEBAR_ITEMS.map((item) => {
            const active = section === item.id;
            const pill =
              item.id === 'subtitles'
                ? `${segments.length}`
                : item.id === 'characters'
                  ? `${glossary.length}`
                  : item.id === 'batch'
                    ? `${batchJobs.length}`
                    : null;
            return (
              <button
                key={item.id}
                type="button"
                className={`kd-nav-btn${active ? ' active' : ''}`}
                onClick={() => setSection(item.id)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {pill && (
                  <span
                    className="badge"
                    style={{
                      fontSize: 9.5,
                      padding: '1px 6px',
                      fontFamily: 'var(--mono)',
                      color: active ? '#9AF2C1' : 'var(--text-muted)',
                    }}
                  >
                    {pill}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Center Main View + Timeline */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Primary Center Content Area */}
          {section === 'recap' || section === 'dubbing' ? (
            <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
              {/* Center Preview Player */}
              <div ref={stagePreviewRef} className="kd-stage-bg">
                <div
                  className="artboard-stage-frame"
                  style={{
                    width: stageSize.w,
                    height: stageSize.h,
                    maxWidth: '100%',
                    borderRadius: 16,
                    overflow: 'hidden',
                    position: 'relative',
                    background:
                      'radial-gradient(circle at 50% 25%, rgba(244, 197, 107, 0.14), transparent 55%), linear-gradient(180deg, #1A2338 0%, #0B101D 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {videoFileUrl ? (
                    <video
                      ref={videoRef}
                      src={videoFileUrl}
                      muted
                      playsInline
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 0) setMediaDurationMs(Math.round(d * 1000));
                      }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 10,
                        padding: 16,
                        textAlign: 'center',
                      }}
                    >
                      <div
                        style={{
                          width: 54,
                          height: 54,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, rgba(244, 197, 107, 0.25), rgba(154, 242, 193, 0.18))',
                          border: '1px solid rgba(244, 197, 107, 0.5)',
                          boxShadow: '0 8px 24px rgba(244, 197, 107, 0.2)',
                          display: 'grid',
                          placeItems: 'center',
                          color: '#F4C56B',
                        }}
                      >
                        <Film size={24} />
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#FFFFFF', letterSpacing: '0.04em' }}>
                        {section === 'recap' ? (activeRecapBeat?.segment_id || 'RECAP').toUpperCase() : 'AI DUBBING STAGE'}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94A3B8' }}>{videoFileName}</div>
                    </div>
                  )}

                  {/* Top-Left Aspect & Emotion Pill */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 9,
                      left: 9,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: 'rgba(9, 13, 22, 0.78)',
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#9AF2C1',
                      fontFamily: 'var(--mono)',
                    }}
                  >
                    {aspectRatio} · {activeRecapBeat?.emotion || narrationStyle}
                  </div>

                  {/* Live Khmer Subtitle Overlay (Noto Sans Khmer) */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 10,
                      right: 10,
                      bottom: 14,
                      padding: '7px 11px',
                      borderRadius: 10,
                      background: 'rgba(5, 8, 15, 0.86)',
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(154, 242, 193, 0.3)',
                      color: '#FFFFFF',
                      fontSize: 12,
                      fontWeight: 600,
                      textAlign: 'center',
                      lineHeight: 1.48,
                      fontFamily: "'Noto Sans Khmer', var(--sans)",
                    }}
                  >
                    {section === 'recap'
                      ? activeRecapBeat?.narration_km || 'KHMER SUBTITLE'
                      : activeSubtitle?.translated_text || activeSubtitle?.source_text || 'KHMER SUBTITLE'}
                  </div>

                  <button
                    type="button"
                    onClick={() => void stagePreviewRef.current?.requestFullscreen?.()}
                    title="Fullscreen Preview"
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: 'rgba(9,13,22,0.78)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      color: '#E2E8F0',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Maximize2 size={13} />
                  </button>
                </div>

                {/* Transport Capsule */}
                <div className="kd-transport-capsule">
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: '#CBD5E1' }}>
                    {formatClockShort(playheadMs)} <span style={{ color: '#64748B' }}>/</span> {formatClockShort(mediaDurationMs)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setIsPlaying((p) => !p)}
                    style={{ borderRadius: 999, padding: '6px 16px' }}
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                    {isPlaying ? 'Pause' : 'Play'}
                  </button>
                  <span className="badge" style={{ fontSize: 10, color: '#BCA6FF' }}>
                    {selectedVoice === 'km-KH-SreymomNeural' ? 'Sreymom' : 'Piseth'}
                  </span>
                </div>
              </div>

              {/* Right AI Recap / Dubbing Settings Panel */}
              <aside className="kd-inspector">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontWeight: 800, fontSize: 14.5, color: '#FFFFFF' }}>
                    {section === 'recap' ? 'AI Recap Settings' : 'AI Dubbing Settings'}
                  </div>
                  <span className="badge" style={{ fontSize: 10, color: '#9AF2C1' }}>Gemini AI</span>
                </div>

                <div>
                  <label className="prop-field-label">Language</label>
                  <input className="input" value="Khmer (ខ្មែរ)" readOnly />
                </div>

                <div>
                  <label className="prop-field-label">Narration Style</label>
                  <select
                    className="select"
                    value={narrationStyle}
                    onChange={(e) => setNarrationStyle(e.target.value as DramaNarrationStyle)}
                  >
                    {NARRATION_STYLES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="prop-field-label">Khmer Voice</label>
                  <select
                    className="select"
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                  >
                    {KHMER_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="prop-field-label">Target Duration</label>
                  <select
                    className="select"
                    value={targetDurationSec}
                    onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d.sec} value={d.sec}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="prop-field-label">Aspect Ratio</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                    {(['9:16', '16:9', '1:1', '4:5'] as DramaAspectRatio[]).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        className={aspectRatio === ar ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ padding: '5px 4px', fontFamily: 'var(--mono)', fontSize: 11 }}
                        onClick={() => setAspectRatio(ar)}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="prop-field-label">
                    <span>BG Audio Ducking</span>
                    <span style={{ fontFamily: 'var(--mono)', color: '#9AF2C1' }}>{bgmDuckPercent}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={bgmDuckPercent}
                    onChange={(e) => setBgmDuckPercent(Number(e.target.value))}
                  />
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isRunningPipeline}
                  onClick={() =>
                    void (section === 'recap' ? handleRunFullRecapPipeline() : handleTranslateAllSubtitles())
                  }
                  style={{ width: '100%', marginTop: 4 }}
                >
                  {isRunningPipeline ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                  {isRunningPipeline
                    ? 'Processing…'
                    : section === 'recap'
                      ? 'Generate Recap'
                      : 'Translate & Sync Dubbing'}
                </button>

                {/* Active Beat Script Editor & Lock Scene */}
                {section === 'recap' && activeRecapBeat && (
                  <div
                    style={{
                      marginTop: 4,
                      padding: 10,
                      borderRadius: 10,
                      background: 'rgba(9, 13, 22, 0.72)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#9AF2C1' }}>
                        {activeRecapBeat.segment_id.toUpperCase()} Script
                      </span>
                      <button
                        type="button"
                        className={activeRecapBeat.lockedScene ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ padding: '2px 7px', fontSize: 10 }}
                        onClick={() =>
                          setRecapSegments((prev) =>
                            prev.map((r) =>
                              r.segment_id === activeRecapBeat.segment_id
                                ? { ...r, lockedScene: !r.lockedScene }
                                : r
                            )
                          )
                        }
                      >
                        {activeRecapBeat.lockedScene ? 'Scene Locked' : 'Lock Scene'}
                      </button>
                    </div>
                    <textarea
                      className="input"
                      rows={3}
                      style={{ fontFamily: "'Noto Sans Khmer', var(--sans)", fontSize: 11.5, lineHeight: 1.45 }}
                      value={activeRecapBeat.narration_km}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRecapSegments((prev) =>
                          prev.map((r) =>
                            r.segment_id === activeRecapBeat.segment_id ? { ...r, narration_km: val } : r
                          )
                        );
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={ttsLoadingId === activeRecapBeat.segment_id}
                      onClick={() =>
                        void handleSynthesizePreview(
                          activeRecapBeat.segment_id,
                          buildTriTextRepresentation(
                            activeRecapBeat.narration_km,
                            DEFAULT_PRONUNCIATION_RULES
                          ).ttsPronunciationText,
                          selectedVoice
                        )
                      }
                    >
                      <Volume2 size={12} /> Preview Beat Voice
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={ttsLoadingId === `regen-${activeRecapBeat.segment_id}`}
                      onClick={() => {
                        setTtsLoadingId(`regen-${activeRecapBeat.segment_id}`);
                        void apiPost<{
                          data: {
                            segment_id: string;
                            narration_km: string;
                            audioUrl: string;
                            cached: boolean;
                          };
                        }>('/api/drama/regenerate-beat', {
                          segmentId: activeRecapBeat.segment_id,
                          currentNarration: activeRecapBeat.narration_km,
                          style: narrationStyle,
                          voice: selectedVoice,
                          rate: directorPlan.ratePercent,
                        })
                          .then((res) => {
                            if (res.data) {
                              setRecapSegments((prev) =>
                                prev.map((r) =>
                                  r.segment_id === activeRecapBeat.segment_id
                                    ? {
                                        ...r,
                                        narration_km: res.data.narration_km,
                                        audioUrl: `${API_BASE_URL}${res.data.audioUrl}`,
                                      }
                                    : r
                                )
                              );
                              flashToast(
                                `Regenerated ${activeRecapBeat.segment_id}${res.data.cached ? ' (cached TTS)' : ''}`
                              );
                            }
                          })
                          .catch(() => flashToast('Failed to regenerate beat.'))
                          .finally(() => setTtsLoadingId(null));
                      }}
                    >
                      <RefreshCw size={12} /> Regenerate Only This Beat
                    </button>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
                      Director: {directorPlan.ratePercent} rate · {directorPlan.pauseMs}ms pause · Intensity {directorPlan.intensity}/10
                    </div>
                  </div>
                )}
              </aside>
            </div>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
              {/* PROJECTS */}
              {section === 'projects' && (
                <div style={{ maxWidth: 1120, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {/* Executive Aurora Hero */}
                  <section className="hero-aurora" style={{ padding: '22px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                      <div style={{ maxWidth: 620 }}>
                        <span className="glass-pill" style={{ color: '#9AF2C1', fontSize: 10.5, marginBottom: 8 }}>
                          <Sparkles size={11} /> CHINESE DRAMA → KHMER AI STUDIO
                        </span>
                        <h2 className="display-title" style={{ margin: '6px 0 4px', fontSize: 24, fontWeight: 800 }}>
                          Turn Chinese Dramas into <span className="gradient-text">Natural Khmer Stories</span>
                        </h2>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          Multimodal AI Story Recap, Character Voice Dubbing, Zero-Drift Subtitles &amp; Series Glossary.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setSection('recap')}>
                          <Sparkles size={14} /> Open AI Story Recap
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSection('dubbing')}>
                          <Mic size={14} /> AI Dubbing
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSection('import')}>
                          <Upload size={14} /> Import Media / SRT
                        </button>
                      </div>
                    </div>
                  </section>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
                    {/* Active Episode Card */}
                    <div className="studio-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'rgba(154, 242, 193, 0.32)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="badge" style={{ color: '#9AF2C1' }}>ACTIVE EPISODE</span>
                        <span className="badge" style={{ fontFamily: 'var(--mono)' }}>{aspectRatio}</span>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 15, color: '#FFFFFF' }}>{projectTitle}</div>
                      <div>
                        <label className="prop-field-label">Series Name (Glossary Scope)</label>
                        <input
                          className="input"
                          value={seriesName}
                          onChange={(e) => setSeriesName(e.target.value)}
                          placeholder="Series name..."
                        />
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {segments.length} dialogue lines · {recapSegments.length} recap beats · {glossary.length} glossary chars
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => setSection('recap')}>
                          Open Recap
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSection('subtitles')}>
                          Subtitles
                        </button>
                      </div>
                    </div>

                    {/* Starter Preset Episodes */}
                    {[
                      {
                        title: 'Imperial Palace Secret · 宫廷秘事 Ep.12',
                        series: 'Imperial Palace Secret',
                        style: 'Historical' as DramaNarrationStyle,
                        voice: 'km-KH-SreymomNeural',
                        desc: 'Historical palace intrigue preset with female Khmer narrator & formal honorifics.',
                      },
                      {
                        title: 'CEO Secret Contract · 总裁的秘密契约 Ep.05',
                        series: 'CEO Secret Contract',
                        style: 'Romance' as DramaNarrationStyle,
                        voice: 'km-KH-PisethNeural',
                        desc: 'Modern romance & corporate drama preset with Piseth voice & 9:16 Reels framing.',
                      },
                    ].map((preset) => (
                      <div key={preset.title} className="studio-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="badge" style={{ color: '#BCA6FF' }}>{preset.style}</span>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>Preset</span>
                        </div>
                        <div style={{ fontWeight: 800, fontSize: 14.5, color: '#F8FAFC' }}>{preset.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>{preset.desc}</div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setProjectTitle(preset.title);
                            setSeriesName(preset.series);
                            setNarrationStyle(preset.style);
                            setSelectedVoice(preset.voice);
                            setSegments(SAMPLE_DRAMA_SEGMENTS);
                            setRecapSegments(SAMPLE_DRAMA_RECAP);
                            setSection('recap');
                            flashToast(`Loaded "${preset.title}"!`);
                          }}
                        >
                          <Sparkles size={13} /> Load into Studio
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* 10-Step Guided Processing Workflow & Mode Comparison */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
                    <div className="studio-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontWeight: 800, fontSize: 14.5, color: '#FFFFFF' }}>
                        10-Step Processing Workflow (KhmerDrama)
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 7 }}>
                        {DRAMA_10_STEP_WORKFLOW.map((item) => (
                          <button
                            key={item.step}
                            type="button"
                            onClick={() => {
                              if (item.step === 10) setShowExportModal(true);
                              else setSection(item.targetSection);
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '8px 10px',
                              borderRadius: 9,
                              background: 'rgba(255,255,255,0.03)',
                              border: '1px solid rgba(255,255,255,0.08)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 2,
                            }}
                          >
                            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#9AF2C1' }}>
                              {item.step}. {item.title}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: "'Noto Sans Khmer', var(--sans)" }}>
                              {item.khmerDesc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="studio-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontWeight: 800, fontSize: 14.5, color: '#FFFFFF' }}>
                        AI Story Recap vs AI Dubbing
                      </div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-muted)' }}>
                            <th style={{ textAlign: 'left', padding: '5px 4px' }}>Feature</th>
                            <th style={{ textAlign: 'center', padding: '5px 4px', color: '#BCA6FF' }}>AI Dubbing</th>
                            <th style={{ textAlign: 'center', padding: '5px 4px', color: '#9AF2C1' }}>AI Story Recap</th>
                          </tr>
                        </thead>
                        <tbody>
                          {DRAMA_MODE_COMPARISON.map((row) => (
                            <tr key={row.featureKh} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                              <td style={{ padding: '5px 4px', fontFamily: "'Noto Sans Khmer', var(--sans)", color: '#E2E8F0' }}>
                                {row.featureKh}
                              </td>
                              <td style={{ textAlign: 'center', padding: '5px 4px', color: row.dubbing === '✓' ? '#BCA6FF' : 'var(--text-muted)' }}>
                                {row.dubbing}
                              </td>
                              <td style={{ textAlign: 'center', padding: '5px 4px', color: row.recap === '✓' ? '#9AF2C1' : 'var(--text-muted)' }}>
                                {row.recap}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* IMPORT MEDIA */}
              {section === 'import' && (
                <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Import Drama Video &amp; Subtitles</h2>
                  <label
                    className="upload-dropzone"
                    style={{ padding: 36, textAlign: 'center', cursor: 'pointer' }}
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
                    <Upload size={32} color="#9AF2C1" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      Drop Chinese Drama Video or Subtitle Files Here
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Supports MP4, MKV, MOV, WebM, WAV, MP3, SRT, ASS, VTT · Original files are never modified
                    </div>
                  </label>
                </div>
              )}

              {/* ZERO-DRIFT SUBTITLE EDITOR */}
              {section === 'subtitles' && (
                <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Zero-Drift Subtitle Editor</h2>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Exact integer-ms timecode map · {validSubCount} valid · {reviewSubCount} needs review
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ position: 'relative' }}>
                        <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                        <input
                          className="input"
                          value={subSearch}
                          onChange={(e) => setSubSearch(e.target.value)}
                          placeholder="Search Chinese or Khmer…"
                          style={{ paddingLeft: 28, width: 210 }}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isRunningPipeline}
                        onClick={() => void handleTranslateAllSubtitles()}
                      >
                        <Languages size={14} /> Batch Translate (Gemini)
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {segments
                      .filter((s) => {
                        const q = subSearch.trim().toLowerCase();
                        if (!q) return true;
                        return s.source_text.toLowerCase().includes(q) || s.translated_text.toLowerCase().includes(q);
                      })
                      .map((seg) => {
                        const fit = computeAudioDurationFit(
                          seg.end_ms - seg.start_ms,
                          Math.max(1200, seg.translated_text.length * 65)
                        );
                        return (
                          <div
                            key={seg.id}
                            className="studio-card"
                            style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span className="badge" style={{ fontFamily: 'var(--mono)' }}>#{seg.id}</span>
                                <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: '#9AF2C1' }}>
                                  {formatClockShort(seg.start_ms)} → {formatClockShort(seg.end_ms)}
                                </span>
                                <span className="badge">{seg.speaker}</span>
                                <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                                  Fit: {fit.mode} ({fit.atempo}x)
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {seg.status === 'valid' ? (
                                  <span className="badge" style={{ color: '#8DE9B8' }}>
                                    <CheckCircle2 size={11} /> Valid Khmer
                                  </span>
                                ) : (
                                  <span className="badge" style={{ color: '#F4C56B' }}>
                                    <AlertTriangle size={11} /> {seg.warnings[0] || 'Needs Review'}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={ttsLoadingId === `sub-${seg.id}`}
                                  onClick={() =>
                                    void handleSynthesizePreview(
                                      `sub-${seg.id}`,
                                      seg.translated_text || seg.source_text,
                                      seg.voice || selectedVoice
                                    )
                                  }
                                >
                                  <Volume2 size={12} /> Preview
                                </button>
                              </div>
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{seg.source_text}</div>
                            <textarea
                              className="input"
                              rows={2}
                              style={{ fontFamily: "'Noto Sans Khmer', var(--sans)", fontSize: 13 }}
                              value={seg.translated_text}
                              onChange={(e) => {
                                const val = e.target.value;
                                const check = validateKhmerSegment(seg.source_text, val);
                                setSegments((prev) =>
                                  prev.map((item) =>
                                    item.id === seg.id
                                      ? {
                                          ...item,
                                          translated_text: val,
                                          status: check.valid ? 'valid' : 'needs_review',
                                          warnings: check.warnings,
                                        }
                                      : item
                                  )
                                );
                              }}
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* CHARACTERS & SERIES GLOSSARY */}
              {section === 'characters' && (
                <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Series Glossary &amp; Character Voices</h2>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Persisted in PostgreSQL so character names and Khmer voices stay consistent across all episodes.
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => void handleAddGlossaryEntry(e)}
                    className="studio-card"
                    style={{ padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, alignItems: 'end' }}
                  >
                    <div>
                      <label className="prop-field-label">Chinese Name</label>
                      <input className="input" value={newZh} onChange={(e) => setNewZh(e.target.value)} placeholder="e.g. 林凡" />
                    </div>
                    <div>
                      <label className="prop-field-label">Khmer Name</label>
                      <input className="input" value={newKm} onChange={(e) => setNewKm(e.target.value)} placeholder="e.g. លីន ហ្វាន" />
                    </div>
                    <div>
                      <label className="prop-field-label">Role</label>
                      <input className="input" value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="main_character" />
                    </div>
                    <div>
                      <label className="prop-field-label">Gender</label>
                      <select className="select" value={newGender} onChange={(e) => setNewGender(e.target.value as 'male' | 'female' | 'neutral')}>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="neutral">Neutral</option>
                      </select>
                    </div>
                    <div>
                      <label className="prop-field-label">Voice</label>
                      <select className="select" value={newVoice} onChange={(e) => setNewVoice(e.target.value)}>
                        {KHMER_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>{v.id}</option>
                        ))}
                      </select>
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm">
                      <Plus size={14} /> Add Character
                    </button>
                  </form>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                    {glossary.map((g) => (
                      <div key={g.id} className="studio-card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                            {g.zh} → <span style={{ color: '#9AF2C1' }}>{g.km}</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {g.role} · {g.gender} · {g.voice}
                          </div>
                        </div>
                        <button type="button" className="icon-btn" onClick={() => void handleDeleteGlossary(g.id)} title="Delete">
                          <Trash2 size={14} color="#FCA5A5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* VOICE STUDIO */}
              {section === 'voice' && (
                <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Khmer Voice Studio</h2>
                  <div className="studio-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <textarea
                      className="input"
                      rows={3}
                      style={{ fontFamily: "'Noto Sans Khmer', var(--sans)" }}
                      value={voiceTestText}
                      onChange={(e) => setVoiceTestText(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {KHMER_VOICES.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={ttsLoadingId === v.id}
                          onClick={() => void handleSynthesizePreview(v.id, voiceTestText, v.id)}
                        >
                          <Volume2 size={14} /> Preview {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* BATCH QUEUE */}
              {section === 'batch' && (
                <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Batch Processing Queue</h2>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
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
                              stageLabel: 'Queued for pipeline',
                              estimatedCostUsd: 0.05,
                            },
                          ])
                        }
                      >
                        <Plus size={14} /> Add Episode
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const merged = mergeMultiEpisodeSegments(
                            batchJobs.slice(0, 4).map((_job, idx) => ({
                              episodeLabel: `Ep.0${idx + 1}`,
                              durationMs: 22000,
                              segments: SAMPLE_DRAMA_SEGMENTS,
                            }))
                          );
                          setProjectTitle(`${seriesName} · Combined ${Math.min(4, batchJobs.length)}-Ep Recap`);
                          setSegments(merged.combinedSegments);
                          setMediaDurationMs(merged.totalDurationMs);
                          setSection('recap');
                          flashToast(
                            `Merged ${Math.min(4, batchJobs.length)} episodes (${merged.combinedSegments.length} lines) into Combined Story Recap!`
                          );
                        }}
                      >
                        <Sparkles size={14} /> Combine Episodes Recap
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void handleRunBatchQueue()}
                      >
                        <Play size={14} /> Run Queue
                      </button>
                    </div>
                  </div>

                  {capabilities && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                      <div className="studio-card" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>CPU Cores</div>
                        <div style={{ fontSize: 18, fontWeight: 800 }}>{capabilities.system.cpuCount} Cores</div>
                      </div>
                      <div className="studio-card" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>System RAM</div>
                        <div style={{ fontSize: 18, fontWeight: 800 }}>
                          {capabilities.system.freeRamGb} / {capabilities.system.totalRamGb} GB free
                        </div>
                      </div>
                      <div className="studio-card" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Gemini AI</div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: capabilities.geminiConfigured ? '#9AF2C1' : '#F4C56B' }}>
                          {capabilities.geminiConfigured ? 'Connected' : 'Local Demo'}
                        </div>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {batchJobs.map((job) => (
                      <div key={job.id} className="studio-card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{job.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            Mode: {job.mode} · {job.stageLabel} · Est. ${job.estimatedCostUsd.toFixed(2)}
                          </div>
                        </div>
                        <span className="badge" style={{ color: job.status === 'completed' ? '#8DE9B8' : '#BCA6FF' }}>
                          {job.status.toUpperCase()} ({job.progress}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SETTINGS & TELEMETRY */}
              {section === 'settings' && (
                <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Engine Capabilities &amp; Security</h2>
                  <div className="studio-card" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                    <div>
                      <label className="prop-field-label">ASR Mode</label>
                      <select className="select" value={asrMode} onChange={(e) => setAsrMode(e.target.value as 'local-first' | 'cloud-groq' | 'local-only')}>
                        <option value="local-first">Local-First (SenseVoice / Faster-Whisper)</option>
                        <option value="local-only">Strict Local-Only (No Cloud Upload)</option>
                        <option value="cloud-groq">Cloud Groq Whisper</option>
                      </select>
                    </div>
                    <div>
                      <label className="prop-field-label">Hardware Encoder</label>
                      <select className="select" value={encoderChoice} onChange={(e) => setEncoderChoice(e.target.value as 'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264')}>
                        <option value="h264_nvenc">NVIDIA NVENC (CUDA)</option>
                        <option value="h264_qsv">Intel QSV</option>
                        <option value="h264_amf">AMD AMF</option>
                        <option value="libx264">CPU libx264 (Compatible)</option>
                      </select>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)', paddingTop: 18 }}>
                      <input type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
                      Allow explicit cloud fallback when local models unavailable
                    </label>
                  </div>

                  {capabilities && (
                    <div className="studio-card" style={{ padding: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <span className="badge"><Cpu size={12} /> Python: {capabilities.pythonVersion || 'Not detected'}</span>
                        <span className="badge"><Activity size={12} /> FFmpeg: {capabilities.ffmpegAvailable ? 'Ready' : 'Not on PATH'}</span>
                        <span className="badge"><BookOpen size={12} /> Edge-TTS: {capabilities.edgeTtsAvailable ? 'Installed' : 'WAV Studio Fallback'}</span>
                        <span className="badge"><RefreshCw size={12} /> Gemini: {capabilities.geminiConfigured ? 'Configured' : 'Demo Mode'}</span>
                        {cacheStats && (
                          <span className="badge" style={{ color: '#9AF2C1' }}>
                            Smart Cache: {cacheStats.fileCount} files ({cacheStats.totalMb} MB)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          void apiPost<{ data: { removedCount: number } }>('/api/drama/cache-clear', {})
                            .then((res) => {
                              setCacheStats({ fileCount: 0, totalMb: 0 });
                              flashToast(`Cleared ${res.data?.removedCount ?? 0} cached audio file(s).`);
                            })
                            .catch(() => flashToast('Failed to clear cache.'));
                        }}
                      >
                        <Trash2 size={12} /> Clear Cache
                      </button>
                    </div>
                  )}

                  <div className="studio-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F4C56B' }}>
                      Technical &amp; Licensing Safeguards (Khmer)
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: 'var(--text-secondary)', fontFamily: "'Noto Sans Khmer', var(--sans)", lineHeight: 1.65 }}>
                      <li>Google AI Pro Subscription មិនមានន័យថា Gemini API អាចប្រើប្រាស់ដោយឥតគិតថ្លៃគ្មានដែនកំណត់ទេ (API quota &amp; billing separate)។</li>
                      <li>Edge-TTS មិនមានការធានាថាឥតគិតថ្លៃ និង Unlimited ជារៀងរហូតទេ — សូមប្រើ Azure Speech ឬ Gemini TTS សម្រាប់ការងារផលិតកម្មផ្លូវការ។</li>
                      <li>Zero Timestamp Drift ធានាការរក្សា Subtitle Timestamps 100% ប៉ុន្តែសំឡេង AI មិនមែនជាការធ្វើ Lip-Sync មាត់តួអង្គ 100% ទេ។</li>
                      <li>ត្រូវមានសិទ្ធិប្រើប្រាស់រឿង និងសំឡេង មុនពេលផ្សព្វផ្សាយវីដេអូដែលបានកែច្នៃ។</li>
                    </ul>
                  </div>

                  <div className="studio-card" style={{ padding: 14 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 8 }}>Real-Time Processing Logs</div>
                    <div style={{ maxHeight: 180, overflowY: 'auto', fontFamily: 'var(--mono)', fontSize: 11, color: '#94A3B8', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {logs.map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom Multi-Track Timeline */}
          <div className="kd-timeline-dock">
            <div
              style={{
                height: 34,
                padding: '0 14px',
                borderBottom: '1px solid rgba(255,255,255,0.07)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                color: 'var(--text-muted)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontWeight: 800, letterSpacing: '0.08em', color: '#9AF2C1' }}>TIMELINE</span>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: '#94A3B8' }}>
                  {formatClockShort(playheadMs)} / {formatClockShort(mediaDurationMs)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Zoom</span>
                <input
                  type="range"
                  min={0.6}
                  max={2.4}
                  step={0.1}
                  value={timelineZoom}
                  onChange={(e) => setTimelineZoom(Number(e.target.value))}
                  style={{ width: 88 }}
                />
              </div>
            </div>

            {/* Timecode Ruler */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '3px 12px 2px',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
                fontSize: 9.5,
                fontFamily: 'var(--mono)',
                color: '#64748B',
              }}
            >
              <div style={{ width: 88, flexShrink: 0 }}>TRACKS</div>
              <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
                  <span key={frac}>{formatClockShort(Math.round(mediaDurationMs * frac))}</span>
                ))}
              </div>
            </div>

            <div
              style={{ flex: 1, overflow: 'auto', position: 'relative', padding: '6px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(0, e.clientX - rect.left - 88);
                const maxTrackW = Math.max(300, (rect.width - 104) * timelineZoom);
                const pct = Math.max(0, Math.min(1, x / maxTrackW));
                setPlayheadMs(Math.round(pct * mediaDurationMs));
              }}
            >
              {/* Video Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11, color: '#93C5FD', fontWeight: 600, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#3B82F6' }} /> Video
                </div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {recapSegments.map((r, i) => {
                    const isActive = activeRecapBeat?.segment_id === r.segment_id;
                    return (
                      <div
                        key={r.segment_id}
                        className={`kd-clip-bar${isActive ? ' is-active' : ''}`}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setPlayheadMs(r.source_clips[0]?.start_ms ?? i * 4000);
                        }}
                        style={{
                          flex: 1,
                          background: 'linear-gradient(90deg, rgba(37, 99, 235, 0.88), rgba(29, 78, 216, 0.78))',
                          color: '#FFFFFF',
                        }}
                      >
                        <span>Scene {i + 1}</span>
                        <span style={{ fontSize: 9.5, opacity: 0.75, fontFamily: 'var(--mono)' }}>{r.emotion}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Narration Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11, color: '#6EE7B7', fontWeight: 600, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} /> Narration
                </div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {recapSegments.map((r, i) => (
                    <div
                      key={`nar-${r.segment_id}`}
                      className="kd-clip-bar"
                      style={{
                        flex: 1,
                        background: 'linear-gradient(90deg, rgba(13, 148, 136, 0.88), rgba(15, 118, 110, 0.82))',
                        color: '#ECFDF5',
                      }}
                    >
                      <span className="kd-waveform-bg" />
                      <span style={{ position: 'relative', zIndex: 1 }}>Narration {i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* BG Audio Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11, color: '#C4B5FD', fontWeight: 600, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8B5CF6' }} /> BG Audio
                </div>
                <div
                  className="kd-clip-bar"
                  style={{
                    flex: 1,
                    height: 26,
                    background: 'linear-gradient(90deg, rgba(109, 40, 217, 0.85), rgba(91, 33, 182, 0.78))',
                    color: '#F3E8FF',
                    minWidth: 320,
                    justifyContent: 'center',
                  }}
                >
                  <span className="kd-waveform-bg" />
                  <span style={{ position: 'relative', zIndex: 1 }}>
                    Original BGM · Sidechain Ducked ({bgmDuckPercent}%)
                  </span>
                </div>
              </div>

              {/* Subtitles Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11, color: '#FCD34D', fontWeight: 600, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#F59E0B' }} /> Subtitles
                </div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {segments.slice(0, 5).map((s, i) => {
                    const isActive = activeSubtitle?.id === s.id;
                    return (
                      <div
                        key={s.id}
                        className={`kd-clip-bar${isActive ? ' is-active' : ''}`}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setPlayheadMs(s.start_ms);
                        }}
                        style={{
                          flex: 1,
                          height: 26,
                          background: 'linear-gradient(90deg, rgba(180, 83, 9, 0.86), rgba(120, 53, 15, 0.82))',
                          color: '#FEF3C7',
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          Sub {i + 1}: {s.translated_text || s.source_text}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Glowing Amber Vertical Playhead with Diamond Cap */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 4,
                  left: `calc(98px + ${(playheadMs / Math.max(1, mediaDurationMs)) * 100}% * 0.84)`,
                  width: 2,
                  background: '#F4C56B',
                  boxShadow: '0 0 12px rgba(244, 197, 107, 0.85)',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: -2,
                    left: -5,
                    width: 12,
                    height: 12,
                    borderRadius: 3,
                    transform: 'rotate(45deg)',
                    background: '#F4C56B',
                    boxShadow: '0 0 10px rgba(244, 197, 107, 0.9)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Export Modal with Automated Pre-Export QA Gate */}
      {showExportModal && (
        <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="modal-card" style={{ width: 520, maxWidth: '94vw', padding: 20, gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>Export KhmerDrama Deliverables</div>
              <button type="button" className="icon-btn" onClick={() => setShowExportModal(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Automated Quality Assurance Gate (Section 20) */}
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'rgba(9, 13, 22, 0.86)',
                border: `1px solid ${
                  qaReport.overall === 'FAILED'
                    ? 'rgba(248, 113, 113, 0.45)'
                    : qaReport.overall === 'WARNING'
                      ? 'rgba(244, 197, 107, 0.4)'
                      : 'rgba(154, 242, 193, 0.35)'
                }`,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#FFFFFF' }}>
                  Pre-Export QA Gate
                </span>
                <span
                  className="badge"
                  style={{
                    fontFamily: 'var(--mono)',
                    color:
                      qaReport.overall === 'FAILED'
                        ? '#FCA5A5'
                        : qaReport.overall === 'WARNING'
                          ? '#F4C56B'
                          : '#8DE9B8',
                  }}
                >
                  {qaReport.overall} · {qaReport.passCount} Pass / {qaReport.warningCount} Warn / {qaReport.failedCount} Fail
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 140, overflowY: 'auto' }}>
                {qaReport.items.map((item) => (
                  <div key={item.code} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11 }}>
                    <span style={{ color: '#CBD5E1' }}>{item.label}: {item.detail}</span>
                    <span
                      style={{
                        fontFamily: 'var(--mono)',
                        fontWeight: 700,
                        flexShrink: 0,
                        color:
                          item.severity === 'FAILED'
                            ? '#FCA5A5'
                            : item.severity === 'WARNING'
                              ? '#F4C56B'
                              : '#8DE9B8',
                      }}
                    >
                      {item.severity}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!qaReport.canExport}
                onClick={() => downloadTextFile(serializeDramaToSrt(segments, true), 'khmer_subtitles.srt')}
              >
                <Download size={14} /> Export .SRT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!qaReport.canExport}
                onClick={() => downloadTextFile(serializeDramaToVtt(segments, true), 'khmer_subtitles.vtt')}
              >
                <Download size={14} /> Export .VTT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!qaReport.canExport}
                onClick={() => downloadTextFile(serializeDramaToAss(segments, projectTitle, true), 'khmer_subtitles.ass')}
              >
                <Download size={14} /> Export .ASS
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!qaReport.canExport}
                onClick={() =>
                  downloadTextFile(
                    JSON.stringify({ projectTitle, narrationStyle, aspectRatio, directorPlan, recapSegments }, null, 2),
                    'khmer_recap_plan.json',
                    'application/json'
                  )
                }
              >
                <Download size={14} /> Recap Script .JSON
              </button>
            </div>
            {onSendToVideoEditor && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!qaReport.canExport}
                onClick={() => {
                  setShowExportModal(false);
                  handlePushToVideoEditor();
                }}
              >
                <Film size={15} /> Assemble &amp; Render MP4 in Video Editor
              </button>
            )}
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 20,
            zIndex: 120,
            padding: '10px 14px',
            borderRadius: 12,
            background: 'rgba(13, 19, 31, 0.96)',
            border: '1px solid rgba(154, 242, 193, 0.45)',
            color: '#9AF2C1',
            fontSize: 12.5,
            fontWeight: 600,
            boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
          }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
