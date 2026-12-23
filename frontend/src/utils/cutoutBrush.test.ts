import { describe, expect, it } from 'vitest';
import {
  applyBrushStroke,
  applyLassoMask,
  applyMagicClickErase,
  isPointInPolygon,
} from './cutoutBrush';

describe('Interactive Cutout Brush, Lasso & Magic Click', () => {
  it('erases painted pixels along a brush stroke and restores them from originalData', () => {
    const w = 12;
    const h = 12;
    const orig = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      orig[i * 4] = 200;
      orig[i * 4 + 1] = 150;
      orig[i * 4 + 2] = 90;
      orig[i * 4 + 3] = 255;
    }
    const target = new Uint8ClampedArray(orig);

    // Erase horizontal stroke across center row y=6
    applyBrushStroke(
      target,
      orig,
      w,
      h,
      [
        { x: 2, y: 6 },
        { x: 9, y: 6 },
      ],
      { mode: 'erase', radius: 2, hardness: 0.9 }
    );

    expect(target[(6 * w + 5) * 4 + 3]).toBe(0);
    expect(target[3]).toBe(255);

    // Now restore center spot with restore brush
    applyBrushStroke(target, orig, w, h, [{ x: 5, y: 6 }], {
      mode: 'restore',
      radius: 2,
      hardness: 1,
    });
    expect(target[(6 * w + 5) * 4 + 3]).toBe(255);
    expect(target[(6 * w + 5) * 4]).toBe(200);
  });

  it('supports freehand lasso erase-inside and keep-inside modes', () => {
    const w = 10;
    const h = 10;
    const orig = new Uint8ClampedArray(w * h * 4).fill(255);
    const poly = [
      { x: 2, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 8 },
      { x: 2, y: 8 },
    ];
    expect(isPointInPolygon(5, 5, poly)).toBe(true);
    expect(isPointInPolygon(0.5, 0.5, poly)).toBe(false);

    // Keep only inside drawn polygon (cuts everything outside)
    const keepTarget = new Uint8ClampedArray(orig);
    applyLassoMask(keepTarget, orig, w, h, poly, 'keep-inside');
    expect(keepTarget[(5 * w + 5) * 4 + 3]).toBe(255);
    expect(keepTarget[3]).toBe(0);

    // Erase only inside drawn polygon
    const eraseTarget = new Uint8ClampedArray(orig);
    applyLassoMask(eraseTarget, orig, w, h, poly, 'erase-inside');
    expect(eraseTarget[(5 * w + 5) * 4 + 3]).toBe(0);
    expect(eraseTarget[3]).toBe(255);
  });

  it('magic-click erases only the clicked enclosed color hole without touching surrounding letters', () => {
    const w = 7;
    const h = 7;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isRing = x >= 1 && x <= 5 && y >= 1 && y <= 5 && !(x >= 2 && x <= 4 && y >= 2 && y <= 4);
        data[off] = isRing ? 220 : 10;
        data[off + 1] = isRing ? 180 : 10;
        data[off + 2] = isRing ? 80 : 10;
        data[off + 3] = 255;
      }
    }

    // Click inside the trapped dark center hole (3,3)
    const erased = applyMagicClickErase(data, w, h, 3, 3, 25);
    expect(erased).toBeGreaterThanOrEqual(9);
    expect(data[(3 * w + 3) * 4 + 3]).toBe(0); // Hole removed
    expect(data[(1 * w + 3) * 4 + 3]).toBe(255); // Gold letter ring preserved
    expect(data[3]).toBe(255); // Outer corner untouched by interior click
  });
});
