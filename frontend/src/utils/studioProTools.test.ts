import { describe, expect, it } from 'vitest';
import type { DesignPage } from '../types/studio';
import {
  DESIGN_STYLE_THEMES,
  applyStyleThemeToPage,
  buildClipColorAdjustCss,
  buildSmartDesignBlock,
  combineCssFilters,
  toggleTimelineMarker,
} from './studioProTools';

describe('studioProTools (Pro Video Grading, Markers, Design Style Shuffle & Smart Blocks)', () => {
  it('builds combined CSS filter strings from per-clip color grading adjustments', () => {
    const css = buildClipColorAdjustCss({
      brightness: 20,
      contrast: 15,
      saturation: -25,
      warmth: 30,
      vignette: 40,
    });
    expect(css).toContain('brightness(1.20)');
    expect(css).toContain('contrast(1.15)');
    expect(css).toContain('saturate(0.75)');
    expect(css).toContain('sepia(0.30)');
    expect(combineCssFilters('none', css)).toBe(css);
  });

  it('adds, sorts, and toggles timeline beat markers cleanly', () => {
    const r1 = toggleTimelineMarker([], 4.2, 'Drop');
    expect(r1.action).toBe('added');
    expect(r1.markers).toHaveLength(1);

    const r2 = toggleTimelineMarker(r1.markers, 1.5, 'Intro');
    expect(r2.markers.map((m) => m.timeSec)).toEqual([1.5, 4.2]);

    const r3 = toggleTimelineMarker(r2.markers, 4.25);
    expect(r3.action).toBe('removed');
    expect(r3.markers).toHaveLength(1);
  });

  it('applies Canva-style color themes to unlocked page layers while respecting locked layers', () => {
    const samplePage: DesignPage = {
      id: 'p1',
      name: 'Card',
      background: '#FFFFFF',
      layers: [
        {
          id: 'bg-card',
          name: 'Card',
          type: 'shape',
          shapeKind: 'rect',
          x: 20,
          y: 20,
          width: 400,
          height: 300,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#EEEEEE',
        },
        {
          id: 'h1',
          name: 'Title',
          type: 'text',
          x: 40,
          y: 40,
          width: 300,
          height: 60,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Hello',
          fontSize: 42,
          color: '#000000',
        },
        {
          id: 'locked-logo',
          name: 'Logo',
          type: 'text',
          x: 40,
          y: 120,
          width: 120,
          height: 30,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: true,
          text: 'LOCKED',
          fontSize: 18,
          color: '#123456',
        },
      ],
    };

    const themed = applyStyleThemeToPage(samplePage, DESIGN_STYLE_THEMES[2]); // Royal Luxury
    expect(themed.background).toBe(DESIGN_STYLE_THEMES[2].background);
    expect(themed.layers[0].fill).toBe(DESIGN_STYLE_THEMES[2].surface);
    expect(themed.layers[1].color).toBe(DESIGN_STYLE_THEMES[2].textPrimary);
    expect(themed.layers[2].color).toBe('#123456'); // locked untouched
  });

  it('builds ready-to-edit smart design blocks centered on canvas', () => {
    const cta = buildSmartDesignBlock('cta-button', 800, 800);
    expect(cta).toHaveLength(2);
    expect(cta[0].type).toBe('shape');
    expect(cta[1].type).toBe('text');

    const glass = buildSmartDesignBlock('glass-card', 1080, 1080);
    expect(glass[0].fillGradient).toContain('rgba(255,255,255');
  });
});
