import QRCode from 'qrcode';
import type { CanvasLayer, ClipMotion, DesignPage } from '../types/studio';

export interface HarmonicTheme {
  id: string;
  name: string;
  canvasBg: string;
  cardFill: string;
  accentFill: string;
  headingColor: string;
  bodyColor: string;
  swatches: string[];
}

export const HARMONIC_THEMES: HarmonicTheme[] = [
  {
    id: 'obsidian-mint',
    name: 'Obsidian Mint',
    canvasBg: 'linear-gradient(135deg, #070B14 0%, #111827 100%)',
    cardFill: '#141C2B',
    accentFill: '#9AF2C1',
    headingColor: '#F8FAFC',
    bodyColor: '#94A3B8',
    swatches: ['#070B14', '#141C2B', '#9AF2C1', '#BCA6FF'],
  },
  {
    id: 'parisian-cream',
    name: 'Parisian Cream',
    canvasBg: 'linear-gradient(135deg, #FDFBF7 0%, #F4ECE1 100%)',
    cardFill: '#FFFFFF',
    accentFill: '#B45309',
    headingColor: '#1C1917',
    bodyColor: '#57534E',
    swatches: ['#FDFBF7', '#FFFFFF', '#B45309', '#1C1917'],
  },
  {
    id: 'royal-khmer',
    name: 'Khmer Royal Gold',
    canvasBg: 'linear-gradient(135deg, #120A1E 0%, #24123B 100%)',
    cardFill: '#1D1130',
    accentFill: '#F59E0B',
    headingColor: '#FEF3C7',
    bodyColor: '#DDD6FE',
    swatches: ['#120A1E', '#F59E0B', '#FEF3C7', '#A78BFA'],
  },
  {
    id: 'cyber-violet',
    name: 'Cyber Violet',
    canvasBg: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 100%)',
    cardFill: '#1E293B',
    accentFill: '#38BDF8',
    headingColor: '#F8FAFC',
    bodyColor: '#CBD5E1',
    swatches: ['#0F172A', '#38BDF8', '#818CF8', '#F472B6'],
  },
  {
    id: 'matcha-studio',
    name: 'Matcha Calm',
    canvasBg: 'linear-gradient(135deg, #F2F7F4 0%, #DCECE3 100%)',
    cardFill: '#FFFFFF',
    accentFill: '#059669',
    headingColor: '#064E3B',
    bodyColor: '#374151',
    swatches: ['#F2F7F4', '#FFFFFF', '#059669', '#064E3B'],
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    canvasBg: 'linear-gradient(135deg, #FFF5F5 0%, #FFE4E6 100%)',
    cardFill: '#FFFFFF',
    accentFill: '#E11D48',
    headingColor: '#4C0519',
    bodyColor: '#6B7280',
    swatches: ['#FFF5F5', '#E11D48', '#FB923C', '#4C0519'],
  },
];

export const SHAPE_GRADIENTS: Array<{ id: string; label: string; css: string }> = [
  { id: 'mint-violet', label: 'Aurora Mint', css: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)' },
  { id: 'royal-gold', label: 'Royal Gold', css: 'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)' },
  { id: 'sunset-pop', label: 'Sunset Pop', css: 'linear-gradient(135deg, #FB7185 0%, #F59E0B 100%)' },
  { id: 'ocean-glow', label: 'Ocean Cyan', css: 'linear-gradient(135deg, #38BDF8 0%, #6366F1 100%)' },
  { id: 'neon-berry', label: 'Neon Berry', css: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 100%)' },
  { id: 'emerald-deep', label: 'Emerald Pro', css: 'linear-gradient(135deg, #34D399 0%, #059669 100%)' },
  { id: 'obsidian-glass', label: 'Glass Dark', css: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)' },
  { id: 'pearl-mist', label: 'Pearl Soft', css: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 100%)' },
];

export interface MagicFormatPreset {
  id: string;
  name: string;
  width: number;
  height: number;
  tag: string;
}

export const MAGIC_RESIZE_PRESETS: MagicFormatPreset[] = [
  { id: 'ig-post', name: 'Instagram Post', width: 1080, height: 1080, tag: '1:1' },
  { id: 'ig-story', name: 'Instagram / TikTok Story', width: 1080, height: 1920, tag: '9:16' },
  { id: 'fb-banner', name: 'Facebook Post Banner', width: 1200, height: 630, tag: '1.9:1' },
  { id: 'yt-thumb', name: 'YouTube Thumbnail', width: 1280, height: 720, tag: '16:9' },
  { id: 'promo-flyer', name: 'A4 Promo Flyer', width: 800, height: 1120, tag: '5:7' },
  { id: 'product-card', name: 'E-Commerce Card', width: 800, height: 800, tag: '1:1' },
];

