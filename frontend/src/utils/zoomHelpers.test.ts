import { describe, expect, it } from 'vitest';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  computeFitToViewport,
  computeZoomToSelection,
  stepZoom,
} from './zoomHelpers';

describe('Canvas Zoom & Viewport Helpers', () => {
  it('clamps zoom strictly within 10% (0.1) to 500% (5.0)', () => {
    expect(clampZoom(0.01)).toBe(MIN_ZOOM);
    expect(clampZoom(12)).toBe(MAX_ZOOM);
    expect(clampZoom(1.256)).toBe(1.26);
  });

  it('steps zoom smoothly up and down without overflowing bounds', () => {
    const up = stepZoom(1.0, 'in');
    expect(up).toBeGreaterThan(1.0);
    const down = stepZoom(1.0, 'out');
    expect(down).toBeLessThan(1.0);
    expect(stepZoom(MAX_ZOOM, 'in')).toBe(MAX_ZOOM);
    expect(stepZoom(MIN_ZOOM, 'out')).toBe(MIN_ZOOM);
  });

  it('computes dynamic fit-to-viewport zoom for large canvases', () => {
    const z = computeFitToViewport(1080, 1080, 900, 700);
    expect(z).toBeGreaterThan(0.45);
    expect(z).toBeLessThan(0.75);
  });

  it('computes zoom-to-selection to frame a small portrait clearly', () => {
    const z = computeZoomToSelection(260, 220, 900, 700);
    expect(z).toBeGreaterThan(1.8);
    expect(z).toBeLessThanOrEqual(3.5);
  });
});
