import { describe, expect, it } from 'vitest';
import {
  clampCropRect,
  fitAspectCropRect,
  getMaskClipPath,
  mapBlendModeToCanvasOp,
} from './editorCutterHelpers';

describe('editorCutterHelpers — shape masks, blend modes & image crop math', () => {
  it('resolves CSS clip-paths for creative shape masks and blend modes', () => {
    expect(getMaskClipPath('none')).toBeUndefined();
    expect(getMaskClipPath('circle')).toContain('circle(');
    expect(getMaskClipPath('heart')).toContain('polygon(');
    expect(getMaskClipPath('hexagon')).toContain('polygon(');
    expect(getMaskClipPath('star')).toContain('polygon(');

    expect(mapBlendModeToCanvasOp('normal')).toBe('source-over');
    expect(mapBlendModeToCanvasOp('multiply')).toBe('multiply');
    expect(mapBlendModeToCanvasOp('screen')).toBe('screen');
  });

  it('clamps normalized crop rects cleanly within [0, 1]', () => {
    expect(clampCropRect({ x: -0.2, y: 0.9, w: 0.5, h: 0.5 })).toEqual({
      x: 0,
      y: 0.5,
      w: 0.5,
      h: 0.5,
    });
    expect(clampCropRect({ x: 0.4, y: 0.4, w: 0.01, h: 0.01 }, 0.1)).toEqual({
      x: 0.4,
      y: 0.4,
      w: 0.1,
      h: 0.1,
    });
  });

  it('fits centered aspect-ratio crop frames accurately for landscape & portrait images', () => {
    // 16:9 image cropped to 1:1 square
    const sq = fitAspectCropRect(1600, 900, 1);
    const actualAspect = (sq.w * 1600) / (sq.h * 900);
    expect(actualAspect).toBeCloseTo(1, 2);
    expect(sq.x).toBeGreaterThan(0);
    expect(sq.y).toBeGreaterThan(0);

    // Square image cropped to 16:9 widescreen
    const wide = fitAspectCropRect(1000, 1000, 16 / 9);
    expect((wide.w * 1000) / (wide.h * 1000)).toBeCloseTo(16 / 9, 2);
  });
});
