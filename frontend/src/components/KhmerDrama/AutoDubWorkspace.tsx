import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  BookOpen,
  Captions,
  CheckCircle2,
  Download,
  FileUp,
  FolderOpen,
  Headphones,
  Languages,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { DramaSubtitleSegment } from '../../utils/khmerDramaEngine';
import { DubTimelineCanvas } from './DubTimelineCanvas';

interface AutoDubWorkspaceProps {
  projectTitle: string;
  sourceFileName: string;
  videoFileUrl: string | null;
  mediaDurationMs: number;
  segments: DramaSubtitleSegment[];
  segmentAudioMap: Record<number, string>;
  backingAudioUrl: string | null;
  waveformPeaks: number[];
  backingTrackPct: number;
  sourceAudioMode: 'sfx_vocal_cut' | 'soft_bgm' | 'muted';
  chineseRemoveMode: 'off' | 'blur' | 'delogo' | 'crop' | 'bar';
  chineseRemoveBottomPct: number;
  chineseRemoveTopPct: number;
  renderStyle: 'clean' | 'cinematic' | 'vivid' | 'warm_drama' | 'cool_noir';
  isAutoDubRunning: boolean;
  autoDubStatusText: string;
  isExtractingBacking: boolean;
  isTranscribing: boolean;
  isTranslating: boolean;
  isSynthesizingVoices: boolean;
  ttsLoadingId: string | null;
  geminiLiveConfigured: boolean;
  onBackHome: () => void;
  onSwitchToRecap: () => void;
  onOpenVideoEditor?: () => void;
  onImportVideoClick: () => void;
  onImportSrtClick: () => void;
  onSaveProject: () => void;
  onOpenAiSettings: () => void;
  onOpenExportModal: () => void;
  onOpenSpeakersModal: () => void;
  onOpenBatchModal: () => void;
  onRunAutoDub: () => void;
  onRunTranscribe: () => void;
  onRunTranslate: () => void;
  onRunAutoVoice: () => void;
  onExtractBacking: () => void;
  onRemoveBacking: () => void;
  onChangeBackingTrackPct: (pct: number) => void;
  onChangeChineseRemoveMode: (mode: 'off' | 'blur' | 'delogo' | 'crop' | 'bar') => void;
  onChangeRenderStyle: (style: 'clean' | 'cinematic' | 'vivid' | 'warm_drama' | 'cool_noir') => void;
  onUpdateSegment: (id: number, patch: Partial<DramaSubtitleSegment>) => void;
  onAddSegment: (atMs: number) => void;
  onDeleteSegment: (id: number) => void;
  onPlaySegmentVoice: (seg: DramaSubtitleSegment) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

function formatMsPrecise(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(safe / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  const rem = String(safe % 1000).padStart(3, '0');
  return `${h}:${m}:${s}.${rem}`;
}

function formatMinSec(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

export const AutoDubWorkspace: React.FC<AutoDubWorkspaceProps> = ({
  projectTitle,
  sourceFileName,
  videoFileUrl,
  mediaDurationMs,
  segments,
  segmentAudioMap,
  backingAudioUrl,
  waveformPeaks,
  backingTrackPct,
  sourceAudioMode,
  chineseRemoveMode,
  chineseRemoveBottomPct,
  chineseRemoveTopPct,
  renderStyle,
  isAutoDubRunning,
  autoDubStatusText,
  isExtractingBacking,
  isTranscribing,
  isTranslating,
  isSynthesizingVoices,
  ttsLoadingId,
  geminiLiveConfigured,
  onBackHome,
  onSwitchToRecap,
  onOpenVideoEditor,
  onImportVideoClick,
  onImportSrtClick,
  onSaveProject,
  onOpenAiSettings,
  onOpenExportModal,
  onOpenSpeakersModal,
  onOpenBatchModal,
  onRunAutoDub,
  onRunTranscribe,
  onRunTranslate,
  onRunAutoVoice,
  onExtractBacking,
  onRemoveBacking,
  onChangeBackingTrackPct,
  onChangeChineseRemoveMode,
  onChangeRenderStyle,
  onUpdateSegment,
  onAddSegment,
  onDeleteSegment,
  onPlaySegmentVoice,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  const dubVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastTriggeredSegIdRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [masterVolume, setMasterVolume] = useState(90);
  const [isMuted, setIsMuted] = useState(false);
  const [showKhmerSubs, setShowKhmerSubs] = useState(true);
  const [previewDubMode, setPreviewDubMode] = useState(true);
  const [selectedSegId, setSelectedSegId] = useState<number | null>(null);
  const [lineFilter, setLineFilter] = useState<'all' | 'suggested' | 'untranslated' | 'piseth' | 'sreymom'>('all');
  const [timelineZoomPct, setTimelineZoomPct] = useState(100);
  const [showToolsBar, setShowToolsBar] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const effectiveDurationMs = useMemo(() => {
    if (mediaDurationMs > 1000) return mediaDurationMs;
    const maxSeg = segments.reduce((m, s) => Math.max(m, s.end_ms), 0);
    return Math.max(15000, maxSeg + 2000);
  }, [mediaDurationMs, segments]);

  const translatedCount = useMemo(
    () => segments.filter((s) => s.translated_text.trim().length > 0).length,
    [segments]
  );

  const voicedCount = useMemo(
    () => segments.filter((s) => Boolean(segmentAudioMap[s.id])).length,
    [segments, segmentAudioMap]
  );

  const suggestedCount = useMemo(
    () => segments.filter((s) => Boolean(s.voiceSuggested)).length,
    [segments]
  );

  const activeSegment = useMemo(() => {
    return (
      segments.find((s) => playheadMs >= s.start_ms && playheadMs <= s.end_ms) ||
      null
    );
  }, [segments, playheadMs]);

  const filteredSegments = useMemo(() => {
    if (lineFilter === 'suggested') {
      return segments.filter((s) => Boolean(s.voiceSuggested));
    }
    if (lineFilter === 'untranslated') {
      return segments.filter((s) => !s.translated_text.trim());
    }
    if (lineFilter === 'piseth') {
      return segments.filter((s) => !(s.voice || '').toLowerCase().includes('sreymom'));
    }
    if (lineFilter === 'sreymom') {
      return segments.filter((s) => (s.voice || '').toLowerCase().includes('sreymom'));
    }
    return segments;
  }, [segments, lineFilter]);

  // Sync backing audio & video volumes cleanly
  useEffect(() => {
    const volScale = isMuted ? 0 : Math.max(0, Math.min(1, masterVolume / 100));
    const backVol =
      sourceAudioMode === 'muted'
        ? 0
        : Math.max(0, Math.min(1, (backingTrackPct / 100) * volScale));

    if (videoRef.current) {
      // In Preview dub mode: if we have a real vocal-cut backing track, mute raw video so ZERO Chinese voice bleeds!
      if (previewDubMode && backingAudioUrl) {
        videoRef.current.muted = true;
      } else if (previewDubMode) {
        videoRef.current.muted = backVol <= 0.005;
        videoRef.current.volume = backVol;
      } else {
        videoRef.current.muted = isMuted;
        videoRef.current.volume = volScale;
      }
    }
    if (backingAudioRef.current) {
      backingAudioRef.current.volume = previewDubMode ? backVol : 0;
    }
    if (dubVoiceAudioRef.current) {
      dubVoiceAudioRef.current.volume = volScale;
    }
  }, [isMuted, masterVolume, backingTrackPct, sourceAudioMode, previewDubMode, backingAudioUrl]);

  // Smooth rAF playhead sync + real timestamp-accurate Khmer character voice firing in Preview dub mode
  useEffect(() => {
    if (!isPlaying) {
      if (backingAudioRef.current && !backingAudioRef.current.paused) {
        backingAudioRef.current.pause();
      }
      if (dubVoiceAudioRef.current && !dubVoiceAudioRef.current.paused) {
        dubVoiceAudioRef.current.pause();
      }
      lastTriggeredSegIdRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        const curMs = Math.round(v.currentTime * 1000);
        setPlayheadMs(curMs);

        // Keep Backing Track (SFX + BGM with Chinese voice cut) tightly locked to video clock
        const bAudio = backingAudioRef.current;
        if (previewDubMode && backingAudioUrl && bAudio) {
          if (bAudio.paused && !v.paused) {
            bAudio.currentTime = v.currentTime;
            void bAudio.play().catch(() => {});
          } else if (Math.abs(bAudio.currentTime - v.currentTime) > 0.25) {
            bAudio.currentTime = v.currentTime;
          }
        }

        // Fire the real Khmer Edge-TTS voice clip at each segment's exact start_ms!
        if (previewDubMode) {
          const hit = segments.find((s) => curMs >= s.start_ms && curMs <= s.end_ms);
          if (hit && lastTriggeredSegIdRef.current !== hit.id) {
            lastTriggeredSegIdRef.current = hit.id;
            const audioUrl = segmentAudioMap[hit.id];
            if (audioUrl && dubVoiceAudioRef.current) {
              const dAudio = dubVoiceAudioRef.current;
              dAudio.src = audioUrl;
              const offsetSec = Math.max(0, (curMs - hit.start_ms) / 1000);
              dAudio.currentTime = offsetSec;
              void dAudio.play().catch(() => {});
            }
          } else if (!hit) {
            lastTriggeredSegIdRef.current = null;
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, previewDubMode, backingAudioUrl, segments, segmentAudioMap]);

  const seekToMs = (ms: number) => {
    const clamped = Math.max(0, Math.min(effectiveDurationMs, ms));
    setPlayheadMs(clamped);
    lastTriggeredSegIdRef.current = null;
    if (videoRef.current) {
      videoRef.current.currentTime = clamped / 1000;
    }
    if (backingAudioRef.current && backingAudioUrl) {
      backingAudioRef.current.currentTime = clamped / 1000;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || !videoFileUrl) {
      onImportVideoClick();
      return;
    }
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      void v.play().catch(() => {});
      if (previewDubMode && backingAudioRef.current && backingAudioUrl) {
        backingAudioRef.current.currentTime = v.currentTime;
        void backingAudioRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
    }
  };

  const jumpToNeighborSegment = (dir: -1 | 1) => {
    if (segments.length === 0) return;
    const curIdx = segments.findIndex((s) => s.id === (selectedSegId ?? activeSegment?.id));
    const nextIdx =
      curIdx < 0
        ? dir > 0
          ? 0
          : segments.length - 1
        : Math.max(0, Math.min(segments.length - 1, curIdx + dir));
    const target = segments[nextIdx];
    if (target) {
      setSelectedSegId(target.id);
      seekToMs(target.start_ms);
    }
  };

  const anyBusy = isAutoDubRunning || isTranscribing || isTranslating || isSynthesizingVoices || isExtractingBacking;
  const readyForPreview = segments.length > 0 && translatedCount > 0;

  return (
    <div className="sd-shell">
      {/* Hidden synchronized audio players for real Preview dub (Backing SFX/BGM + Character Voices) */}
      <audio ref={backingAudioRef} src={backingAudioUrl || undefined} preload="auto" />
      <audio ref={dubVoiceAudioRef} preload="auto" />

      {/* 1. ULTRA-CLEAN TOP HEADER BAR (Matches SteavDub V2.2.5) */}
      <header className="sd-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            onClick={onBackHome}
            title="Back to Projects"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: 'transparent',
              border: 'none',
              color: '#F3F4F6',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <span className="sd-brand-mark">C</span>
            <span style={{ fontWeight: 800, fontSize: 14, letterSpacing: '-0.02em' }}>
              CutTool Dub <span style={{ color: '#9CA3AF', fontWeight: 600, fontSize: 12 }}>V2.2</span>
            </span>
          </button>

          <div className="sd-mode-group">
            <button type="button" className="sd-mode-btn active">
              Auto Dub
            </button>
            <button type="button" className="sd-mode-btn" onClick={onSwitchToRecap}>
              AI Recap
            </button>
            {onOpenVideoEditor && (
              <button type="button" className="sd-mode-btn" onClick={onOpenVideoEditor}>
                Video Editor
              </button>
            )}
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 9px',
              borderRadius: 6,
              background: '#171A21',
              border: '1px solid rgba(255,255,255,0.07)',
              fontSize: 11.5,
              color: '#D1D5DB',
              maxWidth: 260,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={sourceFileName || projectTitle}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                background: videoFileUrl ? '#9AF2C1' : '#6B7280',
                flexShrink: 0,
              }}
            />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {sourceFileName || projectTitle || 'No video loaded'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
          <button type="button" className="sd-top-btn" onClick={onImportVideoClick}>
            <FolderOpen size={13} /> Open
          </button>
          <button type="button" className="sd-top-btn" onClick={onSaveProject}>
            <Save size={13} /> Save
          </button>
          <button type="button" className="sd-top-btn" onClick={onOpenAiSettings}>
            <Settings size={13} color={geminiLiveConfigured ? '#9AF2C1' : '#9CA3AF'} /> AI settings
          </button>
          <button type="button" className="sd-lime-btn" onClick={onOpenExportModal}>
            <Download size={13} /> Export
          </button>
        </div>
      </header>

      {/* 2. MAIN TWO-COLUMN WORKSPACE */}
      <div className="sd-main-grid">
        {/* LEFT COLUMN: Preview Monitor + Dub Mix */}
        <div className="sd-left-col">
          {/* Preview Card */}
          <div className="sd-card" style={{ flex: 1, minHeight: 0 }}>
            <div className="sd-card-header">
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#E5E7EB' }}>Preview</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className={`sd-pill-toggle${showKhmerSubs ? ' active' : ''}`}
                  onClick={() => setShowKhmerSubs((v) => !v)}
                  title="Toggle Khmer subtitle overlay"
                >
                  Khmer
                </button>
                <button
                  type="button"
                  className={`sd-pill-toggle${previewDubMode ? ' active' : ''}`}
                  onClick={() => setPreviewDubMode((v) => !v)}
                  title="Preview with Khmer character voices + Vocal-Cut Backing Track"
                >
                  <Headphones size={12} /> Preview dub
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => setShowKhmerSubs((v) => !v)}
                  title="Toggle captions"
                >
                  <Captions size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => {
                    if (videoRef.current?.requestFullscreen) {
                      void videoRef.current.requestFullscreen().catch(() => {});
                    }
                  }}
                  title="Fullscreen preview"
                >
                  <Maximize2 size={13} />
                </button>
              </div>
            </div>

            {/* Video Stage */}
            <div
              style={{
                flex: 1,
                minHeight: 180,
                background: '#080A0E',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              {videoFileUrl ? (
                <>
                  <video
                    ref={videoRef}
                    src={videoFileUrl}
                    playsInline
                    onEnded={() => setIsPlaying(false)}
                    onClick={togglePlay}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      cursor: 'pointer',
                    }}
                  />
                  {/* Live Chinese Text Removal Preview Mask */}
                  {chineseRemoveMode !== 'off' && (
                    <>
                      {chineseRemoveBottomPct > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            bottom: 0,
                            height: `${chineseRemoveBottomPct}%`,
                            background:
                              chineseRemoveMode === 'bar'
                                ? 'rgba(6,8,12,0.94)'
                                : 'rgba(10,14,22,0.45)',
                            backdropFilter:
                              chineseRemoveMode === 'blur' || chineseRemoveMode === 'delogo'
                                ? 'blur(12px)'
                                : undefined,
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {chineseRemoveTopPct > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: 0,
                            height: `${chineseRemoveTopPct}%`,
                            background:
                              chineseRemoveMode === 'bar'
                                ? 'rgba(6,8,12,0.94)'
                                : 'rgba(10,14,22,0.45)',
                            backdropFilter:
                              chineseRemoveMode === 'blur' || chineseRemoveMode === 'delogo'
                                ? 'blur(12px)'
                                : undefined,
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                    </>
                  )}
                  {/* Crisp Centered Khmer Subtitle Overlay */}
                  {showKhmerSubs && activeSegment && (activeSegment.translated_text || activeSegment.source_text) && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 16,
                        right: 16,
                        bottom: 14,
                        display: 'flex',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                      }}
                    >
                      <div
                        style={{
                          padding: '5px 12px',
                          borderRadius: 7,
                          background: 'rgba(8, 10, 14, 0.78)',
                          color: '#FFFFFF',
                          fontSize: 15,
                          fontWeight: 700,
                          fontFamily: '"Noto Sans Khmer", var(--sans)',
                          textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                          textAlign: 'center',
                          maxWidth: '92%',
                        }}
                      >
                        {activeSegment.translated_text || activeSegment.source_text}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onImportVideoClick}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                    padding: '28px 34px',
                    borderRadius: 12,
                    border: '1px dashed rgba(154, 242, 193, 0.35)',
                    background: 'rgba(154, 242, 193, 0.05)',
                    color: '#D1D5DB',
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={26} color="#9AF2C1" />
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: '#F3F4F6' }}>
                    Open Chinese Drama / Video
                  </div>
                  <div style={{ fontSize: 11, color: '#9CA3AF' }}>
                    MP4 · MKV · MOV · WebM — then click Auto Dub
                  </div>
                </button>
              )}
            </div>

            {/* Scrubber Bar + Transport Controls */}
            <div style={{ padding: '8px 12px 10px', background: '#13161C', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <input
                type="range"
                className="sd-range"
                min={0}
                max={effectiveDurationMs}
                value={Math.min(effectiveDurationMs, playheadMs)}
                onChange={(e) => seekToMs(Number(e.target.value))}
                style={{
                  background: `linear-gradient(90deg, #9AF2C1 ${(playheadMs / Math.max(1, effectiveDurationMs)) * 100}%, rgba(255,255,255,0.14) ${(playheadMs / Math.max(1, effectiveDurationMs)) * 100}%)`,
                }}
                aria-label="Video playback scrubber"
              />
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto 1fr',
                  alignItems: 'center',
                  marginTop: 8,
                }}
              >
                <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: '#9CA3AF' }}>
                  {formatMinSec(playheadMs)} / {formatMinSec(effectiveDurationMs)}
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => jumpToNeighborSegment(-1)}
                    title="Previous dialogue line"
                  >
                    <SkipBack size={15} />
                  </button>
                  <button
                    type="button"
                    className="sd-play-circle"
                    onClick={togglePlay}
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 1 }} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => jumpToNeighborSegment(1)}
                    title="Next dialogue line"
                  >
                    <SkipForward size={15} />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setIsMuted((m) => !m)}
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX size={14} color="#F87171" /> : <Volume2 size={14} />}
                  </button>
                  <input
                    type="range"
                    className="sd-range"
                    min={0}
                    max={100}
                    value={isMuted ? 0 : masterVolume}
                    onChange={(e) => {
                      setIsMuted(false);
                      setMasterVolume(Number(e.target.value));
                    }}
                    style={{ width: 68 }}
                    aria-label="Preview volume"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dub Mix Card (Backing Track Vocal Cut + Slider) */}
          <div className="sd-card" style={{ flexShrink: 0 }}>
            <div className="sd-card-header" style={{ height: 36 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: '#E5E7EB' }}>
                <SlidersHorizontal size={13} color="#9CA3AF" />
                <span>Dub mix</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {backingAudioUrl ? (
                  <button
                    type="button"
                    className="sd-action-btn"
                    style={{ height: 24, fontSize: 10.5 }}
                    onClick={onRemoveBacking}
                  >
                    <Music2 size={11} color="#9AF2C1" /> Remove Backing
                  </button>
                ) : (
                  <button
                    type="button"
                    className="sd-action-btn"
                    style={{ height: 24, fontSize: 10.5 }}
                    disabled={!videoFileUrl || isExtractingBacking}
                    onClick={onExtractBacking}
                  >
                    {isExtractingBacking ? (
                      <Loader2 size={11} className="spin" />
                    ) : (
                      <Music2 size={11} color="#9AF2C1" />
                    )}
                    Extract Backing (SFX)
                  </button>
                )}
              </div>
            </div>
            <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 11.5, color: '#9CA3AF', whiteSpace: 'nowrap' }}>Backing track</span>
              <input
                type="range"
                className="sd-range"
                min={0}
                max={100}
                value={backingTrackPct}
                onChange={(e) => onChangeBackingTrackPct(Number(e.target.value))}
                style={{
                  flex: 1,
                  background: `linear-gradient(90deg, #9AF2C1 ${backingTrackPct}%, rgba(255,255,255,0.14) ${backingTrackPct}%)`,
                }}
                aria-label="Backing track SFX and BGM volume"
              />
              <span
                style={{
                  fontFamily: 'var(--mono)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#9AF2C1',
                  width: 34,
                  textAlign: 'right',
                }}
              >
                {backingTrackPct}%
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Dialogue Table & Auto Dub Controls */}
        <div className="sd-card" style={{ minHeight: 0 }}>
          {/* Tab Header: Dialogue [N] | Recap + Right Tools */}
          <div className="sd-card-header" style={{ paddingRight: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="sd-tab-btn active">
                <Captions size={13} color="#9AF2C1" />
                Dialogue
                <span className="sd-count-pill">{segments.length}</span>
              </button>
              <button type="button" className="sd-tab-btn" onClick={onSwitchToRecap}>
                <BookOpen size={13} />
                Recap
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                disabled={!canUndo}
                onClick={onUndo}
                title="Undo (Ctrl+Z)"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                disabled={!canRedo}
                onClick={onRedo}
                title="Redo (Ctrl+Y)"
              >
                <Redo2 size={13} />
              </button>
              <button
                type="button"
                className="sd-action-btn"
                style={{ height: 26, fontSize: 11 }}
                onClick={() => setShowToolsBar((v) => !v)}
              >
                <Wrench size={12} /> Tools
              </button>
              <button
                type="button"
                className="sd-action-btn"
                style={{ height: 26, fontSize: 11 }}
                onClick={onOpenSpeakersModal}
              >
                <Users size={12} /> Speakers
              </button>
              <button
                type="button"
                className="sd-action-btn"
                style={{ height: 26, fontSize: 11 }}
                onClick={onImportSrtClick}
              >
                <FileUp size={12} /> Import SRT
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{
                  width: 26,
                  height: 26,
                  background: '#1B1F27',
                  border: '1px solid rgba(255,255,255,0.09)',
                }}
                onClick={() => onAddSegment(playheadMs)}
                title="Add new dialogue line at playhead"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          {/* Optional Quick Tools Strip (Chinese Subtitle Removal + Render Style) */}
          {showToolsBar && (
            <div
              style={{
                padding: '8px 12px',
                background: '#11141A',
                borderBottom: '1px solid rgba(255,255,255,0.07)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 12,
                fontSize: 11,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: '#9CA3AF', fontWeight: 600 }}>Remove ZH Text:</span>
                {(['off', 'blur', 'delogo', 'crop', 'bar'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`sd-pill-toggle${chineseRemoveMode === m ? ' active' : ''}`}
                    style={{ height: 22, textTransform: 'capitalize' }}
                    onClick={() => onChangeChineseRemoveMode(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: '#9CA3AF', fontWeight: 600 }}>Render Style:</span>
                {([
                  { id: 'clean', label: 'Clean' },
                  { id: 'cinematic', label: 'Cinematic' },
                  { id: 'vivid', label: 'Vivid' },
                  { id: 'warm_drama', label: 'Warm' },
                  { id: 'cool_noir', label: 'Noir' },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`sd-pill-toggle${renderStyle === st.id ? ' active' : ''}`}
                    style={{ height: 22 }}
                    onClick={() => onChangeRenderStyle(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Summary Meta Bar */}
          <div
            style={{
              padding: '8px 12px 6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: 11,
              color: '#9CA3AF',
            }}
          >
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {segments.length} lines · Translated {translatedCount}/{segments.length} · Voices{' '}
              {voicedCount}/{segments.length}
              {suggestedCount > 0 && (
                <span style={{ color: '#FCD34D', fontWeight: 600 }}> · {suggestedCount} suggested</span>
              )}
              {' '}· Backing:{' '}
              <span style={{ color: backingAudioUrl ? '#8DE9B8' : '#9CA3AF' }}>
                {backingAudioUrl ? 'Vocal Cut SFX' : 'Source Audio'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span
                style={{
                  padding: '2px 7px',
                  borderRadius: 5,
                  background: 'rgba(154, 242, 193, 0.14)',
                  border: '1px solid rgba(154, 242, 193, 0.3)',
                  color: '#8DE9B8',
                  fontSize: 10.5,
                  fontWeight: 700,
                }}
              >
                Edge TTS · Ready
              </span>
              <select
                value={lineFilter}
                onChange={(e) => setLineFilter(e.target.value as typeof lineFilter)}
                style={{
                  height: 22,
                  borderRadius: 5,
                  background: '#1A1E26',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#D1D5DB',
                  fontSize: 10.5,
                  padding: '0 6px',
                  outline: 'none',
                }}
                aria-label="Filter dialogue lines"
              >
                <option value="all">All lines</option>
                {suggestedCount > 0 && <option value="suggested">Suggested ({suggestedCount})</option>}
                <option value="untranslated">Untranslated</option>
                <option value="piseth">Piseth (Male)</option>
                <option value="sreymom">Sreymom (Female)</option>
              </select>
            </div>
          </div>

          {/* Live Status / Ready Banner */}
          {anyBusy ? (
            <div className="sd-status-banner" style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={13} className="spin" color="#9AF2C1" />
                <span>{autoDubStatusText || 'Running real AI Dubbing pipeline…'}</span>
              </div>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: '#8DE9B8' }}>LIVE</span>
            </div>
          ) : readyForPreview && !bannerDismissed ? (
            <div className="sd-status-banner" style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <CheckCircle2 size={13} color="#9AF2C1" />
                <span>Khmer preview ready</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="sd-pill-toggle active"
                  style={{ height: 22, fontSize: 10.5 }}
                  onClick={() => {
                    setPreviewDubMode(true);
                    if (!isPlaying) togglePlay();
                  }}
                >
                  Review
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#9CA3AF',
                    cursor: 'pointer',
                    fontSize: 13,
                    lineHeight: 1,
                  }}
                  title="Dismiss"
                >
                  ×
                </button>
              </div>
            </div>
          ) : null}

          {/* Primary Action Toolbar: Mandarin -> Khmer | ✨ Auto Dub | Batch | Transcribe | Translate | Auto voice | Voices */}
          <div
            style={{
              padding: '2px 12px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
              <span
                style={{
                  padding: '4px 9px',
                  borderRadius: 6,
                  background: '#1A1E26',
                  border: '1px solid rgba(255,255,255,0.09)',
                  color: '#E5E7EB',
                  fontWeight: 600,
                }}
              >
                Mandarin
              </span>
              <span style={{ color: '#6B7280' }}>→</span>
              <span style={{ fontWeight: 700, color: '#F3F4F6' }}>Khmer</span>
              <span
                style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#171A21',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: '#9CA3AF',
                  fontSize: 10.5,
                }}
              >
                Detected Chinese → km
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="sd-lime-btn"
                disabled={!videoFileUrl || anyBusy}
                onClick={onRunAutoDub}
                title="1-Click Auto Dub: Extract Vocal-Cut Backing + Chinese ASR + Khmer Translate + Auto Voices"
              >
                {isAutoDubRunning ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                Auto Dub
              </button>
              <button type="button" className="sd-action-btn" onClick={onOpenBatchModal}>
                <Layers size={12} /> Batch
              </button>
              <button
                type="button"
                className="sd-action-btn"
                disabled={!videoFileUrl || anyBusy}
                onClick={onRunTranscribe}
              >
                {isTranscribing ? <Loader2 size={12} className="spin" /> : <AudioWaveform size={12} />}
                Transcribe
              </button>
              <button
                type="button"
                className="sd-action-btn"
                disabled={segments.length === 0 || anyBusy}
                onClick={onRunTranslate}
              >
                {isTranslating ? <Loader2 size={12} className="spin" /> : <Languages size={12} />}
                Translate
              </button>
              <button
                type="button"
                className="sd-action-btn"
                disabled={segments.length === 0 || anyBusy}
                onClick={onRunAutoVoice}
              >
                {isSynthesizingVoices ? <Loader2 size={12} className="spin" /> : <Mic size={12} />}
                Auto voice
              </button>
              <button type="button" className="sd-action-btn" onClick={onOpenSpeakersModal}>
                <Users size={12} /> Voices
              </button>
            </div>
          </div>

          {/* 4-Column Synchronized Dialogue Table Header */}
          <div className="sd-table-head">
            <span>TIME</span>
            <span>MANDARIN</span>
            <span>KHMER</span>
            <span>VOICE</span>
          </div>

          {/* Scrollable Dialogue Rows */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {filteredSegments.length === 0 ? (
              <div
                style={{
                  padding: '38px 20px',
                  textAlign: 'center',
                  color: '#6B7280',
                  fontSize: 12.5,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  {videoFileUrl
                    ? 'No dialogue lines yet. Click Auto Dub or Transcribe to recognize Chinese speech.'
                    : 'Open a Chinese drama video, then click Auto Dub to transcribe, translate, and dub into Khmer.'}
                </div>
                {videoFileUrl && (
                  <button
                    type="button"
                    className="sd-lime-btn"
                    disabled={anyBusy}
                    onClick={onRunAutoDub}
                  >
                    <Sparkles size={13} /> Run Auto Dub Now
                  </button>
                )}
              </div>
            ) : (
              filteredSegments.map((seg) => {
                const isActive =
                  seg.id === activeSegment?.id || (selectedSegId === seg.id && !activeSegment);
                const isFemale = (seg.voice || '').toLowerCase().includes('sreymom');
                const isAuditioning = ttsLoadingId === `seg-${seg.id}`;
                return (
                  <div
                    key={seg.id}
                    className={`sd-dialogue-row${isActive ? ' active' : ''}`}
                    onClick={() => {
                      setSelectedSegId(seg.id);
                      seekToMs(seg.start_ms);
                    }}
                  >
                    {/* TIME */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span
                        style={{
                          fontFamily: 'var(--mono)',
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: isActive ? '#8DE9B8' : '#9CA3AF',
                        }}
                      >
                        {formatMsPrecise(seg.start_ms)}
                      </span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: '#6B7280' }}>
                        {formatMsPrecise(seg.end_ms)}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 9,
                            fontWeight: 700,
                            color: '#6B7280',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {segmentAudioMap[seg.id] ? 'TTS ✓' : 'ASR'}
                        </span>
                        {seg.voiceSuggested && (
                          <span
                            title={seg.speakerEvidence || 'AI detected voice gender with medium confidence — click voice to confirm'}
                            style={{
                              fontSize: 9,
                              fontWeight: 700,
                              padding: '1px 5px',
                              borderRadius: 4,
                              background: 'rgba(245, 158, 11, 0.16)',
                              border: '1px solid rgba(245, 158, 11, 0.4)',
                              color: '#FCD34D',
                            }}
                          >
                            Suggested
                          </span>
                        )}
                      </div>
                    </div>

                    {/* MANDARIN */}
                    <input
                      type="text"
                      className="sd-inline-input"
                      style={{ color: '#D1D5DB', fontSize: 12 }}
                      value={seg.source_text}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateSegment(seg.id, { source_text: e.target.value })}
                      placeholder="Chinese line…"
                    />

                    {/* KHMER */}
                    <input
                      type="text"
                      className="sd-inline-input"
                      value={seg.translated_text}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateSegment(seg.id, { translated_text: e.target.value })}
                      placeholder="Khmer translation…"
                    />

                    {/* VOICE + INLINE PLAY */}
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        className={`sd-voice-select ${isFemale ? 'female' : 'male'}`}
                        value={isFemale ? 'km-KH-SreymomNeural' : 'km-KH-PisethNeural'}
                        title={
                          seg.speakerEvidence
                            ? `${seg.speakerEvidence}${typeof seg.voiceConfidence === 'number' ? ` (${Math.round(seg.voiceConfidence * 100)}%)` : ''}`
                            : 'Select Male (Piseth) or Female (Sreymom) voice'
                        }
                        onChange={(e) => {
                          const nextVoice = e.target.value;
                          const nextFemale = nextVoice.includes('Sreymom');
                          onUpdateSegment(seg.id, {
                            voice: nextVoice,
                            gender: nextFemale ? 'female' : 'male',
                            speaker: nextFemale ? 'Sreymom' : 'Piseth',
                            voiceSuggested: false,
                            voiceConfidence: 1,
                            speakerEvidence: 'Confirmed by user',
                          });
                        }}
                        aria-label={`Voice for line ${seg.id}`}
                      >
                        <option value="km-KH-PisethNeural">
                          {seg.voiceSuggested && !isFemale ? 'Piseth?' : 'Piseth'}
                        </option>
                        <option value="km-KH-SreymomNeural">
                          {seg.voiceSuggested && isFemale ? 'Sreymom?' : 'Sreymom'}
                        </option>
                      </select>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 6,
                          background: '#1A1E26',
                          border: '1px solid rgba(255,255,255,0.09)',
                          flexShrink: 0,
                        }}
                        disabled={isAuditioning || !seg.translated_text.trim()}
                        onClick={() => onPlaySegmentVoice(seg)}
                        title="Preview Khmer voice"
                      >
                        {isAuditioning ? <Loader2 size={12} className="spin" /> : <Play size={11} />}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Table Footer */}
          <div
            style={{
              height: 34,
              padding: '0 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(255,255,255,0.06)',
              background: '#12151B',
              fontSize: 11,
              color: '#9CA3AF',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: translatedCount === segments.length && segments.length > 0 ? '#9AF2C1' : '#F59E0B',
                }}
              />
              <span>
                {translatedCount} of {segments.length} translated
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={onOpenExportModal}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#9CA3AF',
                  fontSize: 11,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                Dub check
                <span className="sd-count-pill">{Math.max(0, segments.length - translatedCount)}</span>
              </button>
              <button
                type="button"
                onClick={onOpenSpeakersModal}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#9CA3AF',
                  fontSize: 11,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <BookOpen size={11} /> Glossary
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                disabled={selectedSegId == null}
                onClick={() => {
                  if (selectedSegId != null) {
                    onDeleteSegment(selectedSegId);
                    setSelectedSegId(null);
                  }
                }}
                title="Delete selected dialogue line"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM FULL-WIDTH SYNCHRONIZED TIMELINE (Source Waveform | Khmer | Voices) */}
      <DubTimelineCanvas
        segments={segments}
        durationMs={effectiveDurationMs}
        playheadMs={playheadMs}
        zoomPct={timelineZoomPct}
        waveformPeaks={waveformPeaks}
        activeSegmentId={activeSegment?.id ?? selectedSegId}
        onSeekMs={seekToMs}
        onSelectSegment={(seg) => {
          setSelectedSegId(seg.id);
          seekToMs(seg.start_ms);
        }}
        onChangeZoom={setTimelineZoomPct}
      />
    </div>
  );
};
