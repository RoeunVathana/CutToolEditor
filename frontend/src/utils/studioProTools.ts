import type {
  CanvasLayer,
  ClipColorAdjust,
  DesignPage,
  TimelineMarker,
  VideoCanvasBgMode,
} from '../types/studio';

export const DEFAULT_CLIP_COLOR_ADJUST: ClipColorAdjust = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  vignette: 0,
};

/**
 * Converts per-clip CapCut color grading controls into a CSS / Canvas2D filter string.
 */
export function buildClipColorAdjustCss(adjust?: ClipColorAdjust): string {
  if (!adjust) return '';
  const parts: string[] = [];
  if (adjust.brightness !== 0) {
    parts.push(`brightness(${Math.max(0.3, 1 + adjust.brightness / 100).toFixed(2)})`);
  }
  if (adjust.contrast !== 0) {
    parts.push(`contrast(${Math.max(0.3, 1 + adjust.contrast / 100).toFixed(2)})`);
  }
  if (adjust.saturation !== 0) {
    parts.push(`saturate(${Math.max(0, 1 + adjust.saturation / 100).toFixed(2)})`);
  }
  if (adjust.warmth > 0) {
    parts.push(`sepia(${(adjust.warmth / 100).toFixed(2)})`);
  } else if (adjust.warmth < 0) {
    parts.push(`hue-rotate(${Math.round(adjust.warmth * 0.65)}deg)`);
  }
  return parts.join(' ');
}

export function combineCssFilters(...filters: Array<string | undefined>): string {
  const active = filters
    .map((f) => (f || '').trim())
    .filter((f) => f && f !== 'none');
  return active.length > 0 ? active.join(' ') : 'none';
}

export interface VideoCanvasBgPreset {
  id: string;
  label: string;
  mode: VideoCanvasBgMode;
  value: string;
  swatch: string;
}

export const VIDEO_CANVAS_BG_PRESETS: VideoCanvasBgPreset[] = [
  {
    id: 'default',
    label: 'Studio Dark',
    mode: 'default',
    value: 'linear-gradient(180deg, #131B2B 0%, #0A0F1A 100%)',
    swatch: 'linear-gradient(180deg, #1E293B 0%, #0A0F1A 100%)',
  },
  {
    id: 'blur',
    label: 'Blur Video',
    mode: 'blur',
    value: 'blur',
    swatch: 'radial-gradient(circle at 35% 35%, #9AF2C1, #6366F1 55%, #0F172A)',
  },
  {
    id: 'black',
    label: 'Pure Black',
    mode: 'solid',
    value: '#000000',
    swatch: '#000000',
  },
  {
    id: 'white',
    label: 'Clean White',
    mode: 'solid',
    value: '#F8FAFC',
    swatch: '#F8FAFC',
  },
  {
    id: 'aurora',
    label: 'Aurora',
    mode: 'gradient',
    value: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 48%, #0D9488 100%)',
    swatch: 'linear-gradient(135deg, #0F172A, #4F46E5, #14B8A6)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    mode: 'gradient',
    value: 'linear-gradient(135deg, #4C1D95 0%, #DB2777 50%, #F59E0B 100%)',
    swatch: 'linear-gradient(135deg, #6D28D9, #EC4899, #F59E0B)',
  },
];

export const CAPCUT_SPEED_PRESETS: Array<{ speed: number; label: string; tag: string }> = [
  { speed: 0.5, label: '0.5x', tag: 'Slow-Mo' },
  { speed: 0.75, label: '0.75x', tag: 'Smooth' },
  { speed: 1, label: '1.0x', tag: 'Normal' },
  { speed: 1.5, label: '1.5x', tag: 'Snappy' },
  { speed: 2, label: '2.0x', tag: 'Fast' },
  { speed: 3, label: '3.0x', tag: 'Hyper' },
];

const MARKER_COLORS = ['#FACC15', '#38BDF8', '#9AF2C1', '#F472B6', '#C084FC'];

