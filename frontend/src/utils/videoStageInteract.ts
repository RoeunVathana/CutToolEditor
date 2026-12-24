import type { CaptionPosition } from '../types/editor';
import type { OverlayPlacement, VideoClip } from '../types/studio';

export interface StageCenterPoint {
  xPct: number;
  yPct: number;
}

/**
 * Resolves the center-anchored (0..100%) stage position for any Video Monitor overlay
 * (Sticker, Image, QR, PIP Video, or Text Title). Honors explicit free-drag coordinates
 * when present, falling back seamlessly to preset placement anchors.
 */
export function resolveOverlayCenterPercent(
  clip: Pick<VideoClip, 'overlayXPercent' | 'overlayYPercent' | 'overlayPlacement' | 'overlaySrc' | 'mediaUrl'>
): StageCenterPoint {
  if (
    typeof clip.overlayXPercent === 'number' &&
    Number.isFinite(clip.overlayXPercent) &&
    typeof clip.overlayYPercent === 'number' &&
    Number.isFinite(clip.overlayYPercent)
  ) {
    return {
      xPct: clampPercent(clip.overlayXPercent, 4, 96),
      yPct: clampPercent(clip.overlayYPercent, 4, 96),
    };
  }

  const place: OverlayPlacement =
    clip.overlayPlacement || (clip.overlaySrc || clip.mediaUrl ? 'top-right' : 'top');

  switch (place) {
    case 'top-left':
      return { xPct: 17, yPct: 20 };
    case 'top-right':
      return { xPct: 83, yPct: 20 };
    case 'bottom-left':
      return { xPct: 17, yPct: 78 };
    case 'bottom-right':
      return { xPct: 83, yPct: 78 };
    case 'center':
      return { xPct: 50, yPct: 50 };
    case 'bottom':
      return { xPct: 50, yPct: 80 };
    case 'top':
    default:
      return { xPct: 50, yPct: 16 };
  }
}

export function clampPercent(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return (min + max) / 2;
  return Number(Math.max(min, Math.min(max, value)).toFixed(2));
}

/**
 * Snaps an overlay's center coordinate smoothly to 50% horizontal / vertical center guides.
 */
export function snapStagePosition(
  rawXPct: number,
  rawYPct: number,
  thresholdPct = 2.4
): { xPct: number; yPct: number; snappedX: boolean; snappedY: boolean } {
  const clampedX = clampPercent(rawXPct, 4, 96);
  const clampedY = clampPercent(rawYPct, 4, 96);
  const snappedX = Math.abs(clampedX - 50) <= thresholdPct;
  const snappedY = Math.abs(clampedY - 50) <= thresholdPct;
  return {
    xPct: snappedX ? 50 : clampedX,
    yPct: snappedY ? 50 : clampedY,
    snappedX,
    snappedY,
  };
}

/**
 * Snaps the main video clip's drag offset (-60..60%) back to exact (0%, 0%) center.
 */
export function snapVideoOffset(
  rawX: number,
  rawY: number,
  thresholdPct = 2.5
): { xPct: number; yPct: number; snappedX: boolean; snappedY: boolean } {
  const cx = clampPercent(rawX, -60, 60);
  const cy = clampPercent(rawY, -60, 60);
  const snappedX = Math.abs(cx) <= thresholdPct;
  const snappedY = Math.abs(cy) <= thresholdPct;
  return {
    xPct: snappedX ? 0 : cx,
    yPct: snappedY ? 0 : cy,
    snappedX,
    snappedY,
  };
}

/**
 * Normalizes and snaps rotation angles near 0°, ±90°, ±180° for crisp CapCut alignment.
 */
export function snapAngleDegrees(rawDeg: number, thresholdDeg = 5): { deg: number; snapped: boolean } {
  let normalized = ((rawDeg + 180) % 360 + 360) % 360 - 180;
  const snapTargets = [-180, -90, 0, 90, 180];
  for (const target of snapTargets) {
    if (Math.abs(normalized - target) <= thresholdDeg) {
      normalized = target === -180 ? 180 : target;
      return { deg: normalized, snapped: true };
    }
  }
  return { deg: Math.round(normalized), snapped: false };
}

/**
 * Computes proportional scale when dragging any corner resize handle on the Video Monitor.
 */
export function computeScaleFromCornerDrag(
  startScale: number,
  startDistPx: number,
  currentDistPx: number,
  minScale = 0.25,
  maxScale = 3.5
): number {
  const safeStart = Math.max(12, startDistPx);
  const ratio = Math.max(0.1, currentDistPx) / safeStart;
  const next = startScale * ratio;
  return Number(Math.max(minScale, Math.min(maxScale, next)).toFixed(2));
}

/**
 * Maps vertical drag percent (0..100%) on the Video Monitor to CaptionPosition ('top' | 'center' | 'bottom').
 */
export function resolveCaptionPositionFromYPercent(yPct: number): CaptionPosition {
  if (yPct < 33) return 'top';
  if (yPct > 66) return 'bottom';
  return 'center';
}
