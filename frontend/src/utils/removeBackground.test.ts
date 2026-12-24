import { describe, expect, it } from 'vitest';
import { refineCutoutRgba, removeBackgroundFromRgba } from './removeBackground';

describe('removeBackgroundFromRgba (Real Pixel Background Removal)', () => {
  it('removes white border background while protecting a colored center subject and interior white highlight', () => {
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
    expect(data[3]).toBe(0);
    expect(data[(1 * w + 1) * 4 + 3]).toBe(255);
    expect(data[(2 * w + 2) * 4 + 3]).toBe(255);
    expect(res.removedPercent).toBeGreaterThan(50);
  });

  it('handles rounded-corner transparent margins and gradient backdrops (like starter templates)', () => {
    const w = 8;
    const h = 8;
    const data = new Uint8ClampedArray(w * h * 4);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isCorner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
        const isSubject = x >= 3 && x <= 4 && y >= 3 && y <= 4;
        if (isCorner) {
          // Transparent rounded corner (rgba 0,0,0,0)
          data[off + 3] = 0;
        } else if (isSubject) {
          // Dark indigo shoe subject
          data[off] = 79;
          data[off + 1] = 70;
          data[off + 2] = 229;
          data[off + 3] = 255;
        } else {
          // Soft lavender gradient background (#eef2ff -> #e0e7ff)
          data[off] = 238 - y * 2;
          data[off + 1] = 242 - y * 2;
          data[off + 2] = 255;
          data[off + 3] = 255;
        }
      }
    }

    const res = removeBackgroundFromRgba(data, w, h, {
      tolerance: 42,
      softness: 18,
      removeInterior: false,
    });

    // Background pixel inside rounded edge must now be transparent
    expect(data[(1 * w + 1) * 4 + 3]).toBe(0);
    // Center indigo subject must remain completely opaque
    expect(data[(3 * w + 3) * 4 + 3]).toBe(255);
    expect(res.removedPercent).toBeGreaterThan(75);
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

  it('defringes dark color spill from semi-transparent border pixels on black-background logos', () => {
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isInterior = x >= 3 && x <= 6 && y >= 3 && y <= 6;
        const isFringe = x >= 2 && x <= 7 && y >= 2 && y <= 7 && !isInterior;
        if (isInterior) {
          // Bright gold logo interior
          data[off] = 240;
          data[off + 1] = 200;
          data[off + 2] = 100;
          data[off + 3] = 255;
        } else if (isFringe) {
          // Muddy black-blended anti-aliased fringe pixel
          data[off] = 60;
          data[off + 1] = 50;
          data[off + 2] = 25;
          data[off + 3] = 255;
        } else {
          // Pure black background
          data[off] = 0;
          data[off + 1] = 0;
          data[off + 2] = 0;
          data[off + 3] = 255;
        }
      }
    }

    removeBackgroundFromRgba(data, w, h, {
      tolerance: 35,
      softness: 45,
      removeInterior: true,
      defringe: true,
      edgeSmooth: false,
    });

    // Outer black background must be fully transparent
    expect(data[3]).toBe(0);
    // Fringe pixel should have its red channel lifted away from muddy dark halo toward gold
    const fringeOff = (2 * w + 4) * 4;
    expect(data[fringeOff]).toBeGreaterThan(120);
  });

  it('kills bright cyan/blue ID-photo halo around dark hair using refineCutoutRgba', () => {
    const w = 14;
    const h = 14;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const isHairCore = x >= 4 && x <= 9 && y >= 4 && y <= 9;
        const isCyanHalo = x >= 2 && x <= 11 && y >= 2 && y <= 11 && !isHairCore;
        if (isHairCore) {
          // Natural jet-black hair interior
          data[off] = 24;
          data[off + 1] = 24;
          data[off + 2] = 28;
          data[off + 3] = 255;
        } else if (isCyanHalo) {
          // Contaminated cyan/blue ID backdrop halo pixel around hair
          data[off] = 32;
          data[off + 1] = 195;
          data[off + 2] = 240;
          data[off + 3] = 190;
        } else {
          // Removed transparent background
          data[off + 3] = 0;
        }
      }
    }

    refineCutoutRgba(data, w, h, {
      decontaminate: 90,
      spillSuppression: 95,
      shiftEdgePx: -1,
      featherPx: 1,
      backdropRgb: [0, 174, 239],
    });

    // Inner halo ring pixel (3, 7) must have its cyan/blue excess killed and pulled toward dark hair!
    const haloOff = (7 * w + 3) * 4;
    expect(data[haloOff + 2] - data[haloOff]).toBeLessThan(25);
    expect(data[haloOff + 2]).toBeLessThan(90);
    // Core hair remains completely opaque & natural
    const coreOff = (7 * w + 7) * 4;
    expect(data[coreOff + 3]).toBe(255);
    expect(data[coreOff]).toBeLessThan(40);
  });
});
