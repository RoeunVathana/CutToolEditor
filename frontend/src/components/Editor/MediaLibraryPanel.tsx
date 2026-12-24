import React, { useEffect, useState } from 'react';
import {
  Component,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaAsset } from '../../types/studio';
import { searchStudioAssets, type StudioLibraryAsset } from '../../services/apiClient';
import type { ReusableComponentItem } from '../../utils/processHelpers';
import { generateScannableQrDataUrl } from '../../utils/designerToolkit';

interface MediaLibraryPanelProps {
  assets: MediaAsset[];
  components?: ReusableComponentItem[];
  onUploadAsset: (asset: MediaAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  onAddToProject: (asset: MediaAsset) => void;
  onAddStudioAsset?: (asset: StudioLibraryAsset) => void;
  onInsertComponent?: (comp: ReusableComponentItem) => void;
  onDeleteComponent?: (compId: string) => void;
}

const ALLOWED_IMAGE = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_AUDIO = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/x-wav'];
const MAX_BYTES = 100 * 1024 * 1024; // 100MB

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  assets,
  components = [],
  onUploadAsset,
  onDeleteAsset,
  onAddToProject,
  onAddStudioAsset,
  onInsertComponent,
  onDeleteComponent,
}) => {
  const [sourceTab, setSourceTab] = useState<'studio' | 'components' | 'qr' | 'uploads'>('studio');

  // Built-in Offline Camera-Scannable QR Code Generator
  const [qrText, setQrText] = useState('https://cuttool.studio');
  const [qrDark, setQrDark] = useState('#0F172A');
  const [qrLight, setQrLight] = useState('#FFFFFF');
  const [qrPreview, setQrPreview] = useState('');

  useEffect(() => {
    if (sourceTab !== 'qr') return;
    let active = true;
    void generateScannableQrDataUrl(qrText, qrDark, qrLight)
      .then((url) => {
        if (active) setQrPreview(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sourceTab, qrText, qrDark, qrLight]);

  // Studio (Admin-uploaded PostgreSQL) Icons & Images search state
  const [studioQuery, setStudioQuery] = useState('');
  const [studioCategory, setStudioCategory] = useState<string>('all');
  const [studioAssets, setStudioAssets] = useState<StudioLibraryAsset[]>([]);
  const [studioLoading, setStudioLoading] = useState(true);
  const [studioError, setStudioError] = useState('');

  // Local My Uploads state
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (sourceTab !== 'studio') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setStudioLoading(true);
      setStudioError('');
      void searchStudioAssets(studioQuery, studioCategory)
        .then((res) => {
          if (!cancelled) setStudioAssets(res.assets || []);
        })
        .catch(() => {
          if (!cancelled) setStudioError('Could not load Studio Library from server.');
        })
        .finally(() => {
          if (!cancelled) setStudioLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sourceTab, studioQuery, studioCategory]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_BYTES) {
      setError('File exceeds 100MB limit. Choose a smaller file.');
      return;
    }

    let kind: MediaAsset['kind'] | null = null;
    if (ALLOWED_IMAGE.includes(file.type)) kind = 'image';
    else if (ALLOWED_VIDEO.includes(file.type)) kind = 'video';
    else if (ALLOWED_AUDIO.includes(file.type)) kind = 'audio';

    if (!kind) {
      setError('Unable to upload this file. Please use PNG, JPG, WEBP, SVG, MP4, WEBM, MP3, or WAV.');
      return;
    }

    const url = URL.createObjectURL(file);
    onUploadAsset({
      id: `asset-${Date.now()}`,
      kind,
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      url,
      uploadedAt: new Date().toISOString(),
    });
    e.target.value = '';
  };

  const filteredLocal = assets.filter((a) => {
    if (filter !== 'all' && a.kind !== filter) return false;
    if (query && !a.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Sub-tabs: Icons | UI Kits | QR | Uploads */}
      <div style={{ padding: '8px 8px', borderBottom: '1px solid var(--border)' }}>
        <div className="pill-tabs" style={{ width: '100%' }}>
          <button
            className={`pill-tab${sourceTab === 'studio' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 10, padding: '5px 2px' }}
            onClick={() => setSourceTab('studio')}
          >
            <Sparkles size={10} /> Icons
          </button>
          <button
            className={`pill-tab${sourceTab === 'components' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 10, padding: '5px 2px' }}
            onClick={() => setSourceTab('components')}
          >
            <Component size={10} /> Kits
          </button>
          <button
            className={`pill-tab${sourceTab === 'qr' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 10, padding: '5px 2px' }}
            onClick={() => setSourceTab('qr')}
          >
            <QrCode size={10} /> QR
          </button>
          <button
            className={`pill-tab${sourceTab === 'uploads' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 10, padding: '5px 2px' }}
            onClick={() => setSourceTab('uploads')}
          >
            <Upload size={10} /> Files
          </button>
        </div>
      </div>

      {sourceTab === 'qr' ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="panel-section">
            <div className="panel-title">
              <span style={{ color: 'var(--accent)' }}>Scannable QR Studio</span>
              <span className="badge" style={{ fontSize: 9 }}>HD</span>
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                URL, Telegram, Phone or Text
              </label>
              <input
                className="input"
                value={qrText}
                onChange={(e) => setQrText(e.target.value)}
                placeholder="https://t.me/yourshop"
                style={{ fontSize: 12 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {[
                { label: 'Classic', fg: '#0F172A', bg: '#FFFFFF' },
                { label: 'Mint Dark', fg: '#9AF2C1', bg: '#0B0F19' },
                { label: 'Royal Gold', fg: '#D97706', bg: '#FFFBEB' },
                { label: 'Violet Pop', fg: '#6D28D9', bg: '#F5F3FF' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={
                    qrDark === p.fg && qrLight === p.bg
                      ? 'btn btn-primary btn-sm'
                      : 'btn btn-secondary btn-sm'
                  }
                  style={{ fontSize: 10.5, padding: '4px 5px' }}
                  onClick={() => {
                    setQrDark(p.fg);
                    setQrLight(p.bg);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <label style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                Code
                <input
                  type="color"
                  value={qrDark}
                  onChange={(e) => setQrDark(e.target.value)}
                  style={{ width: 24, height: 22, border: 'none', background: 'transparent' }}
                />
              </label>
              <label style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                BG
                <input
                  type="color"
                  value={qrLight}
                  onChange={(e) => setQrLight(e.target.value)}
                  style={{ width: 24, height: 22, border: 'none', background: 'transparent' }}
                />
              </label>
            </div>

            {qrPreview && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: 10,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.04)',
                }}
              >
                <img
                  src={qrPreview}
                  alt="Generated QR Code"
                  style={{ width: 132, height: 132, borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.45)' }}
                />
              </div>
            )}

            <button
              className="btn btn-primary btn-sm"
              style={{ width: '100%' }}
              disabled={!qrPreview}
              onClick={() => {
                if (!qrPreview) return;
                onAddStudioAsset?.({
                  id: `qr-${Date.now()}`,
                  name: `QR: ${qrText.replace(/^https?:\/\//, '').slice(0, 22) || 'Code'}`,
                  category: 'icon',
                  tags: 'qr,code',
                  mimeType: 'image/png',
                  dataUrl: qrPreview,
                });
              }}
            >
              <Plus size={13} /> Add QR to Canvas
            </button>
          </div>
        </div>
      ) : sourceTab === 'components' ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="subtext-meta" style={{ fontSize: 11 }}>
            1-click reusable components. Right-click any layer → <strong>Save as Component</strong> to add your own.
          </div>
          {components.map((comp) => (
            <div
              key={comp.id}
              className="studio-card"
              style={{
                padding: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {comp.name}
                </div>
                <div className="subtext-meta" style={{ fontSize: 10.5 }}>
                  {comp.category} · {comp.layer.type}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={() => onInsertComponent?.(comp)}
                >
                  <Plus size={11} /> Add
                </button>
                {comp.category === 'Custom' && onDeleteComponent && (
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 4, color: 'var(--danger)' }}
                    title="Delete saved component"
                    onClick={() => onDeleteComponent(comp.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : sourceTab === 'studio' ? (
        <>
          <div
            style={{
              padding: '8px 10px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                className="input"
                value={studioQuery}
                onChange={(e) => setStudioQuery(e.target.value)}
                placeholder="Search icons, badges, images..."
                style={{ paddingLeft: 28, fontSize: 12, paddingTop: 6, paddingBottom: 6 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(['all', 'icon', 'badge', 'image', 'logo'] as const).map((cat) => (
                <button
                  key={cat}
                  className={studioCategory === cat ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{
                    flex: '1 1 auto',
                    fontSize: 10.5,
                    padding: '4px 7px',
                    borderRadius: 999,
                    textTransform: 'capitalize',
                  }}
                  onClick={() => setStudioCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
            {studioLoading ? (
              <div
                style={{
                  padding: '32px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  color: 'var(--text-secondary)',
                  fontSize: 12,
                }}
              >
                <Loader2 size={22} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
                <span>Loading Admin icons &amp; images…</span>
              </div>
            ) : studioError ? (
              <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--danger)' }}>
                {studioError}
              </div>
            ) : studioAssets.length === 0 ? (
              <div style={{ padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                No matching icons or images. Ask Admin to upload more in <strong>Admin Dashboard</strong>!
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {studioAssets.map((item) => (
                  <button
                    key={item.id}
                    className="asset-tile"
                    title={`Click to add "${item.name}" to canvas`}
                    onClick={() => {
                      if (onAddStudioAsset) {
                        onAddStudioAsset(item);
                      } else {
                        onAddToProject({
                          id: item.id,
                          kind: 'image',
                          name: item.name,
                          mimeType: item.mimeType,
                          sizeBytes: item.dataUrl.length,
                          url: item.dataUrl,
                          uploadedAt: item.createdAt || new Date().toISOString(),
                        });
                      }
                    }}
                  >
                    <div className="asset-preview-well">
                      <img
                        src={item.dataUrl}
                        alt={item.name}
                        style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      />
                      <span className="asset-tile-add" aria-hidden="true">
                        <Plus size={12} strokeWidth={2.8} />
                      </span>
                    </div>
                    <div
                      style={{
                        width: '100%',
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        padding: '0 2px',
                      }}
                    >
                      {item.name}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div
            style={{
              padding: '10px 10px 8px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <label className="btn btn-primary" style={{ width: '100%', cursor: 'pointer', fontSize: 12 }}>
              <Upload size={13} /> Upload Image / Video / Audio
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,audio/mpeg,audio/wav"
                hidden
                onChange={handleFileChange}
              />
            </label>

            {error && (
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--danger)',
                  background: 'rgba(243, 140, 140, 0.12)',
                  border: '1px solid rgba(243, 140, 140, 0.3)',
                  borderRadius: 6,
                  padding: '6px 8px',
                }}
              >
                {error}
              </div>
            )}

            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search my uploads..."
                style={{ paddingLeft: 26, fontSize: 12, paddingTop: 5, paddingBottom: 5 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 4 }}>
              {(['all', 'image', 'video', 'audio'] as const).map((t) => (
                <button
                  key={t}
                  className={filter === t ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{ flex: 1, fontSize: 10.5, padding: '3px 4px', textTransform: 'capitalize' }}
                  onClick={() => setFilter(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredLocal.length === 0 ? (
              <div style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                No personal uploads yet. Upload PNG, JPG, MP4, MP3, or WAV files here.
              </div>
            ) : (
              filteredLocal.map((asset) => (
                <div
                  key={asset.id}
                  style={{
                    padding: 8,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {asset.kind === 'image' ? (
                      <img
                        src={asset.url}
                        alt={asset.name}
                        style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 5, flexShrink: 0 }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 5,
                          background: 'var(--bg-elevated)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {asset.kind === 'video' ? (
                          <Film size={16} color="#60A5FA" />
                        ) : asset.kind === 'audio' ? (
                          <Music size={16} color="var(--accent)" />
                        ) : (
                          <ImageIcon size={16} />
                        )}
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {asset.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {asset.kind.toUpperCase()} • {(asset.sizeBytes / 1024).toFixed(0)} KB
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, fontSize: 11, padding: '4px 6px' }}
                      onClick={() => onAddToProject(asset)}
                    >
                      <Plus size={12} /> {asset.kind === 'image' ? 'Add to canvas' : 'Add to timeline'}
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 6px', color: 'var(--danger)' }}
                      title="Delete asset"
                      onClick={() => onDeleteAsset(asset.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
