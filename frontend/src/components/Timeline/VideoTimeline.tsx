import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Copy,
  Download,
  Film,
  History,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  SkipBack,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { VideoClip } from '../../types/studio';
import {
  DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
  type CaptionPosition,
  type EditorState,
  type ExportSnapshot,
} from '../../types/editor';
import { useEditorHistory } from '../../hooks/useEditorHistory';
import { createImmutableExportSnapshot } from '../../services/exportService';
import { apiPost } from '../../services/apiClient';
import { buildWavMixBuffer, parseSubtitles } from '../../utils/subtitleParser';
import { isTextInputTarget } from '../../utils/keyboardHelpers';

interface VideoTimelineProps {
  focusMode?: 'video' | 'audio';
  clips: VideoClip[];
  projectTitle: string;
  initialEditorState?: EditorState;
  exportHistory?: ExportSnapshot[];
  onChangeClips: (clips: VideoClip[]) => void;
  onChangeEditorState?: (state: EditorState) => void;
  onAddExportSnapshot?: (snapshot: ExportSnapshot) => void;
}

const STAGE_FILTERS: Array<{ id: string; label: string; css: string }> = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'cinema', label: 'Cinema', css: 'contrast(1.12) saturate(0.92) brightness(0.98)' },
  { id: 'warm', label: 'Warm Glow', css: 'sepia(0.18) saturate(1.16) brightness(1.04)' },
  { id: 'cool', label: 'Cool Studio', css: 'hue-rotate(-10deg) contrast(1.06) saturate(1.08)' },
  { id: 'vivid', label: 'Vivid Pop', css: 'contrast(1.1) saturate(1.32) brightness(1.03)' },
  { id: 'noir', label: 'Noir B&W', css: 'grayscale(1) contrast(1.22)' },
];

const SFX_PRESETS = [
  { name: 'Whoosh Transition', dur: 1.0, color: '#06b6d4' },
  { name: 'Pop Notification', dur: 0.7, color: '#14b8a6' },
  { name: 'Sparkle Chime', dur: 1.4, color: '#0ea5e9' },
  { name: 'Cinematic Riser', dur: 2.0, color: '#38bdf8' },
];

