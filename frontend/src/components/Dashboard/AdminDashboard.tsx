import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  History,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ProjectStatus, StudioProject } from '../../types/studio';
import {
  API_BASE_URL,
  deleteAdminAsset,
  deleteAdminSong,
  deleteAdminTemplate,
  fetchStudioTemplates,
  resolveSongAudioUrl,
  searchStudioAssets,
  searchStudioSongs,
  uploadAdminAsset,
  uploadAdminSong,
  type StudioAdminTemplate,
  type StudioLibraryAsset,
  type StudioSongItem,
} from '../../services/apiClient';
import { AdminTemplatesTab } from './AdminTemplatesTab';
import { AdminMcpTab } from './AdminMcpTab';
import { formatSongDuration, getCategoryCoverGradient } from '../../data/videoCreativeLibrary';
import { STATUS_META } from '../../services/lifecycleService';
import { formatRelativeTime } from '../../utils/canvasHelpers';
import { StudioDialogModal, type StudioDialogConfig } from '../Modals/StudioDialogModal';
import { StudioAlertToast } from '../Modals/StudioAlertToast';
import { StudioLoadingScreen } from '../Modals/StudioLoadingScreen';
import { CutToolLogo } from '../Brand/CutToolLogo';

interface AdminOverviewData {
  system: {
    nodeVersion: string;
    uptimeSeconds: number;
    geminiConfigured: boolean;
    database: { connected: boolean; engine: string; error: string | null };
    databaseName: string;
  };
  counts: {
    totalProjects: number;
    activeProjects: number;
    trashedProjects: number;
    completedProjects: number;
    totalExports: number;
    totalVersions: number;
    totalAssets?: number;
    totalSongs?: number;
    totalTemplates?: number;
  };
  projects: Array<{
    id: string;
    name: string;
    mode: string;
    status: ProjectStatus;
    folder?: string | null;
    formatLabel: string;
    updatedAt: string;
  }>;
  exports: Array<{
    id: string;
    projectId: string;
    projectName?: string;
    version: number;
    fileName: string;
    status: string;
    createdAt: string;
  }>;
}

interface AdminDashboardProps {
  localProjects: StudioProject[];
  initialTab?: 'projects' | 'templates' | 'mcp' | 'assets' | 'songs' | 'exports' | 'database';
  onBack: () => void;
  onOpenProject: (projectId: string) => void;
  onRestoreProject: (projectId: string) => void;
  onPermanentDeleteProject: (projectId: string) => void;
}