export function toggleTimelineMarker(
  markers: TimelineMarker[],
  timeSec: number,
  customLabel?: string
): { markers: TimelineMarker[]; action: 'added' | 'removed'; marker: TimelineMarker } {
  const cleanSec = Number(Math.max(0, timeSec).toFixed(2));
  const existing = markers.find((m) => Math.abs(m.timeSec - cleanSec) <= 0.25);
  if (existing) {
    return {
      markers: markers.filter((m) => m.id !== existing.id),
      action: 'removed',
      marker: existing,
    };
  }
  const nextMarker: TimelineMarker = {
    id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timeSec: cleanSec,
    label: customLabel || `Beat ${markers.length + 1}`,
    color: MARKER_COLORS[markers.length % MARKER_COLORS.length],
  };
  const sorted = [...markers, nextMarker].sort((a, b) => a.timeSec - b.timeSec);
  return { markers: sorted, action: 'added', marker: nextMarker };
}

/* ================================================================
   Design Editor Pro Toolkit: Canva-Style Theme Shuffle,
   Shape Gradients & One-Click Smart UI Blocks
   ================================================================ */
export interface DesignStyleTheme {
  id: string;
  name: string;
  background: string;
  surface: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
  headingFont: string;
}

export const DESIGN_STYLE_THEMES: DesignStyleTheme[] = [
  {
    id: 'obsidian-aurora',
    name: 'Obsidian Aurora',
    background: '#0B101D',
    surface: '#151E31',
    accent: '#9AF2C1',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    headingFont: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'clean-daylight',
    name: 'Clean Daylight',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    accent: '#4F46E5',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    headingFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'royal-gold',
    name: 'Royal Luxury',
    background: '#111116',
    surface: '#1C1B24',
    accent: '#F59E0B',
    textPrimary: '#FEF3C7',
    textMuted: '#D4AF37',
    headingFont: "'Playfair Display', 'Khmer OS Muol Light', serif",
  },
  {
    id: 'rose-editorial',
    name: 'Rose Editorial',
    background: '#FFF1F2',
    surface: '#FFFFFF',
    accent: '#E11D48',
    textPrimary: '#4C0519',
    textMuted: '#9F1239',
    headingFont: "'Fraunces', 'Khmer OS Siemreap', serif",
  },
  {
    id: 'emerald-tech',
    name: 'Emerald Studio',
    background: '#042F2E',
    surface: '#0F3F3D',
    accent: '#34D399',
    textPrimary: '#ECFDF5',
    textMuted: '#99F6E4',
    headingFont: "'Sora', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'cyber-violet',
    name: 'Cyber Violet',
    background: '#1E103C',
    surface: '#2E1A5C',
    accent: '#EC4899',
    textPrimary: '#FAF5FF',
    textMuted: '#DDD6FE',
    headingFont: "'Syne', 'Khmer OS Muol Light', sans-serif",
  },
];

export function applyStyleThemeToPage(page: DesignPage, theme: DesignStyleTheme): DesignPage {
  let shapeIndex = 0;
  let textIndex = 0;
  return {
    ...page,
    background: theme.background,
    layers: page.layers.map((layer) => {
      if (layer.locked) return layer;
      if (layer.type === 'shape') {
        const isFirstBigCard = shapeIndex === 0 && layer.width > 240 && layer.height > 200;
        shapeIndex += 1;
        return {
          ...layer,
          fill: isFirstBigCard ? theme.surface : theme.accent,
          fillGradient: undefined,
        };
      }
      if (layer.type === 'text') {
        const isHeading = (layer.fontSize || 20) >= 28 || textIndex === 0;
        textIndex += 1;
        return {
          ...layer,
          color: isHeading ? theme.textPrimary : theme.textMuted,
          fontFamily: isHeading ? theme.headingFont : layer.fontFamily,
        };
      }
      return layer;
    }),
  };
}

