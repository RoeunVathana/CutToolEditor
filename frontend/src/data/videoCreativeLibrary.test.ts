import { describe, expect, it } from 'vitest';
import {
  combineStageFilterAndEffect,
  FILTER_PREVIEW_SCENE_SVG,
  formatSongDuration,
  getCategoryCoverGradient,
  getEffectOverlayVisual,
  toggleCreativeFavorite,
  VIDEO_EFFECT_PRESETS,
  VIDEO_FILTER_PRESETS,
  VIDEO_TEXT_TEMPLATES,
  VIDEO_TRANSITION_CATALOG,
} from './videoCreativeLibrary';

describe('videoCreativeLibrary — filters, effects, animations, songs & favorites', () => {
  it('combines stage color filters and video effects cleanly and exposes rich CapCut catalogs', () => {
    expect(combineStageFilterAndEffect('none', 'none')).toBe('none');
    expect(combineStageFilterAndEffect('cinema', 'none')).toContain('contrast');
    const combined = combineStageFilterAndEffect('teal-orange', 'color-invert');
    expect(combined).toContain('sepia');
    expect(combined).toContain('invert(1)');

    expect(VIDEO_TRANSITION_CATALOG.length).toBeGreaterThanOrEqual(28);
    expect(VIDEO_FILTER_PRESETS.length).toBeGreaterThanOrEqual(30);
    expect(VIDEO_EFFECT_PRESETS.length).toBeGreaterThanOrEqual(26);
    expect(VIDEO_TEXT_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    expect(FILTER_PREVIEW_SCENE_SVG.startsWith('data:image/svg+xml')).toBe(true);

    // Every new effect overlay style resolves clean CSS visuals
    expect(getEffectOverlayVisual('letterbox', 'stage')?.style.background).toContain('#000000');
    expect(getEffectOverlayVisual('aurora-glow', 'tile')?.className).toBe('cc-fx-ov-aurora');
    expect(getEffectOverlayVisual('sparkle-dust', 'stage')?.className).toBe('cc-fx-live-sparkle');
    expect(getEffectOverlayVisual('none', 'stage')).toBeNull();
  });

  it('formats song durations as MM:SS and resolves genre cover gradients', () => {
    expect(formatSongDuration(0)).toBe('00:00');
    expect(formatSongDuration(90)).toBe('01:30');
    expect(formatSongDuration(142.4)).toBe('02:22');
    expect(getCategoryCoverGradient('phonk')).toContain('linear-gradient');
  });

  it('toggles creative favorites cleanly without duplicates', () => {
    const added = toggleCreativeFavorite([], 'song:1');
    expect(added).toEqual(['song:1']);
    const removed = toggleCreativeFavorite(added, 'song:1');
    expect(removed).toEqual([]);
  });
});
