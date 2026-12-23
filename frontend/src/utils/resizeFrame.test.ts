import { describe, expect, it } from 'vitest';
import { createProjectFromTemplate, TEMPLATE_GALLERY } from '../data/presets';
import { applyFrameResize, computeFitZoom } from './resizeFrame';

describe('Custom Frame Resize Utility', () => {
  it('scales artwork proportionally when resizing from 800x800 to 1600x1600', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    const origLayer = proj.pages[0].layers[0];
    const resized = applyFrameResize(proj.pages, 800, 800, 1600, 1600, 'scale-artwork');
    const nextLayer = resized[0].layers[0];

    expect(nextLayer.width).toBe(origLayer.width * 2);
    expect(nextLayer.height).toBe(origLayer.height * 2);
    expect(nextLayer.x).toBe(origLayer.x * 2);
  });

  it('centers artwork without scaling in center-artwork mode', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    const origLayer = proj.pages[0].layers[0];
    const resized = applyFrameResize(proj.pages, 800, 800, 1000, 800, 'center-artwork');
    const nextLayer = resized[0].layers[0];

    expect(nextLayer.width).toBe(origLayer.width);
    expect(nextLayer.x).toBe(origLayer.x + 100);
    expect(nextLayer.y).toBe(origLayer.y);
  });

  it('leaves layer positions unchanged in canvas-only mode', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    const origLayer = proj.pages[0].layers[0];
    const resized = applyFrameResize(proj.pages, 800, 800, 1200, 628, 'canvas-only');
    expect(resized[0].layers[0].x).toBe(origLayer.x);
    expect(resized[0].layers[0].width).toBe(origLayer.width);
  });

  it('computes sensible fit zoom for large frames like 1920x1080', () => {
    const z = computeFitZoom(1920, 1080);
    expect(z).toBeGreaterThanOrEqual(0.2);
    expect(z).toBeLessThanOrEqual(0.5);
  });
});
