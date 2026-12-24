import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Captions,
  Check,
  Clapperboard,
  Film,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  Redo2,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Square,
  Star,
  Sticker,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import type { ClipTransition, VideoClip } from '../../types/studio';
import {
  resolveSongAudioUrl,
  searchStudioAssets,
  searchStudioSongs,
  type StudioLibraryAsset,
  type StudioSongItem,
} from '../../services/apiClient';
import {
  FILTER_PREVIEW_SCENE_SVG,
  formatSongDuration,
  getCategoryCoverGradient,
  loadCreativeFavorites,
  SONG_CATEGORIES,
  toggleCreativeFavorite,
  VIDEO_EFFECT_PRESETS,
  VIDEO_FILTER_PRESETS,
  VIDEO_TEXT_TEMPLATES,
  type EffectCategory,
  type FilterCategory,
  type VideoTextTemplate,
} from '../../data/videoCreativeLibrary';

export type CapCutHubTab =
  | 'media'
  | 'audio'
  | 'text'
  | 'stickers'
  | 'effects'
  | 'transitions'
  | 'filters';

export type HoverPreviewPayload =
  | { kind: 'effect'; id: string; label: string }
  | { kind: 'filter'; id: string; label: string }
  | { kind: 'transition'; id: ClipTransition; label: string }
  | { kind: 'text'; tpl: VideoTextTemplate }
  | { kind: 'sticker'; name: string; dataUrl: string };

interface CapCutMediaHubProps {
  initialTab?: CapCutHubTab;
  previewThumbSrc?: string;
  stageFilterId: string;
  stageEffectId: string;
  activeTransitionId: ClipTransition;
  cutJunctionCount: number;
  isRecordingMic: boolean;
  micRecordSec: number;
  canUndoHistory: boolean;
  canRedoHistory: boolean;
  historyCount: number;
  isDraftModified: boolean;
  latestExportVersion?: number;
  hasInsertCanvasScene: boolean;
  onHoverPreview?: (preview: HoverPreviewPayload | null) => void;
  onSelectFilter: (filterId: string, label: string) => void;
  onSelectEffect: (effectId: string, label: string) => void;
  onApplyTransition: (transitionId: ClipTransition) => void;
  onApplyTransitionAllCuts: () => void;
  onUploadFiles: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleMicRecord: () => void;
  onInsertCanvasScene?: () => void;
  onQuickAddClip: (track: VideoClip['track'], label?: string, dur?: number, color?: string) => void;
  onAddCreditsRoll: () => void;
  onAddStyledText: (tpl: VideoTextTemplate) => void;
  onAddStickerOverlay: (name: string, dataUrl: string, placement?: 'top-right' | 'center') => void;
  onAddQrOverlay: (text: string) => Promise<void>;
  onAddSongToTimeline: (song: StudioSongItem) => void;
  onPlaySynthSfx: (name: string, dur: number, color: string) => void;
  onUndoHistory: () => void;
  onRedoHistory: () => void;
  onResetToLastExport: () => void;
  onNotice: (msg: string) => void;
}

const RIBBON_TABS: Array<{ id: CapCutHubTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Media', icon: <Film size={15} /> },
  { id: 'audio', label: 'Audio', icon: <Music size={15} /> },
  { id: 'text', label: 'Text', icon: <Type size={15} /> },
  { id: 'stickers', label: 'Stickers', icon: <Sticker size={15} /> },
  { id: 'effects', label: 'Effects', icon: <Sparkles size={15} /> },
  { id: 'transitions', label: 'Cuts', icon: <ArrowLeftRight size={15} /> },
  { id: 'filters', label: 'Filters', icon: <Sliders size={15} /> },
];

