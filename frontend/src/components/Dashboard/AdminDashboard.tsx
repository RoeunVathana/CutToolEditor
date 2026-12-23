import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  History,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ProjectStatus, StudioProject } from '../../types/studio';
import { API_BASE_URL } from '../../services/apiClient';
import { STATUS_META } from '../../services/lifecycleService';
import { formatRelativeTime } from '../../utils/canvasHelpers';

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
  onBack: () => void;
  onOpenProject: (projectId: string) => void;
  onRestoreProject: (projectId: string) => void;
  onPermanentDeleteProject: (projectId: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  localProjects,
  onBack,
  onOpenProject,
  onRestoreProject,
  onPermanentDeleteProject,
}) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'projects' | 'exports' | 'database'>('projects');
  const [statusFilter, setStatusFilter] = useState<string>('all');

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

  const filteredRows = projectRows.filter((r) =>
    statusFilter === 'all' ? true : (r.status || 'draft') === statusFilter
  );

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--bg-app)' }}>
      {/* Admin Top Header */}
      <header
        style={{
          height: 60,
          borderBottom: '1px solid var(--border)',
          background: 'rgba(16, 21, 30, 0.92)',
          backdropFilter: 'blur(12px)',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Studio
          </button>
          <div style={{ width: 1, height: 22, background: 'var(--border)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
                color: '#090C11',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Shield size={16} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>Admin Dashboard</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                CutTool Studio • PostgreSQL &amp; Production Monitor
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="badge"
            style={{
              background: dbConnected ? 'rgba(141, 233, 184, 0.14)' : 'rgba(244, 197, 107, 0.14)',
              color: dbConnected ? 'var(--success)' : 'var(--warning)',
            }}
          >
            <Database size={12} />
            {dbConnected ? `PostgreSQL (${data?.system.databaseName})` : 'Local Fallback'}
          </span>
          <span
            className="badge"
            style={{
              color: data?.system.geminiConfigured ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Sparkles size={12} />
            Gemini: {data?.system.geminiConfigured ? 'Live Key' : 'Demo Mode'}
          </span>
          <button className="btn btn-primary btn-sm" onClick={() => void loadOverview()} disabled={loading}>
            <RefreshCw size={13} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '24px 28px 48px' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {error && (
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'rgba(243, 140, 140, 0.14)',
                border: '1px solid rgba(243, 140, 140, 0.35)',
                color: 'var(--danger)',
                fontSize: 12.5,
              }}
            >
              Admin API Error: {error}
            </div>
          )}

          {/* KPI Metric Cards */}
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
              gap: 14,
            }}
          >
            {[
              { label: 'Total Projects', value: counts.totalProjects, sub: `${counts.activeProjects} active`, color: '#9AF2C1', icon: <FolderOpen size={17} /> },
              { label: 'Completed / Approved', value: counts.completedProjects, sub: 'Ready for delivery', color: '#8DE9B8', icon: <CheckCircle2 size={17} /> },
              { label: 'Immutable Exports', value: counts.totalExports, sub: 'export_snapshots table', color: '#BCA6FF', icon: <Download size={17} /> },
              { label: 'Saved Versions', value: counts.totalVersions, sub: 'project_versions table', color: '#60A5FA', icon: <History size={17} /> },
              { label: 'In Trash', value: counts.trashedProjects, sub: 'Soft-deleted & recoverable', color: '#F38C8C', icon: <Trash2 size={17} /> },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="studio-card"
                style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {kpi.label}
                  </span>
                  <span style={{ color: kpi.color }}>{kpi.icon}</span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: '#FFFFFF' }}>
                  {kpi.value}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{kpi.sub}</div>
              </div>
            ))}
          </section>

          {/* Tabs + Filters */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div className="pill-tabs">
              <button
                className={`pill-tab${tab === 'projects' ? ' active' : ''}`}
                onClick={() => setTab('projects')}
              >
                Projects ({projectRows.length})
              </button>
              <button
                className={`pill-tab${tab === 'exports' ? ' active' : ''}`}
                onClick={() => setTab('exports')}
              >
                Export Snapshots ({exportRows.length})
              </button>
              <button
                className={`pill-tab${tab === 'database' ? ' active' : ''}`}
                onClick={() => setTab('database')}
              >
                <Database size={13} /> PostgreSQL &amp; pgAdmin Info
              </button>
            </div>

            {tab === 'projects' && (
              <select
                className="input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ width: 170 }}
                aria-label="Filter projects by status"
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="editing">Editing</option>
                <option value="in_review">In Review</option>
                <option value="approved">Approved</option>
                <option value="completed">Completed</option>
                <option value="deleted">Trash</option>
              </select>
            )}
          </div>

          {/* Projects Table */}
          {tab === 'projects' && (
            <div className="studio-card" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-surface)', fontSize: 11, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '12px 14px' }}>Project Name</th>
                      <th style={{ padding: '12px 14px' }}>Mode</th>
                      <th style={{ padding: '12px 14px' }}>Status</th>
                      <th style={{ padding: '12px 14px' }}>Folder</th>
                      <th style={{ padding: '12px 14px' }}>Frame</th>
                      <th style={{ padding: '12px 14px' }}>Updated</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                          No projects match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => {
                        const meta = STATUS_META[row.status || 'draft'] || STATUS_META.draft;
                        return (
                          <tr key={row.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                              <div>{row.name}</div>
                              <div style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)' }}>
                                {row.id}
                              </div>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span className="badge" style={{ textTransform: 'capitalize' }}>
                                {row.mode}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span className="badge" style={{ color: meta.color }}>
                                {meta.label}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-secondary)' }}>
                              {row.folder || '—'}
                            </td>
                            <td style={{ padding: '12px 14px', fontFamily: 'var(--mono)', fontSize: 12 }}>
                              {row.formatLabel}
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
                              {formatRelativeTime(row.updatedAt)}
                            </td>
                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                {row.status === 'deleted' ? (
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                      onRestoreProject(row.id);
                                      setTimeout(() => void loadOverview(), 300);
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
                                  onClick={() => {
                                    onPermanentDeleteProject(row.id);
                                    setTimeout(() => void loadOverview(), 300);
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
          )}

          {/* Export Snapshots Table */}
          {tab === 'exports' && (
            <div className="studio-card" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-surface)', fontSize: 11, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '12px 14px' }}>Version</th>
                      <th style={{ padding: '12px 14px' }}>Project</th>
                      <th style={{ padding: '12px 14px' }}>File Name</th>
                      <th style={{ padding: '12px 14px' }}>Status</th>
                      <th style={{ padding: '12px 14px' }}>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exportRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                          No immutable exports yet. Export any design or video (v1, v2) to see records here and in pgAdmin.
                        </td>
                      </tr>
                    ) : (
                      exportRows.map((exp) => (
                        <tr key={exp.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--accent)' }}>
                            Export v{exp.version}
                          </td>
                          <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                            {exp.projectName || exp.projectId}
                          </td>
                          <td style={{ padding: '12px 14px', fontFamily: 'var(--mono)', fontSize: 12 }}>
                            {exp.fileName}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span className="badge" style={{ color: 'var(--success)' }}>
                              {exp.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div className="panel-section">
                <div className="panel-title">
                  <span>Live Server &amp; Database Status</span>
                  <Activity size={14} color="var(--accent)" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px 14px', fontSize: 12.5 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>PostgreSQL Status</span>
                  <span className="badge" style={{ color: dbConnected ? 'var(--success)' : 'var(--danger)' }}>
                    {dbConnected ? 'Connected' : 'Disconnected'}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>Database Name</span>
                  <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                    {data?.system.databaseName || 'cuttool_studio'}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>Node.js Runtime</span>
                  <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                    {data?.system.nodeVersion || 'N/A'}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>Backend Uptime</span>
                  <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                    {data ? `${data.system.uptimeSeconds}s` : '—'}
                  </span>
                </div>
              </div>

              <div className="panel-section">
                <div className="panel-title">Useful pgAdmin 4 SQL Queries</div>
                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 8,
                    background: '#090C11',
                    border: '1px solid var(--border)',
                    fontFamily: 'var(--mono)',
                    fontSize: 11.5,
                    color: 'var(--accent)',
                    overflowX: 'auto',
                  }}
                >{`SELECT id, name, mode, status, format_label, updated_at
FROM projects
ORDER BY updated_at DESC;

SELECT project_id, version, file_name, status, created_at
FROM export_snapshots
ORDER BY created_at DESC;`}</pre>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
