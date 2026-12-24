import React, { useMemo, useState } from 'react';
import {
  Check,
  Languages,
  Layers,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { DesignPage, StudioProject } from '../../types/studio';
import {
  generateAiSlideDeck,
  type AiSlideDeckOutlineResponse,
  type AiSlideThemeId,
} from '../../services/apiClient';
import {
  AI_SLIDE_SAMPLE_PROMPTS,
  AI_SLIDE_THEMES,
  buildDesignPagesFromAiOutline,
  buildProjectFromAiSlideDeck,
} from '../../utils/aiSlideDeckBuilder';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';

interface AISlideGeneratorModalProps {
  initialPrompt?: string;
  mode: 'editor' | 'dashboard';
  onClose: () => void;
  onApplyToEditor?: (pages: DesignPage[], title: string, insertMode: 'replace' | 'append') => void;
  onCreateNewDeckProject?: (project: StudioProject) => void;
}

export const AISlideGeneratorModal: React.FC<AISlideGeneratorModalProps> = ({
  initialPrompt = '',
  mode,
  onClose,
  onApplyToEditor,
  onCreateNewDeckProject,
}) => {
  const [prompt, setPrompt] = useState(
    initialPrompt || AI_SLIDE_SAMPLE_PROMPTS[0].prompt
  );
  const [slideCount, setSlideCount] = useState(5);
  const [language, setLanguage] = useState<'auto' | 'en' | 'khmer-en'>('auto');
  const [selectedTheme, setSelectedTheme] = useState<'auto' | AiSlideThemeId>('auto');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [outline, setOutline] = useState<AiSlideDeckOutlineResponse | null>(null);
  const [activeThemeOverride, setActiveThemeOverride] = useState<AiSlideThemeId | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);

  const effectiveThemeId: AiSlideThemeId =
    activeThemeOverride ||
    (selectedTheme !== 'auto' ? selectedTheme : outline?.recommendedThemeId || 'obsidian-aurora');

  const previewPages = useMemo<DesignPage[]>(() => {
    if (!outline) return [];
    return buildDesignPagesFromAiOutline(outline, effectiveThemeId);
  }, [outline, effectiveThemeId]);

  const safeIdx = Math.min(previewIdx, Math.max(0, previewPages.length - 1));
  const activePreviewPage = previewPages[safeIdx] || previewPages[0];

  const handleGenerate = async (overrideOpts?: {
    prompt?: string;
    slideCount?: number;
    language?: 'auto' | 'en' | 'khmer-en';
    themeId?: 'auto' | AiSlideThemeId;
  }) => {
    const p = (overrideOpts?.prompt ?? prompt).trim();
    if (!p) {
      setError('Type a topic or prompt to generate slides.');
      return;
    }
    const sc = overrideOpts?.slideCount ?? slideCount;
    const lang = overrideOpts?.language ?? language;
    const th = overrideOpts?.themeId ?? selectedTheme;

    setGenerating(true);
    setError('');
    try {
      const data = await generateAiSlideDeck({
        prompt: p,
        slideCount: sc,
        language: lang,
        themeId: th,
      });
      setOutline(data);
      setActiveThemeOverride(th !== 'auto' ? th : data.recommendedThemeId);
      setPreviewIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Slide Generator.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-spring"
        style={{
          width: 960,
          maxWidth: '96vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background:
              'linear-gradient(95deg, rgba(154,242,193,0.12) 0%, rgba(188,166,255,0.14) 55%, rgba(11,15,25,0.92) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
                color: '#06120B',
                display: 'grid',
                placeItems: 'center',
                boxShadow: '0 6px 18px rgba(154,242,193,0.32)',
              }}
            >
              <Wand2 size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15.5, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 8 }}>
                AI Auto Slide Generator
                <span className="badge" style={{ color: '#9AF2C1', fontSize: 10, fontFamily: 'var(--mono)' }}>
                  16:9 · KHMER &amp; EN
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 1 }}>
                Describe your topic — CutTool AI designs a complete multi-slide deck with cover, KPI cards, comparison, roadmap &amp; speaker notes.
              </div>
            </div>
          </div>

          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {/* Main 2-Column Body */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'minmax(320px, 390px) minmax(0, 1fr)',
          }}
        >
          {/* Left Column: Prompt + Controls */}
          <div
            style={{
              padding: 18,
              borderRight: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              background: 'rgba(10, 14, 24, 0.72)',
            }}
          >
            <div>
              <label className="prop-field-label">
                <span>What should your slides be about?</span>
                <span style={{ fontSize: 10, color: 'var(--accent)' }}>Prompt → Deck</span>
              </label>
              <textarea
                className="input"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleGenerate();
                  }
                }}
                placeholder="e.g. Create a 5-slide Khmer & English presentation about Angkor Wat history, or a startup pitch deck for my new app..."
                style={{ resize: 'vertical', lineHeight: 1.5 }}
              />
            </div>

            {/* 1-Click Sample Prompts */}
            <div>
              <div className="prop-field-label">Quick Inspiration Prompts</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {AI_SLIDE_SAMPLE_PROMPTS.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={generating}
                    onClick={() => {
                      setPrompt(sp.prompt);
                      setSlideCount(sp.slides);
                      setLanguage(sp.language);
                      setSelectedTheme(sp.themeId);
                      void handleGenerate({
                        prompt: sp.prompt,
                        slideCount: sp.slides,
                        language: sp.language,
                        themeId: sp.themeId,
                      });
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '7px 10px',
                      borderRadius: 9,
                      background: 'rgba(255,255,255,0.035)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      color: '#E2E8F0',
                      fontSize: 11.5,
                      fontWeight: 600,
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sp.label}
                    </span>
                    <span style={{ fontSize: 9, fontFamily: 'var(--mono)', fontWeight: 800, color: '#9AF2C1', flexShrink: 0 }}>
                      {sp.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Slide Count + Language */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="prop-field-label">Slides</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[3, 5, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={slideCount === n ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      style={{ flex: 1, padding: '5px 0', fontSize: 11.5 }}
                      onClick={() => setSlideCount(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="prop-field-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Languages size={11} /> Language
                  </span>
                </label>
                <select
                  className="input"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'auto' | 'en' | 'khmer-en')}
                >
                  <option value="auto">Auto Detect</option>
                  <option value="en">English</option>
                  <option value="khmer-en">Khmer + EN (ខ្មែរ)</option>
                </select>
              </div>
            </div>

            {/* Visual Theme Picker */}
            <div>
              <label className="prop-field-label">
                <span>Slide Visual Style</span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Switch live anytime</span>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {AI_SLIDE_THEMES.map((th) => {
                  const isActive = outline
                    ? effectiveThemeId === th.id
                    : selectedTheme === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        setSelectedTheme(th.id);
                        if (outline) setActiveThemeOverride(th.id);
                      }}
                      style={{
                        padding: '6px 7px',
                        borderRadius: 10,
                        background: isActive ? 'rgba(154,242,193,0.14)' : 'rgba(255,255,255,0.035)',
                        border: isActive
                          ? '1.5px solid #9AF2C1'
                          : '1px solid rgba(255,255,255,0.09)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <span
                          style={{
                            width: 18,
                            height: 12,
                            borderRadius: 4,
                            background: th.bg,
                            border: '1px solid rgba(255,255,255,0.25)',
                          }}
                        />
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 99,
                            background: th.accent,
                          }}
                        />
                        {isActive && <Check size={11} color="#9AF2C1" style={{ marginLeft: 'auto' }} />}
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#E2E8F0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {th.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(248,113,113,0.14)', color: '#FCA5A5', fontSize: 12 }}>
                {error}
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 14px', fontSize: 13 }}
              disabled={generating || !prompt.trim()}
              onClick={() => void handleGenerate()}
            >
              {generating ? (
                <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Sparkles size={15} />
              )}
              {generating
                ? 'Designing Your Slide Deck…'
                : outline
                  ? 'Regenerate Slides'
                  : `Generate ${slideCount} Slides with AI`}
            </button>
          </div>

          {/* Right Column: Live Multi-Slide Preview & Apply */}
          <div
            style={{
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              background: 'radial-gradient(circle at 50% 0%, rgba(154,242,193,0.07), rgba(7,10,18,0.95))',
            }}
          >
            {!outline || previewPages.length === 0 ? (
              <div
                style={{
                  flex: 1,
                  minHeight: 360,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  gap: 12,
                  padding: 24,
                  borderRadius: 16,
                  border: '1px dashed rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.02)',
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 18,
                    background: 'linear-gradient(135deg, rgba(154,242,193,0.2), rgba(188,166,255,0.22))',
                    border: '1px solid rgba(154,242,193,0.35)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#9AF2C1',
                  }}
                >
                  <Presentation size={26} />
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#F8FAFC' }}>
                  {generating ? 'Building your editable 16:9 presentation…' : 'Ready to Auto-Create Your Slides'}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 380, lineHeight: 1.55 }}>
                  Enter any prompt on the left (or click an inspiration example) to generate a complete presentation deck with varied layouts, Khmer/EN typography, transitions, and speaker notes.
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF' }}>{outline.deckTitle}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {previewPages.length} editable 1280×720 slides · Engine:{' '}
                      <span style={{ color: '#9AF2C1', fontWeight: 700 }}>
                        {outline.source === 'gemini' ? 'Gemini 2.5 Flash' : 'CutTool Smart Slide AI'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleGenerate()}
                    disabled={generating}
                  >
                    <RefreshCw size={12} style={generating ? { animation: 'spin 1s linear infinite' } : undefined} />
                    Regenerate
                  </button>
                </div>

                {/* Big Live Miniature Preview of Selected Slide */}
                <div
                  style={{
                    borderRadius: 16,
                    padding: 14,
                    background: 'rgba(5, 8, 15, 0.9)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  {activePreviewPage && (
                    <ProjectMiniPreview
                      width={1280}
                      height={720}
                      page={activePreviewPage}
                      maxWidth={490}
                      maxHeight={276}
                    />
                  )}
                  <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#CBD5E1' }}>
                    <span style={{ fontWeight: 700 }}>
                      Slide {safeIdx + 1} of {previewPages.length}: {activePreviewPage?.name}
                    </span>
                    <span style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: '#9AF2C1' }}>
                      {outline.slides[safeIdx]?.layout.toUpperCase()}
                    </span>
                  </div>
                  {activePreviewPage?.notes && (
                    <div
                      style={{
                        width: '100%',
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        background: 'rgba(255,255,255,0.03)',
                        borderRadius: 8,
                        padding: '6px 9px',
                      }}
                    >
                      <strong style={{ color: '#9AF2C1' }}>Notes:</strong> {activePreviewPage.notes}
                    </div>
                  )}
                </div>

                {/* Clickable Filmstrip of All Generated Slides */}
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                  {previewPages.map((pg, idx) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => setPreviewIdx(idx)}
                      style={{
                        position: 'relative',
                        padding: 4,
                        borderRadius: 10,
                        background: idx === safeIdx ? 'rgba(154,242,193,0.12)' : 'rgba(255,255,255,0.03)',
                        border: idx === safeIdx ? '2px solid #9AF2C1' : '1px solid rgba(255,255,255,0.1)',
                        flexShrink: 0,
                      }}
                    >
                      <ProjectMiniPreview width={1280} height={720} page={pg} maxWidth={112} maxHeight={64} />
                      <span className="presenter-strip-num">{idx + 1}</span>
                    </button>
                  ))}
                </div>

                {/* Apply Action Bar */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 4 }}>
                  {mode === 'editor' && onApplyToEditor && (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ flex: '1 1 180px' }}
                        onClick={() => {
                          onApplyToEditor(previewPages, outline.deckTitle, 'replace');
                          onClose();
                        }}
                      >
                        <Sparkles size={14} /> Use All {previewPages.length} Slides
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          onApplyToEditor(previewPages, outline.deckTitle, 'append');
                          onClose();
                        }}
                      >
                        <Plus size={14} /> Append to Deck
                      </button>
                    </>
                  )}
                  {onCreateNewDeckProject && (
                    <button
                      type="button"
                      className={mode === 'dashboard' ? 'btn btn-primary' : 'btn btn-secondary'}
                      style={mode === 'dashboard' ? { flex: 1 } : undefined}
                      onClick={() => {
                        const proj = buildProjectFromAiSlideDeck(outline, effectiveThemeId);
                        onCreateNewDeckProject(proj);
                        onClose();
                      }}
                    >
                      <Layers size={14} /> Open as New Presentation →
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
