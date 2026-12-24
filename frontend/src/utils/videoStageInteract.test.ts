import { describe, expect, it } from 'vitest';
import {
  computeScaleFromCornerDrag,
  resolveCaptionPositionFromYPercent,
  resolveOverlayCenterPercent,
  snapAngleDegrees,
  snapStagePosition,
  snapVideoOffset,
} from './videoStageInteract';

describe('videoStageInteract — interactive Video Monitor stage controls', () => {
  it('resolves overlay center positions from explicit coordinates or preset anchors', () => {
    expect(resolveOverlayCenterPercent({ overlayPlacement: 'top-right', overlaySrc: 'x' })).toEqual({
      xPct: 83,
      yPct: 20,
    });
    expect(resolveOverlayCenterPercent({ overlayPlacement: 'center' })).toEqual({
      xPct: 50,
      yPct: 50,
    });
    expect(
      resolveOverlayCenterPercent({ overlayXPercent: 32.5, overlayYPercent: 64.25 })
    ).toEqual({
      xPct: 32.5,
      yPct: 64.25,
    });
  });

  it('snaps overlay positions, video offsets, and rotation angles to clean center & cardinal targets', () => {
    expect(snapStagePosition(48.8, 51.2)).toEqual({
      xPct: 50,
      yPct: 50,
      snappedX: true,
      snappedY: true,
    });
    expect(snapStagePosition(22, 74)).toEqual({
      xPct: 22,
      yPct: 74,
      snappedX: false,
      snappedY: false,
    });

    expect(snapVideoOffset(1.8, -1.5)).toEqual({
      xPct: 0,
      yPct: 0,
      snappedX: true,
      snappedY: true,
    });

    expect(snapAngleDegrees(88)).toEqual({ deg: 90, snapped: true });
    expect(snapAngleDegrees(3)).toEqual({ deg: 0, snapped: true });
    expect(snapAngleDegrees(37)).toEqual({ deg: 37, snapped: false });
  });

  it('scales proportionally from corner drags and maps caption vertical drags to top/center/bottom', () => {
    expect(computeScaleFromCornerDrag(1, 100, 150)).toBe(1.5);
    expect(computeScaleFromCornerDrag(1, 100, 10)).toBe(0.25);
    expect(computeScaleFromCornerDrag(2, 100, 300)).toBe(3.5);

    expect(resolveCaptionPositionFromYPercent(15)).toBe('top');
    expect(resolveCaptionPositionFromYPercent(50)).toBe('center');
    expect(resolveCaptionPositionFromYPercent(85)).toBe('bottom');
  });
});