function formatTimecode(sec: number): string {
  const mins = String(Math.floor(sec / 60)).padStart(2, '0');
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

export const VideoTimeline: React.FC<VideoTimelineProps> = ({
  focusMode = 'video',
  clips,
  projectTitle,
  initialEditorState,
  exportHistory = [],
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

  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [stageFilterId, setStageFilterId] = useState('none');
  const [leftDockTab, setLeftDockTab] = useState<'media' | 'fx'>('media');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(clips[0]?.id || null);
  const [pxPerSec, setPxPerSec] = useState(54);
  const [generatingCaptions, setGeneratingCaptions] = useState(false);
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

  const totalDuration = Math.max(20, ...clips.map((c) => c.startSec + c.durationSec));

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setPlayhead((prev) => {
        const next = prev + 0.1 * speed;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return Number(next.toFixed(2));
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, speed, totalDuration]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || null;
  const activeVideoClip = clips.find(
    (c) => c.track === 'video' && playhead >= c.startSec && playhead <= c.startSec + c.durationSec
  );
  const activeCaption = clips.find(
    (c) => c.track === 'caption' && playhead >= c.startSec && playhead <= c.startSec + c.durationSec
  );
  const activeText = clips.find(
    (c) => c.track === 'text' && playhead >= c.startSec && playhead <= c.startSec + c.durationSec
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioClip = clips.find(
    (c) =>
      c.track === 'audio' &&
      c.mediaUrl &&
      playhead >= c.startSec &&
      playhead <= c.startSec + c.durationSec
  );

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !activeAudioClip?.mediaUrl) return;
    el.volume =
      liveDraft.backgroundMusicMuted || mutedTracks.includes('audio')
        ? 0
        : Math.max(0, Math.min(1, liveDraft.backgroundMusicVolume / 100));
    if (isPlaying) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [
    isPlaying,
    activeAudioClip?.mediaUrl,
    liveDraft.backgroundMusicVolume,
    liveDraft.backgroundMusicMuted,
    mutedTracks,
  ]);

  const commitPatch = (patch: Partial<EditorState>) => {
    const next = { ...liveDraft, ...patch };
    setSliderOverride(null);
    commitEdit(next);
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
      onChangeClips([...nonCaption, ...imported]);
      commitPatch({ captionsEnabled: true, captionText: cues[0].text });
      setSubtitleNotice(`Imported ${cues.length} caption cues from ${file.name}.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUploadTimelineMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    const isAudio = file.type.startsWith('audio/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isAudio && !isImage) {
      setSubtitleNotice('Choose an MP4, WebM, MP3, WAV, PNG, or JPG file.');
      return;
    }
    const track: VideoClip['track'] = isAudio ? 'audio' : 'video';
    const existingEnd = clips
      .filter((c) => c.track === track)
      .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
    const newClip: VideoClip = {
      id: `clip-up-${Date.now()}`,
      name: file.name,
      track,
      startSec: Number(existingEnd.toFixed(1)),
      durationSec: 5,
      color: isAudio ? '#10b981' : '#6366f1',
      label: file.name.replace(/\.[^.]+$/, ''),
      mediaUrl: isVideo || isAudio ? url : undefined,
      thumbnailSrc: isImage ? url : undefined,
      volume: 100,
    };
    onChangeClips([...clips, newClip]);
    setSelectedClipId(newClip.id);
    setInspectorTab('clip');
    setSubtitleNotice(`Added "${file.name}" to ${track} track.`);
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
  };

  const handleExportVersion = () => {
    const snapshot = createImmutableExportSnapshot(exportHistory, present, projectTitle);
    onAddExportSnapshot?.(snapshot);
    setInspectorTab('exports');
  };

  // Premiere Pro / CapCut Video & Audio Timeline Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (e.code === 'Space' || (!mod && lower === 'k')) {
        e.preventDefault();
        setIsPlaying((p) => !p);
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
        setPlayhead(totalDuration);
      } else if ((mod && lower === 'b') || (!mod && lower === 's')) {
        if (!selectedClip) return;
        e.preventDefault();
        const splitOffset = playhead - selectedClip.startSec;
        if (splitOffset <= 0.2 || splitOffset >= selectedClip.durationSec - 0.2) return;
        const firstHalf: VideoClip = {
          ...selectedClip,
          durationSec: Number(splitOffset.toFixed(2)),
        };
        const secondHalf: VideoClip = {
          ...selectedClip,
          id: `clip-${Date.now()}`,
          name: `${selectedClip.name} (Part 2)`,
          startSec: Number(playhead.toFixed(2)),
          durationSec: Number((selectedClip.durationSec - splitOffset).toFixed(2)),
        };
        onChangeClips(clips.flatMap((c) => (c.id === selectedClip.id ? [firstHalf, secondHalf] : [c])));
      } else if (!mod && lower === 'm') {
        e.preventDefault();
        commitEdit({ ...liveDraft, voiceoverMuted: !liveDraft.voiceoverMuted });
      } else if (!mod && lower === 'c') {
        e.preventDefault();
        commitEdit({ ...liveDraft, captionsEnabled: !liveDraft.captionsEnabled });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClip) {
        e.preventDefault();
        onChangeClips(clips.filter((c) => c.id !== selectedClip.id));
        setSelectedClipId(null);
      } else if (!mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        setPxPerSec((z) => Math.min(100, z + 10));
      } else if (!mod && e.key === '-') {
        e.preventDefault();
        setPxPerSec((z) => Math.max(32, z - 10));
      } else if (mod && e.shiftKey && lower === 'r') {
        e.preventDefault();
        resetToLastExport();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSplitAtPlayhead = () => {
    if (!selectedClip) return;
    const splitOffset = playhead - selectedClip.startSec;
    if (splitOffset <= 0.2 || splitOffset >= selectedClip.durationSec - 0.2) return;

    const firstHalf: VideoClip = {
      ...selectedClip,
      durationSec: Number(splitOffset.toFixed(2)),
    };
    const secondHalf: VideoClip = {
      ...selectedClip,
      id: `clip-${Date.now()}`,
      name: `${selectedClip.name} (Part 2)`,
      startSec: Number(playhead.toFixed(2)),
      durationSec: Number((selectedClip.durationSec - splitOffset).toFixed(2)),
    };
    onChangeClips(clips.flatMap((c) => (c.id === selectedClip.id ? [firstHalf, secondHalf] : [c])));
  };

  const handleDuplicateSelectedClip = () => {
    if (!selectedClip) return;
    const copy: VideoClip = {
      ...selectedClip,
      id: `clip-dup-${Date.now()}`,
      name: `${selectedClip.name} Copy`,
      startSec: Number((selectedClip.startSec + selectedClip.durationSec + 0.2).toFixed(1)),
    };
    onChangeClips([...clips, copy]);
    setSelectedClipId(copy.id);
  };

  const handleAddClip = (track: VideoClip['track'], customLabel?: string, customDur?: number, customColor?: string) => {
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
      color: customColor || colors[track],
      label:
        customLabel ||
        (track === 'caption'
          ? liveDraft.captionText
          : track === 'sfx'
            ? 'Whoosh / Pop SFX'
            : track === 'text'
              ? 'BOLD HEADLINE'
              : `New ${track} clip`),
      volume: track === 'audio' ? liveDraft.backgroundMusicVolume : liveDraft.voiceoverVolume,
    };
    onChangeClips([...clips, newClip]);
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
      onChangeClips([...nonCaption, ...generated]);
      if (generated[0]) commitPatch({ captionsEnabled: true, captionText: generated[0].label });
    } catch {
      const nonCaption = clips.filter((c) => c.track !== 'caption');
      onChangeClips([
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
    setSelectedClipId(clip.id);
    setInspectorTab('clip');
    const startX = e.clientX;
    const origStart = clip.startSec;
    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (Math.abs(deltaSec) < 0.08) return;
      const nextStart = Math.max(0, Number((origStart + deltaSec).toFixed(1)));
      onChangeClips(clips.map((c) => (c.id === clip.id ? { ...c, startSec: nextStart } : c)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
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

  const activeStageFilterCss =
    STAGE_FILTERS.find((f) => f.id === stageFilterId)?.css || 'none';

  const stageDims =
    aspectRatio === '16:9'
      ? { width: 460, height: 260 }
      : aspectRatio === '1:1'
        ? { width: 320, height: 320 }
        : { width: 224, height: 368 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', background: 'var(--bg-app)' }}>
      {/* Upper 3-Column Studio Workspace: Media/FX Dock | Cinematic Monitor | Inspector */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', minHeight: 0 }}>
        {/* Left Media & FX Dock (Eliminates dead space & adds real CapCut workflow!) */}
        <aside
          className="video-left-dock"
          style={{
            width: 248,
            borderRight: '1px solid var(--border)',
            background: 'var(--bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid var(--border)' }}>
            <div className="pill-tabs" style={{ width: '100%' }}>
              <button
                className={`pill-tab${leftDockTab === 'media' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11.5, padding: '5px 4px' }}
                onClick={() => setLeftDockTab('media')}
              >
                <Film size={12} /> Media
              </button>
              <button
                className={`pill-tab${leftDockTab === 'fx' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11.5, padding: '5px 4px' }}
                onClick={() => setLeftDockTab('fx')}
              >
                <Wand2 size={12} /> FX &amp; SFX
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {leftDockTab === 'media' ? (
              <>
                <label className="btn btn-primary btn-sm" style={{ width: '100%', cursor: 'pointer', padding: '8px 10px' }}>
                  <Upload size={13} /> Import Video / Audio / Photo
                  <input
                    type="file"
                    accept="video/*,audio/*,image/*"
                    hidden
                    onChange={handleUploadTimelineMedia}
                  />
                </label>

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
                </div>

                <div className="panel-section">
                  <div className="panel-title">
                    <span>Draft History</span>
                    <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>
                      {history.past.length}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={!canUndo}
                      onClick={undo}
                      title="Undo Audio/Caption Edit (Ctrl+Z)"
                    >
                      <Undo2 size={12} /> Undo
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={!canRedo}
                      onClick={redo}
                      title="Redo Audio/Caption Edit (Ctrl+Y)"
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
            ) : (
              <>
                <div className="panel-section">
                  <div className="panel-title">Video Color Grade</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    {STAGE_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        className={stageFilterId === f.id ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ fontSize: 11, padding: '6px 4px' }}
                        onClick={() => setStageFilterId(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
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
                        onClick={() => handleAddClip('sfx', sfx.name, sfx.dur, sfx.color)}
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

        {/* Center Cinematic Video Preview Stage */}
        <div
          className="studio-stage"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px 18px',
            gap: 12,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Top Compact Monitor Strip: Aspect Ratio + Live Levels + Export Actions */}
          <div
            style={{
              width: '100%',
              maxWidth: 680,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div className="pill-tabs" style={{ padding: 2 }}>
              {(['9:16', '16:9', '1:1'] as const).map((ratio) => (
                <button
                  key={ratio}
                  className={`pill-tab${aspectRatio === ratio ? ' active' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11, fontFamily: 'var(--mono)' }}
                  onClick={() => setAspectRatio(ratio)}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="glass-pill" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                VO {liveDraft.voiceoverMuted ? 'MUTE' : `${liveDraft.voiceoverVolume}%`}
              </span>
              <span className="glass-pill" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                BGM {liveDraft.backgroundMusicMuted ? 'MUTE' : `${liveDraft.backgroundMusicVolume}%`}
              </span>
              <button className="btn btn-secondary btn-sm" onClick={handleDownloadWavMix}>
                <Music size={12} /> WAV
              </button>
              <button className="btn btn-primary btn-sm" onClick={handleExportVersion}>
                <Download size={12} /> Export v{exportHistory.length + 1}
              </button>
            </div>
          </div>

          {/* Cinematic Monitor Screen */}
          <div
            style={{
              width: stageDims.width,
              height: stageDims.height,
              maxWidth: '100%',
              minHeight: 160,
              maxHeight: 'calc(100% - 92px)',
              flex: '0 1 auto',
              background: 'linear-gradient(180deg, #131B2B 0%, #0A0F1A 100%)',
              borderRadius: 18,
              border: '1px solid rgba(255,255,255,0.14)',
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow:
                '0 28px 70px rgba(0,0,0,0.75), 0 0 0 1px rgba(154,242,193,0.14), 0 0 36px rgba(188,166,255,0.08)',
              transition: 'width 0.22s ease, height 0.22s ease',
            }}
          >
            {activeAudioClip?.mediaUrl && (
              <audio ref={audioRef} src={activeAudioClip.mediaUrl} hidden />
            )}

            {activeVideoClip?.mediaUrl ? (
              <video
                src={activeVideoClip.mediaUrl}
                muted={liveDraft.voiceoverMuted || mutedTracks.includes('video')}
                controls
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  filter: activeStageFilterCss,
                }}
              />
            ) : activeVideoClip?.thumbnailSrc ? (
              <img
                src={activeVideoClip.thumbnailSrc}
                alt={activeVideoClip.name}
                style={{
                  width: '84%',
                  height: '68%',
                  objectFit: 'contain',
                  filter: activeStageFilterCss,
                  borderRadius: 12,
                }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 16 }}>
                <Film size={28} color="var(--text-muted)" style={{ marginBottom: 6 }} />
                <div className="subtext-meta">
                  {activeVideoClip?.label || `Scene at ${formatTimecode(playhead)}`}
                </div>
              </div>
            )}

            {activeText && (
              <div
                style={{
                  position: 'absolute',
                  top: 22,
                  left: 14,
                  right: 14,
                  textAlign: 'center',
                  fontFamily: 'var(--display)',
                  fontWeight: 800,
                  fontSize: 15,
                  letterSpacing: '0.02em',
                  color: '#FFFFFF',
                  textShadow: '0 2px 12px rgba(0,0,0,0.85)',
                }}
              >
                {activeText.label}
              </div>
            )}

            {liveDraft.captionsEnabled && (
              <div
                className="subtitle-stage-pill"
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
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
                      liveDraft.captionBackground === 'transparent' ? '4px 8px' : '7px 13px',
                    borderRadius: 11,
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
                    fontSize: Math.max(11.5, Math.min(24, liveDraft.captionFontSize * 0.6)),
                    fontWeight: 600,
                    lineHeight: 1.4,
                  }}
                >
                  {activeCaption?.label || liveDraft.captionText}
                </span>
              </div>
            )}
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
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              {isPlaying ? 'Pause' : 'Play'}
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
              <span style={{ color: 'var(--text-muted)' }}>/ {formatTimecode(totalDuration)}</span>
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
                  <div className="panel-title">Audio Mix (Undoable)</div>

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
                        label: 'ខ្មែរ Clean',
                        patch: {
                          captionColor: '#FFFFFF',
                          captionBackground: 'rgba(10, 14, 22, 0.74)',
                          captionFontFamily: 'Kantumruy Pro, Noto Sans Khmer, sans-serif',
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
                    <option value="Outfit, Plus Jakarta Sans, sans-serif">Outfit (Modern)</option>
                    <option value="Plus Jakarta Sans, Outfit, sans-serif">Plus Jakarta Sans</option>
                    <option value="Poppins, sans-serif">Poppins (Clean)</option>
                    <option value="Space Grotesk, sans-serif">Space Grotesk</option>
                    <option value="Bebas Neue, sans-serif">Bebas Neue (Poster)</option>
                    <option value="Playfair Display, Georgia, serif">Playfair Display</option>
                    <option value="Kantumruy Pro, Noto Sans Khmer, sans-serif">Kantumruy Pro (ខ្មែរ)</option>
                    <option value="Moul, Kantumruy Pro, serif">Moul (ខ្មែរ Title)</option>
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
                            onChangeClips(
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
                          min={0.4}
                          value={selectedClip.durationSec}
                          onChange={(e) =>
                            onChangeClips(
                              clips.map((c) =>
                                c.id === selectedClip.id
                                  ? { ...c, durationSec: Math.max(0.4, Number(e.target.value)) }
                                  : c
                              )
                            )
                          }
                        />
                      </div>
                    </div>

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
                              onChangeClips(
                                clips.map((c) => (c.id === selectedClip.id ? { ...c, speed: sp } : c))
                              )
                            }
                          >
                            {sp}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Track Tag Color</label>
                      <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                        {['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'].map((hex) => (
                          <button
                            key={hex}
                            className="swatch-dot"
                            onClick={() =>
                              onChangeClips(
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
                    <div className="panel-title">Clip Actions</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <button className="btn btn-secondary btn-sm" onClick={handleSplitAtPlayhead}>
                        <Scissors size={12} /> Split
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={handleDuplicateSelectedClip}>
                        <Copy size={12} /> Duplicate
                      </button>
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
                            onChangeClips(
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
                            onChangeClips(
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

                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        onChangeClips(clips.filter((c) => c.id !== selectedClip.id));
                        setSelectedClipId(null);
                      }}
                    >
                      <Trash2 size={13} /> Remove Clip
                    </button>
                  </div>
                </>
              ) : (
                <div className="panel-section">
                  <div className="subtext-card">
                    Click any clip block on the timeline below (or drag it left/right) to trim, split, duplicate, or adjust speed.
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
                      No exports yet. Click <strong>Export v1</strong> above to create your first immutable snapshot.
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
      </div>

      {/* Bottom Precision Multi-Track Timeline (ALL 5 Tracks Visible + Clickable Ruler + Draggable Clips!) */}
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
        {/* Timeline Action Bar */}
        <div
          style={{
            padding: '8px 14px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            flexWrap: 'wrap',
          }}
        >
          <button className="btn btn-secondary btn-sm" onClick={handleSplitAtPlayhead} disabled={!selectedClip}>
            <Scissors size={13} /> Split
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleDuplicateSelectedClip} disabled={!selectedClip}>
            <Copy size={13} /> Duplicate
          </button>
          <div style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 2px' }} />
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('video')}>
            <Plus size={12} /> Video
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('text')}>
            <Plus size={12} /> Overlay
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('audio')}>
            <Music size={12} /> Audio
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleAddClip('sfx')}>
            <Plus size={12} /> SFX
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleGenerateCaptions}
            disabled={generatingCaptions}
          >
            <Captions size={13} />
            <Sparkles size={11} />
            {generatingCaptions ? 'Generating…' : 'AI Captions'}
          </button>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="subtext-meta" style={{ fontSize: 10.5 }}>
              Drag clips or click ruler to scrub
            </span>
            <input
              type="range"
              aria-label="Timeline Zoom"
              min={32}
              max={100}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              style={{ width: 88 }}
            />
          </div>
        </div>

        {/* Scrollable 5-Track Canvas */}
        <div style={{ flex: 1, overflow: 'auto', position: 'relative', padding: '6px 14px 10px' }}>
          {/* Clickable / Draggable Precision Time Ruler (Replaces ugly raw HTML range slider!) */}
          <div
            ref={rulerRef}
            onMouseDown={startScrubRuler}
            title="Click or drag anywhere along ruler to scrub playhead"
            style={{
              marginLeft: 132,
              width: totalDuration * pxPerSec,
              height: 24,
              position: 'relative',
              borderBottom: '1px solid var(--border-strong)',
              marginBottom: 6,
              cursor: 'ew-resize',
              userSelect: 'none',
            }}
          >
            {Array.from({ length: Math.ceil(totalDuration) + 1 }, (_, i) => i).map((sec) => (
              <div
                key={sec}
                style={{
                  position: 'absolute',
                  left: sec * pxPerSec,
                  bottom: 0,
                  height: sec % 2 === 0 ? 12 : 6,
                  borderLeft: `1px solid ${sec % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}`,
                }}
              >
                {sec % 2 === 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -11,
                      left: 3,
                      fontSize: 9.5,
                      fontFamily: 'var(--mono)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {sec}s
                  </span>
                )}
              </div>
            ))}

            {/* Playhead Handle Triangle */}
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, position: 'relative' }}>
            {/* Continuous Mint Playhead Line Across All 5 Tracks */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 132 + playhead * pxPerSec,
                top: -6,
                bottom: 0,
                width: 2,
                background: 'var(--accent)',
                boxShadow: '0 0 12px rgba(154,242,193,0.7)',
                pointerEvents: 'none',
                zIndex: 10,
              }}
            />

            {tracks.map((tr) => {
              const trackClips = clips.filter((c) => c.track === tr.id);
              const isMuted = mutedTracks.includes(tr.id);
              const isSolo = soloTrack === tr.id;
              return (
                <div key={tr.id} style={{ display: 'flex', alignItems: 'center', height: 30 }}>
                  <div
                    style={{
                      width: 132,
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
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: tr.dot,
                        }}
                      />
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
                      return (
                        <div
                          key={clip.id}
                          onMouseDown={(e) => startDragClip(e, clip)}
                          title={`${clip.label} (${clip.durationSec}s) — drag horizontally to reposition`}
                          style={{
                            position: 'absolute',
                            left: clip.startSec * pxPerSec,
                            width: Math.max(40, clip.durationSec * pxPerSec),
                            top: 2,
                            bottom: 2,
                            borderRadius: 6,
                            background: `linear-gradient(135deg, ${clip.color}ee 0%, ${clip.color}bb 100%)`,
                            border: selected
                              ? '2px solid #FFFFFF'
                              : '1px solid rgba(255,255,255,0.22)',
                            boxShadow: selected
                              ? '0 0 0 2px rgba(154,242,193,0.4), 0 4px 12px rgba(0,0,0,0.4)'
                              : '0 2px 6px rgba(0,0,0,0.3)',
                            color: '#FFFFFF',
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '0 8px',
                            cursor: 'grab',
                            userSelect: 'none',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {(clip.track === 'audio' || clip.track === 'sfx') && (
                            <span
                              aria-hidden="true"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 1.5,
                                height: 14,
                                opacity: 0.85,
                                flexShrink: 0,
                              }}
                            >
                              {[4, 10, 7, 13, 6, 11, 8, 12, 5, 9].map((h, i) => (
                                <span
                                  key={i}
                                  style={{
                                    width: 2,
                                    height: h,
                                    background: '#FFFFFF',
                                    borderRadius: 1,
                                  }}
                                />
                              ))}
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {clip.label}
                          </span>
                        </div>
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
