import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Captions,
  Check,
  Clapperboard,
  Film,
  FolderPlus,
  Layers,
  Loader2,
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
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import type { ClipTransition, VideoClip } from '../../types/studio';
import {
  CAPCUT_STOCK_LIBRARY,
  formatResolutionBadge,
  type MediaBinItem,
  type MediaPlacementMode,
} from '../../utils/capcutMediaBin';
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
  getEffectOverlayVisual,
  loadCreativeFavorites,
  SONG_CATEGORIES,
  toggleCreativeFavorite,
  VIDEO_EFFECT_PRESETS,
  VIDEO_FILTER_PRESETS,
  VIDEO_TEXT_TEMPLATES,
  VIDEO_TRANSITION_CATALOG,
  type EffectCategory,
  type FilterCategory,
  type TransitionCategory,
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
  mediaBin: MediaBinItem[];
  isImportingMedia?: boolean;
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
  onImportToBin: (files: FileList | File[], alsoAddToTimeline?: boolean) => void;
  onAddBinItemToTimeline: (item: MediaBinItem, mode: MediaPlacementMode) => void;
  onBatchAddBinToTimeline: (items: MediaBinItem[]) => void;
  onRemoveBinItem: (itemId: string) => void;
  onStartDragMediaItem: (item: MediaBinItem) => void;
  onEndDragMediaItem: () => void;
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

const QUICK_SFX_LIST = [
  { name: 'Whoosh Transition', dur: 1.0, color: '#06b6d4' },
  { name: 'Pop Notification', dur: 0.7, color: '#14b8a6' },
  { name: 'Sparkle Chime', dur: 1.4, color: '#0ea5e9' },
  { name: 'Cinematic Riser', dur: 2.0, color: '#38bdf8' },
];