const PGADMIN_SQL = `SELECT id, name, mode, status, format_label, updated_at
FROM projects
ORDER BY updated_at DESC;

SELECT id, name, category, tags, created_at
FROM media_assets
ORDER BY created_at DESC;

SELECT project_id, version, file_name, status, created_at
FROM export_snapshots
ORDER BY created_at DESC;

-- 5. View admin-uploaded studio songs & SFX (used in Video Audio Library)
SELECT id, title, artist, category, duration_sec, is_sfx, audio_url, created_at
FROM studio_songs
ORDER BY created_at DESC;

-- 6. View admin-published slide decks & design templates
SELECT id, name, kind, category, width, height, badge, created_at
FROM studio_templates
ORDER BY created_at DESC;`;

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ${sec % 60}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  localProjects,
  initialTab,
  onBack,
  onOpenProject,
  onRestoreProject,
  onPermanentDeleteProject,
}) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'projects' | 'templates' | 'mcp' | 'assets' | 'songs' | 'exports' | 'database'>(() => {
    if (initialTab) return initialTab;
    if (typeof window !== 'undefined' && window.location.hash.toLowerCase().includes('/admin/templates')) {
      return 'templates';
    }
    return 'projects';
  });
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [projectSearch, setProjectSearch] = useState('');

  // Admin Published Templates state
  const [adminTemplates, setAdminTemplates] = useState<StudioAdminTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  // Admin Song & Audio Media Library state
  const [adminSongs, setAdminSongs] = useState<StudioSongItem[]>([]);
  const [songsLoading, setSongsLoading] = useState(false);
  const [songSearch, setSongSearch] = useState('');
  const [songFilterCat, setSongFilterCat] = useState<string>('all');
  const [songTitle, setSongTitle] = useState('');
  const [songArtist, setSongArtist] = useState('CutTool Studio');
  const [songCategory, setSongCategory] = useState('vlog');
  const [songTags, setSongTags] = useState('');
  const [songIsSfx, setSongIsSfx] = useState(false);
  const [songDurationSec, setSongDurationSec] = useState(15);
  const [songMime, setSongMime] = useState('audio/mpeg');
  const [songAudioDataUrl, setSongAudioDataUrl] = useState('');
  const [songFileName, setSongFileName] = useState('');
  const [songCoverUrl, setSongCoverUrl] = useState('');
  const [uploadingSong, setUploadingSong] = useState(false);
  const [isDraggingSong, setIsDraggingSong] = useState(false);
  const [songMsg, setSongMsg] = useState('');
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);
  const adminAudioPreviewRef = React.useRef<HTMLAudioElement | null>(null);

  // Admin Icons & Images Library state
  const [adminAssets, setAdminAssets] = useState<StudioLibraryAsset[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetFilterCat, setAssetFilterCat] = useState<string>('all');
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState<StudioLibraryAsset['category']>('icon');
  const [assetTags, setAssetTags] = useState('');
  const [assetPreviewUrl, setAssetPreviewUrl] = useState('');
  const [assetMime, setAssetMime] = useState('image/png');
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [assetMsg, setAssetMsg] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  const [adminDialog, setAdminDialog] = useState<StudioDialogConfig | null>(null);
  const [adminToast, setAdminToast] = useState<string | null>(null);
  const adminToastTimerRef = React.useRef<number | null>(null);
  const triggerAdminToast = (msg: string) => {
    setAdminToast(msg);
    if (adminToastTimerRef.current) window.clearTimeout(adminToastTimerRef.current);
    adminToastTimerRef.current = window.setTimeout(() => setAdminToast(null), 3200);
  };

  const loadAdminAssets = useCallback(async () => {
    setAssetsLoading(true);
    try {
      const res = await searchStudioAssets('', 'all');
      setAdminAssets(res.assets || []);
    } catch {
      // ignore
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  const loadAdminSongs = useCallback(async () => {
    setSongsLoading(true);
    try {
      const res = await searchStudioSongs('', 'all');
      setAdminSongs(res.songs || []);
    } catch {
      // ignore
    } finally {
      setSongsLoading(false);
    }
  }, []);

  const loadAdminTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const res = await fetchStudioTemplates('', 'all', 'all');
      setAdminTemplates(res.templates || []);
    } catch {
      // ignore
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/overview`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as AdminOverviewData;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach admin API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void searchStudioAssets('', 'all')
      .then((res) => {
        if (active) setAdminAssets(res.assets || []);
      })
      .catch(() => {});
    void searchStudioSongs('', 'all')
      .then((res) => {
        if (active) setAdminSongs(res.songs || []);
      })
      .catch(() => {});
    void fetchStudioTemplates('', 'all', 'all')
      .then((res) => {
        if (active) setAdminTemplates(res.templates || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (adminAudioPreviewRef.current) {
        adminAudioPreviewRef.current.pause();
        adminAudioPreviewRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/admin/overview`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json: AdminOverviewData) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to reach admin API.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const togglePreviewAdminSong = (song: StudioSongItem) => {
    if (playingSongId === song.id && adminAudioPreviewRef.current) {
      adminAudioPreviewRef.current.pause();
      setPlayingSongId(null);
      return;
    }
    if (adminAudioPreviewRef.current) {
      adminAudioPreviewRef.current.pause();
    }
    const audio = new Audio(resolveSongAudioUrl(song.audioUrl));
    audio.crossOrigin = 'anonymous';
    audio.onended = () => setPlayingSongId(null);
    audio.onerror = () => {
      setPlayingSongId(null);
      triggerAdminToast(`Could not play "${song.title}".`);
    };
    adminAudioPreviewRef.current = audio;
    setPlayingSongId(song.id);
    void audio.play().catch(() => {
      setPlayingSongId(null);
    });
  };

  const ingestSongAudioFile = (file: File) => {
    const isAudio =
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name);
    if (!isAudio) {
      const msg = 'Please upload an MP3, WAV, OGG, M4A, AAC, or FLAC audio file.';
      setSongMsg(msg);
      triggerAdminToast(msg);
      return;
    }
    if (file.size > 22 * 1024 * 1024) {
      const msg = 'Audio file exceeds 22MB limit. Choose a smaller track.';
      setSongMsg(msg);
      triggerAdminToast(msg);
      return;
    }
    setSongFileName(file.name);
    setSongMime(file.type || 'audio/mpeg');
    if (!songTitle) {
      setSongTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    // Probe real audio duration
    const blobUrl = URL.createObjectURL(file);
    const probe = document.createElement('audio');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0.2) {
        setSongDurationSec(Number(probe.duration.toFixed(1)));
      }
      URL.revokeObjectURL(blobUrl);
    };
    probe.onerror = () => URL.revokeObjectURL(blobUrl);
    probe.src = blobUrl;

    const reader = new FileReader();
    reader.onload = () => {
      setSongAudioDataUrl(String(reader.result || ''));
      setSongMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!songTitle.trim() || !songAudioDataUrl) {
      const msg = 'Please enter a song title and choose an MP3 / WAV audio file.';
      setSongMsg(msg);
      triggerAdminToast(msg);
      return;
    }
    setUploadingSong(true);
    setSongMsg('');
    try {
      const created = await uploadAdminSong({
        title: songTitle.trim(),
        artist: songArtist.trim() || 'CutTool Studio',
        category: songIsSfx ? 'sfx' : songCategory,
        tags: songTags.trim(),
        durationSec: songDurationSec,
        mimeType: songMime,
        audioDataUrl: songAudioDataUrl,
        coverUrl: songCoverUrl,
        isSfx: songIsSfx || songCategory === 'sfx',
      });
      setAdminSongs((prev) => [created, ...prev]);
      setSongTitle('');
      setSongTags('');
      setSongAudioDataUrl('');
      setSongFileName('');
      setSongCoverUrl('');
      setSongDurationSec(15);
      const okMsg = `Published song "${created.title}" to PostgreSQL — live in every user's Video Audio Library!`;
      setSongMsg(okMsg);
      triggerAdminToast(okMsg);
      void loadOverview(false);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Song upload failed.';
      setSongMsg(errMsg);
      triggerAdminToast(errMsg);
    } finally {
      setUploadingSong(false);
    }
  };

  const ingestAssetFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      const msg = 'Please pick a PNG, JPG, WEBP, or SVG image file.';
      setAssetMsg(msg);
      triggerAdminToast(msg);
      return;
    }
    setAssetMime(file.type);
    if (!assetName) {
      setAssetName(file.name.replace(/\.[^.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAssetPreviewUrl(String(reader.result || ''));
      setAssetMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleAssetFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) ingestAssetFile(file);
    e.target.value = '';
  };

  const handleUploadAdminAsset = async () => {
    if (!assetName.trim() || !assetPreviewUrl) {
      const msg = 'Choose an image file and enter a name first.';
      setAssetMsg(msg);
      triggerAdminToast(msg);
      return;
    }
    setUploadingAsset(true);
    setAssetMsg('');
    try {
      const created = await uploadAdminAsset({
        name: assetName.trim(),
        category: assetCategory,
        tags: assetTags.trim(),
        mimeType: assetMime,
        dataUrl: assetPreviewUrl,
      });
      setAdminAssets((prev) => [created, ...prev]);
      setAssetName('');
      setAssetTags('');
      setAssetPreviewUrl('');
      const okMsg = `Published "${created.name}" to PostgreSQL — live in every user's Icons & Media panel!`;
      setAssetMsg(okMsg);
      triggerAdminToast(okMsg);
      void loadOverview(false);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Upload failed.';
      setAssetMsg(errMsg);
      triggerAdminToast(errMsg);
    } finally {
      setUploadingAsset(false);
    }
  };

  const dbConnected = data?.system.database.connected ?? false;
  const projectRows =
    dbConnected && data && data.projects.length > 0
      ? data.projects
      : localProjects.map((p) => ({
          id: p.id,
          name: p.name,
          mode: p.mode,
          status: (p.status || 'draft') as ProjectStatus,
          folder: p.folder || null,
          formatLabel: p.formatLabel,
          updatedAt: p.updatedAt,
        }));

  const filteredRows = projectRows.filter((r) => {
    if (statusFilter !== 'all' && (r.status || 'draft') !== statusFilter) return false;
    if (
      projectSearch.trim() &&
      !r.name.toLowerCase().includes(projectSearch.trim().toLowerCase()) &&
      !r.id.toLowerCase().includes(projectSearch.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filteredAssets = adminAssets.filter((item) => {
    if (assetFilterCat !== 'all' && item.category !== assetFilterCat) return false;
    if (assetSearch.trim()) {
      const q = assetSearch.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.tags || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredSongs = adminSongs.filter((s) => {
    if (songFilterCat !== 'all' && s.category !== songFilterCat) return false;
    if (songSearch.trim()) {
      const q = songSearch.trim().toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.tags || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const exportRows =
    dbConnected && data && data.exports.length > 0
      ? data.exports
      : localProjects.flatMap((p) =>
          (p.exportHistory || []).map((e) => ({
            id: e.id,
            projectId: p.id,
            projectName: p.name,
            version: e.version,
            fileName: e.fileName,
            status: e.status,
            createdAt: e.createdAt,
          }))
        );

  const counts =
    dbConnected && data
      ? data.counts
      : {
          totalProjects: localProjects.length,
          activeProjects: localProjects.filter((p) => p.status !== 'deleted').length,
          trashedProjects: localProjects.filter((p) => p.status === 'deleted').length,
          completedProjects: localProjects.filter(
            (p) => p.status === 'completed' || p.status === 'approved'
          ).length,
          totalExports: exportRows.length,
          totalVersions: localProjects.reduce((sum, p) => sum + (p.checkpoints?.length || 0), 0),
        };

  const renderModePill = (mode: string) => {
    const m = mode.toLowerCase();
    const cfg =
      m === 'video'
        ? { color: '#818CF8', bg: 'rgba(129, 140, 248, 0.14)', icon: <Film size={11} /> }
        : m === 'audio'
          ? { color: '#34D399', bg: 'rgba(52, 211, 153, 0.14)', icon: <Music size={11} /> }
          : m === 'template'
            ? { color: '#F4C56B', bg: 'rgba(244, 197, 107, 0.14)', icon: <LayoutTemplate size={11} /> }
            : { color: '#9AF2C1', bg: 'rgba(154, 242, 193, 0.14)', icon: <Layers size={11} /> };
    return (
      <span
        className="badge"
        style={{
          color: cfg.color,
          background: cfg.bg,
          borderColor: 'rgba(255,255,255,0.08)',
          textTransform: 'capitalize',
        }}
      >
        {cfg.icon}
        {mode}
      </span>
    );
  };

  return (
    <div
      className="aurora-backdrop"
      style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}
    >
      {/* Frosted Glass Command Header */}
      <header
        style={{
          height: 64,
          borderBottom: '1px solid var(--border)',
          background: 'rgba(8, 11, 18, 0.84)',
          backdropFilter: 'blur(20px)',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexShrink: 0,
          zIndex: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <button className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> Studio
          </button>
          <div style={{ width: 1, height: 22, background: 'var(--border)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CutToolLogo size={36} />
            <div>
              <div className="display-title" style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.15 }}>
                CutTool <span className="gradient-text-mint">Admin</span>
              </div>
              <div
                className="subtext-meta"
                style={{ fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <Shield size={10} color="var(--accent)" /> PostgreSQL Command Center
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            className="glass-pill"
            style={{
              background: dbConnected ? 'rgba(141, 233, 184, 0.12)' : 'rgba(244, 197, 107, 0.12)',
              borderColor: dbConnected ? 'rgba(141, 233, 184, 0.32)' : 'rgba(244, 197, 107, 0.32)',
              color: dbConnected ? 'var(--success)' : 'var(--warning)',
              padding: '5px 11px',
              fontSize: 11,
            }}
          >
            <span
              className={dbConnected ? 'pulse-dot' : undefined}
              style={{
                color: dbConnected ? 'var(--success)' : 'var(--warning)',
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: dbConnected ? 'var(--success)' : 'var(--warning)',
                display: 'inline-block',
              }}
            />
            {dbConnected ? `PostgreSQL · ${data?.system.databaseName}` : 'Local Fallback'}
          </span>

          <span
            className="glass-pill"
            style={{
              color: data?.system.geminiConfigured ? 'var(--accent-secondary)' : 'var(--text-secondary)',
              padding: '5px 11px',
              fontSize: 11,
            }}
          >
            <Sparkles size={12} color="var(--accent-secondary)" />
            Gemini: {data?.system.geminiConfigured ? 'Live' : 'Demo'}
          </span>

          <button className="btn btn-primary btn-sm" onClick={() => void loadOverview()} disabled={loading}>
            <RefreshCw size={13} style={loading ? { animation: 'spin 1s linear infinite' } : undefined} />
            {loading ? 'Syncing…' : 'Sync Live'}
          </button>
        </div>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '24px 28px 56px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {error && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'rgba(248, 113, 113, 0.12)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                color: '#FCA5A5',
                fontSize: 12.5,
              }}
            >
              Admin API Error: {error}
            </div>
          )}

          {loading && !data ? (
            <StudioLoadingScreen
              variant="inline"
              title="CutTool Admin"
              subtitle="Connecting to PostgreSQL 18 and gathering live telemetry…"
              badge="POSTGRESQL SYNC"
              steps={['Database Handshake', 'Projects Table', 'Asset Studio', 'Export Snapshots']}
            />
          ) : (
            <>
          {/* Executive Aurora Hero Banner */}
          <section className="hero-aurora">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 20,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ maxWidth: 660 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <span className="glass-pill" style={{ color: 'var(--accent)', fontSize: 10.5 }}>
                    <Activity size={11} /> LIVE PRODUCTION TELEMETRY
                  </span>
                  {data && (
                    <span className="subtext-meta" style={{ fontFamily: 'var(--mono)' }}>
                      Node {data.system.nodeVersion} · Uptime {formatUptime(data.system.uptimeSeconds)}
                    </span>
                  )}
                </div>
                <h1
                  className="display-title"
                  style={{ margin: 0, fontSize: 30, fontWeight: 800, lineHeight: 1.15 }}
                >
                  Studio <span className="gradient-text">Command Center</span>
                </h1>
                <p className="subtext-hero" style={{ margin: '8px 0 0', fontSize: 13.5 }}>
                  Manage live PostgreSQL projects, publish icons &amp; brand images directly into every creator&apos;s workspace, and monitor immutable export snapshots.
                </p>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setTab('templates');
                    void loadAdminTemplates();
                  }}
                >
                  <LayoutTemplate size={15} /> Add Template
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setTab('songs');
                    void loadAdminSongs();
                  }}
                >
                  <Music size={15} /> Upload Song
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setTab('assets');
                    void loadAdminAssets();
                  }}
                >
                  <Upload size={15} /> Upload Icons
                </button>
                <button
                  className="btn btn-ai"
                  onClick={() => setTab('mcp')}
                >
                  <Cpu size={15} color="var(--accent)" /> AI MCP Hub
                </button>
                <button
                  className="btn btn-ai"
                  onClick={() => setTab('database')}
                >
                  <Database size={15} color="var(--accent-secondary)" /> pgAdmin SQL
                </button>
              </div>
            </div>
          </section>

          {/* 6 Luminous Glass KPI Cards */}
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 14,
            }}
          >
            {[
              {
                label: 'Total Projects',
                value: counts.totalProjects,
                sub: `${counts.activeProjects} active in studio`,
                color: '#9AF2C1',
                glow: 'rgba(154, 242, 193, 0.16)',
                icon: <FolderOpen size={17} />,
              },
              {
                label: 'Approved / Done',
                value: counts.completedProjects,
                sub: 'Ready for delivery',
                color: '#5EEAD4',
                glow: 'rgba(94, 234, 212, 0.16)',
                icon: <CheckCircle2 size={17} />,
              },
              {
                label: 'Studio Templates',
                value: adminTemplates.length,
                sub: 'PostgreSQL studio_templates',
                color: '#A78BFA',
                glow: 'rgba(167, 139, 250, 0.18)',
                icon: <LayoutTemplate size={17} />,
              },
              {
                label: 'Studio Icons',
                value: adminAssets.length,
                sub: 'PostgreSQL media_assets',
                color: '#F4C56B',
                glow: 'rgba(244, 197, 107, 0.16)',
                icon: <ImageIcon size={17} />,
              },
              {
                label: 'Song & SFX Library',
                value: adminSongs.length,
                sub: 'PostgreSQL studio_songs',
                color: '#34D399',
                glow: 'rgba(52, 211, 153, 0.18)',
                icon: <Music size={17} />,
              },
              {
                label: 'Immutable Exports',
                value: counts.totalExports,
                sub: 'export_snapshots table',
                color: '#BCA6FF',
                glow: 'rgba(188, 166, 255, 0.18)',
                icon: <Download size={17} />,
              },
              {
                label: 'Saved Versions',
                value: counts.totalVersions,
                sub: 'Checkpoints & history',
                color: '#60A5FA',
                glow: 'rgba(96, 165, 250, 0.16)',
                icon: <History size={17} />,
              },
              {
                label: 'In Trash',
                value: counts.trashedProjects,
                sub: 'Recoverable soft-deletes',
                color: '#F87171',
                glow: 'rgba(248, 113, 113, 0.15)',
                icon: <Trash2 size={17} />,
              },
            ].map((kpi) => (
              <div key={kpi.label} className="kpi-card">
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: -28,
                    right: -28,
                    width: 110,
                    height: 110,
                    borderRadius: '50%',
                    background: `radial-gradient(circle, ${kpi.glow} 0%, transparent 72%)`,
                    pointerEvents: 'none',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {kpi.label}
                  </span>
                  <div
                    className="kpi-icon-badge"
                    style={{ background: kpi.glow, color: kpi.color }}
                  >
                    {kpi.icon}
                  </div>
                </div>
                <div
                  className="display-title"
                  style={{
                    fontSize: 32,
                    fontWeight: 800,
                    lineHeight: 1,
                    color: '#FFFFFF',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {kpi.value}
                </div>
                <div className="subtext-meta">{kpi.sub}</div>
              </div>
            ))}
          </section>

          {/* Navigation Tabs + Search */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div className="pill-tabs" style={{ padding: 4 }}>
              <button
                className={`pill-tab${tab === 'projects' ? ' active' : ''}`}
                onClick={() => setTab('projects')}
              >
                <FolderOpen size={13} /> Projects ({projectRows.length})
              </button>
              <button
                className={`pill-tab${tab === 'templates' ? ' active' : ''}`}
                onClick={() => {
                  setTab('templates');
                  void loadAdminTemplates();
                }}
              >
                <LayoutTemplate size={13} /> Templates ({adminTemplates.length})
              </button>
              <button
                className={`pill-tab${tab === 'mcp' ? ' active' : ''}`}
                onClick={() => setTab('mcp')}
              >
                <Cpu size={13} /> AI MCP
              </button>
              <button
                className={`pill-tab${tab === 'assets' ? ' active' : ''}`}
                onClick={() => {
                  setTab('assets');
                  void loadAdminAssets();
                }}
              >
                <ImageIcon size={13} /> Icons &amp; Assets ({adminAssets.length})
              </button>
              <button
                className={`pill-tab${tab === 'songs' ? ' active' : ''}`}
                onClick={() => {
                  setTab('songs');
                  void loadAdminSongs();
                }}
              >
                <Music size={13} /> Songs &amp; Audio ({adminSongs.length})
              </button>
              <button
                className={`pill-tab${tab === 'exports' ? ' active' : ''}`}
                onClick={() => setTab('exports')}
              >
                <Download size={13} /> Exports ({exportRows.length})
              </button>
              <button
                className={`pill-tab${tab === 'database' ? ' active' : ''}`}
                onClick={() => setTab('database')}
              >
                <Database size={13} /> PostgreSQL
              </button>
            </div>

            {tab === 'projects' && (
              <div style={{ position: 'relative', width: 260 }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  className="input"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Search project name or ID..."
                  style={{ paddingLeft: 32, borderRadius: 999, paddingTop: 7, paddingBottom: 7 }}
                />
              </div>
            )}
          </div>

          {/* Projects Table */}
          {tab === 'projects' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  ['all', 'All'],
                  ['draft', 'Draft'],
                  ['editing', 'Editing'],
                  ['in_review', 'In Review'],
                  ['approved', 'Approved'],
                  ['completed', 'Completed'],
                  ['deleted', 'Trash'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    className={`aurora-chip${statusFilter === val ? ' active' : ''}`}
                    onClick={() => setStatusFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="studio-card" style={{ overflow: 'hidden', borderRadius: 16 }}>
                <div style={{ overflowX: 'auto' }}>
                  <table className="glass-table">
                    <thead>
                      <tr>
                        <th>Project</th>
                        <th>Mode</th>
                        <th>Status</th>
                        <th>Folder</th>
                        <th>Canvas</th>
                        <th>Updated</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                            No projects match this search or filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => {
                          const meta = STATUS_META[row.status || 'draft'] || STATUS_META.draft;
                          return (
                            <tr key={row.id}>
                              <td>
                                <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: 13.5 }}>
                                  {row.name}
                                </div>
                                <div style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)', marginTop: 2 }}>
                                  {row.id}
                                </div>
                              </td>
                              <td>{renderModePill(row.mode)}</td>
                              <td>
                                <span
                                  className="badge"
                                  style={{
                                    color: meta.color,
                                    background: 'rgba(255,255,255,0.05)',
                                    borderColor: 'rgba(255,255,255,0.1)',
                                  }}
                                >
                                  <span
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: '50%',
                                      background: meta.color,
                                    }}
                                  />
                                  {meta.label}
                                </span>
                              </td>
                              <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                                {row.folder || '—'}
                              </td>
                              <td style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                {row.formatLabel}
                              </td>
                              <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                                {formatRelativeTime(row.updatedAt)}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', gap: 6 }}>
                                  {row.status === 'deleted' ? (
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() => {
                                        onRestoreProject(row.id);
                                        setTimeout(() => void loadOverview(false), 300);
                                      }}
                                    >
                                      <RotateCcw size={12} /> Restore
                                    </button>
                                  ) : (
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => onOpenProject(row.id)}
                                    >
                                      <ExternalLink size={12} /> Open
                                    </button>
                                  )}
                                  <button
                                    className="btn btn-danger btn-sm"
                                    title="Delete permanently"
                                    onClick={() => {
                                      onPermanentDeleteProject(row.id);
                                      setTimeout(() => void loadOverview(false), 300);
                                    }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Admin Icons & Images Library Studio */}
          {tab === 'assets' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="panel-section" style={{ padding: 18, gap: 14, borderRadius: 18 }}>
                <div className="panel-title">
                  <span style={{ color: 'var(--accent)', fontSize: 11.5 }}>
                    Publish Icon / Logo / Image to User Library
                  </span>
                  <span className="glass-pill" style={{ fontSize: 10 }}>
                    PostgreSQL · media_assets
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(200px, 240px) 1fr',
                    gap: 16,
                    alignItems: 'stretch',
                  }}
                >
                  {/* Interactive Drag & Drop Zone */}
                  <label
                    className={`upload-dropzone${isDraggingFile ? ' dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) ingestAssetFile(file);
                    }}
                  >
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      hidden
                      onChange={handleAssetFilePick}
                    />
                    {assetPreviewUrl ? (
                      <>
                        <div className="asset-preview-well" style={{ height: 78, width: 110 }}>
                          <img
                            src={assetPreviewUrl}
                            alt="Preview"
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          />
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                          Click or drop to replace
                        </span>
                      </>
                    ) : (
                      <>
                        <div
                          className="kpi-icon-badge"
                          style={{ background: 'rgba(154,242,193,0.14)', color: 'var(--accent)' }}
                        >
                          <Upload size={18} />
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                          Drop Icon / Image Here
                        </div>
                        <div className="subtext-meta" style={{ fontSize: 11 }}>
                          PNG, SVG, WEBP, JPG
                        </div>
                      </>
                    )}
                  </label>

                  {/* Asset Metadata Form */}
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                        gap: 12,
                      }}
                    >
                      <div>
                        <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: 5 }}>
                          Asset Name
                        </label>
                        <input
                          className="input"
                          value={assetName}
                          onChange={(e) => setAssetName(e.target.value)}
                          placeholder="e.g. Verified Badge or Sneaker Icon"
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: 5 }}>
                          Category
                        </label>
                        <select
                          className="input"
                          value={assetCategory}
                          onChange={(e) =>
                            setAssetCategory(e.target.value as StudioLibraryAsset['category'])
                          }
                        >
                          <option value="icon">Icon</option>
                          <option value="badge">Badge</option>
                          <option value="image">Image</option>
                          <option value="logo">Logo</option>
                          <option value="background">Background</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: 5 }}>
                          Search Tags
                        </label>
                        <input
                          className="input"
                          value={assetTags}
                          onChange={(e) => setAssetTags(e.target.value)}
                          placeholder="sale, promo, arrow, badge"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: 12, color: assetMsg ? 'var(--accent)' : 'var(--text-muted)', fontWeight: assetMsg ? 600 : 400 }}>
                        {assetMsg || 'Uploaded assets appear instantly in the Editor → Icons & Media panel.'}
                      </div>
                      <button
                        className="btn btn-primary"
                        disabled={uploadingAsset || !assetPreviewUrl || !assetName.trim()}
                        onClick={() => void handleUploadAdminAsset()}
                      >
                        {uploadingAsset ? (
                          <>
                            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Publishing…
                          </>
                        ) : (
                          <>
                            <Upload size={14} /> Publish to Library
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Filter Bar Over Uploaded Assets */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['all', 'icon', 'badge', 'image', 'logo', 'background'].map((cat) => (
                    <button
                      key={cat}
                      className={`aurora-chip${assetFilterCat === cat ? ' active' : ''}`}
                      style={{ textTransform: 'capitalize' }}
                      onClick={() => setAssetFilterCat(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div style={{ position: 'relative', width: 240 }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="Filter icons & tags..."
                    style={{ paddingLeft: 32, borderRadius: 999, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>
              </div>

              {assetsLoading ? (
                <StudioLoadingScreen
                  variant="inline"
                  title="Asset Studio"
                  subtitle="Loading icons, logos & badges from PostgreSQL…"
                  badge="STUDIO LIBRARY"
                  steps={['Querying Assets', 'Decoding Previews', 'Ready']}
                />
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))',
                    gap: 14,
                  }}
                >
                  {filteredAssets.map((item) => (
                    <div
                      key={item.id}
                      className="asset-tile"
                      style={{ padding: 10, gap: 8, alignItems: 'stretch' }}
                    >
                      <div className="asset-preview-well" style={{ height: 96 }}>
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.name}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span className="badge" style={{ textTransform: 'capitalize', fontSize: 10 }}>
                          {item.category}
                        </span>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: 4, color: '#FCA5A5' }}
                          title="Delete asset"
                          onClick={() =>
                            setAdminDialog({
                              kind: 'confirm',
                              title: 'Delete Studio Asset?',
                              message: `Remove "${item.name}" from the PostgreSQL Studio Library?`,
                              confirmLabel: 'Delete Asset',
                              danger: true,
                              onConfirm: () => {
                                void deleteAdminAsset(item.id).then(() => {
                                  setAdminAssets((prev) => prev.filter((a) => a.id !== item.id));
                                  const delMsg = `Deleted "${item.name}" from Studio Library.`;
                                  setAssetMsg(delMsg);
                                  triggerAdminToast(delMsg);
                                });
                              },
                            })
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {item.tags && (
                        <div className="subtext-meta" style={{ fontSize: 10.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          #{item.tags.replace(/,\s*/g, ' #')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Admin Songs & Audio Media Studio Tab */}
          {tab === 'songs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <form
                onSubmit={(e) => void handleUploadSong(e)}
                className="studio-card"
                style={{
                  padding: 22,
                  borderRadius: 18,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(250px, 310px) 1fr',
                  gap: 22,
                  alignItems: 'start',
                }}
              >
                {/* Song Dropzone + Optional Cover Art */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    className={`admin-dropzone${isDraggingSong ? ' is-dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingSong(true);
                    }}
                    onDragLeave={() => setIsDraggingSong(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingSong(false);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) ingestSongAudioFile(dropped);
                    }}
                  >
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
                      hidden
                      id="admin-song-file-input"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) ingestSongAudioFile(f);
                        e.target.value = '';
                      }}
                    />
                    <label
                      htmlFor="admin-song-file-input"
                      style={{
                        cursor: 'pointer',
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          width: 68,
                          height: 68,
                          borderRadius: 16,
                          background: songCoverUrl
                            ? `url(${songCoverUrl}) center/cover`
                            : getCategoryCoverGradient(songIsSfx ? 'sfx' : songCategory),
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 10px 26px rgba(0,0,0,0.45)',
                        }}
                      >
                        {!songCoverUrl && <Music size={28} color="#FFFFFF" />}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {songFileName ? songFileName : 'Drop Song / Audio File Here'}
                      </div>
                      <div className="subtext-meta" style={{ fontSize: 11 }}>
                        {songAudioDataUrl
                          ? `Ready · Duration ${formatSongDuration(songDurationSec)}`
                          : 'MP3 · WAV · OGG · M4A · AAC (max 22MB)'}
                      </div>
                    </label>
                  </div>

                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', width: '100%', fontSize: 11 }}>
                    <ImageIcon size={12} /> {songCoverUrl ? 'Change Album Cover Art' : 'Optional: Add Cover Image'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = () => setSongCoverUrl(String(reader.result || ''));
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                </div>

                {/* Song Metadata Fields */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <div className="display-title" style={{ fontWeight: 800, fontSize: 16.5 }}>
                      Publish Song / Sound FX to Studio Audio Library
                    </div>
                    <div className="subtext-meta" style={{ marginTop: 2 }}>
                      Uploaded MP3 &amp; WAV tracks are saved in PostgreSQL + server audio storage and appear immediately inside every user&rsquo;s Video Editor → Audio tab.
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                        Song Title *
                      </label>
                      <input
                        className="input"
                        value={songTitle}
                        onChange={(e) => setSongTitle(e.target.value)}
                        placeholder="e.g. Summer Vlog Beat"
                        required
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                        Artist / Producer
                      </label>
                      <input
                        className="input"
                        value={songArtist}
                        onChange={(e) => setSongArtist(e.target.value)}
                        placeholder="e.g. CutTool Studio"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 110px', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                        Category / Genre
                      </label>
                      <select
                        className="input"
                        value={songCategory}
                        onChange={(e) => {
                          setSongCategory(e.target.value);
                          setSongIsSfx(e.target.value === 'sfx');
                        }}
                      >
                        <option value="vlog">Vlog / Lifestyle</option>
                        <option value="phonk">Phonk / Viral Edit</option>
                        <option value="chill">Chill / Lo-Fi</option>
                        <option value="cinematic">Cinematic / Promo</option>
                        <option value="romantic">Romantic / Beauty</option>
                        <option value="pop">Pop / Dance</option>
                        <option value="holiday">Holiday / Festive</option>
                        <option value="trending">Trending</option>
                        <option value="sfx">Sound Effect (SFX)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                        Search Tags
                      </label>
                      <input
                        className="input"
                        value={songTags}
                        onChange={(e) => setSongTags(e.target.value)}
                        placeholder="tiktok, upbeat, khmer, promo"
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                        Duration (s)
                      </label>
                      <input
                        className="input"
                        type="number"
                        step={0.1}
                        min={0.5}
                        value={songDurationSec}
                        onChange={(e) => setSongDurationSec(Math.max(0.5, Number(e.target.value) || 10))}
                        style={{ fontFamily: 'var(--mono)' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button type="submit" className="btn btn-primary" disabled={uploadingSong}>
                      {uploadingSong ? (
                        <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      ) : (
                        <Upload size={14} />
                      )}
                      {uploadingSong ? 'Publishing Song…' : 'Publish Song to PostgreSQL'}
                    </button>
                    {songMsg && (
                      <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                        {songMsg}
                      </span>
                    )}
                  </div>
                </div>
              </form>

              {/* Search & Filter Published Songs */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['all', 'vlog', 'phonk', 'chill', 'cinematic', 'romantic', 'pop', 'holiday', 'sfx'].map((cat) => (
                    <button
                      key={cat}
                      className={`aurora-chip${songFilterCat === cat ? ' active' : ''}`}
                      style={{ textTransform: 'capitalize' }}
                      onClick={() => setSongFilterCat(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div style={{ position: 'relative', width: 250 }}>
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
                    className="input"
                    value={songSearch}
                    onChange={(e) => setSongSearch(e.target.value)}
                    placeholder="Search songs or artists…"
                    style={{ paddingLeft: 30, fontSize: 12 }}
                  />
                </div>
              </div>

              {songsLoading ? (
                <StudioLoadingScreen
                  variant="inline"
                  title="Song Library"
                  subtitle="Loading published songs & SFX from PostgreSQL…"
                  badge="STUDIO AUDIO"
                  steps={['Querying studio_songs', 'Verifying Streams', 'Ready']}
                />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                  {filteredSongs.map((song) => {
                    const isPlayingThis = playingSongId === song.id;
                    return (
                      <div
                        key={song.id}
                        className="studio-card"
                        style={{
                          padding: 12,
                          borderRadius: 14,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 11,
                            background: song.coverUrl
                              ? `url(${song.coverUrl}) center/cover`
                              : getCategoryCoverGradient(song.category),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {!song.coverUrl && <Music size={20} color="#FFFFFF" />}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {song.title}
                          </div>
                          <div className="subtext-meta" style={{ fontSize: 11 }}>
                            {song.artist} · {formatSongDuration(song.durationSec)} ·{' '}
                            <span style={{ textTransform: 'capitalize', color: 'var(--accent)' }}>
                              {song.category}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className={isPlayingThis ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ width: 32, height: 32, padding: 0, borderRadius: 999 }}
                          onClick={() => togglePreviewAdminSong(song)}
                          title={isPlayingThis ? 'Pause preview' : 'Play preview'}
                        >
                          {isPlayingThis ? <Pause size={13} /> : <Play size={13} />}
                        </button>

                        <button
                          type="button"
                          className="icon-btn"
                          style={{ color: 'var(--danger)' }}
                          title="Delete song from library"
                          onClick={() =>
                            setAdminDialog({
                              kind: 'confirm',
                              title: `Delete "${song.title}"?`,
                              message: 'This removes the song from PostgreSQL and from every user’s Video Audio Library.',
                              confirmLabel: 'Delete Song',
                              danger: true,
                              onConfirm: () => {
                                if (playingSongId === song.id && adminAudioPreviewRef.current) {
                                  adminAudioPreviewRef.current.pause();
                                  setPlayingSongId(null);
                                }
                                void deleteAdminSong(song.id)
                                  .then(() => {
                                    setAdminSongs((prev) => prev.filter((x) => x.id !== song.id));
                                    triggerAdminToast(`Deleted "${song.title}" from Audio Library.`);
                                    void loadOverview(false);
                                  })
                                  .catch((err) => {
                                    triggerAdminToast(err instanceof Error ? err.message : 'Delete failed.');
                                  });
                              },
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Admin Templates Manager Tab */}
          {tab === 'templates' && (
            <AdminTemplatesTab
              templates={adminTemplates}
              loading={templatesLoading}
              localProjects={localProjects}
              onRefresh={() => void loadAdminTemplates()}
              onTemplateCreated={(created) => {
                setAdminTemplates((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
                void loadOverview(false);
              }}
              onRequestDeleteTemplate={(tpl) =>
                setAdminDialog({
                  kind: 'confirm',
                  title: `Delete template "${tpl.name}"?`,
                  message:
                    'This removes the template from PostgreSQL and hides it from users’ Slides Drawer and Template Gallery.',
                  confirmLabel: 'Delete Template',
                  danger: true,
                  onConfirm: () => {
                    void deleteAdminTemplate(tpl.id)
                      .then(() => {
                        setAdminTemplates((prev) => prev.filter((x) => x.id !== tpl.id));
                        triggerAdminToast(`Deleted template "${tpl.name}".`);
                        void loadOverview(false);
                      })
                      .catch((err) => {
                        triggerAdminToast(err instanceof Error ? err.message : 'Delete failed.');
                      });
                  },
                })
              }
              onToast={triggerAdminToast}
            />
          )}

          {/* AI MCP Server & Agent Hub Tab */}
          {tab === 'mcp' && (
            <AdminMcpTab
              onTemplatePublished={() => {
                void loadAdminTemplates();
                void loadOverview(false);
              }}
              onToast={triggerAdminToast}
            />
          )}

          {/* Export Snapshots Table */}
          {tab === 'exports' && (
            <div className="studio-card" style={{ overflow: 'hidden', borderRadius: 16 }}>
              <div style={{ overflowX: 'auto' }}>
                <table className="glass-table">
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>Project</th>
                      <th>File Name</th>
                      <th>Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exportRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                          No immutable exports yet. Export any design or video (v1, v2) to inspect snapshots here and in pgAdmin.
                        </td>
                      </tr>
                    ) : (
                      exportRows.map((exp) => (
                        <tr key={exp.id}>
                          <td>
                            <span
                              className="badge"
                              style={{
                                color: 'var(--accent)',
                                background: 'rgba(154,242,193,0.14)',
                                fontFamily: 'var(--mono)',
                              }}
                            >
                              v{exp.version}
                            </span>
                          </td>
                          <td style={{ fontWeight: 700 }}>{exp.projectName || exp.projectId}</td>
                          <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
                            {exp.fileName}
                          </td>
                          <td>
                            <span className="badge" style={{ color: 'var(--success)' }}>
                              {exp.status}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                            {new Date(exp.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PostgreSQL & pgAdmin Info Tab */}
          {tab === 'database' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                gap: 18,
              }}
            >
              <div className="panel-section" style={{ padding: 18, gap: 14, borderRadius: 18 }}>
                <div className="panel-title">
                  <span>Live Server &amp; Database Telemetry</span>
                  <Server size={15} color="var(--accent)" />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    ['PostgreSQL Engine', dbConnected ? 'Connected' : 'Disconnected', dbConnected ? 'var(--success)' : 'var(--danger)'],
                    ['Database Name', data?.system.databaseName || 'cuttool_studio', 'var(--accent)'],
                    ['Node.js Runtime', data?.system.nodeVersion || 'N/A', 'var(--text-primary)'],
                    ['Backend Uptime', data ? formatUptime(data.system.uptimeSeconds) : '—', 'var(--accent-secondary)'],
                    ['Admin API Base', API_BASE_URL, 'var(--text-secondary)'],
                  ].map(([k, v, col]) => (
                    <div
                      key={k}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '9px 12px',
                        borderRadius: 10,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.055)',
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{k}</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 700, color: col }}>
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel-section" style={{ padding: 18, gap: 12, borderRadius: 18 }}>
                <div className="panel-title">
                  <span>pgAdmin 4 Quick Queries</span>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '4px 9px' }}
                    onClick={() => {
                      void navigator.clipboard?.writeText(PGADMIN_SQL);
                      setCopiedSql(true);
                      triggerAdminToast('Copied pgAdmin 4 SQL queries to clipboard.');
                      setTimeout(() => setCopiedSql(false), 1800);
                    }}
                  >
                    {copiedSql ? <Check size={12} color="var(--accent)" /> : <Copy size={12} />}
                    {copiedSql ? 'Copied SQL' : 'Copy SQL'}
                  </button>
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: 14,
                    borderRadius: 12,
                    background: 'rgba(6, 9, 15, 0.92)',
                    border: '1px solid rgba(154, 242, 193, 0.18)',
                    fontFamily: 'var(--mono)',
                    fontSize: 11.5,
                    lineHeight: 1.65,
                    color: 'var(--accent)',
                    overflowX: 'auto',
                  }}
                >
                  {PGADMIN_SQL}
                </pre>
              </div>
            </div>
          )}
            </>
          )}
        </div>
      </main>

      {adminDialog && (
        <StudioDialogModal config={adminDialog} onClose={() => setAdminDialog(null)} />
      )}

      {adminToast && (
        <StudioAlertToast
          message={adminToast}
          position="top-right"
          durationMs={3200}
          onDismiss={() => setAdminToast(null)}
        />
      )}
    </div>
  );
};
