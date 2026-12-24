import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react';
import type { DesignPage } from '../../types/studio';
import {
  SLIDE_DECK_TEMPLATES,
  SLIDE_QUICK_BLOCKS,
  type SlideDeckCategory,
  type SlideDeckTemplate,
  type SlideQuickBlockId,
} from '../../data/slideDeckTemplates';
import {
  STUDIO_TEMPLATES_UPDATED_EVENT,
  fetchStudioTemplates,
  type StudioAdminTemplate,
} from '../../services/apiClient';
import { adminTemplateToSlideDeck } from '../../utils/adminTemplateHelpers';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';

interface SlideTemplatesDrawerProps {
  onApplyFullDeck: (deck: SlideDeckTemplate) => void;
  onInsertSingleSlide: (page: DesignPage, mode: 'add' | 'replace') => void;
  onInsertQuickBlock: (blockId: SlideQuickBlockId) => void;
  onOpenAdminTemplates?: () => void;
  onOpenAiSlideGenerator?: () => void;
}

const DECK_CATEGORIES: SlideDeckCategory[] = [
  'All',
  'Academic & Khmer',
  'Pitch Deck',
  'Marketing',
  'Business',
  'Portfolio',
];

export const SlideTemplatesDrawer: React.FC<SlideTemplatesDrawerProps> = ({
  onApplyFullDeck,
  onInsertSingleSlide,
  onInsertQuickBlock,
  onOpenAdminTemplates,
  onOpenAiSlideGenerator,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SlideDeckCategory>('All');
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [adminTemplates, setAdminTemplates] = useState<StudioAdminTemplate[]>([]);
  const [syncingAdmin, setSyncingAdmin] = useState(false);

  const loadAdminTemplates = useCallback(async () => {
    setSyncingAdmin(true);
    try {
      const res = await fetchStudioTemplates('', 'all', 'all');
      setAdminTemplates(res.templates || []);
    } catch {
      // Keep built-in decks available offline
    } finally {
      setSyncingAdmin(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncFromApi = () => {
      void fetchStudioTemplates('', 'all', 'all')
        .then((res) => {
          if (active) setAdminTemplates(res.templates || []);
        })
        .catch(() => {});
    };
    syncFromApi();
    window.addEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, syncFromApi);
    return () => {
      active = false;
      window.removeEventListener(STUDIO_TEMPLATES_UPDATED_EVENT, syncFromApi);
    };
  }, []);

  const adminDecks = useMemo<SlideDeckTemplate[]>(
    () =>
      adminTemplates
        .filter((t) => Array.isArray(t.pages) && t.pages.length > 0)
        .map((t) => adminTemplateToSlideDeck(t)),
    [adminTemplates]
  );

  const adminDeckIds = useMemo(() => new Set(adminDecks.map((d) => d.id)), [adminDecks]);

  const allDecks = useMemo<SlideDeckTemplate[]>(
    () => [...adminDecks, ...SLIDE_DECK_TEMPLATES],
    [adminDecks]
  );

  const selectedDeck = useMemo(
    () => allDecks.find((d) => d.id === selectedDeckId) || null,
    [allDecks, selectedDeckId]
  );

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDecks.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        (d.badge || '').toLowerCase().includes(q)
      );
    });
  }, [allDecks, query, category]);

  if (selectedDeck) {
    const isAdminDeck = adminDeckIds.has(selectedDeck.id);
    return (
      <div className="slide-drawer-scroll">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ alignSelf: 'flex-start', padding: '4px 8px', fontSize: 11.5 }}
          onClick={() => setSelectedDeckId(null)}
        >
          <ChevronLeft size={13} /> All Slide Decks
        </button>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#F8FAFC', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {selectedDeck.name}
            </div>
            {isAdminDeck && (
              <span className="slide-tpl-inline-admin-pill">ADMIN</span>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            {selectedDeck.pages.length} editable {selectedDeck.width}×{selectedDeck.height} slides · {selectedDeck.category}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          style={{ width: '100%', padding: '8px 12px', fontSize: 12 }}
          onClick={() => onApplyFullDeck(selectedDeck)}
        >
          <Sparkles size={13} /> Apply all {selectedDeck.pages.length} slides
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {selectedDeck.pages.map((pg, idx) => (
            <div key={pg.id} className="slide-tpl-page-card">
              <div className="slide-tpl-preview-well">
                <ProjectMiniPreview
                  width={selectedDeck.width}
                  height={selectedDeck.height}
                  page={pg}
                  maxWidth={218}
                  maxHeight={116}
                />
                <span className="slide-tpl-page-badge">{idx + 1}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 7 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#E2E8F0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pg.name}
                </span>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => onInsertSingleSlide(pg, 'replace')}
                    title="Apply this layout to current slide"
                  >
                    Use
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => onInsertSingleSlide(pg, 'add')}
                    title="Add as a new slide in your deck"
                  >
                    <Plus size={10} /> Add
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="slide-drawer-scroll">
      {/* AI Auto Create Slides Hero Button */}
      {onOpenAiSlideGenerator && (
        <button
          type="button"
          className="btn btn-primary btn-sm"
          style={{
            width: '100%',
            padding: '8px 10px',
            fontSize: 11.5,
            borderRadius: 11,
            background: 'linear-gradient(135deg, #9AF2C1 0%, #7BE7D1 52%, #BCA6FF 100%)',
            color: '#05140E',
            boxShadow: '0 8px 22px rgba(154, 242, 193, 0.24)',
          }}
          onClick={onOpenAiSlideGenerator}
          title="Describe your topic and let AI auto-generate a full multi-slide presentation deck"
        >
          <Sparkles size={13} /> AI Auto Create Slides
        </button>
      )}

      {/* Search + Sync Row */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <Search
            size={13}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search slides & admin templates…"
            style={{ paddingLeft: 30, fontSize: 11.5, height: 32, borderRadius: 10 }}
          />
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0 }}
          title="Refresh Admin Templates from PostgreSQL"
          onClick={() => void loadAdminTemplates()}
        >
          <RefreshCw size={13} style={syncingAdmin ? { animation: 'spin 1s linear infinite' } : undefined} />
        </button>
      </div>

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {DECK_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`slide-cat-chip${category === cat ? ' active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Multi-Slide Decks Section */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span className="slide-drawer-section-label">
            Slide Decks ({filteredDecks.length})
          </span>
          {onOpenAdminTemplates && (
            <button
              type="button"
              className="slide-admin-add-pill"
              onClick={onOpenAdminTemplates}
              title="Open Admin Console to add or publish new templates"
            >
              <Shield size={10} /> + Admin
            </button>
          )}
        </div>

        {filteredDecks.map((deck) => {
          const isAdminDeck = adminDeckIds.has(deck.id);
          return (
            <div
              key={deck.id}
              className="slide-deck-drawer-card"
              onClick={() => setSelectedDeckId(deck.id)}
            >
              <div className="slide-tpl-preview-well">
                <ProjectMiniPreview
                  width={deck.width}
                  height={deck.height}
                  page={deck.pages[0]}
                  maxWidth={218}
                  maxHeight={116}
                />
                <span className="slide-tpl-count-pill">
                  {deck.pages.length} {deck.pages.length === 1 ? 'slide' : 'slides'}
                </span>
                {(deck.badge || isAdminDeck) && (
                  <span className={`slide-tpl-hot-pill${isAdminDeck ? ' is-admin' : ''}`}>
                    {deck.badge || 'ADMIN'}
                  </span>
                )}
              </div>
              <div className="slide-deck-card-footer">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="slide-deck-card-title" title={deck.name}>
                    {deck.name}
                  </div>
                  <div className="slide-deck-card-meta">
                    {deck.category}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm slide-deck-use-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onApplyFullDeck(deck);
                  }}
                  title="Load all slides from this deck"
                >
                  Use Deck
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact 2-Column Quick Slide Blocks */}
      <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="slide-drawer-section-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Layers size={12} color="var(--accent)" /> Quick Slide Blocks
        </div>
        <div className="slide-quick-blocks-grid">
          {SLIDE_QUICK_BLOCKS.map((blk) => (
            <button
              key={blk.id}
              type="button"
              className="slide-quick-block-card"
              onClick={() => onInsertQuickBlock(blk.id)}
              title={`${blk.label} — ${blk.description}`}
            >
              <div className="slide-quick-block-top">
                <span
                  className="slide-quick-block-dot"
                  style={{ background: blk.accent, boxShadow: `0 0 10px ${blk.accent}66` }}
                />
                <Plus size={12} className="slide-quick-block-plus" />
              </div>
              <div className="slide-quick-block-label">{blk.label}</div>
              <div className="slide-quick-block-desc">{blk.description}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