const CapCutMediaTile: React.FC<{
  item: MediaBinItem;
  onAdd: (item: MediaBinItem, mode: MediaPlacementMode) => void;
  onRemove?: (id: string) => void;
  onDragStartItem: (item: MediaBinItem) => void;
  onDragEndItem: () => void;
}> = ({ item, onAdd, onRemove, onDragStartItem, onDragEndItem }) => {
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const scrubVidRef = useRef<HTMLVideoElement | null>(null);
  const resBadge = formatResolutionBadge(item.width, item.height);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (item.kind !== 'video' || !item.mediaUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setScrubPct(pct);
    const v = scrubVidRef.current;
    if (v && Number.isFinite(v.duration) && v.duration > 0.1) {
      try {
        v.currentTime = pct * v.duration;
      } catch {
        // ignore seek before ready
      }
    }
  };

  return (
    <div
      className="capcut-tile"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/x-cuttool-bin-id', item.id);
        e.dataTransfer.setData('text/plain', item.name);
        onDragStartItem(item);
      }}
      onDragEnd={onDragEndItem}
      title={`${item.name} (${item.durationSec}s) — Drag onto Timeline or click + to add`}
      style={{ cursor: 'grab' }}
    >
      <div
        className="capcut-tile-thumb"
        style={{ aspectRatio: '16 / 10', background: '#0B0F19' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setScrubPct(null)}
        onClick={() => onAdd(item, 'append')}
      >
        {item.kind === 'video' && item.mediaUrl && scrubPct !== null ? (
          <video
            ref={scrubVidRef}
            src={item.mediaUrl}
            muted
            playsInline
            preload="metadata"
            style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
          />
        ) : item.thumbnailSrc ? (
          <img
            src={item.thumbnailSrc}
            alt={item.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
          />
        ) : item.kind === 'audio' ? (
          <div
            style={{
              width: '100%',
              height: '100%',
              background: 'linear-gradient(135deg, rgba(16,185,129,0.28), rgba(6,182,212,0.22))',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            <Music size={22} color="#9AF2C1" />
            <span style={{ fontSize: 9.5, fontFamily: 'var(--mono)', color: '#CBD5E1' }}>AUDIO</span>
          </div>
        ) : (
          <Film size={22} color="#64748B" />
        )}

        {/* Top-left Type / Resolution Badge */}
        <span
          style={{
            position: 'absolute',
            top: 4,
            left: 4,
            zIndex: 3,
            padding: '1.5px 5px',
            borderRadius: 5,
            fontSize: 8.5,
            fontWeight: 800,
            fontFamily: 'var(--mono)',
            background: 'rgba(6, 10, 18, 0.82)',
            color:
              item.kind === 'video' ? '#9AF2C1' : item.kind === 'audio' ? '#38BDF8' : '#BCA6FF',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          {item.kind === 'video' ? (resBadge || 'VID') : item.kind === 'audio' ? 'AUD' : 'IMG'}
        </span>

        {/* Hover Quick-Action Chips: PIP Overlay & Extract Audio / Delete */}
        <div
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            zIndex: 5,
            display: 'flex',
            gap: 3,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {item.kind !== 'audio' && (
            <button
              type="button"
              className="capcut-tile-fav"
              style={{
                position: 'static',
                width: 'auto',
                height: 20,
                padding: '0 5px',
                borderRadius: 5,
                fontSize: 8.5,
                fontWeight: 800,
                color: '#F472B6',
              }}
              title="Add as Picture-in-Picture Overlay on Overlay track"
              onClick={() => onAdd(item, 'overlay')}
            >
              <Layers size={10} />
            </button>
          )}
          {item.kind === 'video' && item.mediaUrl && (
            <button
              type="button"
              className="capcut-tile-fav"
              style={{
                position: 'static',
                width: 20,
                height: 20,
                borderRadius: 5,
                color: '#34D399',
              }}
              title="Extract audio to Audio track"
              onClick={() => onAdd(item, 'extract-audio')}
            >
              <Music size={10} />
            </button>
          )}
          {!item.isStock && onRemove && (
            <button
              type="button"
              className="capcut-tile-fav"
              style={{
                position: 'static',
                width: 20,
                height: 20,
                borderRadius: 5,
                color: '#FCA5A5',
              }}
              title="Remove from Media Bin"
              onClick={() => onRemove(item.id)}
            >
              <Trash2 size={10} />
            </button>
          )}
        </div>

        {/* Duration Badge bottom-left */}
        <span
          style={{
            position: 'absolute',
            left: 5,
            bottom: 5,
            zIndex: 3,
            padding: '1.5px 5px',
            borderRadius: 4,
            fontSize: 9,
            fontWeight: 700,
            fontFamily: 'var(--mono)',
            background: 'rgba(6, 10, 18, 0.84)',
            color: '#F8FAFC',
          }}
        >
          {formatSongDuration(item.durationSec)}
        </span>

        {/* CapCut Floating + Add to Main Track button */}
        <button
          type="button"
          className="capcut-tile-plus"
          title="Add to Timeline Main Track"
          onClick={(e) => {
            e.stopPropagation();
            onAdd(item, 'append');
          }}
        >
          <Plus size={13} strokeWidth={2.6} />
        </button>

        {/* Live Video Hover-Scrub Bar */}
        {scrubPct !== null && (
          <>
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${scrubPct * 100}%`,
                width: 1.5,
                background: '#9AF2C1',
                boxShadow: '0 0 8px #9AF2C1',
                pointerEvents: 'none',
                zIndex: 6,
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: 2.5,
                background: 'rgba(255,255,255,0.18)',
                pointerEvents: 'none',
                zIndex: 6,
              }}
            >
              <div
                style={{
                  width: `${scrubPct * 100}%`,
                  height: '100%',
                  background: '#9AF2C1',
                }}
              />
            </div>
          </>
        )}
      </div>

      <span className="capcut-tile-label" title={item.name}>
        {item.name.replace(/\.[^.]+$/, '')}
      </span>
    </div>
  );
};

export const CapCutMediaHub: React.FC<CapCutMediaHubProps> = ({
  initialTab = 'media',
  mediaBin,
  isImportingMedia = false,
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
  onImportToBin,
  onAddBinItemToTimeline,
  onBatchAddBinToTimeline,
  onRemoveBinItem,
  onStartDragMediaItem,
  onEndDragMediaItem,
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
  const [mediaSubTab, setMediaSubTab] = useState<'local' | 'library' | 'tools'>('local');
  const [binFilter, setBinFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [stockCat, setStockCat] = useState<'All' | 'Intro' | 'Background' | 'Product' | 'Minimal'>('All');
  const [isBinDragOver, setIsBinDragOver] = useState(false);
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
  const [transQuery, setTransQuery] = useState('');
  const [transCat, setTransCat] = useState<TransitionCategory>('All');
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

      {/* ========================= MEDIA TAB (Real CapCut Desktop Import Bin + Stock Library!) ========================= */}
      {tab === 'media' && (
        <div className="capcut-body">
          <nav className="capcut-sidebar" aria-label="Media sections">
            <button
              type="button"
              className={`capcut-cat-btn${mediaSubTab === 'local' ? ' active' : ''}`}
              onClick={() => setMediaSubTab('local')}
            >
              Import ({mediaBin.length})
            </button>
            <button
              type="button"
              className={`capcut-cat-btn${mediaSubTab === 'library' ? ' active' : ''}`}
              onClick={() => setMediaSubTab('library')}
            >
              Library
            </button>
            <button
              type="button"
              className={`capcut-cat-btn${mediaSubTab === 'tools' ? ' active' : ''}`}
              onClick={() => setMediaSubTab('tools')}
            >
              Create &amp; Rec
            </button>

            <div style={{ height: 1, background: 'rgba(255,255,255,0.07)', margin: '6px 4px' }} />

            {mediaSubTab === 'local' && (
              <>
                {(
                  [
                    ['all', 'All'],
                    ['video', 'Videos'],
                    ['image', 'Photos'],
                    ['audio', 'Audio'],
                  ] as const
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    className={`capcut-cat-btn${binFilter === fid ? ' active' : ''}`}
                    style={{ fontSize: 10.5, padding: '5px 8px' }}
                    onClick={() => setBinFilter(fid)}
                  >
                    {label}
                  </button>
                ))}
              </>
            )}

            {mediaSubTab === 'library' && (
              <>
                {(['All', 'Intro', 'Background', 'Product', 'Minimal'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    className={`capcut-cat-btn${stockCat === sc ? ' active' : ''}`}
                    style={{ fontSize: 10.5, padding: '5px 8px' }}
                    onClick={() => setStockCat(sc)}
                  >
                    {sc}
                  </button>
                ))}
              </>
            )}
          </nav>

          {/* Local Import Media Bin (CapCut Desktop Style!) */}
          {mediaSubTab === 'local' && (
            <div
              className="capcut-gallery"
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                e.stopPropagation();
                setIsBinDragOver(true);
              }}
              onDragLeave={(e) => {
                if (e.currentTarget === e.target) setIsBinDragOver(false);
              }}
              onDrop={(e) => {
                setIsBinDragOver(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  onImportToBin(e.dataTransfer.files, false);
                }
              }}
            >
              {/* CapCut Dashed Dropzone / + Import Button */}
              <label
                className={`upload-dropzone${isBinDragOver ? ' dragging' : ''}`}
                style={{
                  padding: mediaBin.length > 0 ? '11px 10px' : '24px 12px',
                  gap: 6,
                  borderRadius: 13,
                }}
              >
                {isImportingMedia ? (
                  <Loader2 size={20} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <span
                    style={{
                      width: mediaBin.length > 0 ? 28 : 40,
                      height: mediaBin.length > 0 ? 28 : 40,
                      borderRadius: 11,
                      background: 'linear-gradient(135deg, rgba(154,242,193,0.22), rgba(94,234,212,0.14))',
                      border: '1px solid rgba(154,242,193,0.45)',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#9AF2C1',
                    }}
                  >
                    <FolderPlus size={mediaBin.length > 0 ? 15 : 20} />
                  </span>
                )}
                <div style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC' }}>
                  {isImportingMedia ? 'Importing media…' : '+ Import Video, Photo or Audio'}
                </div>
                {mediaBin.length === 0 && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    Drop MP4, MOV, WebM, PNG, JPG, MP3 or WAV here, then click <strong>+</strong> or drag onto the timeline.
                  </div>
                )}
                <input
                  type="file"
                  multiple
                  accept="video/*,audio/*,image/*,.mp4,.mov,.webm,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a"
                  hidden
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportToBin(e.target.files, false);
                    }
                    e.target.value = '';
                  }}
                />
              </label>

              {/* Batch Add All + Tip Row */}
              {mediaBin.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    Drag tile to timeline · Hover video to scrub
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 8px', fontSize: 10 }}
                    onClick={() => onBatchAddBinToTimeline(mediaBin)}
                    title="Add all imported clips sequentially with smooth crossfades"
                  >
                    <Plus size={11} /> Add All ({mediaBin.length})
                  </button>
                </div>
              )}

              {/* Visual 2-Column CapCut Media Bin Grid */}
              {(() => {
                const visibleBin = mediaBin.filter((item) =>
                  binFilter === 'all' ? true : item.kind === binFilter
                );
                if (visibleBin.length === 0) {
                  return (
                    <div
                      style={{
                        padding: '16px 10px',
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.025)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {mediaBin.length === 0
                          ? 'No local files imported yet — or grab starter scenes from Library!'
                          : `No ${binFilter} files in your Media Bin.`}
                      </span>
                      {mediaBin.length === 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => setMediaSubTab('library')}
                        >
                          <Film size={12} color="var(--accent)" /> Browse Stock Library →
                        </button>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="capcut-grid-2">
                    {visibleBin.map((item) => (
                      <CapCutMediaTile
                        key={item.id}
                        item={item}
                        onAdd={onAddBinItemToTimeline}
                        onRemove={onRemoveBinItem}
                        onDragStartItem={onStartDragMediaItem}
                        onDragEndItem={onEndDragMediaItem}
                      />
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* CapCut Built-in Stock Library (Drag or click + to add!) */}
          {mediaSubTab === 'library' && (
            <div className="capcut-gallery">
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                Click <strong>+</strong> or drag any stock clip directly onto your timeline.
              </div>
              <div className="capcut-grid-2">
                {CAPCUT_STOCK_LIBRARY.filter((s) =>
                  stockCat === 'All' ? true : s.stockCategory === stockCat
                ).map((item) => (
                  <CapCutMediaTile
                    key={item.id}
                    item={item}
                    onAdd={onAddBinItemToTimeline}
                    onDragStartItem={onStartDragMediaItem}
                    onDragEndItem={onEndDragMediaItem}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Create, Record Voice, Design Page, Credits Roll & Shortcuts */}
          {mediaSubTab === 'tools' && (
            <div className="capcut-gallery" style={{ gap: 10 }}>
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
                  style={{ fontSize: 11, padding: '8px 6px' }}
                  onClick={onToggleMicRecord}
                >
                  {isRecordingMic ? (
                    <>
                      <Square size={11} fill="currentColor" /> Stop ({micRecordSec}s)
                    </>
                  ) : (
                    <>
                      <Mic size={12} color="var(--accent)" /> Record Mic
                    </>
                  )}
                </button>
                {hasInsertCanvasScene && onInsertCanvasScene && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '8px 6px' }}
                    onClick={onInsertCanvasScene}
                  >
                    <Sparkles size={12} color="var(--accent-secondary)" /> + Design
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
                    <Music size={12} color="#34d399" /> Songs
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-ai btn-sm"
                  style={{ width: '100%', fontSize: 11, marginTop: 4 }}
                  onClick={onAddCreditsRoll}
                >
                  <Clapperboard size={13} color="var(--accent)" /> + Credits Roll
                </button>
              </div>

              <div className="panel-section">
                <div className="panel-title">
                  <span>CapCut Shortcuts</span>
                  <span className="badge" style={{ fontSize: 9 }}>Fast Cut</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <div className="shortcut-row">
                    <span>Blade / Razor</span>
                    <kbd className="studio-kbd-pill">B</kbd>
                  </div>
                  <div className="shortcut-row">
                    <span>Split Playhead</span>
                    <kbd className="studio-kbd-pill">S</kbd>
                  </div>
                  <div className="shortcut-row">
                    <span>Trim L / R</span>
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
            {(['All', 'Favorites', 'Trending', 'Cinema', 'Light', 'Retro', 'Glitch', 'Frame'] as EffectCategory[]).map((c) => (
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
                placeholder={`Search ${VIDEO_EFFECT_PRESETS.length} effects (Aurora, VHS, Cinema…)`}
              />
            </div>

            <div className="capcut-grid-3">
              {visibleEffects.map((ef) => {
                const active = stageEffectId === ef.id;
                const isFav = favs.includes(`effect:${ef.id}`);
                const imgAnimClass =
                  ef.id === 'rgb-glitch' || ef.id === 'cyber-pulse' || ef.id === 'vhs-chromatic' || ef.id === 'matrix-pulse'
                    ? 'cc-fx-img-glitch'
                    : ef.id === 'color-invert'
                      ? 'cc-fx-img-invert'
                      : ef.id !== 'none'
                        ? 'cc-fx-img-zoom'
                        : '';
                const overlayVisual = getEffectOverlayVisual(ef.overlayStyle, 'tile');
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
                      {overlayVisual && (
                        <div
                          aria-hidden="true"
                          className={overlayVisual.className}
                          style={{
                            position: 'absolute',
                            pointerEvents: 'none',
                            ...overlayVisual.style,
                          }}
                        />
                      )}
                      {ef.badge ? (
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: 4,
                            left: 4,
                            zIndex: 4,
                            padding: '1px 5px',
                            borderRadius: 4,
                            fontSize: 8,
                            fontWeight: 800,
                            fontFamily: 'var(--mono)',
                            background: ef.badge === 'HOT' ? '#EC4899' : ef.badge === 'PRO' ? '#BCA6FF' : '#9AF2C1',
                            color: '#06120B',
                          }}
                        >
                          {ef.badge}
                        </span>
                      ) : (
                        <span className="capcut-tile-pro" aria-hidden="true">◆</span>
                      )}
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
            {(['All', 'Fade & Glow', 'Zoom & Camera', 'Slide & Wipe', 'Spin & 3D', 'Glitch & Beat'] as TransitionCategory[]).map((c) => (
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
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                Cut Animations ({VIDEO_TRANSITION_CATALOG.length})
              </span>
              <span className="subtext-meta" style={{ fontSize: 10 }}>
                {cutJunctionCount} cut{cutJunctionCount === 1 ? '' : 's'}
              </span>
            </div>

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
                value={transQuery}
                onChange={(e) => setTransQuery(e.target.value)}
                placeholder="Search 3D Flip, Iris, Shake, Leak…"
              />
            </div>

            <div className="capcut-grid-3">
              {VIDEO_TRANSITION_CATALOG.filter((t) => {
                if (transCat !== 'All' && t.group !== transCat) return false;
                if (transQuery.trim()) {
                  const q = transQuery.toLowerCase();
                  return t.label.toLowerCase().includes(q) || t.group.toLowerCase().includes(q);
                }
                return true;
              }).map((tr) => {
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
                      {tr.badge && (
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            zIndex: 4,
                            padding: '1px 4px',
                            borderRadius: 4,
                            fontSize: 7.5,
                            fontWeight: 800,
                            fontFamily: 'var(--mono)',
                            background: tr.badge === 'HOT' ? '#EC4899' : tr.badge === '3D' ? '#38BDF8' : tr.badge === 'PRO' ? '#BCA6FF' : '#9AF2C1',
                            color: '#06120B',
                          }}
                        >
                          {tr.badge}
                        </span>
                      )}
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
            {(['All', 'Favorites', 'Featured', 'Cinema', 'Portrait', 'Vlog', 'Warm', 'Cool', 'Retro', 'Mono'] as FilterCategory[]).map((c) => (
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
                placeholder={`Search ${VIDEO_FILTER_PRESETS.length} LUTs (Teal, Peach, Fuji…)`}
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
                      {f.badge ? (
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: 4,
                            left: 4,
                            zIndex: 4,
                            padding: '1px 5px',
                            borderRadius: 4,
                            fontSize: 8,
                            fontWeight: 800,
                            fontFamily: 'var(--mono)',
                            background: f.badge === 'HOT' ? '#EC4899' : f.badge === 'PRO' ? '#BCA6FF' : '#9AF2C1',
                            color: '#06120B',
                          }}
                        >
                          {f.badge}
                        </span>
                      ) : (
                        <span className="capcut-tile-pro" aria-hidden="true">◆</span>
                      )}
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
