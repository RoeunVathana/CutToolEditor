import { describe, expect, it } from 'vitest';
import {
  applySlideTransitionToAll,
  buildSlideQuickBlockLayers,
  cloneSlideDeckPages,
  createSlideFromLayout,
  formatPresenterTimer,
  SLIDE_DECK_TEMPLATES,
  SLIDE_TRANSITION_OPTIONS,
} from './slideDeckTemplates';

describe('slideDeckTemplates — Canva-style Presentation Decks & Slide Builders', () => {
  it('provides rich multi-slide presentation decks including Khmer + English vintage study deck', () => {
    expect(SLIDE_DECK_TEMPLATES.length).toBeGreaterThanOrEqual(5);
    expect(SLIDE_TRANSITION_OPTIONS.length).toBeGreaterThanOrEqual(6);

    const khmerDeck = SLIDE_DECK_TEMPLATES.find((d) => d.id === 'deck-khmer-vintage');
    expect(khmerDeck).toBeDefined();
    expect(khmerDeck!.pages.length).toBeGreaterThanOrEqual(4);
    expect(khmerDeck!.width).toBe(1280);
    expect(khmerDeck!.height).toBe(720);

    const cloned = cloneSlideDeckPages(khmerDeck!);
    expect(cloned).toHaveLength(khmerDeck!.pages.length);
    expect(cloned[0].id).not.toBe(khmerDeck!.pages[0].id);
  });

  it('builds new slides from layouts and inserts quick slide blocks scaled to canvas dimensions', () => {
    const lecture = createSlideFromLayout('khmer-lecture', 4, 1280, 720);
    expect(lecture.layers.length).toBeGreaterThanOrEqual(4);
    expect(lecture.layers.some((l) => l.text === '4')).toBe(true);

    const kpiSlide = createSlideFromLayout('kpi-metrics', 2, 1280, 720, '#0F172A');
    expect(kpiSlide.layers.length).toBeGreaterThanOrEqual(7);

    const ribbon = buildSlideQuickBlockLayers('ribbon-banner', 1280, 720, 3);
    expect(ribbon).toHaveLength(2);
    expect(ribbon[0].type).toBe('shape');
    expect(ribbon[1].type).toBe('text');
  });

  it('applies slide transitions across all slides and formats presentation timer cleanly', () => {
    const deck = cloneSlideDeckPages(SLIDE_DECK_TEMPLATES[0]);
    const updated = applySlideTransitionToAll(deck, 'zoom');
    expect(updated.every((p) => p.transition === 'zoom')).toBe(true);

    expect(formatPresenterTimer(0)).toBe('00:00');
    expect(formatPresenterTimer(305)).toBe('05:05');
    expect(formatPresenterTimer(659)).toBe('10:59');
  });
});