export const SHAPE_GRADIENT_PRESETS: Array<{ id: string; name: string; css: string }> = [
  { id: 'aurora', name: 'Aurora', css: 'linear-gradient(135deg, #9AF2C1 0%, #5EEAD4 50%, #BCA6FF 100%)' },
  { id: 'royal', name: 'Royal', css: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 50%, #EC4899 100%)' },
  { id: 'sunset', name: 'Sunset', css: 'linear-gradient(135deg, #F97316 0%, #EC4899 100%)' },
  { id: 'ocean', name: 'Ocean', css: 'linear-gradient(135deg, #0EA5E9 0%, #2563EB 100%)' },
  { id: 'gold', name: 'Gold', css: 'linear-gradient(135deg, #FDE047 0%, #F59E0B 55%, #B45309 100%)' },
  { id: 'emerald', name: 'Emerald', css: 'linear-gradient(135deg, #10B981 0%, #047857 100%)' },
  { id: 'midnight', name: 'Obsidian', css: 'linear-gradient(180deg, #1E293B 0%, #090D16 100%)' },
  { id: 'glass', name: 'Glass', css: 'linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 100%)' },
];

export type SmartBlockKind = 'glass-card' | 'cta-button' | 'price-badge' | 'star-rating' | 'promo-ribbon';

export function buildSmartDesignBlock(
  kind: SmartBlockKind,
  canvasWidth: number,
  canvasHeight: number
): CanvasLayer[] {
  const cx = Math.round(canvasWidth / 2);
  const cy = Math.round(canvasHeight / 2);
  const ts = Date.now();

  switch (kind) {
    case 'glass-card':
      return [
        {
          id: `sb-glass-${ts}`,
          name: 'Glass Card',
          type: 'shape',
          shapeKind: 'rect',
          x: Math.max(20, cx - 180),
          y: Math.max(20, cy - 110),
          width: 360,
          height: 220,
          rotation: 0,
          opacity: 0.92,
          visible: true,
          locked: false,
          fill: 'rgba(255, 255, 255, 0.12)',
          fillGradient: 'linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 100%)',
          stroke: 'rgba(255, 255, 255, 0.32)',
          strokeWidth: 1.5,
          cornerRadius: 24,
          shadow: 'elevated',
        },
      ];

    case 'cta-button':
      return [
        {
          id: `sb-cta-bg-${ts}`,
          name: 'CTA Button Pill',
          type: 'shape',
          shapeKind: 'pill',
          x: Math.max(20, cx - 130),
          y: Math.max(20, cy - 32),
          width: 260,
          height: 64,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#9AF2C1',
          fillGradient: 'linear-gradient(135deg, #9AF2C1 0%, #34D399 100%)',
          cornerRadius: 999,
          shadow: 'glow',
        },
        {
          id: `sb-cta-txt-${ts + 1}`,
          name: 'CTA Label',
          type: 'text',
          x: Math.max(20, cx - 130),
          y: Math.max(20, cy - 15),
          width: 260,
          height: 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'SHOP NOW →',
          fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
          fontSize: 22,
          fontWeight: 800,
          textAlign: 'center',
          lineHeight: 1.2,
          color: '#061015',
        },
      ];

    case 'price-badge':
      return [
        {
          id: `sb-price-bg-${ts}`,
          name: 'Price Tag Circle',
          type: 'shape',
          shapeKind: 'circle',
          x: Math.max(20, cx - 64),
          y: Math.max(20, cy - 64),
          width: 128,
          height: 128,
          rotation: -8,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#F59E0B',
          fillGradient: 'linear-gradient(135deg, #FDE047 0%, #F59E0B 100%)',
          cornerRadius: 999,
          shadow: 'elevated',
        },
        {
          id: `sb-price-txt-${ts + 1}`,
          name: 'Price Value',
          type: 'text',
          x: Math.max(20, cx - 60),
          y: Math.max(20, cy - 22),
          width: 120,
          height: 46,
          rotation: -8,
          opacity: 1,
          visible: true,
          locked: false,
          text: '$29.99',
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 28,
          fontWeight: 800,
          textAlign: 'center',
          lineHeight: 1.15,
          color: '#0F172A',
        },
      ];

    case 'star-rating':
      return [
        {
          id: `sb-stars-${ts}`,
          name: '5-Star Rating',
          type: 'text',
          x: Math.max(20, cx - 140),
          y: Math.max(20, cy - 24),
          width: 280,
          height: 48,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: '★★★★★  4.9 (2.4K)',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontSize: 22,
          fontWeight: 800,
          textAlign: 'center',
          lineHeight: 1.3,
          color: '#FACC15',
          textEffect: 'pill',
          textBgColor: '#1E293B',
        },
      ];

    case 'promo-ribbon':
      return [
        {
          id: `sb-ribbon-${ts}`,
          name: 'Promo Ribbon',
          type: 'text',
          x: Math.max(20, cx - 150),
          y: Math.max(20, cy - 24),
          width: 300,
          height: 48,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: '⚡ FLASH SALE · 50% OFF',
          fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
          fontSize: 19,
          fontWeight: 800,
          textAlign: 'center',
          lineHeight: 1.3,
          color: '#FFFFFF',
          textEffect: 'pill',
          textBgColor: '#E11D48',
        },
      ];
  }
}
