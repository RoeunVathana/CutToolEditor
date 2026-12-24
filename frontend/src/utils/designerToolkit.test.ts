import { describe, expect, it } from 'vitest';
import type { DesignPage } from '../types/studio';
import {
  applyHarmonicThemeToPage,
  computeKenBurnsTransform,
  generateScannableQrDataUrl,
  HARMONIC_THEMES,
  reflowPageForFormat,
} from './designerToolkit';

const samplePage: DesignPage = {
  id: 'p1',
  name: 'Product Card',
  background: '#ffffff',
  layers: [
    {
      id: 'bg-card',
      name: 'Card',
      type: 'shape',
      shapeKind: 'rect',
      x: 40,
      y: 40,
      width: 720,
      height: 720,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: '#ffffff',
    },
    {
      id: 'cta',
      name: 'Badge',
      type: 'shape',
      shapeKind: 'pill',
      x: 520,
      y: 80,
      width: 160,
      height: 48,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: '#4f46e5',
    },
    {
      id: 'title',
      name: 'Title',
      type: 'text',
      x: 80,
      y: 500,
      width: 600,
      height: 60,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: 'Studio Promo',
      fontSize: 40,
      fontWeight: 800,
      color: '#111827',
    },
  ],
};

describe('designerToolkit — Magic Resize, Harmonic Themes, QR Codes & Ken Burns motion', () => {
  it('reflows a square design cleanly onto a 9:16 vertical story while preserving layout bounds', () => {
    const story = reflowPageForFormat(samplePage, 800, 800, 1080, 1920, 'IG Story');
    expect(story.name).toBe('IG Story');
    expect(story.layers).toHaveLength(3);
    const title = story.layers.find((l) => l.name === 'Title')!;
    expect(title.x).toBeGreaterThanOrEqual(0);
    expect(title.y).toBeGreaterThan(500);
    expect(title.fontSize).toBe(Math.round(40 * (1080 / 800)));
  });

  it('applies a harmonic designer color theme across canvas background, cards, accents & typography', () => {
    const themed = applyHarmonicThemeToPage(samplePage, HARMONIC_THEMES[2]); // Khmer Royal Gold
    expect(themed.background).toBe(HARMONIC_THEMES[2].canvasBg);
    expect(themed.layers[0].fill).toBe(HARMONIC_THEMES[2].cardFill);
    expect(themed.layers[1].fill).toBe(HARMONIC_THEMES[2].accentFill);
    expect(themed.layers[2].color).toBe(HARMONIC_THEMES[2].headingColor);
  });

  it('generates a real camera-scannable QR code PNG data URL offline', async () => {
    const url = await generateScannableQrDataUrl('https://github.com/RoeunVathana/CutToolEditor');
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(url.length).toBeGreaterThan(200);
  });

  it('computes smooth Ken Burns zoom and pan transforms for video clips', () => {
    expect(computeKenBurnsTransform('zoom-in', 0).scale).toBe(1);
    expect(computeKenBurnsTransform('zoom-in', 1).scale).toBeCloseTo(1.18, 2);
    expect(computeKenBurnsTransform('zoom-out', 1).scale).toBeCloseTo(1, 2);
    expect(computeKenBurnsTransform('pan-left', 0).translateXPercent).toBe(4);
    expect(computeKenBurnsTransform('pan-left', 1).translateXPercent).toBe(-4);
  });
});