/**
 * Magic Resize Reflow: Creates a cleanly scaled & centered DesignPage copy adapted
 * from (srcW x srcH) to (targetW x targetH), keeping images undistorted and fonts legible.
 */
export function reflowPageForFormat(
  sourcePage: DesignPage,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  targetName: string
): DesignPage {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const scaleX = targetW / safeSrcW;
  const scaleY = targetH / safeSrcH;
  const uniform = Math.min(scaleX, scaleY);
  const offsetX = (targetW - safeSrcW * uniform) / 2;
  const offsetY = (targetH - safeSrcH * uniform) / 2;

  const reflowedLayers: CanvasLayer[] = sourcePage.layers.map((layer, idx) => {
    const isFullBgCard =
      layer.type === 'shape' &&
      layer.width >= safeSrcW * 0.8 &&
      layer.height >= safeSrcH * 0.8;

    const nextW = isFullBgCard
      ? Math.round(layer.width * scaleX)
      : Math.max(24, Math.round(layer.width * uniform));
    const nextH = isFullBgCard
      ? Math.round(layer.height * scaleY)
      : Math.max(24, Math.round(layer.height * uniform));
    const nextX = isFullBgCard
      ? Math.round(layer.x * scaleX)
      : Math.round(offsetX + layer.x * uniform);
    const nextY = isFullBgCard
      ? Math.round(layer.y * scaleY)
      : Math.round(offsetY + layer.y * uniform);

    const nextLayer: CanvasLayer = {
      ...structuredClone(layer),
      id: `${layer.id}-mr-${Date.now()}-${idx}`,
      x: Math.max(0, Math.min(targetW - 20, nextX)),
      y: Math.max(0, Math.min(targetH - 20, nextY)),
      width: Math.min(targetW, nextW),
      height: Math.min(targetH, nextH),
    };

    if (nextLayer.type === 'text' && nextLayer.fontSize) {
      nextLayer.fontSize = Math.max(12, Math.min(140, Math.round(nextLayer.fontSize * uniform)));
    }
    return nextLayer;
  });

  return {
    id: `page-mr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: targetName,
    background: sourcePage.background,
    layers: reflowedLayers,
  };
}

/**
 * 1-Click Harmonic Color Theme Shuffle (Canva Styles equivalent):
 * Restyles page background, card surfaces, accent shapes, headings & body text harmoniously.
 */
export function applyHarmonicThemeToPage(page: DesignPage, theme: HarmonicTheme): DesignPage {
  const nextLayers: CanvasLayer[] = page.layers.map((layer) => {
    if (layer.type === 'shape') {
      const isLargeSurface = layer.width >= 480 && layer.height >= 400;
      if (isLargeSurface) {
        return { ...layer, fill: theme.cardFill, fillGradient: undefined };
      }
      return { ...layer, fill: theme.accentFill, fillGradient: undefined };
    }
    if (layer.type === 'text') {
      const isHeading = (layer.fontSize || 20) >= 28 || (layer.fontWeight || 400) >= 700;
      // Preserve light white text sitting inside an accent badge pill (like $149.00)
      if (layer.fieldKey === 'price') {
        return { ...layer, color: '#FFFFFF' };
      }
      return {
        ...layer,
        color: isHeading ? theme.headingColor : theme.bodyColor,
      };
    }
    return layer;
  });

  return {
    ...page,
    background: theme.canvasBg,
    layers: nextLayers,
  };
}

/**
 * Generate a 100% real camera-scannable QR code PNG Data URL (ISO/IEC 18004) completely offline!
 */
export async function generateScannableQrDataUrl(
  content: string,
  darkHex = '#0F172A',
  lightHex = '#FFFFFF'
): Promise<string> {
  const text = content.trim() || 'https://cuttool.studio';
  return QRCode.toDataURL(text, {
    width: 420,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: darkHex,
      light: lightHex,
    },
  });
}

/**
 * Compute smooth Ken Burns cinematic motion transform (scale & pan%) for Video Mode clips & WebM export.
 */
export function computeKenBurnsTransform(
  motion: ClipMotion | undefined,
  progress01: number
): { scale: number; translateXPercent: number; translateYPercent: number } {
  const p = Math.max(0, Math.min(1, progress01));
  switch (motion) {
    case 'zoom-in':
      return { scale: Number((1 + p * 0.18).toFixed(4)), translateXPercent: 0, translateYPercent: 0 };
    case 'zoom-out':
      return { scale: Number((1.18 - p * 0.18).toFixed(4)), translateXPercent: 0, translateYPercent: 0 };
    case 'pan-left':
      return { scale: 1.14, translateXPercent: Number((4 - p * 8).toFixed(3)), translateYPercent: 0 };
    case 'pan-right':
      return { scale: 1.14, translateXPercent: Number((-4 + p * 8).toFixed(3)), translateYPercent: 0 };
    default:
      return { scale: 1, translateXPercent: 0, translateYPercent: 0 };
  }
}
