import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Eye, Search, Star } from 'lucide-react';
import type { TemplateItem } from '../../types/studio';
import { TEMPLATE_GALLERY } from '../../data/presets';
import {
  STUDIO_TEMPLATES_UPDATED_EVENT,
  fetchStudioTemplates,
  type StudioAdminTemplate,
} from '../../services/apiClient';
import { adminTemplateToGalleryItem } from '../../utils/adminTemplateHelpers';
import { CutToolLogo } from '../Brand/CutToolLogo';
import { ProjectMiniPreview } from './ProjectMiniPreview';

interface TemplateGalleryProps {
  favoriteTemplateIds: string[];
  onBack: () => void;
  onUseTemplate: (template: TemplateItem) => void;
  onToggleFavorite: (templateId: string) => void;
}

export const TemplateGallery: React.FC<TemplateGalleryProps> = ({
  favoriteTemplateIds,
  onBack,
  onUseTemplate,
  onToggleFavorite,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [style, setStyle] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'popular' | 'name' | 'favorites'>('popular');
  const [previewTpl, setPreviewTpl] = useState<TemplateItem | null>(null);
  const [adminTemplates, setAdminTemplates] = useState<StudioAdminTemplate[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchStudioTemplates('', 'all', 'all')
        .then((res) => {
          if (active) setAdminTemplates(res.templates || []);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, load);
    };
  }, []);

  const allTemplates = useMemo<TemplateItem[]>(
    () => [
      ...adminTemplates
        .filter((t) => Array.isArray(t.pages) && t.pages.length > 0)
        .map((t) => adminTemplateToGalleryItem(t)),
      ...TEMPLATE_GALLERY,
    ],
    [adminTemplates]
  );

  const categories = ['All', 'Catalog', 'Product Card', 'Social Post', 'Flyer', 'Ad Banner', 'Video Ad'];
  const styles = ['All', 'Minimal', 'Editorial', 'Studio', 'Bold'];

  const filtered = useMemo(() => {
    return allTemplates.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (style !== 'All' && t.style !== style) return false;
      if (sortBy === 'favorites' && !favoriteTemplateIds.includes(t.id)) return false;
      if (
        query &&
        !t.name.toLowerCase().includes(query.toLowerCase()) &&
        !t.description.toLowerCase().includes(query.toLowerCase())
      ) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.popularity - a.popularity;
    });
  }, [allTemplates, category, style, sortBy, query, favoriteTemplateIds]);

  return (
    <div
      className="aurora-backdrop"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <header
        style={{
          height: 64,
          borderBottom: '1px solid var(--border)',
          background: 'rgba(8, 11, 18, 0.84)',
          backdropFilter: 'blur(20px)',
          padding: '0 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Dashboard
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CutToolLogo size={32} />
            <div className="display-title" style={{ fontWeight: 800, fontSize: 17 }}>
              Template <span className="gradient-text">Gallery</span>
            </div>
          </div>
        </div>

        <div style={{ position: 'relative', width: 340 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 13,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search studio templates..."
            style={{ paddingLeft: 36, borderRadius: 999, background: 'rgba(18, 24, 37, 0.88)' }}
          />
        </div>
      </header>

      <div
        style={{
          padding: '12px 28px',
          borderBottom: '1px solid var(--border)',
          background: 'rgba(11, 15, 24, 0.72)',
          backdropFilter: 'blur(14px)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {categories.map((cat) => (
            <button
              key={cat}
              className={`aurora-chip${category === cat ? ' active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            className="input"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            style={{ width: 130 }}
            aria-label="Filter by style"
          >
            {styles.map((s) => (
              <option key={s} value={s}>
                Style: {s}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'popular' | 'name' | 'favorites')}
            style={{ width: 150 }}
            aria-label="Sort templates"
          >
            <option value="popular">Sort: Popular</option>
            <option value="name">Sort: Name</option>
            <option value="favorites">Favorites only</option>
          </select>
        </div>
      </div>

      <main style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
        <div
          style={{
            maxWidth: 1240,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 18,
          }}
        >
          {filtered.map((tpl) => {
            const isFav = favoriteTemplateIds.includes(tpl.id);
            const isAdminTpl = tpl.id.startsWith('tpl-admin-');
            return (
              <div
                key={tpl.id}
                className="studio-card"
                style={{
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  className="project-thumb-wrap"
                  style={{
                    height: 176,
                    background:
                      'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.06), transparent 70%), #0A0E16',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    padding: 12,
                  }}
                >
                  {tpl.pages[0] && (
                    <ProjectMiniPreview
                      width={tpl.width}
                      height={tpl.height}
                      page={tpl.pages[0]}
                      maxWidth={232}
                      maxHeight={150}
                    />
                  )}
                  {isAdminTpl && (
                    <span className="slide-tpl-hot-pill is-admin">ADMIN</span>
                  )}
                  <div className="project-open-overlay">
                    <span className="glass-pill" style={{ color: 'var(--accent)', fontSize: 11 }}>
                      Click to customize template
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleFavorite(tpl.id)}
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: 'rgba(7, 10, 16, 0.78)',
                      backdropFilter: 'blur(8px)',
                      border: '1px solid rgba(255,255,255,0.14)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isFav ? '#F4C56B' : '#e5e7eb',
                    }}
                  >
                    <Star size={14} fill={isFav ? '#F4C56B' : 'none'} />
                  </button>
                </div>

                <div style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="display-title" style={{ fontWeight: 700, fontSize: 14.5 }}>
                      {tpl.name}
                    </span>
                    <span className="badge">{tpl.style}</span>
                  </div>
                  <div className="subtext-card" style={{ flex: 1 }}>
                    {tpl.description}
                  </div>
                  <div className="subtext-meta">
                    {tpl.category} · {tpl.formatLabel}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => setPreviewTpl(tpl)}
                    >
                      <Eye size={13} /> Preview
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => onUseTemplate(tpl)}
                    >
                      Use Template
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {previewTpl && (
        <div className="modal-backdrop" onClick={() => setPreviewTpl(null)}>
          <div
            className="modal-card"
            style={{ width: 520, maxWidth: '95vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700 }}>{previewTpl.name}</div>
              <span className="badge">{previewTpl.formatLabel}</span>
            </div>
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  height: 220,
                  borderRadius: 10,
                  background: previewTpl.pages[0]?.background || '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 16,
                }}
              >
                {previewTpl.pages[0]?.layers.find((l) => l.type === 'image')?.src && (
                  <img
                    src={previewTpl.pages[0].layers.find((l) => l.type === 'image')?.src}
                    alt={previewTpl.name}
                    style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                  />
                )}
              </div>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{previewTpl.description}</p>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Editable fields:{' '}
                {previewTpl.pages[0]?.layers
                  .filter((l) => l.isTemplateField)
                  .map((l) => l.name)
                  .join(', ') || 'All layers'}
              </div>
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-secondary" onClick={() => setPreviewTpl(null)}>
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const chosen = previewTpl;
                  setPreviewTpl(null);
                  onUseTemplate(chosen);
                }}
              >
                Use template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
