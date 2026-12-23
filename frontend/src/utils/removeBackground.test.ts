import { describe, expect, it } from 'vitest';
import { removeBackgroundFromRgba } from './removeBackground';

describe('removeBackgroundFromRgba (Real Pixel Background Removal)', () => {
  it('removes white border background while protecting a colored center subject and interior white highlight', () => {
    // 5x5 image: white background (255,255,255), blue ring at [1..3,1..3], white highlight at center (2,2)
    const w = 5;
    const h = 5;
    const data = new Uint8ClampedArray(w * h * 4);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isRing = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
        if (isRing) {
          data[off] = 40;
          data[off + 1] = 80;
          data[off + 2] = 220;
          data[off + 3] = 255;
        } else {
          data[off] = 255;
          data[off + 1] = 255;
          data[off + 2] = 255;
          data[off + 3] = 255;
        }
      }
    }

    const res = removeBackgroundFromRgba(data, w, h, {
      tolerance: 30,
      softness: 10,
      removeInterior: false,
    });

    expect(res.sampledHex).toBe('#ffffff');
    // Outer corner (0,0) must be transparent
    expect(data[3]).toBe(0);
    // Subject ring pixel (1,1) must remain opaque
    expect(data[(1 * w + 1) * 4 + 3]).toBe(255);
    // Protected interior white highlight (2,2) must stay opaque when removeInterior is false
    expect(data[(2 * w + 2) * 4 + 3]).toBe(255);
    expect(res.removedPercent).toBeGreaterThan(50);
  });

  it('removes interior matching pixels too when removeInterior is enabled', () => {
    const w = 5;
    const h = 5;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isRing = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
        data[off] = isRing ? 20 : 255;
        data[off + 1] = isRing ? 20 : 255;
        data[off + 2] = isRing ? 20 : 255;
        data[off + 3] = 255;
      }
    }

    removeBackgroundFromRgba(data, w, h, {
      tolerance: 25,
      softness: 0,
      removeInterior: true,
    });

    expect(data[3]).toBe(0);
    expect(data[(2 * w + 2) * 4 + 3]).toBe(0);
    expect(data[(1 * w + 1) * 4 + 3]).toBe(255);
  });
});
