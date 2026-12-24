import React, { useMemo, useState } from 'react';
import { ChevronLeft, Layers, Plus, Search, Sparkles } from 'lucide-react';
import type { DesignPage } from '../../types/studio';
import {
  SLIDE_DECK_TEMPLATES,
  SLIDE_QUICK_BLOCKS,
  type SlideDeckCategory,
  type SlideDeckTemplate,
  type SlideQuickBlockId,
} from '../../data/slideDeckTemplates';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';

interface SlideTemplatesDrawerProps {
  onApplyFullDeck: (deck: SlideDeckTemplate) => void;
  onInsertSingleSlide: (page: DesignPage, mode: 'add' | 'replace') => void;
  onInsertQuickBlock: (blockId: SlideQuickBlockId) => void;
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
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SlideDeckCategory>('All');
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);

  const selectedDeck = useMemo(
    () => SLIDE_DECK_TEMPLATES.find((d) => d.id === selectedDeckId) || null,
    [selectedDeckId]
  );

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SLIDE_DECK_TEMPLATES.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (selectedDeck) {
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ alignSelf: 'flex-start', padding: '4px 8px', fontSize: 11.5 }}
          onClick={() => setSelectedDeckId(null)}
        >
          <ChevronLeft size={13} /> All Slide Decks
        </button>

        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#F8FAFC' }}>{selectedDeck.name}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            {selectedDeck.pages.length} editable 16:9 slides · {selectedDeck.category}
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
                <ProjectMiniPreview width={selectedDeck.width} height={selectedDeck.height} page={pg} />
                <span className="slide-tpl-page-badge">{idx + 1}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#E2E8F0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pg.name}
                </span>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '3px 7px', fontSize: 10 }}
                    onClick={() => onInsertSingleSlide(pg, 'replace')}
                    title="Apply this layout to current slide"
                  >
                    Use
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '3px 7px', fontSize: 10 }}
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
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Search Bar */}
      <div style={{ position: 'relative' }}>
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
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search presentation templates…"
          style={{ paddingLeft: 30, fontSize: 12 }}
        />
      </div>

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {DECK_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={category === cat ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            style={{ padding: '3px 8px', fontSize: 10.5, borderRadius: 999 }}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Multi-Slide Decks Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Presentation Decks ({filteredDecks.length})
        </div>
        {filteredDecks.map((deck) => (
          <div
            key={deck.id}
            className="slide-deck-drawer-card"
            onClick={() => setSelectedDeckId(deck.id)}
          >
            <div className="slide-tpl-preview-well">
              <ProjectMiniPreview width={deck.width} height={deck.height} page={deck.pages[0]} />
              <span className="slide-tpl-count-pill">{deck.pages.length} slides</span>
              {deck.badge && (
                <span className="slide-tpl-hot-pill">{deck.badge}</span>
              )}
            </div>
            <div style={{ padding: '7px 4px 2px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {deck.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{deck.category}</div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ padding: '4px 8px', fontSize: 10.5, flexShrink: 0 }}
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
        ))}
      </div>

      {/* 1-Click Quick Slide Elements (Ribbon Header, Khmer Notes, KPI Cards, etc.) */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 5 }}>
          <Layers size={12} color="var(--accent)" /> Quick Slide Blocks
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 5 }}>
          {SLIDE_QUICK_BLOCKS.map((blk) => (
            <button
              key={blk.id}
              type="button"
              className="slide-quick-block-btn"
              onClick={() => onInsertQuickBlock(blk.id)}
            >
              <span
                style={{
                  width: 8,
                  height: 28,
                  borderRadius: 99,
                  background: blk.accent,
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#F8FAFC' }}>{blk.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {blk.description}
                </div>
              </div>
              <Plus size={13} color="var(--accent)" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
