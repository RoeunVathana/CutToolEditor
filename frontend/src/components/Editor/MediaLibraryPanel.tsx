import React, { useState } from 'react';
import { Film, Image as ImageIcon, Music, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { MediaAsset } from '../../types/studio';

interface MediaLibraryPanelProps {
  assets: MediaAsset[];
  onUploadAsset: (asset: MediaAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  onAddToProject: (asset: MediaAsset) => void;
}

const ALLOWED_IMAGE = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_AUDIO = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/x-wav'];
const MAX_BYTES = 100 * 1024 * 1024; // 100MB

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  assets,
  onUploadAsset,
  onDeleteAsset,
  onAddToProject,
}) => {
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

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

  const filtered = assets.filter((a) => {
    if (filter !== 'all' && a.kind !== filter) return false;
    if (query && !a.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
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
            placeholder="Search media..."
            style={{ paddingLeft: 26, fontSize: 12, paddingTop: 5, paddingBottom: 5 }}
          />
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          {(['all', 'image', 'video', 'audio'] as const).map((t) => (
            <button
              key={t}
              className={filter === t ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{ flex: 1, fontSize: 10.5, padding: '3px 4px', textTransform: 'capitalize' }}
              onClick={() => setFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
            No uploaded assets yet. Upload PNG, JPG, MP4, MP3, or WAV files to add them to your canvas or timeline.
          </div>
        ) : (
          filtered.map((asset) => (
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
                  className="btn btn-primary"
                  style={{ flex: 1, fontSize: 11, padding: '4px 6px' }}
                  onClick={() => onAddToProject(asset)}
                >
                  <Plus size={12} /> {asset.kind === 'image' ? 'Add to canvas' : 'Add to timeline'}
                </button>
                <button
                  className="btn btn-ghost"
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
    </div>
  );
};
