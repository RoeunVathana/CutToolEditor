import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Download,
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
  Undo2,
  Upload,
  Volume2,
  VolumeX,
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

  // Live slider preview override while dragging; cleared on commit/undo/redo
  const [sliderOverride, setSliderOverride] = useState<Partial<EditorState> | null>(null);
  const liveDraft: EditorState = sliderOverride ? { ...present, ...sliderOverride } : present;

  useEffect(() => {
    onChangeEditorState?.(present);
  }, [present, onChangeEditorState]);

  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(clips[0]?.id || null);
  const [pxPerSec, setPxPerSec] = useState(56);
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

  const totalDuration = Math.max(
    20,
    ...clips.map((c) => c.startSec + c.durationSec)
  );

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
    (c) => c.track === 'audio' && c.mediaUrl && playhead >= c.startSec && playhead <= c.startSec + c.durationSec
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

  const handleExportVersion = () => {
    const snapshot = createImmutableExportSnapshot(exportHistory, present, projectTitle);
    onAddExportSnapshot?.(snapshot);
    setInspectorTab('exports');
  };

  // Premiere Pro / CapCut Video & Audio Timeline Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) {
        return;
      }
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

  const handleAddClip = (track: VideoClip['track']) => {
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
      id: `clip-${Date.now()}`,
      name: track === 'sfx' ? 'Sound Effect' : `New ${track}`,
      track,
      startSec: Number(existingEnd.toFixed(1)),
      durationSec: track === 'sfx' ? 1.2 : 2.5,
      color: colors[track],
      label:
        track === 'caption'
          ? liveDraft.captionText
          : track === 'sfx'
            ? 'Whoosh / Pop SFX'
            : `New ${track} clip`,
      volume: track === 'audio' ? liveDraft.backgroundMusicVolume : liveDraft.voiceoverVolume,
    };
    onChangeClips([...clips, newClip]);
    setSelectedClipId(newClip.id);
  };

  const handleGenerateCaptions = async () => {
    setGeneratingCaptions(true);
    try {
      const data = await apiPost<{
        captions?: Array<{ startSec: number; durationSec: number; text: string }>;
      }>('/api/ai/captions', { topic: projectTitle, durationSec: totalDuration });
      const nonCaption = clips.filter((c) => c.track !== 'caption');
      const generated: VideoClip[] = (data.captions || []).map(
        (cap, idx) => ({
          id: `cap-${Date.now()}-${idx}`,
          name: `Caption ${idx + 1}`,
          track: 'caption' as const,
          startSec: cap.startSec,
          durationSec: cap.durationSec,
          color: '#f59e0b',
          label: cap.text,
        })
      );
      onChangeClips([...nonCaption, ...generated]);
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

  const tracks: { id: VideoClip['track']; label: string }[] = [
    { id: 'video', label: 'Video' },
    { id: 'text', label: 'Text / Overlay' },
    { id: 'caption', label: 'Captions' },
    { id: 'audio', label: 'Audio' },
    { id: 'sfx', label: 'Sound FX' },
  ];

  const captionPositionStyle: React.CSSProperties =
    liveDraft.captionPosition === 'top'
      ? { top: 24 }
      : liveDraft.captionPosition === 'center'
        ? { top: '50%', transform: 'translateY(-50%)' }
        : { bottom: 24 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      {/* Issue #816 Audio/Caption History Toolbar */}
      <div
        style={{
          padding: '8px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            className="badge"
            style={{
              background: focusMode === 'audio' ? 'rgba(188,166,255,0.16)' : 'rgba(154,242,193,0.16)',
              color: focusMode === 'audio' ? 'var(--accent-secondary)' : 'var(--accent)',
            }}
          >
            {focusMode === 'audio' ? 'Audio & Captions Mode' : 'Video Mode'}
          </span>
          <button
            className="btn btn-secondary"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl/Cmd + Z)"
            style={{ opacity: canUndo ? 1 : 0.45 }}
          >
            <Undo2 size={14} /> Undo ({history.past.length})
          </button>
          <button
            className="btn btn-secondary"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl/Cmd + Shift + Z or Ctrl+Y)"
            style={{ opacity: canRedo ? 1 : 0.45 }}
          >
            <Redo2 size={14} /> Redo ({history.future.length})
          </button>
          {latestExport && (
            <button
              className="btn btn-ghost"
              disabled={!isDraftModifiedSinceExport}
              onClick={resetToLastExport}
              style={{ opacity: isDraftModifiedSinceExport ? 1 : 0.45 }}
            >
              <RotateCcw size={14} /> Reset to Last Export (v{latestExport.version})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="badge"
            style={{
              background: isDraftModifiedSinceExport
                ? 'rgba(245, 158, 11, 0.16)'
                : 'rgba(16, 185, 129, 0.16)',
              color: isDraftModifiedSinceExport ? '#fcd34d' : '#6ee7b7',
            }}
          >
            {isDraftModifiedSinceExport
              ? 'Draft • Unexported changes'
              : latestExport
                ? `Matches Export v${latestExport.version}`
                : 'Initial Draft'}
          </span>

          <button className="btn btn-secondary btn-sm" onClick={handleDownloadWavMix}>
            <Music size={13} /> Export WAV
          </button>

          <button className="btn btn-primary" onClick={handleExportVersion}>
            <Download size={14} /> Export v{exportHistory.length + 1}
          </button>
        </div>
      </div>

      {/* Upper Preview + Inspector */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <div
          style={{
            flex: 1,
            backgroundColor: '#090C11',
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            gap: 14,
          }}
        >
          {/* Video Stage */}
          <div
            style={{
              width: 300,
              height: 360,
              maxHeight: '100%',
              background: 'linear-gradient(180deg, #131A27 0%, #0D121B 100%)',
              borderRadius: 18,
              border: '1px solid rgba(255,255,255,0.12)',
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 28px 64px rgba(0,0,0,0.72), 0 0 0 1px rgba(154,242,193,0.12)',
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
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : activeVideoClip?.thumbnailSrc ? (
              <img
                src={activeVideoClip.thumbnailSrc}
                alt={activeVideoClip.name}
                style={{ width: '82%', height: '65%', objectFit: 'contain' }}
              />
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                Preview at {playhead.toFixed(1)}s
              </div>
            )}

            {/* Audio status overlay */}
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                display: 'flex',
                gap: 6,
                fontSize: 10,
              }}
            >
              <span className="badge" style={{ background: 'rgba(0,0,0,0.65)', color: '#e5e7eb' }}>
                VO: {liveDraft.voiceoverMuted ? 'Muted' : `${liveDraft.voiceoverVolume}%`}
              </span>
              <span className="badge" style={{ background: 'rgba(0,0,0,0.65)', color: '#e5e7eb' }}>
                BGM: {liveDraft.backgroundMusicMuted ? 'Muted' : `${liveDraft.backgroundMusicVolume}%`}
              </span>
            </div>

            {activeText && (
              <div
                style={{
                  position: 'absolute',
                  top: 40,
                  left: 16,
                  right: 16,
                  textAlign: 'center',
                  fontWeight: 800,
                  fontSize: 15,
                  color: '#ffffff',
                  textShadow: '0 2px 10px rgba(0,0,0,0.7)',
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
                  left: 16,
                  right: 16,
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
                      liveDraft.captionBackground === 'transparent'
                        ? '4px 8px'
                        : '7px 14px',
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
                        ? '0 2px 10px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.95)'
                        : '0 1px 3px rgba(0,0,0,0.28)',
                    fontSize: Math.max(12, Math.min(28, liveDraft.captionFontSize * 0.65)),
                    fontWeight: 600,
                    lineHeight: 1.4,
                  }}
                >
                  {activeCaption?.label || liveDraft.captionText}
                </span>
              </div>
            )}
          </div>

          {/* Sleek Transport Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'var(--bg-panel)',
              border: '1px solid var(--border)',
              borderRadius: 999,
              padding: '6px 12px',
              boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
            }}
          >
            <button className="icon-btn" onClick={() => setPlayhead(0)} title="Return to start">
              <SkipBack size={15} />
            </button>
            <button
              className="btn btn-primary"
              style={{ borderRadius: 999, padding: '7px 16px' }}
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-primary)', minWidth: 96, textAlign: 'center' }}>
              {playhead.toFixed(1)}s <span style={{ color: 'var(--text-muted)' }}>/ {totalDuration.toFixed(1)}s</span>
            </span>
            <div className="pill-tabs" style={{ padding: 2 }}>
              {[0.5, 1, 1.5, 2].map((s) => (
                <button
                  key={s}
                  className={`pill-tab${speed === s ? ' active' : ''}`}
                  style={{ padding: '3px 7px', fontSize: 11 }}
                  onClick={() => setSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Inspector: Audio/Captions, Clip, Export History */}
        <aside
          style={{
            width: 340,
            borderLeft: '1px solid var(--border)',
            background: 'var(--bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: 10, borderBottom: '1px solid var(--border)' }}>
            <div className="pill-tabs" style={{ width: '100%' }}>
              <button
                className={`pill-tab${inspectorTab === 'audio-captions' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11.5, padding: '6px 4px' }}
                onClick={() => setInspectorTab('audio-captions')}
              >
                Audio &amp; Captions
              </button>
              <button
                className={`pill-tab${inspectorTab === 'clip' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11.5, padding: '6px 4px' }}
                onClick={() => setInspectorTab('clip')}
              >
                Clip
              </button>
              <button
                className={`pill-tab${inspectorTab === 'exports' ? ' active' : ''}`}
                style={{ flex: 1, fontSize: 11.5, padding: '6px 4px' }}
                onClick={() => setInspectorTab('exports')}
              >
                <History size={12} /> Exports ({exportHistory.length})
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
            {inspectorTab === 'audio-captions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                    Audio Mix
                  </div>

                  {/* Voiceover Volume */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 12 }}>Voiceover ({liveDraft.voiceoverVolume}%)</span>
                    <button
                      className="btn btn-ghost"
                      style={{ padding: 4 }}
                      onClick={() => commitPatch({ voiceoverMuted: !liveDraft.voiceoverMuted })}
                      title="Mute voiceover"
                    >
                      {liveDraft.voiceoverMuted ? <VolumeX size={14} color="#fca5a5" /> : <Volume2 size={14} />}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={liveDraft.voiceoverVolume}
                    onChange={(e) =>
                      setSliderOverride({ voiceoverVolume: Number(e.target.value) })
                    }
                    onMouseUp={() => commitPatch({ voiceoverVolume: liveDraft.voiceoverVolume })}
                    onTouchEnd={() => commitPatch({ voiceoverVolume: liveDraft.voiceoverVolume })}
                    style={{ width: '100%', marginBottom: 10 }}
                  />

                  {/* Background Music Volume */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 12 }}>Background Music ({liveDraft.backgroundMusicVolume}%)</span>
                    <button
                      className="btn btn-ghost"
                      style={{ padding: 4 }}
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
                    style={{ width: '100%', marginBottom: 10 }}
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

                {/* Captions */}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      Captions
                    </span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={liveDraft.captionsEnabled}
                        onChange={(e) => commitPatch({ captionsEnabled: e.target.checked })}
                      />
                      Enabled
                    </label>
                  </div>

                  <textarea
                    className="input"
                    rows={2}
                    value={liveDraft.captionText}
                    onChange={(e) =>
                      setSliderOverride({ captionText: e.target.value })
                    }
                    onBlur={() => commitPatch({ captionText: liveDraft.captionText })}
                    style={{ marginBottom: 10 }}
                  />

                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                    Clean Subtitle Presets (1-Click)
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 5,
                      marginBottom: 12,
                    }}
                  >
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

                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Caption Color
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10 }}>
                    {[
                      { label: 'White', hex: '#ffffff' },
                      { label: 'Yellow', hex: '#facc15' },
                      { label: 'Cyan', hex: '#38bdf8' },
                    ].map((swatch) => (
                      <button
                        key={swatch.hex}
                        className={
                          liveDraft.captionColor === swatch.hex
                            ? 'btn btn-primary'
                            : 'btn btn-secondary'
                        }
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => commitPatch({ captionColor: swatch.hex })}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: swatch.hex,
                            border: '1px solid rgba(0,0,0,0.4)',
                          }}
                        />
                        {swatch.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Caption Position
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
                    {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
                      <button
                        key={pos}
                        className={
                          liveDraft.captionPosition === pos ? 'btn btn-primary' : 'btn btn-secondary'
                        }
                        style={{ padding: '5px 6px', fontSize: 11, textTransform: 'capitalize' }}
                        onClick={() => commitPatch({ captionPosition: pos })}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>

                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Caption Font
                    </label>
                    <select
                      className="input"
                      value={liveDraft.captionFontFamily}
                      onChange={(e) => commitPatch({ captionFontFamily: e.target.value })}
                    >
                      <option value="Outfit, Plus Jakarta Sans, sans-serif">Outfit (Modern)</option>
                      <option value="Poppins, sans-serif">Poppins (Clean)</option>
                      <option value="Syne, Plus Jakarta Sans, sans-serif">Syne (Bold Display)</option>
                      <option value="Bebas Neue, sans-serif">Bebas Neue (Poster)</option>
                      <option value="Playfair Display, Georgia, serif">Playfair Display (Luxury)</option>
                      <option value="Dancing Script, cursive">Dancing Script (Script)</option>
                      <option value="Kantumruy Pro, Noto Sans Khmer, sans-serif">Kantumruy Pro (ខ្មែរ Modern)</option>
                      <option value="Moul, Kantumruy Pro, serif">Moul (ខ្មែរ Title)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Font Size ({liveDraft.captionFontSize}px)
                    </label>
                    <input
                      type="range"
                      min={14}
                      max={40}
                      value={liveDraft.captionFontSize}
                      onChange={(e) =>
                        setSliderOverride({ captionFontSize: Number(e.target.value) })
                      }
                      onMouseUp={() => commitPatch({ captionFontSize: liveDraft.captionFontSize })}
                      onTouchEnd={() => commitPatch({ captionFontSize: liveDraft.captionFontSize })}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 10 }}>
                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: 11, padding: '5px 6px' }}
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
                      className="btn btn-secondary"
                      style={{ fontSize: 11, padding: '5px 6px' }}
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

                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label
                      className="btn btn-secondary"
                      style={{ fontSize: 11, padding: '6px 8px', cursor: 'pointer', width: '100%' }}
                    >
                      <Upload size={12} /> Import SRT / VTT Subtitles
                      <input type="file" accept=".srt,.vtt,text/plain" hidden onChange={handleImportSubtitles} />
                    </label>
                    {subtitleNotice && (
                      <div style={{ fontSize: 11, color: 'var(--accent)' }}>{subtitleNotice}</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'clip' && (
              selectedClip ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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

                  {selectedClip.track === 'caption' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '5px 6px' }}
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
                        Split caption
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '5px 6px' }}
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
                              (
                                nextCap.startSec +
                                nextCap.durationSec -
                                selectedClip.startSec
                              ).toFixed(2)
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
                        Merge next
                      </button>
                    </div>
                  )}

                  <button
                    className="btn btn-danger"
                    onClick={() => {
                      onChangeClips(clips.filter((c) => c.id !== selectedClip.id));
                      setSelectedClipId(null);
                    }}
                  >
                    <Trash2 size={14} /> Remove clip
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Click any clip on the timeline below to trim or edit it.
                </div>
              )
            )}

            {inspectorTab === 'exports' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Exported versions are immutable snapshots and never change when you edit the draft.
                </div>
                {exportHistory.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '16px 0' }}>
                    No exports yet. Click <strong>Export v1</strong> above to create your first immutable snapshot.
                  </div>
                ) : (
                  exportHistory.map((exp) => (
                    <div
                      key={exp.id}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700 }}>Export v{exp.version}</span>
                        <span className="badge" style={{ color: '#6ee7b7' }}>{exp.status}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {new Date(exp.createdAt).toLocaleString()}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        VO: {exp.editorState.voiceoverVolume}% • BGM: {exp.editorState.backgroundMusicVolume}% • Captions: {exp.editorState.captionPosition} ({exp.editorState.captionColor})
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1, fontSize: 11, padding: '4px 6px' }}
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
                          style={{ flex: 1, fontSize: 11, padding: '4px 6px' }}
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

      {/* Bottom Multi-Track Timeline */}
      <div
        style={{
          height: 220,
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-panel)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            padding: '8px 14px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <button className="btn btn-secondary" onClick={handleSplitAtPlayhead} disabled={!selectedClip}>
            <Scissors size={13} /> Split at playhead
          </button>
          <button className="btn btn-secondary" onClick={() => handleAddClip('video')}>
            <Plus size={13} /> Video clip
          </button>
          <button className="btn btn-secondary" onClick={() => handleAddClip('text')}>
            <Plus size={13} /> Text
          </button>
          <button className="btn btn-secondary" onClick={() => handleAddClip('audio')}>
            <Music size={13} /> Audio
          </button>
          <button className="btn btn-secondary" onClick={() => handleAddClip('sfx')}>
            <Plus size={13} /> SFX
          </button>
          <button
            className="btn btn-primary"
            onClick={handleGenerateCaptions}
            disabled={generatingCaptions}
          >
            <Captions size={14} />
            <Sparkles size={12} />
            {generatingCaptions ? 'Generating...' : 'Generate captions'}
          </button>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Timeline Zoom</span>
            <input
              type="range"
              min={32}
              max={100}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              style={{ width: 90 }}
            />
          </div>
        </div>

        <div style={{ flex: 1, overflow: 'auto', position: 'relative', padding: '8px 14px' }}>
          {/* Visual Time Ruler */}
          <div
            style={{
              marginLeft: 126,
              width: totalDuration * pxPerSec,
              height: 18,
              position: 'relative',
              borderBottom: '1px solid var(--border)',
              marginBottom: 4,
            }}
          >
            {Array.from({ length: Math.ceil(totalDuration / 2) + 1 }, (_, i) => i * 2).map((sec) => (
              <span
                key={sec}
                style={{
                  position: 'absolute',
                  left: sec * pxPerSec,
                  fontSize: 10,
                  fontFamily: 'var(--mono)',
                  color: 'var(--text-muted)',
                }}
              >
                {sec}s
              </span>
            ))}
          </div>

          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={playhead}
            onChange={(e) => setPlayhead(Number(e.target.value))}
            style={{ width: totalDuration * pxPerSec, marginLeft: 126, marginBottom: 6 }}
            aria-label="Timeline playhead"
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, position: 'relative' }}>
            {/* Vertical Mint Playhead Line */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 126 + playhead * pxPerSec,
                top: 0,
                bottom: 0,
                width: 2,
                background: 'var(--accent)',
                boxShadow: '0 0 10px rgba(154,242,193,0.6)',
                pointerEvents: 'none',
                zIndex: 10,
              }}
            />
            {tracks.map((tr) => {
              const trackClips = clips.filter((c) => c.track === tr.id);
              const isMuted = mutedTracks.includes(tr.id);
              const isSolo = soloTrack === tr.id;
              return (
                <div key={tr.id} style={{ display: 'flex', alignItems: 'center', height: 34 }}>
                  <div
                    style={{
                      width: 126,
                      fontSize: 11,
                      fontWeight: 600,
                      color: isMuted ? 'var(--text-muted)' : 'var(--text-secondary)',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingRight: 8,
                    }}
                  >
                    <span>{tr.label}</span>
                    {(tr.id === 'audio' || tr.id === 'video' || tr.id === 'sfx') && (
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
                            padding: '1px 4px',
                            borderRadius: 3,
                            background: isMuted ? 'var(--danger)' : 'var(--bg-elevated)',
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
                            padding: '1px 4px',
                            borderRadius: 3,
                            background: isSolo ? 'var(--warning)' : 'var(--bg-elevated)',
                            color: isSolo ? '#090B0F' : 'var(--text-muted)',
                          }}
                        >
                          S
                        </button>
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      height: 30,
                      width: totalDuration * pxPerSec,
                      background: 'var(--bg-surface)',
                      borderRadius: 6,
                      opacity: isMuted || (soloTrack && !isSolo) ? 0.45 : 1,
                    }}
                  >
                    {trackClips.map((clip) => (
                      <button
                        key={clip.id}
                        onClick={() => {
                          setSelectedClipId(clip.id);
                          setInspectorTab('clip');
                        }}
                        style={{
                          position: 'absolute',
                          left: clip.startSec * pxPerSec,
                          width: Math.max(36, clip.durationSec * pxPerSec),
                          top: 2,
                          bottom: 2,
                          borderRadius: 5,
                          background: clip.color,
                          border:
                            clip.id === selectedClipId
                              ? '2px solid #ffffff'
                              : '1px solid rgba(255,255,255,0.2)',
                          color: '#ffffff',
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '0 8px',
                          textAlign: 'left',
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
                              opacity: 0.75,
                              flexShrink: 0,
                            }}
                          >
                            {[4, 10, 7, 13, 6, 11, 8, 12, 5, 9].map((h, i) => (
                              <span
                                key={i}
                                style={{
                                  width: 2,
                                  height: h,
                                  background: '#ffffff',
                                  borderRadius: 1,
                                }}
                              />
                            ))}
                          </span>
                        )}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {clip.label}
                        </span>
                      </button>
                    ))}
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
