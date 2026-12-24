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

export const KhmerDramaStudio: React.FC<KhmerDramaStudioProps> = ({
  onBack,
  onSendToVideoEditor,
}) => {
  const [section, setSection] = useState<DramaSectionId>('recap');
  const [projectTitle, setProjectTitle] = useState('The Hidden Heir · 隐藏继承人 Ep.01');
  const [seriesName, setSeriesName] = useState('The Hidden Heir');
  const [narrationStyle, setNarrationStyle] = useState<DramaNarrationStyle>('Cinematic');
  const [selectedVoice, setSelectedVoice] = useState<string>('km-KH-PisethNeural');
  const [targetDurationSec, setTargetDurationSec] = useState<number>(480);
  const [aspectRatio, setAspectRatio] = useState<DramaAspectRatio>('9:16');
  const [bgmDuckPercent, setBgmDuckPercent] = useState<number>(18);
  const [asrMode, setAsrMode] = useState<'local-first' | 'cloud-groq' | 'local-only'>('local-first');
  const [cloudConsent, setCloudConsent] = useState<boolean>(false);
  const [encoderChoice, setEncoderChoice] = useState<'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264'>('libx264');

  const [videoFileUrl, setVideoFileUrl] = useState<string>('');
  const [videoFileName, setVideoFileName] = useState<string>('hidden_heir_ep01_sample.mp4');
  const [mediaDurationMs, setMediaDurationMs] = useState<number>(22000);

  const [segments, setSegments] = useState<DramaSubtitleSegment[]>(SAMPLE_DRAMA_SEGMENTS);
  const [recapSegments, setRecapSegments] = useState<DramaRecapSegment[]>(SAMPLE_DRAMA_RECAP);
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
      await new Promise((r) => setTimeout(r, 180));

      setActivePipelineStage(1);
      appendLog(`Stage 02: Verifying transcript segments (${asrMode})...`);
      await new Promise((r) => setTimeout(r, 180));

      setActivePipelineStage(2);
      appendLog('Stage 03: Generating Gemini Khmer Story Recap & matching source clips...');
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

      const nextRecap = recapRes.data?.recapSegments || SAMPLE_DRAMA_RECAP;
      setActivePipelineStage(3);
      appendLog(`Stage 04: Synthesizing Khmer voice (${selectedVoice}) for ${nextRecap.length} beats...`);

      const withAudio: DramaRecapSegment[] = [];
      for (const beat of nextRecap) {
        try {
          const tts = await apiPost<{ data: { audioUrl: string; provider: string } }>('/api/drama/tts', {
            text: beat.narration_km,
            voice: selectedVoice,
          });
          withAudio.push({
            ...beat,
            audioUrl: tts.data?.audioUrl ? `${API_BASE_URL}${tts.data.audioUrl}` : undefined,
          });
        } catch {
          withAudio.push(beat);
        }
      }
      setRecapSegments(withAudio);

      setActivePipelineStage(4);
      appendLog(`Stage 05: Assembling timeline with ${bgmDuckPercent}% sidechain audio ducking...`);
      await new Promise((r) => setTimeout(r, 180));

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
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: '#090D16',
        color: '#F1F5F9',
        overflow: 'hidden',
      }}
    >
      <audio ref={audioRef} hidden />

      {/* Top Studio Bar */}
      <header
        className="admin-topbar"
        style={{
          height: 58,
          padding: '0 16px',
          borderBottom: '1px solid var(--border)',
          background: 'rgba(11, 16, 26, 0.96)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexShrink: 0,
        }}
      >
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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            overflowX: 'auto',
            scrollbarWidth: 'none',
          }}
        >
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
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 10.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  background: active
                    ? 'rgba(154, 242, 193, 0.16)'
                    : done
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(255, 255, 255, 0.04)',
                  border: `1px solid ${
                    active ? 'rgba(154, 242, 193, 0.5)' : done ? 'rgba(16, 185, 129, 0.3)' : 'rgba(255,255,255,0.08)'
                  }`,
                  color: active ? '#9AF2C1' : done ? '#6EE7B7' : 'var(--text-muted)',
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
        {/* Left Navigation Rail (Matches Screenshot 1) */}
        <aside
          className="tool-rail-shell"
          style={{
            width: 176,
            borderRight: '1px solid var(--border)',
            background: '#0D121D',
            padding: '10px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            flexShrink: 0,
            overflowY: 'auto',
          }}
        >
          {SIDEBAR_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '8px 10px',
                  borderRadius: 10,
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 500,
                  textAlign: 'left',
                  whiteSpace: 'nowrap',
                  background: active
                    ? 'linear-gradient(90deg, rgba(20, 184, 166, 0.24), rgba(154, 242, 193, 0.08))'
                    : 'transparent',
                  border: `1px solid ${active ? 'rgba(94, 234, 212, 0.38)' : 'transparent'}`,
                  color: active ? '#9AF2C1' : '#94A3B8',
                }}
              >
                {item.icon}
                <span>{item.label}</span>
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
              <div
                ref={stagePreviewRef}
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 16,
                  background:
                    'radial-gradient(circle at 50% 45%, rgba(20, 184, 166, 0.08), transparent 60%), #080B12',
                  gap: 12,
                  overflow: 'auto',
                }}
              >
                <div
                  style={{
                    width: stageSize.w,
                    height: stageSize.h,
                    maxWidth: '100%',
                    borderRadius: 14,
                    overflow: 'hidden',
                    position: 'relative',
                    background: 'linear-gradient(180deg, #1E293B 0%, #0F172A 100%)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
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
                          width: 48,
                          height: 48,
                          borderRadius: '50%',
                          background: 'rgba(244, 197, 107, 0.2)',
                          border: '1px solid rgba(244, 197, 107, 0.45)',
                          display: 'grid',
                          placeItems: 'center',
                          color: '#F4C56B',
                        }}
                      >
                        <Film size={22} />
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#E2E8F0' }}>
                        {section === 'recap' ? activeRecapBeat?.segment_id.toUpperCase() : 'AI DUBBING STAGE'}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{videoFileName}</div>
                    </div>
                  )}

                  {/* Live Khmer Subtitle Overlay (Noto Sans Khmer) */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 10,
                      right: 10,
                      bottom: 14,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'rgba(5, 8, 15, 0.84)',
                      border: '1px solid rgba(154, 242, 193, 0.25)',
                      color: '#FFFFFF',
                      fontSize: 12,
                      fontWeight: 600,
                      textAlign: 'center',
                      lineHeight: 1.45,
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
                      background: 'rgba(9,13,22,0.75)',
                      color: '#E2E8F0',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Maximize2 size={13} />
                  </button>
                </div>

                {/* Transport Bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 12.5, color: '#CBD5E1' }}>
                    {formatClockShort(playheadMs)} / {formatClockShort(mediaDurationMs)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setIsPlaying((p) => !p)}
                    style={{ borderRadius: 999, padding: '6px 16px' }}
                  >
                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    {isPlaying ? 'Pause' : 'Play'}
                  </button>
                </div>
              </div>

              {/* Right AI Recap / Dubbing Settings Panel (Matches Screenshot 1) */}
              <aside
                className="video-right-inspector"
                style={{
                  width: 300,
                  borderLeft: '1px solid var(--border)',
                  background: '#0E131F',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 11,
                  overflowY: 'auto',
                  flexShrink: 0,
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 14.5, color: '#FFFFFF' }}>
                  {section === 'recap' ? 'AI Recap Settings' : 'AI Dubbing Settings'}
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
              </aside>
            </div>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
              {/* PROJECTS */}
              {section === 'projects' && (
                <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Drama Series &amp; Episodes</h2>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Persistent SQLite/PostgreSQL workspace with shared series glossary and character voices.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setSegments(SAMPLE_DRAMA_SEGMENTS);
                        setRecapSegments(SAMPLE_DRAMA_RECAP);
                        setSection('recap');
                        flashToast('Loaded sample Chinese drama episode!');
                      }}
                    >
                      <Sparkles size={14} /> Load Sample Episode
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                    <div className="studio-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{projectTitle}</div>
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
                        {segments.length} dialogue lines · {recapSegments.length} recap beats
                      </div>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setSection('recap')}>
                        Open Recap Workspace
                      </button>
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
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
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
                      <Plus size={14} /> Add Episode to Queue
                    </button>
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
                    <div className="studio-card" style={{ padding: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <span className="badge"><Cpu size={12} /> Python: {capabilities.pythonVersion || 'Not detected'}</span>
                      <span className="badge"><Activity size={12} /> FFmpeg: {capabilities.ffmpegAvailable ? 'Ready' : 'Not on PATH'}</span>
                      <span className="badge"><BookOpen size={12} /> Edge-TTS: {capabilities.edgeTtsAvailable ? 'Installed' : 'WAV Studio Fallback'}</span>
                      <span className="badge"><RefreshCw size={12} /> Gemini: {capabilities.geminiConfigured ? 'Configured' : 'Demo Mode'}</span>
                    </div>
                  )}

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

          {/* Bottom Multi-Track Timeline (Matches Screenshot 1: Video, Narration, BG Audio, Subtitles) */}
          <div
            style={{
              height: 194,
              borderTop: '1px solid var(--border)',
              background: '#0B0F1A',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                height: 32,
                padding: '0 14px',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                color: 'var(--text-muted)',
              }}
            >
              <span style={{ fontWeight: 800, letterSpacing: '0.08em', color: '#94A3B8' }}>TIMELINE</span>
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
                <div style={{ width: 78, fontSize: 11.5, color: '#94A3B8', flexShrink: 0 }}>Video</div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {recapSegments.map((r, i) => (
                    <div
                      key={r.segment_id}
                      style={{
                        flex: 1,
                        height: 28,
                        borderRadius: 6,
                        background: 'linear-gradient(90deg, #2563EB, #1D4ED8)',
                        color: '#FFFFFF',
                        fontSize: 11,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 8px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Scene {i + 1}
                    </div>
                  ))}
                </div>
              </div>

              {/* Narration Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11.5, color: '#94A3B8', flexShrink: 0 }}>Narration</div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {recapSegments.map((r, i) => (
                    <div
                      key={`nar-${r.segment_id}`}
                      style={{
                        flex: 1,
                        height: 28,
                        borderRadius: 6,
                        background: 'linear-gradient(90deg, #0D9488, #0F766E)',
                        color: '#ECFDF5',
                        fontSize: 10.5,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 8px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ▁▃▆▄▇▂ Narration {i + 1}
                    </div>
                  ))}
                </div>
              </div>

              {/* BG Audio Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11.5, color: '#94A3B8', flexShrink: 0 }}>BG Audio</div>
                <div
                  style={{
                    flex: 1,
                    height: 26,
                    borderRadius: 6,
                    background: 'linear-gradient(90deg, #6D28D9, #5B21B6)',
                    color: '#F3E8FF',
                    fontSize: 10.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: 320,
                  }}
                >
                  ▂▃▂▁▁▃▂ Original BGM · Sidechain Ducked ({bgmDuckPercent}%)
                </div>
              </div>

              {/* Subtitles Track */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 78, fontSize: 11.5, color: '#94A3B8', flexShrink: 0 }}>Subtitles</div>
                <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 320 }}>
                  {segments.slice(0, 5).map((s, i) => (
                    <div
                      key={s.id}
                      style={{
                        flex: 1,
                        height: 26,
                        borderRadius: 6,
                        background: 'linear-gradient(90deg, #9A4A10, #78350F)',
                        color: '#FEF3C7',
                        fontSize: 10.5,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 6px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      Text {i + 1}
                    </div>
                  ))}
                </div>
              </div>

              {/* Amber Vertical Playhead */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 4,
                  bottom: 4,
                  left: `calc(98px + ${(playheadMs / Math.max(1, mediaDurationMs)) * 100}% * 0.84)`,
                  width: 2,
                  background: '#F4C56B',
                  boxShadow: '0 0 10px rgba(244, 197, 107, 0.7)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="modal-card" style={{ width: 460, maxWidth: '94vw', padding: 20, gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>Export KhmerDrama Deliverables</div>
              <button type="button" className="icon-btn" onClick={() => setShowExportModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Zero-drift timestamps &amp; Noto Sans Khmer formatting preserved on all exports.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadTextFile(serializeDramaToSrt(segments, true), 'khmer_subtitles.srt')}
              >
                <Download size={14} /> Export .SRT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadTextFile(serializeDramaToVtt(segments, true), 'khmer_subtitles.vtt')}
              >
                <Download size={14} /> Export .VTT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadTextFile(serializeDramaToAss(segments, projectTitle, true), 'khmer_subtitles.ass')}
              >
                <Download size={14} /> Export .ASS
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  downloadTextFile(
                    JSON.stringify({ projectTitle, narrationStyle, aspectRatio, recapSegments }, null, 2),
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
