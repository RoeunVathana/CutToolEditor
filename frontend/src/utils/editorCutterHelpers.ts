import type { ImageMaskShape, LayerBlendMode } from '../types/studio';

export interface CropRectNormalized {
  /** Normalized 0..1 coordinates inside source image */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const IMAGE_MASK_OPTIONS: Array<{
  id: ImageMaskShape;
  label: string;
  clipPath: string | undefined;
}> = [
  { id: 'none', label: 'None', clipPath: undefined },
  { id: 'circle', label: 'Circle', clipPath: 'circle(50% at 50% 50%)' },
  { id: 'pill', label: 'Capsule', clipPath: 'inset(0 round 999px)' },
  { id: 'arch', label: 'Arch', clipPath: 'inset(0 round 50% 50% 0 0)' },
  {
    id: 'hexagon',
    label: 'Hexagon',
    clipPath: 'polygon(25% 4%, 75% 4%, 98% 50%, 75% 96%, 25% 96%, 2% 50%)',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    clipPath: 'polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)',
  },
  {
    id: 'star',
    label: 'Star',
    clipPath:
      'polygon(50% 2%, 63% 35%, 98% 38%, 71% 60%, 80% 96%, 50% 76%, 20% 96%, 29% 60%, 2% 38%, 37% 35%)',
  },
  {
    id: 'heart',
    label: 'Heart',
    clipPath:
      'polygon(50% 94%, 14% 62%, 4% 40%, 10% 18%, 27% 8%, 43% 14%, 50% 25%, 57% 14%, 73% 8%, 90% 18%, 96% 40%, 86% 62%)',
  },
];

export const BLEND_MODE_OPTIONS: Array<{ id: LayerBlendMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft Light' },
];

export function getMaskClipPath(mask?: ImageMaskShape): string | undefined {
  if (!mask || mask === 'none') return undefined;
  return IMAGE_MASK_OPTIONS.find((m) => m.id === mask)?.clipPath;
}

/**
 * Apply an ImageMaskShape clip path onto an HTML5 Canvas 2D context for crisp transparent PNG export.
 */
export function applyCanvasMaskClip(
  ctx: CanvasRenderingContext2D,
  mask: ImageMaskShape | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  cornerRadius = 0
): void {
  ctx.beginPath();
  if (!mask || mask === 'none') {
    if (cornerRadius > 0) {
      ctx.roundRect(x, y, w, h, Math.min(cornerRadius, Math.min(w, h) / 2));
      ctx.clip();
    }
    return;
  }

  switch (mask) {
    case 'circle': {
      const r = Math.min(w, h) / 2;
      ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2);
      break;
    }
    case 'pill': {
      ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
      break;
    }
    case 'arch': {
      const r = w / 2;
      ctx.roundRect(x, y, w, h, [r, r, 0, 0]);
      break;
    }
    case 'hexagon': {
      const pts: Array<[number, number]> = [
        [0.25, 0.04],
        [0.75, 0.04],
        [0.98, 0.5],
        [0.75, 0.96],
        [0.25, 0.96],
        [0.02, 0.5],
      ];
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(x + px * w, y + py * h);
        else ctx.lineTo(x + px * w, y + py * h);
      });
      ctx.closePath();
      break;
    }
    case 'diamond': {
      ctx.moveTo(x + w * 0.5, y + h * 0.02);
      ctx.lineTo(x + w * 0.98, y + h * 0.5);
      ctx.lineTo(x + w * 0.5, y + h * 0.98);
      ctx.lineTo(x + w * 0.02, y + h * 0.5);
      ctx.closePath();
      break;
    }
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w * 0.48;
      const ry = h * 0.48;
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const mult = i % 2 === 0 ? 1 : 0.44;
        const px = cx + Math.cos(angle) * rx * mult;
        const py = cy + Math.sin(angle) * ry * mult;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      const pts: Array<[number, number]> = [
        [0.5, 0.94],
        [0.14, 0.62],
        [0.04, 0.4],
        [0.1, 0.18],
        [0.27, 0.08],
        [0.43, 0.14],
        [0.5, 0.25],
        [0.57, 0.14],
        [0.73, 0.08],
        [0.9, 0.18],
        [0.96, 0.4],
        [0.86, 0.62],
      ];
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(x + px * w, y + py * h);
        else ctx.lineTo(x + px * w, y + py * h);
      });
      ctx.closePath();
      break;
    }
  }
  ctx.clip();
}

export function mapBlendModeToCanvasOp(blend?: LayerBlendMode): GlobalCompositeOperation {
  if (!blend || blend === 'normal') return 'source-over';
  return blend;
}

/**
 * Clamp a normalized crop box inside [0, 1] with a minimum size so cropping never collapses.
 */
export function clampCropRect(rect: CropRectNormalized, minSize = 0.08): CropRectNormalized {
  const w = Math.max(minSize, Math.min(1, rect.w));
  const h = Math.max(minSize, Math.min(1, rect.h));
  const x = Math.max(0, Math.min(1 - w, rect.x));
  const y = Math.max(0, Math.min(1 - h, rect.y));
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(w.toFixed(4)),
    h: Number(h.toFixed(4)),
  };
}

/**
 * Compute a centered normalized crop rectangle for an aspect ratio preset (e.g. 1:1, 4:5, 16:9, 3:4)
 * inside an image of natural dimensions (imgW x imgH).
 */
export function fitAspectCropRect(
  imgW: number,
  imgH: number,
  targetRatio: number | null
): CropRectNormalized {
  if (!targetRatio || imgW <= 0 || imgH <= 0) {
    return { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
  }
  const imgRatio = imgW / imgH;
  let w = 0.9;
  let h = 0.9;
  if (imgRatio > targetRatio) {
    // Image is wider than target -> constrain width
    h = 0.92;
    w = (h * targetRatio) / imgRatio;
  } else {
    // Image is taller than target -> constrain height
    w = 0.92;
    h = (w * imgRatio) / targetRatio;
  }
  return clampCropRect({
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  });
}
