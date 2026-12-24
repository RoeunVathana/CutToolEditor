import React, { useMemo, useRef, useState } from 'react';
import {
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DesignPage, StudioProject } from '../../types/studio';
import {
  createAdminTemplate,
  type StudioAdminTemplate,
} from '../../services/apiClient';
import {
  TEMPLATE_BG_SWATCHES,
  TEMPLATE_SIZE_PRESETS,
  buildCustomAdminTemplatePages,
  parseImportedTemplateJson,
} from '../../utils/adminTemplateHelpers';
import { ProjectMiniPreview } from './ProjectMiniPreview';

interface AdminTemplatesTabProps {
  templates: StudioAdminTemplate[];
  loading: boolean;
  localProjects: StudioProject[];
  onRefresh: () => void;
  onTemplateCreated: (template: StudioAdminTemplate) => void;
  onRequestDeleteTemplate: (template: StudioAdminTemplate) => void;
  onToast: (msg: string) => void;
}

const SLIDE_CATEGORIES = [
  'Academic & Khmer',
  'Pitch Deck',
  'Marketing',
  'Business',
  'Portfolio',
];

const DESIGN_CATEGORIES = [
  'Product Card',
  'Catalog',
  'Social Post',
  'Flyer',
  'Ad Banner',
];

const BADGE_OPTIONS = ['ADMIN', 'NEW', 'PRO', 'HOT', 'KHMER'];