const TRANSITION_CARDS: Array<{
  id: ClipTransition;
  label: string;
  group: 'Fade & Glow' | 'Zoom' | 'Slide' | 'Creative';
  gradient: string;
  symbol: string;
}> = [
  { id: 'fade', label: 'Fade Black', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #0F172A, #475569)', symbol: '◐' },
  { id: 'dissolve', label: 'Cross Dissolve', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #312E81, #9AF2C1)', symbol: '◈' },
  { id: 'flash', label: 'White Flash', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #F8FAFC, #38BDF8)', symbol: '⚡' },
  { id: 'zoom', label: 'Zoom In Pop', group: 'Zoom', gradient: 'linear-gradient(135deg, #10B981, #065F46)', symbol: '⊕' },
  { id: 'zoom-out', label: 'Zoom Out Pull', group: 'Zoom', gradient: 'linear-gradient(135deg, #6366F1, #1E1B4B)', symbol: '⊖' },
  { id: 'slide', label: 'Slide Left', group: 'Slide', gradient: 'linear-gradient(135deg, #0EA5E9, #1D4ED8)', symbol: '←' },
  { id: 'slide-right', label: 'Slide Right', group: 'Slide', gradient: 'linear-gradient(135deg, #06B6D4, #0F766E)', symbol: '→' },
  { id: 'slide-up', label: 'Slide Up', group: 'Slide', gradient: 'linear-gradient(135deg, #8B5CF6, #4C1D95)', symbol: '↑' },
  { id: 'slide-down', label: 'Slide Down', group: 'Slide', gradient: 'linear-gradient(135deg, #EC4899, #831843)', symbol: '↓' },
  { id: 'wipe', label: 'Curtain Wipe', group: 'Creative', gradient: 'linear-gradient(135deg, #F59E0B, #92400E)', symbol: '◧' },
  { id: 'spin', label: 'Spin Twist', group: 'Creative', gradient: 'linear-gradient(135deg, #A855F7, #EC4899)', symbol: '↻' },
  { id: 'blur', label: 'Whip Blur', group: 'Creative', gradient: 'linear-gradient(135deg, #38BDF8, #6366F1)', symbol: '≋' },
  { id: 'glitch', label: 'RGB Glitch', group: 'Creative', gradient: 'linear-gradient(135deg, #22D3EE, #E11D48)', symbol: '⌘' },
];

const QUICK_SFX_LIST = [
  { name: 'Whoosh Transition', dur: 1.0, color: '#06b6d4' },
  { name: 'Pop Notification', dur: 0.7, color: '#14b8a6' },
  { name: 'Sparkle Chime', dur: 1.4, color: '#0ea5e9' },
  { name: 'Cinematic Riser', dur: 2.0, color: '#38bdf8' },
];

export const CapCutMediaHub: React.FC<CapCutMediaHubProps> = ({
  initialTab = 'media',
  previewThumbSrc,
  stageFilterId,
  stageEffectId,
  activeTransitionId,
  cutJunctionCount,
  isRecordingMic,
  micRecordSec,
  canUndoHistory,
  canRedoHistory,
  historyCount,
  isDraftModified,
  latestExportVersion,
  hasInsertCanvasScene,
  onHoverPreview,
  onSelectFilter,
  onSelectEffect,
  onApplyTransition,
  onApplyTransitionAllCuts,
  onUploadFiles,
  onToggleMicRecord,
  onInsertCanvasScene,
  onQuickAddClip,
  onAddCreditsRoll,
  onAddStyledText,
  onAddStickerOverlay,
  onAddQrOverlay,
  onAddSongToTimeline,
  onPlaySynthSfx,
  onUndoHistory,
  onRedoHistory,
  onResetToLastExport,
  onNotice,
}) => {
  const [tab, setTab] = useState<CapCutHubTab>(initialTab);
  const [favs, setFavs] = useState<string[]>(loadCreativeFavorites);

  // Audio state
  const [songs, setSongs] = useState<StudioSongItem[]>([]);
  const [songQuery, setSongQuery] = useState('');
  const [songCat, setSongCat] = useState<string>('all');
  const [previewingSongId, setPreviewingSongId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Stickers state
  const [stickers, setStickers] = useState<StudioLibraryAsset[]>([]);
  const [stickerQuery, setStickerQuery] = useState('');
  const [stickerCat, setStickerCat] = useState<string>('all');
  const [qrInput, setQrInput] = useState('https://cuttool.studio');

  // Text / Effects / Transitions / Filters category state
  const [textCat, setTextCat] = useState<'All' | 'Khmer' | 'Luxury' | 'Viral' | 'Trending'>('All');
  const [effectQuery, setEffectQuery] = useState('');
  const [effectCat, setEffectCat] = useState<EffectCategory>('All');
  const [transCat, setTransCat] = useState<'All' | 'Fade & Glow' | 'Zoom' | 'Slide' | 'Creative'>('All');
  const [filterQuery, setFilterQuery] = useState('');
  const [filterCat, setFilterCat] = useState<FilterCategory>('All');

  const previewImg = previewThumbSrc || FILTER_PREVIEW_SCENE_SVG;

  const handleToggleFav = (key: string) => {
    setFavs((prev) => toggleCreativeFavorite(prev, key));
  };

  useEffect(() => {
    if (tab !== 'audio') return;
    let active = true;
    const t = setTimeout(() => {
      void searchStudioSongs(songQuery, songCat === 'favorites' ? 'all' : songCat)
        .then((res) => {
          if (active) setSongs(res.songs || []);
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [tab, songQuery, songCat]);

  useEffect(() => {
    if (tab !== 'stickers') return;
    let active = true;
    const t = setTimeout(() => {
      void searchStudioAssets(stickerQuery, stickerCat === 'favorites' || stickerCat === 'tools' ? 'all' : stickerCat)
        .then((res) => {
          if (active) setStickers(res.assets || []);
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [tab, stickerQuery, stickerCat]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const togglePreviewSong = (song: StudioSongItem) => {
    if (previewingSongId === song.id && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewingSongId(null);
      return;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const audio = new Audio(resolveSongAudioUrl(song.audioUrl));
    audio.crossOrigin = 'anonymous';
    audio.onended = () => setPreviewingSongId(null);
    audio.onerror = () => {
      setPreviewingSongId(null);
      onNotice(`Unable to preview "${song.title}".`);
    };
    previewAudioRef.current = audio;
    setPreviewingSongId(song.id);
    void audio.play().catch(() => setPreviewingSongId(null));
  };

  const handlePickSong = (song: StudioSongItem) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewingSongId(null);
    }
    onAddSongToTimeline(song);
  };

  const visibleSongs = songs.filter((s) =>
    songCat === 'favorites' ? favs.includes(`song:${s.id}`) : true
  );

  const visibleStickers = stickers.filter((s) =>
    stickerCat === 'favorites' ? favs.includes(`sticker:${s.id}`) : true
  );

  const visibleEffects = VIDEO_EFFECT_PRESETS.filter((ef) => {
    if (effectCat === 'Favorites' && !favs.includes(`effect:${ef.id}`)) return false;
    if (effectCat !== 'All' && effectCat !== 'Favorites' && ef.category !== effectCat) return false;
    if (effectQuery.trim() && !ef.label.toLowerCase().includes(effectQuery.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const visibleFilters = VIDEO_FILTER_PRESETS.filter((f) => {
    if (filterCat === 'Favorites' && !favs.includes(`filter:${f.id}`)) return false;
    if (filterCat !== 'All' && filterCat !== 'Favorites' && f.category !== filterCat) return false;
    if (filterQuery.trim() && !f.label.toLowerCase().includes(filterQuery.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <aside
      className="capcut-browser"
      aria-label="Creative Media Hub"
      onMouseLeave={() => onHoverPreview?.(null)}
    >
      {/* CapCut-Style Top Horizontal Icon-over-Label Ribbon */}
      <div className="capcut-ribbon" role="tablist">
        {RIBBON_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`capcut-ribbon-btn${tab === item.id ? ' active' : ''}`}
            onClick={() => {
              onHoverPreview?.(null);
              setTab(item.id);
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* ========================= MEDIA TAB ========================= */}
      {tab === 'media' && (
        <div className="capcut-gallery" style={{ padding: 12, gap: 11 }}>
          <label
            className="btn btn-primary"
            style={{ width: '100%', cursor: 'pointer', padding: '10px 12px', fontSize: 12.5 }}
          >
            <Upload size={14} /> Import Videos / Audio / Photos
            <input
              type="file"
              multiple
              accept="video/*,audio/*,image/*"
              hidden
              onChange={onUploadFiles}
            />
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: hasInsertCanvasScene ? '1fr 1fr' : '1fr',
              gap: 7,
            }}
          >
            <button
              type="button"
              className={isRecordingMic ? 'btn btn-danger btn-sm' : 'btn btn-ai btn-sm'}
              style={{ fontSize: 11.5, padding: '8px 8px' }}
              onClick={onToggleMicRecord}
            >
              {isRecordingMic ? (
                <>
                  <Square size={11} fill="currentColor" /> Stop ({micRecordSec}s)
                </>
              ) : (
                <>
                  <Mic size={12} color="var(--accent)" /> Record Voice
                </>
              )}
            </button>
            {hasInsertCanvasScene && onInsertCanvasScene && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11.5, padding: '8px 8px' }}
                onClick={onInsertCanvasScene}
              >
                <Sparkles size={12} color="var(--accent-secondary)" /> + Design Page
              </button>
            )}
          </div>

          <div className="panel-section">
            <div className="panel-title">Quick Add to Tracks</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => onQuickAddClip('video')}>
                <Film size={12} color="#818cf8" /> Scene
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => onQuickAddClip('text')}>
                <Type size={12} color="#f472b6" /> Title
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => onQuickAddClip('caption')}>
                <Captions size={12} color="#fbbf24" /> Subtitle
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setTab('audio')}>
                <Music size={12} color="#34d399" /> Browse Songs
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ai btn-sm"
              style={{ width: '100%', fontSize: 11.5, marginTop: 4 }}
              onClick={onAddCreditsRoll}
            >
              <Clapperboard size={13} color="var(--accent)" /> + Add Credits Roll Animation
            </button>
          </div>

          <div className="panel-section">
            <div className="panel-title">
              <span>CapCut Pro Shortcuts</span>
              <span className="badge" style={{ fontSize: 9.5 }}>Fast Cut</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="shortcut-row">
                <span>Blade / Razor Cut</span>
                <kbd className="studio-kbd-pill">B</kbd>
              </div>
              <div className="shortcut-row">
                <span>Split at Playhead</span>
                <kbd className="studio-kbd-pill">S</kbd>
              </div>
              <div className="shortcut-row">
                <span>Trim Left / Right</span>
                <kbd className="studio-kbd-pill">Q / W</kbd>
              </div>
              <div className="shortcut-row">
                <span>Timeline Zoom</span>
                <kbd className="studio-kbd-pill">Ctrl+Scroll</kbd>
              </div>
              <div className="shortcut-row">
                <span>Ripple Delete</span>
                <kbd className="studio-kbd-pill">⇧Del</kbd>
              </div>
            </div>
          </div>

          <div className="panel-section">
            <div className="panel-title">
              <span>Audio/Sub History</span>
              <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>
                {historyCount}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" disabled={!canUndoHistory} onClick={onUndoHistory}>
                <Undo2 size={12} /> Undo
              </button>
              <button className="btn btn-secondary btn-sm" disabled={!canRedoHistory} onClick={onRedoHistory}>
                <Redo2 size={12} /> Redo
              </button>
            </div>
            {latestExportVersion !== undefined && (
              <button
                className="btn btn-ghost btn-sm"
                disabled={!isDraftModified}
                onClick={onResetToLastExport}
                style={{ width: '100%', fontSize: 11 }}
              >
                <RotateCcw size={12} /> Reset to Export v{latestExportVersion}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================= AUDIO / SONGS TAB (CapCut Style!) ========================= */}
      {tab === 'audio' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Music categories">
            <label
              className="btn btn-primary btn-sm"
              style={{
                width: '100%',
                cursor: 'pointer',
                fontSize: 10.5,
                padding: '6px 4px',
                marginBottom: 6,
                justifyContent: 'center',
              }}
              title="Import MP3 or WAV from your computer"
            >
              <Upload size={11} /> Import
              <input
                type="file"
                multiple
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                hidden
                onChange={onUploadFiles}
              />
            </label>
            {SONG_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`capcut-cat-btn${songCat === c.id ? ' active' : ''}`}
                onClick={() => setSongCat(c.id)}
              >
                {c.label}
              </button>
            ))}
          </nav>

          <div className="capcut-gallery">
            <div className="capcut-search-wrap">
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                className="capcut-search-input"
                value={songQuery}
                onChange={(e) => setSongQuery(e.target.value)}
                placeholder="Search songs, artists, vlog, phonk…"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#F1F5F9' }}>
                {SONG_CATEGORIES.find((c) => c.id === songCat)?.label || 'Music'}
              </span>
              <span className="subtext-meta" style={{ fontSize: 10 }}>
                {visibleSongs.length} tracks · PostgreSQL
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {visibleSongs.map((song) => {
                const isPrev = previewingSongId === song.id;
                const isFav = favs.includes(`song:${song.id}`);
                return (
                  <div
                    key={song.id}
                    className={`capcut-song-row${isPrev ? ' is-playing' : ''}`}
                  >
                    <button
                      type="button"
                      className="capcut-song-cover"
                      onClick={() => togglePreviewSong(song)}
                      title={isPrev ? 'Pause song preview' : 'Play song preview'}
                      style={{
                        background: song.coverUrl
                          ? `url(${song.coverUrl}) center/cover`
                          : getCategoryCoverGradient(song.category),
                      }}
                    >
                      <span className="capcut-song-play">
                        {isPrev ? <Pause size={12} /> : <Play size={12} />}
                      </span>
                    </button>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: isPrev ? '#9AF2C1' : '#F8FAFC',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {song.title}
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          marginTop: 2,
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {song.artist}
                        </span>
                        <span>·</span>
                        <span style={{ fontFamily: 'var(--mono)' }}>
                          {formatSongDuration(song.durationSec)}
                        </span>
                        {isPrev && (
                          <span className="studio-loader-eq" style={{ height: 10, gap: 2 }}>
                            <span style={{ width: 2, animationDelay: '0s' }} />
                            <span style={{ width: 2, animationDelay: '0.15s' }} />
                            <span style={{ width: 2, animationDelay: '0.3s' }} />
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="icon-btn"
                      style={{
                        width: 26,
                        height: 26,
                        color: isFav ? '#FACC15' : 'var(--text-muted)',
                      }}
                      onClick={() => handleToggleFav(`song:${song.id}`)}
                      title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                    >
                      <Star size={13} fill={isFav ? '#FACC15' : 'none'} />
                    </button>

                    <button
                      type="button"
                      className="capcut-add-circle"
                      onClick={() => handlePickSong(song)}
                      title={`Add "${song.title}" to timeline`}
                    >
                      <Plus size={14} strokeWidth={2.6} />
                    </button>
                  </div>
                );
              })}

              {visibleSongs.length === 0 && (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  No songs in this category yet. Upload MP3/WAV tracks from Admin → Songs &amp; Audio or click Import.
                </div>
              )}
            </div>

            {songCat === 'sfx' && (
              <div className="panel-section" style={{ marginTop: 4 }}>
                <div className="panel-title">Instant Synth SFX</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {QUICK_SFX_LIST.map((sfx) => (
                    <button
                      key={sfx.name}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ justifyContent: 'space-between', fontSize: 11 }}
                      onClick={() => onPlaySynthSfx(sfx.name, sfx.dur, sfx.color)}
                    >
                      <span>+ {sfx.name}</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text-muted)' }}>
                        {sfx.dur}s
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================= TEXT & VIRAL TITLES TAB ========================= */}
      {tab === 'text' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Text categories">
            {(['All', 'Khmer', 'Luxury', 'Viral', 'Trending'] as const).map((c) => (
              <button
                key={c}
                type="button"
                className={`capcut-cat-btn${textCat === c ? ' active' : ''}`}
                onClick={() => setTextCat(c)}
              >
                {c === 'Khmer' ? 'ខ្មែរ OS' : c}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-ai btn-sm"
              style={{ marginTop: 8, fontSize: 10, padding: '6px 4px', justifyContent: 'center' }}
              onClick={onAddCreditsRoll}
            >
              <Clapperboard size={11} /> Credits
            </button>
          </nav>

          <div className="capcut-gallery">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Styled Video Titles</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 10.5, padding: '3px 8px' }}
                onClick={() => onQuickAddClip('text')}
              >
                <Plus size={11} /> Plain Title
              </button>
            </div>

            <div className="capcut-grid-2">
              {VIDEO_TEXT_TEMPLATES.filter((t) => textCat === 'All' || t.category === textCat).map((tpl) => (
                <div
                  key={tpl.id}
                  className="capcut-tile"
                  onMouseEnter={() => onHoverPreview?.({ kind: 'text', tpl })}
                  onMouseLeave={() => onHoverPreview?.(null)}
                  onClick={() => {
                    onHoverPreview?.(null);
                    if (tpl.overlayAnimation === 'credits-roll') onAddCreditsRoll();
                    else onAddStyledText(tpl);
                  }}
                >
                  <div
                    className="capcut-tile-thumb"
                    style={{
                      aspectRatio: '16 / 10',
                      background: tpl.previewBg,
                      padding: 10,
                      textAlign: 'center',
                    }}
                  >
                    <span
                      className={`cc-txt-${tpl.overlayAnimation}`}
                      style={{
                        fontFamily: tpl.fontFamily,
                        color: tpl.color,
                        fontSize: tpl.category === 'Khmer' ? 12.5 : 13.5,
                        fontWeight: 800,
                        lineHeight: 1.25,
                        textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                        display: 'inline-block',
                      }}
                    >
                      {tpl.sampleText}
                    </span>
                    <span className="capcut-hover-tag">LIVE</span>
                    <span className="capcut-tile-plus">
                      <Plus size={13} strokeWidth={2.5} />
                    </span>
                  </div>
                  <div className="capcut-tile-label">{tpl.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================= STICKERS TAB (CapCut Style!) ========================= */}
      {tab === 'stickers' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Sticker categories">
            {[
              ['all', 'Trending'],
              ['favorites', '★ Favs'],
              ['icon', 'Icons'],
              ['badge', 'Badges'],
              ['logo', 'Logos'],
              ['image', 'Images'],
              ['tools', 'PIP / QR'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={`capcut-cat-btn${stickerCat === id ? ' active' : ''}`}
                onClick={() => setStickerCat(id)}
              >
                {lbl}
              </button>
            ))}
          </nav>

          <div className="capcut-gallery">
            {stickerCat === 'tools' ? (
              <>
                <div className="panel-section">
                  <div className="panel-title">Photo / Logo PIP Overlay</div>
                  <label className="btn btn-primary btn-sm" style={{ width: '100%', cursor: 'pointer' }}>
                    <Upload size={12} /> Upload Logo / PNG Sticker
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
                          onAddStickerOverlay(
                            f.name.replace(/\.[^.]+$/, ''),
                            String(reader.result || ''),
                            'center'
                          );
                        };
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                </div>

                <div className="panel-section">
                  <div className="panel-title">
                    <span>Scannable Video QR</span>
                    <QrCode size={12} color="var(--accent)" />
                  </div>
                  <input
                    className="input"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="https://t.me/yourshop"
                    style={{ fontSize: 11.5 }}
                  />
                  <button
                    type="button"
                    className="btn btn-ai btn-sm"
                    style={{ width: '100%' }}
                    onClick={() => void onAddQrOverlay(qrInput)}
                  >
                    <QrCode size={12} color="var(--accent)" /> Add QR onto Video
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="capcut-search-wrap">
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="capcut-search-input"
                    value={stickerQuery}
                    onChange={(e) => setStickerQuery(e.target.value)}
                    placeholder="People are searching stickers, badges…"
                  />
                </div>

                <div className="capcut-grid-3">
                  {visibleStickers.slice(0, 27).map((item) => {
                    const isFav = favs.includes(`sticker:${item.id}`);
                    return (
                      <div
                        key={item.id}
                        className="capcut-tile"
                        onMouseEnter={() =>
                          onHoverPreview?.({ kind: 'sticker', name: item.name, dataUrl: item.dataUrl })
                        }
                        onMouseLeave={() => onHoverPreview?.(null)}
                      >
                        <div
                          className="capcut-tile-thumb"
                          style={{ padding: 10, background: '#1D2434' }}
                          onClick={() => {
                            onHoverPreview?.(null);
                            onAddStickerOverlay(item.name, item.dataUrl, 'top-right');
                          }}
                        >
                          <span className="capcut-tile-pro" aria-hidden="true">◆</span>
                          <button
                            type="button"
                            className={`capcut-tile-fav${isFav ? ' is-fav' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFav(`sticker:${item.id}`);
                            }}
                            title={isFav ? 'Remove favorite' : 'Favorite sticker'}
                          >
                            <Star size={11} fill={isFav ? '#FACC15' : 'none'} color={isFav ? '#FACC15' : undefined} />
                          </button>
                          <img
                            className="cc-sticker-img"
                            src={item.dataUrl}
                            alt={item.name}
                            style={{ maxWidth: '82%', maxHeight: '82%', objectFit: 'contain' }}
                          />
                          <span className="capcut-hover-tag">LIVE</span>
                          <button
                            type="button"
                            className="capcut-tile-plus"
                            onClick={(e) => {
                              e.stopPropagation();
                              onHoverPreview?.(null);
                              onAddStickerOverlay(item.name, item.dataUrl, 'top-right');
                            }}
                            title={`Add "${item.name}" to video`}
                          >
                            <Plus size={12} strokeWidth={2.6} />
                          </button>
                        </div>
                        <div className="capcut-tile-label">{item.name}</div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================= VIDEO EFFECTS TAB (CapCut Style!) ========================= */}
      {tab === 'effects' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Video effect categories">
            {(['All', 'Favorites', 'Trending', 'Light', 'Retro', 'Glitch', 'Frame'] as EffectCategory[]).map((c) => (
              <button
                key={c}
                type="button"
                className={`capcut-cat-btn${effectCat === c ? ' active' : ''}`}
                onClick={() => setEffectCat(c)}
              >
                {c === 'Favorites' ? '★ Favs' : c}
              </button>
            ))}
          </nav>

          <div className="capcut-gallery">
            <div className="capcut-search-wrap">
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                className="capcut-search-input"
                value={effectQuery}
                onChange={(e) => setEffectQuery(e.target.value)}
                placeholder="People are searching Retro, Glitch…"
              />
            </div>

            <div className="capcut-grid-3">
              {visibleEffects.map((ef) => {
                const active = stageEffectId === ef.id;
                const isFav = favs.includes(`effect:${ef.id}`);
                const imgAnimClass =
                  ef.id === 'rgb-glitch' || ef.id === 'cyber-pulse'
                    ? 'cc-fx-img-glitch'
                    : ef.id === 'color-invert'
                      ? 'cc-fx-img-invert'
                      : ef.id !== 'none'
                        ? 'cc-fx-img-zoom'
                        : '';
                return (
                  <div
                    key={ef.id}
                    className={`capcut-tile${active ? ' active' : ''}`}
                    onMouseEnter={() => onHoverPreview?.({ kind: 'effect', id: ef.id, label: ef.label })}
                    onMouseLeave={() => onHoverPreview?.(null)}
                    onClick={() => onSelectEffect(ef.id, ef.label)}
                  >
                    <div className="capcut-tile-thumb">
                      <img
                        className={imgAnimClass}
                        src={previewImg}
                        alt={ef.label}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          filter: ef.cssFilter || undefined,
                        }}
                      />
                      {/* Live animated miniature effect preview overlay on hover! */}
                      {ef.overlayStyle === 'star-frame' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-starframe"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            border: '4px solid rgba(239, 68, 68, 0.92)',
                            boxShadow: 'inset 0 0 0 2px #FDE68A',
                            borderRadius: 9,
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'neon-border' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-neon"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            boxShadow: 'inset 0 0 0 2.5px #9AF2C1, inset 0 0 18px rgba(188,166,255,0.6)',
                            borderRadius: 9,
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'vignette' && (
                        <div
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background: 'radial-gradient(circle, transparent 35%, rgba(0,0,0,0.78) 100%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'scanlines' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-scanlines"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background:
                              'repeating-linear-gradient(0deg, rgba(0,0,0,0.34) 0px, rgba(0,0,0,0.34) 2px, transparent 2px, transparent 4px)',
                            backgroundSize: '100% 8px',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'prism' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-prism"
                          style={{
                            position: 'absolute',
                            inset: '-20%',
                            background:
                              'linear-gradient(125deg, rgba(236,72,153,0.45) 0%, transparent 45%, rgba(56,189,248,0.45) 100%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'warm-flare' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-flare"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background:
                              'radial-gradient(circle at 20% 20%, rgba(253,224,71,0.65) 0%, rgba(249,115,22,0.25) 45%, transparent 75%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'mist' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-mist"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background:
                              'radial-gradient(circle at 50% 45%, rgba(233, 213, 255, 0.35) 0%, rgba(147, 197, 253, 0.25) 70%, transparent 100%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {ef.overlayStyle === 'grain' && (
                        <div
                          aria-hidden="true"
                          className="cc-fx-ov-grain"
                          style={{
                            position: 'absolute',
                            inset: -6,
                            backgroundImage: 'radial-gradient(rgba(255,255,255,0.28) 1px, transparent 0)',
                            backgroundSize: '5px 5px',
                            opacity: 0.45,
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      <span className="capcut-tile-pro" aria-hidden="true">◆</span>
                      <span className="capcut-hover-tag">LIVE</span>
                      <button
                        type="button"
                        className={`capcut-tile-fav${isFav ? ' is-fav' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFav(`effect:${ef.id}`);
                        }}
                        title={isFav ? 'Remove favorite' : 'Favorite effect'}
                      >
                        <Star size={11} fill={isFav ? '#FACC15' : 'none'} color={isFav ? '#FACC15' : undefined} />
                      </button>
                      <span className="capcut-tile-plus">
                        {active ? <Check size={12} strokeWidth={3} /> : <Plus size={12} strokeWidth={2.6} />}
                      </span>
                    </div>
                    <div className="capcut-tile-label">{ef.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================= TRANSITIONS / CUTS TAB ========================= */}
      {tab === 'transitions' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Transition categories">
            {(['All', 'Fade & Glow', 'Zoom', 'Slide', 'Creative'] as const).map((c) => (
              <button
                key={c}
                type="button"
                className={`capcut-cat-btn${transCat === c ? ' active' : ''}`}
                onClick={() => setTransCat(c)}
              >
                {c}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 8, fontSize: 10, padding: '6px 4px', justifyContent: 'center' }}
              onClick={onApplyTransitionAllCuts}
              title="Apply current cut animation to all sequential cuts"
            >
              Apply All
            </button>
          </nav>

          <div className="capcut-gallery">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Cut Transitions</span>
              <span className="subtext-meta" style={{ fontSize: 10 }}>
                {cutJunctionCount} cut{cutJunctionCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="capcut-grid-3">
              {TRANSITION_CARDS.filter((t) => transCat === 'All' || t.group === transCat).map((tr) => {
                const active = activeTransitionId === tr.id;
                return (
                  <div
                    key={tr.id}
                    className={`capcut-tile${active ? ' active' : ''}`}
                    onMouseEnter={() => onHoverPreview?.({ kind: 'transition', id: tr.id, label: tr.label })}
                    onMouseLeave={() => onHoverPreview?.(null)}
                    onClick={() => {
                      onHoverPreview?.(null);
                      onApplyTransition(tr.id);
                    }}
                  >
                    <div className="capcut-tile-thumb" style={{ background: tr.gradient }}>
                      <img
                        className={`cc-tr-${tr.id}`}
                        src={previewImg}
                        alt={tr.label}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          top: 5,
                          left: 5,
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          background: 'rgba(8, 12, 20, 0.78)',
                          color: '#9AF2C1',
                          fontSize: 11,
                          fontWeight: 800,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {tr.symbol}
                      </span>
                      <span className="capcut-hover-tag">LIVE</span>
                      <span className="capcut-tile-plus">
                        {active ? <Check size={12} strokeWidth={3} /> : <Plus size={12} strokeWidth={2.6} />}
                      </span>
                    </div>
                    <div className="capcut-tile-label">{tr.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================= FILTERS TAB (CapCut Style!) ========================= */}
      {tab === 'filters' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Color filter categories">
            {(['All', 'Favorites', 'Featured', 'Cinema', 'Warm', 'Cool', 'Retro', 'Mono'] as FilterCategory[]).map((c) => (
              <button
                key={c}
                type="button"
                className={`capcut-cat-btn${filterCat === c ? ' active' : ''}`}
                onClick={() => setFilterCat(c)}
              >
                {c === 'Favorites' ? '★ Favs' : c}
              </button>
            ))}
          </nav>

          <div className="capcut-gallery">
            <div className="capcut-search-wrap">
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                className="capcut-search-input"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="People are searching Cinema, Glow…"
              />
            </div>

            <div className="capcut-grid-3">
              {visibleFilters.map((f) => {
                const active = stageFilterId === f.id;
                const isFav = favs.includes(`filter:${f.id}`);
                return (
                  <div
                    key={f.id}
                    className={`capcut-tile${active ? ' active' : ''}`}
                    onMouseEnter={() => onHoverPreview?.({ kind: 'filter', id: f.id, label: f.label })}
                    onMouseLeave={() => onHoverPreview?.(null)}
                    onClick={() => onSelectFilter(f.id, f.label)}
                  >
                    <div className="capcut-tile-thumb">
                      <img
                        className="cc-filter-img"
                        src={previewImg}
                        alt={f.label}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          filter: f.css !== 'none' ? f.css : undefined,
                        }}
                      />
                      <span className="cc-filter-sheen" aria-hidden="true" />
                      <span className="capcut-tile-pro" aria-hidden="true">◆</span>
                      <span className="capcut-hover-tag">LIVE</span>
                      <button
                        type="button"
                        className={`capcut-tile-fav${isFav ? ' is-fav' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFav(`filter:${f.id}`);
                        }}
                        title={isFav ? 'Remove favorite' : 'Favorite filter'}
                      >
                        <Star size={11} fill={isFav ? '#FACC15' : 'none'} color={isFav ? '#FACC15' : undefined} />
                      </button>
                      <span className="capcut-tile-plus">
                        {active ? <Check size={12} strokeWidth={3} /> : <Plus size={12} strokeWidth={2.6} />}
                      </span>
                    </div>
                    <div className="capcut-tile-label">{f.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