export const AdminTemplatesTab: React.FC<AdminTemplatesTabProps> = ({
  templates,
  loading,
  localProjects,
  onRefresh,
  onTemplateCreated,
  onRequestDeleteTemplate,
  onToast,
}) => {
  const [sourceMode, setSourceMode] = useState<'builder' | 'project' | 'json'>('builder');

  // Shared metadata fields
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'slide-deck' | 'design'>('slide-deck');
  const [category, setCategory] = useState('Academic & Khmer');
  const [badge, setBadge] = useState('ADMIN');
  const [description, setDescription] = useState('');

  // Visual builder fields
  const [presetId, setPresetId] = useState('slide-16-9');
  const [bgColor, setBgColor] = useState<string>(TEMPLATE_BG_SWATCHES[1].bg);
  const [accentColor, setAccentColor] = useState<string>(TEMPLATE_BG_SWATCHES[1].accent);
  const [headline, setHeadline] = useState('មេរៀន និង បទបង្ហាញថ្មី');
  const [subtitle, setSubtitle] = useState('Modern Khmer + English presentation layout');
  const [bodyText, setBodyText] = useState(
    '• Editable headings and typography\n• Works in Design Mode & Fullscreen Presenter'
  );
  const [ribbonHeader, setRibbonHeader] = useState(true);
  const [includeSecondSlide, setIncludeSecondSlide] = useState(true);
  const [coverImageUrl, setCoverImageUrl] = useState('');

  // From existing project
  const activeProjects = useMemo(
    () => localProjects.filter((p) => p.status !== 'deleted' && p.pages.length > 0),
    [localProjects]
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    activeProjects[0]?.id || ''
  );

  // From imported JSON
  const [importedPages, setImportedPages] = useState<DesignPage[] | null>(null);
  const [importedDims, setImportedDims] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });
  const [importedFileName, setImportedFileName] = useState('');

  // Preview & library UI state
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [formMsg, setFormMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'slide-deck' | 'design'>('all');

  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset =
    TEMPLATE_SIZE_PRESETS.find((p) => p.id === presetId) || TEMPLATE_SIZE_PRESETS[0];

  const selectedProject = useMemo(
    () => activeProjects.find((p) => p.id === selectedProjectId) || activeProjects[0] || null,
    [activeProjects, selectedProjectId]
  );

  const builderPages = useMemo(
    () =>
      buildCustomAdminTemplatePages({
        headline,
        subtitle,
        bodyText,
        width: selectedPreset.width,
        height: selectedPreset.height,
        background: bgColor,
        accentColor,
        coverImageUrl,
        ribbonHeader,
        includeSecondSlide,
      }),
    [
      headline,
      subtitle,
      bodyText,
      selectedPreset.width,
      selectedPreset.height,
      bgColor,
      accentColor,
      coverImageUrl,
      ribbonHeader,
      includeSecondSlide,
    ]
  );

  const previewData = useMemo(() => {
    if (sourceMode === 'project' && selectedProject) {
      return {
        width: selectedProject.width || 1280,
        height: selectedProject.height || 720,
        pages: selectedProject.pages,
        formatLabel: selectedProject.formatLabel || `${selectedProject.width} × ${selectedProject.height} px`,
      };
    }
    if (sourceMode === 'json' && importedPages && importedPages.length > 0) {
      return {
        width: importedDims.width,
        height: importedDims.height,
        pages: importedPages,
        formatLabel: `${importedDims.width} × ${importedDims.height} px${kind === 'slide-deck' ? ' · Slides' : ''}`,
      };
    }
    return {
      width: selectedPreset.width,
      height: selectedPreset.height,
      pages: builderPages,
      formatLabel: selectedPreset.formatLabel,
    };
  }, [sourceMode, selectedProject, importedPages, importedDims, kind, selectedPreset, builderPages]);

  const safePreviewIdx = Math.min(previewSlideIdx, Math.max(0, previewData.pages.length - 1));
  const currentPreviewPage = previewData.pages[safePreviewIdx] || previewData.pages[0];

  const handleKindSwitch = (nextKind: 'slide-deck' | 'design') => {
    setKind(nextKind);
    const cats = nextKind === 'slide-deck' ? SLIDE_CATEGORIES : DESIGN_CATEGORIES;
    if (!cats.includes(category)) {
      setCategory(cats[0]);
    }
    if (nextKind === 'slide-deck' && presetId !== 'slide-16-9') {
      setPresetId('slide-16-9');
    } else if (nextKind === 'design' && presetId === 'slide-16-9') {
      setPresetId('product-card');
    }
  };

  const handleCoverFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormMsg('Please pick a PNG, JPG, WEBP, or SVG image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setFormMsg('Cover image must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCoverImageUrl(String(reader.result || ''));
      setFormMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleJsonFilePicked = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedTemplateJson(String(reader.result || ''));
        setImportedPages(parsed.pages);
        setImportedDims({ width: parsed.width, height: parsed.height });
        setImportedFileName(file.name);
        if (!name.trim()) setName(parsed.name);
        if (!description.trim()) setDescription(parsed.description);
        setPreviewSlideIdx(0);
        setFormMsg('');
      } catch (err) {
        setFormMsg(err instanceof Error ? err.message : 'Unable to parse template JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setPreviewSlideIdx(0);
    const proj = activeProjects.find((p) => p.id === projectId);
    if (proj) {
      setName(`${proj.name} Template`);
      setDescription(`Published from studio project (${proj.pages.length} slide${proj.pages.length > 1 ? 's' : ''}).`);
      if (proj.width > proj.height) {
        setKind('slide-deck');
        if (!SLIDE_CATEGORIES.includes(category)) setCategory('Business');
      } else {
        setKind('design');
        if (!DESIGN_CATEGORIES.includes(category)) setCategory('Product Card');
      }
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || (sourceMode === 'builder' ? headline.trim() : '');
    if (!trimmedName) {
      setFormMsg('Enter a template name before publishing.');
      return;
    }
    if (!previewData.pages || previewData.pages.length === 0) {
      setFormMsg('Template needs at least 1 slide or page.');
      return;
    }

    setPublishing(true);
    setFormMsg('');
    try {
      const created = await createAdminTemplate({
        name: trimmedName,
        kind,
        category,
        style: 'Studio',
        description:
          description.trim() ||
          `${previewData.pages.length} editable ${kind === 'slide-deck' ? 'slides' : 'pages'} · Admin curated`,
        badge,
        accentColor,
        width: previewData.width,
        height: previewData.height,
        formatLabel: previewData.formatLabel,
        pages: JSON.parse(JSON.stringify(previewData.pages)),
      });
      onTemplateCreated(created);
      onToast(`Published "${created.name}" — now live in Slides Drawer & Template Gallery!`);
      setName('');
      setDescription('');
      setImportedFileName('');
      setImportedPages(null);
      setPreviewSlideIdx(0);
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : 'Failed to publish template.');
    } finally {
      setPublishing(false);
    }
  };

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (filterKind !== 'all' && tpl.kind !== filterKind) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.badge.toLowerCase().includes(q)
      );
    });
  }, [templates, search, filterKind]);

  const categoryChoices = kind === 'slide-deck' ? SLIDE_CATEGORIES : DESIGN_CATEGORIES;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(360px, 460px) minmax(0, 1fr)',
        gap: 20,
        alignItems: 'start',
      }}
    >
      {/* Left: Publish New Template Studio */}
      <form
        onSubmit={(e) => void handlePublish(e)}
        className="panel-section"
        style={{
          padding: 18,
          borderRadius: 18,
          gap: 14,
          background: 'rgba(13, 18, 29, 0.92)',
          border: '1px solid rgba(154, 242, 193, 0.18)',
        }}
      >
        <div className="panel-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <LayoutTemplate size={15} color="var(--accent)" /> Publish Studio Template
          </span>
          <span className="badge" style={{ color: 'var(--accent)', fontSize: 10 }}>
            Live Sync
          </span>
        </div>

        {/* 3 Source Modes */}
        <div className="pill-tabs" style={{ width: '100%' }}>
          <button
            type="button"
            className={`pill-tab${sourceMode === 'builder' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => {
              setSourceMode('builder');
              setPreviewSlideIdx(0);
              setFormMsg('');
            }}
          >
            <Sparkles size={12} /> Visual Builder
          </button>
          <button
            type="button"
            className={`pill-tab${sourceMode === 'project' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => {
              setSourceMode('project');
              setPreviewSlideIdx(0);
              setFormMsg('');
              if (selectedProject && !name.trim()) {
                handleSelectProject(selectedProject.id);
              }
            }}
          >
            <FolderOpen size={12} /> From Project
          </button>
          <button
            type="button"
            className={`pill-tab${sourceMode === 'json' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => {
              setSourceMode('json');
              setPreviewSlideIdx(0);
              setFormMsg('');
            }}
          >
            <FileJson size={12} /> Import JSON
          </button>
        </div>

        {/* Live Slide Preview */}
        <div
          style={{
            borderRadius: 14,
            background: 'radial-gradient(circle at 50% 0%, rgba(154, 242, 193, 0.08), rgba(7, 10, 18, 0.92))',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 9,
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: 'var(--text-muted)' }}>
            <span style={{ fontWeight: 700, color: '#CBD5E1' }}>
              LIVE PREVIEW · {previewData.width} × {previewData.height}px
            </span>
            <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}>
              {previewData.pages.length} slide{previewData.pages.length > 1 ? 's' : ''}
            </span>
          </div>

          {currentPreviewPage ? (
            <ProjectMiniPreview
              width={previewData.width}
              height={previewData.height}
              page={currentPreviewPage}
              maxWidth={360}
              maxHeight={184}
            />
          ) : (
            <div style={{ padding: '26px 12px', fontSize: 12, color: 'var(--text-muted)' }}>
              Choose a project or JSON file to preview slides.
            </div>
          )}

          {previewData.pages.length > 1 && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
              {previewData.pages.map((pg, idx) => (
                <button
                  key={pg.id || idx}
                  type="button"
                  className={idx === safePreviewIdx ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{ padding: '2px 8px', fontSize: 10.5 }}
                  onClick={() => setPreviewSlideIdx(idx)}
                >
                  Slide {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Source-Specific Controls */}
        {sourceMode === 'project' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="field-label">Select Existing Studio Project</label>
            {activeProjects.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                No active studio projects found. Create a deck in Design Mode first or use Visual Builder.
              </div>
            ) : (
              <select
                className="input"
                value={selectedProject?.id || ''}
                onChange={(e) => handleSelectProject(e.target.value)}
              >
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.pages.length} slide{p.pages.length > 1 ? 's' : ''} · {p.width}×{p.height})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {sourceMode === 'json' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              ref={jsonFileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                handleJsonFilePicked(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', padding: '12px 14px', borderStyle: 'dashed' }}
              onClick={() => jsonFileInputRef.current?.click()}
            >
              <Upload size={14} />
              {importedFileName ? `Loaded: ${importedFileName}` : 'Choose .cuttool.json Project / Template File'}
            </button>
          </div>
        )}

        {sourceMode === 'builder' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Size Presets */}
            <div>
              <label className="field-label">Canvas Size Preset</label>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                {TEMPLATE_SIZE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={presetId === preset.id ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                    style={{ padding: '4px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      setPresetId(preset.id);
                      handleKindSwitch(preset.kind);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Palette Swatches */}
            <div>
              <label className="field-label">Theme Palette</label>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 5 }}>
                {TEMPLATE_BG_SWATCHES.map((sw) => {
                  const active = bgColor === sw.bg;
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.label}
                      onClick={() => {
                        setBgColor(sw.bg);
                        setAccentColor(sw.accent);
                      }}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: sw.bg,
                        border: active ? '2px solid #9AF2C1' : '1px solid rgba(255,255,255,0.22)',
                        boxShadow: active ? '0 0 0 3px rgba(154,242,193,0.22)' : 'none',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          right: 0,
                          bottom: 0,
                          width: 10,
                          height: 10,
                          background: sw.accent,
                          borderTopLeftRadius: 5,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="field-label">Slide Headline (Khmer / EN)</label>
              <input
                className="input"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. The Babylonians / បទបង្ហាញថ្មី"
              />
            </div>

            <div>
              <label className="field-label">Subtitle</label>
              <input
                className="input"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short sub-heading for slide 1"
              />
            </div>

            <div>
              <label className="field-label">Body / Bullet Points</label>
              <textarea
                className="input"
                rows={2}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Add editable bullet points..."
                style={{ resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#CBD5E1', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={ribbonHeader}
                  onChange={(e) => setRibbonHeader(e.target.checked)}
                />
                Ribbon Title Banner
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#CBD5E1', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeSecondSlide}
                  onChange={(e) => setIncludeSecondSlide(e.target.checked)}
                />
                Include 2nd Content Slide
              </label>
            </div>

            {/* Optional Cover Image */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleCoverFilePicked(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => coverFileInputRef.current?.click()}
              >
                <ImageIcon size={13} /> {coverImageUrl ? 'Change Cover Image' : 'Add Cover Image (Optional)'}
              </button>
              {coverImageUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => setCoverImageUrl('')}
                >
                  <X size={13} /> Remove
                </button>
              )}
            </div>
          </div>
        )}

        {/* Metadata Inputs */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label className="field-label">Template Display Name *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Khmer School Lecture Deck 2026"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="field-label">Template Type</label>
              <select
                className="input"
                value={kind}
                onChange={(e) => handleKindSwitch(e.target.value as 'slide-deck' | 'design')}
              >
                <option value="slide-deck">Slide Deck (Slides Drawer)</option>
                <option value="design">Design Template (Gallery)</option>
              </select>
            </div>
            <div>
              <label className="field-label">Category</label>
              <select
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categoryChoices.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: 8 }}>
            <div>
              <label className="field-label">Badge</label>
              <select className="input" value={badge} onChange={(e) => setBadge(e.target.value)}>
                {BADGE_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Short Description</label>
              <input
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown on template cards..."
              />
            </div>
          </div>
        </div>

        {formMsg && (
          <div
            style={{
              padding: '8px 11px',
              borderRadius: 10,
              background: 'rgba(248, 113, 113, 0.14)',
              border: '1px solid rgba(248, 113, 113, 0.35)',
              color: '#FCA5A5',
              fontSize: 12,
            }}
          >
            {formMsg}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={publishing}
          style={{ width: '100%', padding: '10px 14px', fontSize: 13 }}
        >
          {publishing ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Plus size={15} />}
          {publishing ? 'Publishing to PostgreSQL…' : 'Publish Template to Studio'}
        </button>
      </form>

      {/* Right: Published Templates Library */}
      <div className="panel-section" style={{ padding: 18, borderRadius: 18, gap: 14 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Layers size={15} color="var(--accent)" /> Published Templates ({filteredTemplates.length})
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
              Stored in PostgreSQL <code style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}>studio_templates</code> and instantly available in every editor&apos;s Slides drawer &amp; Template Gallery.
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={12} style={loading ? { animation: 'spin 1s linear infinite' } : undefined} />
            Refresh
          </button>
        </div>

        {/* Search + Kind Filter */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search published templates…"
              style={{ paddingLeft: 32, borderRadius: 999 }}
            />
          </div>
          {(['all', 'slide-deck', 'design'] as const).map((fk) => (
            <button
              key={fk}
              type="button"
              className={filterKind === fk ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
              style={{ borderRadius: 999 }}
              onClick={() => setFilterKind(fk)}
            >
              {fk === 'all' ? 'All' : fk === 'slide-deck' ? 'Slide Decks' : 'Design'}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        {loading && templates.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            Loading studio templates…
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div
            style={{
              padding: '38px 20px',
              textAlign: 'center',
              borderRadius: 14,
              border: '1px dashed rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.02)',
            }}
          >
            <LayoutTemplate size={28} color="var(--accent)" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 700, fontSize: 14, color: '#F8FAFC' }}>
              No Admin Templates Published Yet
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, maxWidth: 380, marginInline: 'auto' }}>
              Use the Visual Builder on the left, pick any existing Studio Project, or import a `.cuttool.json` file to publish your first template to all users.
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
              gap: 12,
            }}
          >
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="studio-card"
                style={{
                  padding: 10,
                  borderRadius: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    height: 124,
                    borderRadius: 10,
                    background: 'rgba(6, 9, 16, 0.85)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {tpl.pages[0] && (
                    <ProjectMiniPreview
                      width={tpl.width}
                      height={tpl.height}
                      page={tpl.pages[0]}
                      maxWidth={210}
                      maxHeight={112}
                    />
                  )}
                  <span className="slide-tpl-hot-pill">{tpl.badge || 'ADMIN'}</span>
                  <span className="slide-tpl-count-pill">
                    {tpl.pages.length} {tpl.pages.length === 1 ? 'slide' : 'slides'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      color: '#F8FAFC',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={tpl.name}
                  >
                    {tpl.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {tpl.category} · {tpl.width}×{tpl.height}
                  </div>
                  {tpl.description && (
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {tpl.description}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span className="badge" style={{ fontSize: 10 }}>
                    {tpl.kind === 'slide-deck' ? 'Slide Deck' : 'Design'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--danger)', padding: '4px 8px', fontSize: 11 }}
                    onClick={() => onRequestDeleteTemplate(tpl)}
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
