import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  ChevronDown,
  Crop,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Maximize,
  Paintbrush,
  Pipette,
  RotateCcw,
  RotateCw,
  ScanSearch,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type { CanvasLayer, ImageFilters, LayerBlendMode, TemplateFieldKey } from '../../types/studio';
import { DEFAULT_FILTERS } from '../../data/presets';
import { isTextOverflowing } from '../../utils/canvasHelpers';
import { BLEND_MODE_OPTIONS, IMAGE_MASK_OPTIONS } from '../../utils/editorCutterHelpers';
import {
  HARMONIC_THEMES,
  SHAPE_GRADIENTS,
  type HarmonicTheme,
} from '../../utils/designerToolkit';
import {
  DESIGN_STYLE_THEMES,
  SHAPE_GRADIENT_PRESETS,
  type DesignStyleTheme,
  type SmartBlockKind,
} from '../../utils/studioProTools';

interface PropertiesPanelProps {
  layer: CanvasLayer | null;
  pageBackground: string;
  canvasWidth: number;
  canvasHeight: number;
  brandColors: string[];
  onUpdatePageBackground: (color: string) => void;
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commit?: boolean) => void;
  onAlignLayer: (id: string, alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  onOpenObjectImageEditor: (
    layerId: string,
    initialTarget?: 'person' | 'product' | 'background' | 'logo',
    initialCutoutEngine?: 'studio' | 'ai-neural' | 'manual-draw'
  ) => void;
  onQuickRemoveBackground?: (layerId: string) => void;
  onQuickRemoveBackgroundAI?: (layerId: string) => void;
  onRestoreOriginalImage?: (layerId: string) => void;
  onOpenCropImage?: (layerId: string) => void;
  onOpenResizeFrame?: () => void;
  onOpenMagicResize?: () => void;
  onAnimatePagesToVideo?: () => void;
  onApplyHarmonicTheme?: (theme: HarmonicTheme) => void;
  onApplyProTheme?: (theme: DesignStyleTheme) => void;
  onInsertSmartBlock?: (kind: SmartBlockKind) => void;
  pageCount?: number;
  onQuickResizeFrame?: (width: number, height: number) => void;
  onFitToCanvas?: (id: string) => void;
  onZoomToSelection?: (id: string) => void;
  onQuickAddElement?: (kind: 'text' | 'image' | 'shape') => void;
}

const QUICK_COLORS = ['#FFFFFF', '#0F172A', '#9AF2C1', '#BCA6FF', '#F4C56B', '#F38C8C', '#60A5FA'];

const FONT_CATALOG: Array<{
  name: string;
  family: string;
  tag: string;
  group: 'khmer' | 'luxury' | 'script' | 'modern';
  sample: string;
}> = [
  // Luxury & Editorial English Serifs (Vogue / Fashion / Magazine)
  { name: 'Bodoni Moda', family: "'Bodoni Moda', Georgia, serif", tag: 'Vogue', group: 'luxury', sample: 'Maison Elegance' },
  { name: 'Fraunces', family: "'Fraunces', Georgia, serif", tag: 'Soft Luxe', group: 'luxury', sample: 'Golden Hour' },
  { name: 'DM Serif Display', family: "'DM Serif Display', Georgia, serif", tag: 'Magazine', group: 'luxury', sample: 'Editorial Glow' },
  { name: 'Playfair Display', family: "'Playfair Display', Georgia, serif", tag: 'Luxury', group: 'luxury', sample: 'Velvet Chic' },
  { name: 'Cormorant Garamond', family: "'Cormorant Garamond', Georgia, serif", tag: 'Elegant', group: 'luxury', sample: 'Atelier Paris' },
  { name: 'Italiana', family: "'Italiana', Georgia, serif", tag: 'Couture', group: 'luxury', sample: 'MILAN STYLE' },
  { name: 'Cinzel', family: "'Cinzel', serif", tag: 'Royal', group: 'luxury', sample: 'ROYAL GOLD' },
  { name: 'Abril Fatface', family: "'Abril Fatface', Georgia, serif", tag: 'Glam Bold', group: 'luxury', sample: 'Superstar' },

  // Dreamy English Calligraphy, Signature & Pretty Script
  { name: 'Great Vibes', family: "'Great Vibes', cursive", tag: 'Calligraphy', group: 'script', sample: 'Pure Beauty' },
  { name: 'Allura', family: "'Allura', cursive", tag: 'Silky', group: 'script', sample: 'Dreamy Glow' },
  { name: 'Sacramento', family: "'Sacramento', cursive", tag: 'Signature', group: 'script', sample: 'Love Studio' },
  { name: 'Alex Brush', family: "'Alex Brush', cursive", tag: 'Wedding', group: 'script', sample: 'Sweet Blossom' },
  { name: 'Satisfy', family: "'Satisfy', cursive", tag: 'Brush', group: 'script', sample: 'Fresh Morning' },
  { name: 'Dancing Script', family: "'Dancing Script', cursive", tag: 'Charm', group: 'script', sample: 'Sweet Glow' },
  { name: 'Lobster', family: "'Lobster', cursive", tag: 'Vintage', group: 'script', sample: 'Cafe Special' },
  { name: 'Pacifico', family: "'Pacifico', cursive", tag: 'Retro', group: 'script', sample: 'Summer Vibe' },
  { name: 'Caveat', family: "'Caveat', cursive", tag: 'Hand Note', group: 'script', sample: 'Handwritten' },

  // Aesthetic Modern Sans, Fashion Minimal & Viral Poster Display
  { name: 'Urbanist', family: "'Urbanist', 'Plus Jakarta Sans', sans-serif", tag: 'Aesthetic', group: 'modern', sample: 'Minimal Chic' },
  { name: 'Montserrat', family: "'Montserrat', sans-serif", tag: 'Bestseller', group: 'modern', sample: 'STUDIO PRO' },
  { name: 'Josefin Sans', family: "'Josefin Sans', sans-serif", tag: 'Fashion', group: 'modern', sample: 'HIGH FASHION' },
  { name: 'Manrope', family: "'Manrope', sans-serif", tag: 'Clean Pro', group: 'modern', sample: 'Modern Craft' },
  { name: 'DM Sans', family: "'DM Sans', sans-serif", tag: 'Apple UI', group: 'modern', sample: 'Pure Clarity' },
  { name: 'Outfit', family: 'Outfit, Plus Jakarta Sans, sans-serif', tag: 'Modern', group: 'modern', sample: 'Clean Studio' },
  { name: 'Plus Jakarta Sans', family: 'Plus Jakarta Sans, Inter, sans-serif', tag: 'UI Sans', group: 'modern', sample: 'Design Crisp' },
  { name: 'Poppins', family: 'Poppins, sans-serif', tag: 'Friendly', group: 'modern', sample: 'Brand Style' },
  { name: 'Sora', family: 'Sora, sans-serif', tag: 'Geometric', group: 'modern', sample: 'Future Now' },
  { name: 'Syne', family: 'Syne, Plus Jakarta Sans, sans-serif', tag: 'Art Bold', group: 'modern', sample: 'CREATIVE' },
  { name: 'Space Grotesk', family: 'Space Grotesk, sans-serif', tag: 'Tech', group: 'modern', sample: 'Next Gen' },
  { name: 'Anton', family: "'Anton', sans-serif", tag: 'Viral Bold', group: 'modern', sample: 'MEGA SALE' },
  { name: 'Oswald', family: "'Oswald', sans-serif", tag: 'Tall Bold', group: 'modern', sample: 'NEW DROP' },
  { name: 'Bebas Neue', family: 'Bebas Neue, sans-serif', tag: 'Poster', group: 'modern', sample: 'BIG HEADLINE' },
  { name: 'Righteous', family: "'Righteous', sans-serif", tag: 'Neon Pop', group: 'modern', sample: 'CYBER WAVE' },
  { name: 'JetBrains Mono', family: 'JetBrains Mono, monospace', tag: 'Mono', group: 'modern', sample: '$149.00' },

  // Authentic Khmer OS Collection
  {
    name: 'Khmer OS Siemreap',
    family: "'Khmer OS Siemreap', 'Siemreap', 'Kantumruy Pro', sans-serif",
    tag: 'Khmer OS',
    group: 'khmer',
    sample: 'សួស្តីកម្ពុជា · ស្អាត',
  },
  {
    name: 'Khmer OS Muol Light',
    family: "'Khmer OS Muol Light', 'Khmer OS Muol', 'Moul', serif",
    tag: 'ខ្មែរ មូល',
    group: 'khmer',
    sample: 'ចំណងជើងមូលស្អាត',
  },
  {
    name: 'Khmer OS Battambang',
    family: "'Khmer OS Battambang', 'Battambang', 'Noto Sans Khmer', sans-serif",
    tag: 'Khmer OS',
    group: 'khmer',
    sample: 'អត្ថបទស្អាតច្បាស់',
  },
  {
    name: 'Khmer OS Koulen',
    family: "'Khmer OS Koulen', 'Koulen', sans-serif",
    tag: 'ខ្មែរ Poster',
    group: 'khmer',
    sample: 'ប្រូម៉ូសិនពិសេស',
  },
  {
    name: 'Khmer OS Bokor',
    family: "'Khmer OS Bokor', 'Bokor', serif",
    tag: 'ខ្មែរ Classic',
    group: 'khmer',
    sample: 'រចនាបុរាណប្រណីត',
  },
  {
    name: 'Khmer OS Freehand',
    family: "'Khmer OS Freehand', 'Freehand', cursive",
    tag: 'ខ្មែរ Script',
    group: 'khmer',
    sample: 'អក្សរដៃស្អាតទន់ភ្លន់',
  },
  {
    name: 'Khmer OS Fasthand',
    family: "'Khmer OS Fasthand', 'Fasthand', cursive",
    tag: 'ខ្មែរ Brush',
    group: 'khmer',
    sample: 'សរសេរដៃស្អាត',
  },
  {
    name: 'Khmer OS Metal Chrieng',
    family: "'Khmer OS Metal Chrieng', 'Metal', cursive",
    tag: 'ខ្មែរ ទ្រេត',
    group: 'khmer',
    sample: 'អក្សរទ្រេតទំនើប',
  },
  {
    name: 'Khmer OS Content',
    family: "'Khmer OS Content', 'Content', serif",
    tag: 'Khmer OS',
    group: 'khmer',
    sample: 'ខ្លឹមសារប្រណីត',
  },
  {
    name: 'Khmer OS Muol Pali',
    family: "'Khmer OS Muol Pali', 'Moulpali', serif",
    tag: 'ខ្មែរ បាលី',
    group: 'khmer',
    sample: 'មូលបាលីប្រពៃណី',
  },
  {
    name: 'Kantumruy Pro',
    family: "'Kantumruy Pro', 'Khmer OS Siemreap', 'Noto Sans Khmer', sans-serif",
    tag: 'ខ្មែរ Modern',
    group: 'khmer',
    sample: 'រចនាស្អាតទំនើប',
  },
  {
    name: 'Suwannaphum',
    family: "'Suwannaphum', 'Khmer OS Battambang', serif",
    tag: 'ខ្មែរ Serif',
    group: 'khmer',
    sample: 'សុវណ្ណភូមិស្អាត',
  },
];

const TEXT_GRADIENTS = [
  { name: 'Mint Violet', css: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)' },
  { name: 'Sunset Pop', css: 'linear-gradient(135deg, #F59E0B 0%, #EC4899 100%)' },
  { name: 'Cyber Sky', css: 'linear-gradient(135deg, #38BDF8 0%, #818CF8 100%)' },
  { name: 'Warm Gold', css: 'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)' },
];

const COOL_TEXT_PRESETS: Array<{
  id: string;
  label: string;
  previewStyle: React.CSSProperties;
  patch: Partial<CanvasLayer>;
}> = [
  {
    id: 'vogue-serif',
    label: 'Vogue Serif',
    previewStyle: {
      fontFamily: "'Bodoni Moda', Georgia, serif",
      fontStyle: 'italic',
      fontWeight: 700,
      fontSize: 13.5,
      backgroundImage: 'linear-gradient(135deg, #FFFFFF 0%, #FDE68A 100%)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
    },
    patch: {
      fontFamily: "'Bodoni Moda', Georgia, serif",
      fontWeight: 700,
      fontStyle: 'italic',
      fontSize: 44,
      lineHeight: 1.15,
      letterSpacing: 0.4,
      textTransform: 'none',
      textEffect: 'gradient',
      textGradient: 'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)',
    },
  },
  {
    id: 'rose-script',
    label: 'Rose Script',
    previewStyle: {
      fontFamily: "'Great Vibes', cursive",
      fontWeight: 400,
      fontSize: 16,
      color: '#F9A8D4',
      textShadow: '0 0 10px rgba(249, 168, 212, 0.55)',
    },
    patch: {
      fontFamily: "'Great Vibes', cursive",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 52,
      lineHeight: 1.25,
      letterSpacing: 0.5,
      textTransform: 'none',
      color: '#F472B6',
      textEffect: 'shadow',
    },
  },
  {
    id: 'silk-signature',
    label: 'Signature',
    previewStyle: {
      fontFamily: "'Sacramento', cursive",
      fontWeight: 400,
      fontSize: 15.5,
      color: '#E2E8F0',
    },
    patch: {
      fontFamily: "'Sacramento', cursive",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 48,
      lineHeight: 1.3,
      letterSpacing: 0.5,
      textTransform: 'none',
      color: '#1E293B',
      textEffect: 'none',
    },
  },
  {
    id: 'sunset-luxe',
    label: 'Sunset Luxe',
    previewStyle: {
      fontFamily: "'Fraunces', Georgia, serif",
      fontWeight: 800,
      fontSize: 12.5,
      backgroundImage: 'linear-gradient(135deg, #F59E0B, #EC4899)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
    },
    patch: {
      fontFamily: "'Fraunces', Georgia, serif",
      fontWeight: 800,
      fontStyle: 'normal',
      fontSize: 42,
      lineHeight: 1.12,
      letterSpacing: -0.6,
      textTransform: 'none',
      textEffect: 'gradient',
      textGradient: 'linear-gradient(135deg, #F59E0B 0%, #EC4899 100%)',
    },
  },
  {
    id: 'chic-minimal',
    label: 'Chic Fashion',
    previewStyle: {
      fontFamily: "'Josefin Sans', sans-serif",
      fontWeight: 600,
      fontSize: 10.5,
      letterSpacing: 2.5,
      color: '#F8FAFC',
    },
    patch: {
      fontFamily: "'Josefin Sans', sans-serif",
      fontWeight: 600,
      fontStyle: 'normal',
      fontSize: 28,
      lineHeight: 1.35,
      letterSpacing: 4.5,
      textTransform: 'uppercase',
      color: '#0F172A',
      textEffect: 'none',
    },
  },
  {
    id: 'viral-bold',
    label: 'Viral Bold',
    previewStyle: {
      fontFamily: "'Anton', sans-serif",
      fontWeight: 400,
      fontSize: 13,
      letterSpacing: 1,
      color: '#FFFFFF',
      WebkitTextStroke: '0.8px #0F172A',
    },
    patch: {
      fontFamily: "'Anton', sans-serif",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 46,
      lineHeight: 1.08,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: '#FFFFFF',
      textEffect: 'outline',
      textStrokeColor: '#0F172A',
    },
  },
  {
    id: 'gradient',
    label: 'Mint Aurora',
    previewStyle: {
      fontFamily: 'Syne, sans-serif',
      fontWeight: 800,
      backgroundImage: 'linear-gradient(135deg, #9AF2C1, #BCA6FF)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
    },
    patch: {
      fontFamily: 'Syne, Plus Jakarta Sans, sans-serif',
      fontWeight: 800,
      fontStyle: 'normal',
      textEffect: 'gradient',
      textGradient: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
      letterSpacing: -0.5,
    },
  },
  {
    id: 'neon',
    label: 'Neon Glow',
    previewStyle: {
      fontFamily: 'Space Grotesk, sans-serif',
      fontWeight: 700,
      color: '#9AF2C1',
      textShadow: '0 0 8px #9AF2C1, 0 0 18px #9AF2C1',
    },
    patch: {
      fontFamily: 'Space Grotesk, sans-serif',
      fontWeight: 700,
      fontStyle: 'normal',
      color: '#9AF2C1',
      textEffect: 'neon',
      letterSpacing: 1,
    },
  },
  {
    id: 'poster',
    label: '3D Poster',
    previewStyle: {
      fontFamily: 'Bebas Neue, sans-serif',
      letterSpacing: 1.5,
      color: '#F4C56B',
      textShadow: '2px 2px 0 #0F172A',
    },
    patch: {
      fontFamily: 'Bebas Neue, sans-serif',
      fontWeight: 700,
      fontStyle: 'normal',
      textTransform: 'uppercase',
      color: '#F4C56B',
      textEffect: 'retro',
      textStrokeColor: '#0F172A',
      letterSpacing: 2,
    },
  },
  {
    id: 'luxury',
    label: 'Luxury',
    previewStyle: {
      fontFamily: 'Playfair Display, serif',
      fontStyle: 'italic',
      fontWeight: 700,
      color: '#F5F7FA',
    },
    patch: {
      fontFamily: 'Playfair Display, Georgia, serif',
      fontWeight: 700,
      fontStyle: 'italic',
      textTransform: 'none',
      textEffect: 'shadow',
      letterSpacing: 0.5,
    },
  },
  {
    id: 'outline',
    label: 'Sticker',
    previewStyle: {
      fontFamily: 'Plus Jakarta Sans, sans-serif',
      fontWeight: 800,
      color: '#FFFFFF',
      WebkitTextStroke: '1px #6366F1',
    },
    patch: {
      fontFamily: 'Plus Jakarta Sans, Inter, sans-serif',
      fontWeight: 800,
      fontStyle: 'normal',
      color: '#FFFFFF',
      textEffect: 'outline',
      textStrokeColor: '#1E1B4B',
      letterSpacing: 0.5,
    },
  },
  {
    id: 'pill',
    label: 'Badge Pill',
    previewStyle: {
      fontFamily: 'JetBrains Mono, monospace',
      fontWeight: 700,
      fontSize: 11,
      background: '#9AF2C1',
      color: '#090C11',
      padding: '2px 8px',
      borderRadius: 999,
    },
    patch: {
      fontFamily: 'JetBrains Mono, monospace',
      fontWeight: 700,
      fontStyle: 'normal',
      textTransform: 'uppercase',
      color: '#090C11',
      textEffect: 'pill',
      textBgColor: '#9AF2C1',
      letterSpacing: 1,
    },
  },
  {
    id: 'clean-sub',
    label: 'Clean Sub',
    previewStyle: {
      fontFamily: 'Plus Jakarta Sans, sans-serif',
      fontWeight: 500,
      fontSize: 11.5,
      color: '#CBD5E1',
      letterSpacing: 0.3,
    },
    patch: {
      fontFamily: 'Plus Jakarta Sans, Inter, sans-serif',
      fontWeight: 500,
      fontStyle: 'normal',
      fontSize: 20,
      lineHeight: 1.6,
      letterSpacing: 0.25,
      textTransform: 'none',
      textEffect: 'none',
      color: '#475569',
    },
  },
  {
    id: 'editorial-sub',
    label: 'Editorial',
    previewStyle: {
      fontFamily: 'Cormorant Garamond, serif',
      fontStyle: 'italic',
      fontWeight: 600,
      fontSize: 13,
      color: '#E2E8F0',
    },
    patch: {
      fontFamily: 'Cormorant Garamond, Georgia, serif',
      fontWeight: 600,
      fontStyle: 'italic',
      fontSize: 24,
      lineHeight: 1.5,
      letterSpacing: 0.4,
      textTransform: 'none',
      textEffect: 'none',
      color: '#334155',
    },
  },
  {
    id: 'khmer-muol-gold',
    label: 'ខ្មែរ មូល Gold',
    previewStyle: {
      fontFamily: "'Khmer OS Muol Light', 'Moul', serif",
      fontWeight: 400,
      fontSize: 11.5,
      backgroundImage: 'linear-gradient(135deg, #FDE68A, #F59E0B)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
    },
    patch: {
      fontFamily: "'Khmer OS Muol Light', 'Khmer OS Muol', 'Moul', serif",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 34,
      lineHeight: 1.65,
      letterSpacing: 0,
      textTransform: 'none',
      textEffect: 'gradient',
      textGradient: 'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)',
    },
  },
  {
    id: 'khmer-koulen-pop',
    label: 'ខ្មែរ គូលែន',
    previewStyle: {
      fontFamily: "'Khmer OS Koulen', 'Koulen', sans-serif",
      fontWeight: 400,
      fontSize: 12.5,
      color: '#9AF2C1',
      textShadow: '0 2px 8px rgba(154,242,193,0.45)',
    },
    patch: {
      fontFamily: "'Khmer OS Koulen', 'Koulen', sans-serif",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 40,
      lineHeight: 1.45,
      letterSpacing: 0.5,
      textTransform: 'none',
      color: '#9AF2C1',
      textEffect: 'shadow',
    },
  },
  {
    id: 'khmer-freehand',
    label: 'ខ្មែរ អក្សរដៃ',
    previewStyle: {
      fontFamily: "'Khmer OS Freehand', 'Freehand', cursive",
      fontWeight: 400,
      fontSize: 12.5,
      color: '#BCA6FF',
    },
    patch: {
      fontFamily: "'Khmer OS Freehand', 'Freehand', cursive",
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 32,
      lineHeight: 1.6,
      letterSpacing: 0,
      textTransform: 'none',
      color: '#BCA6FF',
      textEffect: 'shadow',
    },
  },
  {
    id: 'khmer-sub',
    label: 'ខ្មែរ Siemreap',
    previewStyle: {
      fontFamily: "'Khmer OS Siemreap', 'Siemreap', 'Kantumruy Pro', sans-serif",
      fontWeight: 500,
      fontSize: 11.5,
      color: '#9AF2C1',
    },
    patch: {
      fontFamily: "'Khmer OS Siemreap', 'Siemreap', 'Kantumruy Pro', sans-serif",
      fontWeight: 500,
      fontStyle: 'normal',
      fontSize: 24,
      lineHeight: 1.7,
      letterSpacing: 0,
      textTransform: 'none',
      textEffect: 'none',
    },
  },
];

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  layer,
  pageBackground,
  canvasWidth,
  canvasHeight,
  brandColors,
  onUpdatePageBackground,
  onUpdateLayer,
  onAlignLayer,
  onOpenObjectImageEditor,
  onQuickRemoveBackground,
  onQuickRemoveBackgroundAI,
  onRestoreOriginalImage,
  onOpenCropImage,
  onOpenResizeFrame,
  onOpenMagicResize,
  onAnimatePagesToVideo,
  onApplyHarmonicTheme,
  onApplyProTheme,
  onInsertSmartBlock,
  pageCount = 1,
  onQuickResizeFrame,
  onFitToCanvas,
  onZoomToSelection,
  onQuickAddElement,
}) => {
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [fontGroupFilter, setFontGroupFilter] = useState<'all' | 'luxury' | 'script' | 'modern' | 'khmer'>('all');
  const [canvasTab, setCanvasTab] = useState<'canvas' | 'themes'>('canvas');
  const [layerTab, setLayerTab] = useState<'quick' | 'style' | 'arrange'>('quick');

  if (!layer) {
    return (
      <aside className="properties-panel-scroll">
        <div className="pill-tabs" style={{ width: '100%', flexShrink: 0 }}>
          <button
            type="button"
            className={`pill-tab${canvasTab === 'canvas' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11.5, padding: '6px 4px' }}
            onClick={() => setCanvasTab('canvas')}
          >
            Canvas
          </button>
          <button
            type="button"
            className={`pill-tab${canvasTab === 'themes' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11.5, padding: '6px 4px' }}
            onClick={() => setCanvasTab('themes')}
          >
            Themes &amp; Blocks
          </button>
        </div>

        {canvasTab === 'canvas' && (
          <>
            {onQuickAddElement && (
              <div
                className="panel-section"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(154,242,193,0.1), rgba(188,166,255,0.1))',
                  borderColor: 'rgba(154, 242, 193, 0.28)',
                }}
              >
                <div className="panel-title">
                  <span style={{ color: 'var(--accent)' }}>Quick Add to Slide</span>
                  <span className="badge" style={{ fontSize: 9.5 }}>1-Click</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: 11, padding: '7px 4px' }}
                    onClick={() => onQuickAddElement('text')}
                  >
                    + Text
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '7px 4px' }}
                    onClick={() => onQuickAddElement('image')}
                  >
                    + Image
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '7px 4px' }}
                    onClick={() => onQuickAddElement('shape')}
                  >
                    + Shape
                  </button>
                </div>
              </div>
            )}

            <div className="panel-section">
          <div className="panel-title">
            <span>Frame &amp; Canvas Size</span>
            <span className="badge">{canvasWidth} × {canvasHeight}</span>
          </div>

          {onQuickResizeFrame && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Width (px)</label>
                <input
                  className="input"
                  type="number"
                  min={100}
                  max={4096}
                  value={canvasWidth}
                  onChange={(e) =>
                    onQuickResizeFrame(Math.max(100, Number(e.target.value) || 100), canvasHeight)
                  }
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Height (px)</label>
                <input
                  className="input"
                  type="number"
                  min={100}
                  max={4096}
                  value={canvasHeight}
                  onChange={(e) =>
                    onQuickResizeFrame(canvasWidth, Math.max(100, Number(e.target.value) || 100))
                  }
                />
              </div>
            </div>
          )}

          {onOpenResizeFrame && (
            <button
              className="btn btn-primary btn-sm"
              style={{ width: '100%' }}
              onClick={onOpenResizeFrame}
            >
              Custom Frame Size &amp; Presets…
            </button>
          )}
          {onOpenMagicResize && (
            <button
              className="btn btn-ai btn-sm"
              style={{ width: '100%' }}
              onClick={onOpenMagicResize}
              title="Auto-generate Instagram Story, Facebook Banner, YouTube Thumbnail & Flyer pages in 1 click"
            >
              <Sparkles size={13} color="var(--accent)" /> Magic Resize Campaign…
            </button>
          )}
          {onAnimatePagesToVideo && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', borderColor: 'rgba(188, 166, 255, 0.35)' }}
              onClick={onAnimatePagesToVideo}
              title="Turn your Design page(s) into an animated multi-scene Video with smooth transitions"
            >
              <Film size={13} color="var(--accent-secondary)" /> Animate {pageCount > 1 ? `All ${pageCount} Pages` : 'Page'} → Video
            </button>
          )}
        </div>
          </>
        )}

        {canvasTab === 'themes' && onInsertSmartBlock && (
          <div className="panel-section">
            <div className="panel-title">
              <span>Smart UI Elements</span>
              <span className="badge" style={{ fontSize: 9.5 }}>1-Click</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(
                [
                  ['glass-card', 'Glass Card'],
                  ['cta-button', 'CTA Button'],
                  ['price-badge', 'Price Badge'],
                  ['star-rating', '★★★★★ Rating'],
                  ['promo-ribbon', 'Flash Ribbon'],
                ] as Array<[SmartBlockKind, string]>
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 10.5, padding: '6px 6px' }}
                  onClick={() => onInsertSmartBlock(kind)}
                >
                  + {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {canvasTab === 'themes' && onApplyProTheme && (
          <div className="panel-section">
            <div className="panel-title">
              <span>Pro Studio Themes</span>
              <span className="badge" style={{ fontSize: 9.5 }}>Font + Color</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {DESIGN_STYLE_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onApplyProTheme(theme)}
                  className="btn btn-secondary btn-sm"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 5,
                    padding: '7px 8px',
                  }}
                >
                  <span style={{ fontSize: 10.5, fontWeight: 700 }}>{theme.name}</span>
                  <span style={{ display: 'flex', gap: 4 }}>
                    {[theme.background, theme.surface, theme.accent, theme.textPrimary].map((hex, i) => (
                      <span
                        key={i}
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 999,
                          background: hex,
                          border: '1px solid rgba(255,255,255,0.22)',
                        }}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {canvasTab === 'themes' && onApplyHarmonicTheme && (
          <div className="panel-section">
            <div className="panel-title">
              <span>1-Click Color Theme Shuffle</span>
              <span className="badge" style={{ fontSize: 9.5 }}>Styles</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {HARMONIC_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onApplyHarmonicTheme(theme)}
                  className="btn btn-secondary btn-sm"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 5,
                    padding: '7px 8px',
                  }}
                >
                  <span style={{ fontSize: 10.5, fontWeight: 700 }}>{theme.name}</span>
                  <span style={{ display: 'flex', gap: 4 }}>
                    {theme.swatches.map((hex, i) => (
                      <span
                        key={i}
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 999,
                          background: hex,
                          border: '1px solid rgba(255,255,255,0.22)',
                        }}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {canvasTab === 'canvas' && (
        <div className="panel-section">
          <div className="panel-title">
            <span>Canvas Background</span>
          </div>

          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Background color</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(pageBackground) ? pageBackground : '#ffffff'}
              onChange={(e) => onUpdatePageBackground(e.target.value)}
              style={{
                width: 36,
                height: 34,
                borderRadius: 8,
                border: '1px solid var(--border-strong)',
                background: 'transparent',
                cursor: 'pointer',
                padding: 2,
              }}
            />
            <input
              className="input"
              value={pageBackground}
              onChange={(e) => onUpdatePageBackground(e.target.value)}
            />
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Studio &amp; ID Photo Backdrops
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {[
              { label: 'Transparent', value: 'transparent' },
              { label: 'White', value: '#FFFFFF' },
              { label: 'ID Blue', value: '#00A8FF' },
              { label: 'ID Red', value: '#DC2626' },
              { label: 'Soft Gray', value: '#E5E7EB' },
              { label: 'Studio Dark', value: '#0F172A' },
            ].map((bg) => (
              <button
                key={bg.value}
                className={
                  pageBackground.toLowerCase() === bg.value.toLowerCase()
                    ? 'btn btn-primary btn-sm'
                    : 'btn btn-secondary btn-sm'
                }
                style={{ fontSize: 10.5, padding: '5px 4px' }}
                onClick={() => onUpdatePageBackground(bg.value)}
              >
                {bg.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Studio Gradient Backdrops
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {[
              { label: 'Pearl', css: 'linear-gradient(135deg, #FFFFFF 0%, #EEF2FF 100%)', dark: false },
              { label: 'Lilac', css: 'linear-gradient(135deg, #FAF5FF 0%, #E9D5FF 100%)', dark: false },
              { label: 'Mint', css: 'linear-gradient(135deg, #ECFDF5 0%, #A7F3D0 100%)', dark: false },
              { label: 'Aurora', css: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 55%, #064E3B 100%)', dark: true },
              { label: 'Sunset', css: 'linear-gradient(135deg, #FEF3C7 0%, #FBCFE8 100%)', dark: false },
              { label: 'Obsidian', css: 'linear-gradient(135deg, #090C11 0%, #1E293B 100%)', dark: true },
            ].map((grad) => (
              <button
                key={grad.label}
                onClick={() => onUpdatePageBackground(grad.css)}
                style={{
                  padding: '7px 4px',
                  borderRadius: 8,
                  background: grad.css,
                  color: grad.dark ? '#F8FAFC' : '#0F172A',
                  fontSize: 10.5,
                  fontWeight: 700,
                  border:
                    pageBackground === grad.css
                      ? '2px solid var(--accent)'
                      : '1px solid rgba(255,255,255,0.16)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
                }}
              >
                {grad.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Brand Swatches</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[...new Set([...brandColors, '#FFFFFF', '#F8FAFC', '#0F172A'])].map((c) => (
              <button
                key={c}
                className="swatch-dot"
                onClick={() => onUpdatePageBackground(c)}
                title={c}
                style={{
                  background: c,
                  border:
                    pageBackground.toLowerCase() === c.toLowerCase()
                      ? '2px solid var(--accent)'
                      : '1.5px solid rgba(255,255,255,0.2)',
                }}
              />
            ))}
          </div>
        </div>
        )}

        <div className="subtext-card" style={{ fontSize: 11, padding: '2px 4px', flexShrink: 0 }}>
          Tip: Click any item on the slide to edit it, or press{' '}
          <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>?</span> for shortcuts.
        </div>
      </aside>
    );
  }

  const overflowing = isTextOverflowing(layer);
  const filters: ImageFilters = layer.filters || { ...DEFAULT_FILTERS };

  const handleImageReplace = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateLayer(layer.id, { src: String(reader.result || '') }, true);
    };
    reader.readAsDataURL(file);
  };

  const updateFilter = (patch: Partial<ImageFilters>) => {
    onUpdateLayer(layer.id, { filters: { ...filters, ...patch } }, true);
  };

  return (
    <aside className="properties-panel-scroll">
      {/* Compact Selected Header + Easy 3-Tab Switcher (Quick | Style | Arrange) */}
      <div className="panel-section" style={{ padding: '10px 11px', gap: 8 }}>
        <div className="panel-title">
          <span>Selected {layer.type}</span>
          {layer.locked && <span className="badge" style={{ color: 'var(--warning)' }}>Locked</span>}
        </div>
        <input
          className="input"
          value={layer.name}
          onChange={(e) => onUpdateLayer(layer.id, { name: e.target.value }, true)}
          style={{ padding: '6px 10px', fontSize: 12 }}
        />
        <div className="pill-tabs" style={{ width: '100%' }}>
          <button
            type="button"
            className={`pill-tab${layerTab === 'quick' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11, padding: '5px 4px' }}
            onClick={() => setLayerTab('quick')}
          >
            Quick
          </button>
          <button
            type="button"
            className={`pill-tab${layerTab === 'style' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11, padding: '5px 4px' }}
            onClick={() => setLayerTab('style')}
          >
            Style
          </button>
          <button
            type="button"
            className={`pill-tab${layerTab === 'arrange' ? ' active' : ''}`}
            style={{ flex: 1, fontSize: 11, padding: '5px 4px' }}
            onClick={() => setLayerTab('arrange')}
          >
            Arrange
          </button>
        </div>
      </div>

      {/* TEXT CONTROLS (with 1-Click Cool Style Presets!) */}
      {layer.type === 'text' && (layerTab === 'quick' || layerTab === 'style') && (
        <>
          <div className="panel-section">
            <div className="panel-title">
              <span style={{ color: 'var(--accent)' }}>Cool Text Styles</span>
              <span style={{ fontSize: 10, fontWeight: 500, textTransform: 'none' }}>1-Click</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {COOL_TEXT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => onUpdateLayer(layer.id, preset.patch, true)}
                  style={{
                    padding: '9px 6px',
                    borderRadius: 8,
                    background: '#0B0F16',
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 40,
                    fontSize: 12.5,
                    transition: 'border-color 0.14s, transform 0.12s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-strong)';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <span style={preset.previewStyle}>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel-section">
            <div className="panel-title">Typography &amp; Effects</div>
            <textarea
              className="input"
              rows={2}
              value={layer.text || ''}
              onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value }, true)}
            />

            {overflowing && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'rgba(244, 197, 107, 0.13)',
                  border: '1px solid rgba(244, 197, 107, 0.35)',
                  fontSize: 11.5,
                  color: 'var(--warning)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <AlertTriangle size={14} /> Text overflows box
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      onUpdateLayer(
                        layer.id,
                        { fontSize: Math.max(12, Math.round((layer.fontSize || 24) * 0.85)) },
                        true
                      )
                    }
                  >
                    Fit text
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => onUpdateLayer(layer.id, { height: layer.height + 40 }, true)}
                  >
                    Resize box
                  </button>
                </div>
              </div>
            )}

            {/* Visual Pretty Font Picker */}
            <div style={{ position: 'relative' }}>
              <button
                className="input"
                type="button"
                onClick={() => setFontPickerOpen((v) => !v)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '8px 11px',
                }}
              >
                <span
                  style={{
                    fontFamily: layer.fontFamily || 'Outfit, Plus Jakarta Sans, sans-serif',
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  {FONT_CATALOG.find((f) => f.family === layer.fontFamily)?.name ||
                    (layer.fontFamily || 'Outfit').split(',')[0]}
                </span>
                <ChevronDown size={14} color="var(--text-muted)" />
              </button>

              {fontPickerOpen && (
                <div
                  className="dropdown-menu"
                  style={{
                    position: 'absolute',
                    top: 40,
                    left: 0,
                    right: 0,
                    maxHeight: 300,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', padding: '2px 2px 6px', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, background: 'rgba(18, 24, 36, 0.98)', zIndex: 2 }}>
                    {(
                      [
                        ['all', 'All'],
                        ['luxury', 'Luxury'],
                        ['script', 'Script'],
                        ['modern', 'Modern'],
                        ['khmer', 'ខ្មែរ OS'],
                      ] as const
                    ).map(([grp, label]) => (
                      <button
                        key={grp}
                        type="button"
                        className={fontGroupFilter === grp ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ flex: '1 1 auto', fontSize: 10, padding: '3px 5px' }}
                        onClick={() => setFontGroupFilter(grp)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {FONT_CATALOG.filter((f) =>
                    fontGroupFilter === 'all' ? true : f.group === fontGroupFilter
                  ).map((f) => {
                    const active = layer.fontFamily === f.family;
                    return (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => {
                          onUpdateLayer(
                            layer.id,
                            {
                              fontFamily: f.family,
                              ...(f.group === 'khmer' ? { lineHeight: Math.max(layer.lineHeight || 1.25, 1.55) } : {}),
                            },
                            true
                          );
                          setFontPickerOpen(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 9px',
                          borderRadius: 7,
                          textAlign: 'left',
                          background: active ? 'var(--accent-soft)' : 'transparent',
                          border: `1px solid ${active ? 'rgba(154,242,193,0.4)' : 'transparent'}`,
                        }}
                        onMouseEnter={(e) => {
                          if (!active) e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                        }}
                        onMouseLeave={(e) => {
                          if (!active) e.currentTarget.style.background = 'transparent';
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontFamily: f.family,
                              fontSize: 15,
                              color: active ? 'var(--accent)' : 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {f.sample}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{f.name}</div>
                        </div>
                        <span className="badge" style={{ fontSize: 9.5, flexShrink: 0 }}>
                          {f.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Size (px)</label>
                <input
                  className="input"
                  type="number"
                  min={8}
                  max={180}
                  value={layer.fontSize || 24}
                  onChange={(e) => onUpdateLayer(layer.id, { fontSize: Number(e.target.value) }, true)}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Weight</label>
                <select
                  className="input"
                  value={layer.fontWeight || 600}
                  onChange={(e) => onUpdateLayer(layer.id, { fontWeight: Number(e.target.value) }, true)}
                >
                  <option value={400}>Regular</option>
                  <option value={500}>Medium</option>
                  <option value={600}>SemiBold</option>
                  <option value={700}>Bold</option>
                  <option value={800}>Extra Bold</option>
                </select>
              </div>
            </div>

            {/* Alignment + Italic + Uppercase + Color */}
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <div className="pill-tabs" style={{ flex: 1 }}>
                {(
                  [
                    ['left', <AlignLeft key="l" size={14} />],
                    ['center', <AlignCenter key="c" size={14} />],
                    ['right', <AlignRight key="r" size={14} />],
                  ] as const
                ).map(([align, icon]) => (
                  <button
                    key={align}
                    className={`pill-tab${layer.textAlign === align ? ' active' : ''}`}
                    style={{ flex: 1, padding: '5px 0' }}
                    onClick={() => onUpdateLayer(layer.id, { textAlign: align }, true)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              <button
                className={layer.fontStyle === 'italic' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                style={{ padding: '6px 9px', fontStyle: 'italic' }}
                title="Italic"
                onClick={() =>
                  onUpdateLayer(
                    layer.id,
                    { fontStyle: layer.fontStyle === 'italic' ? 'normal' : 'italic' },
                    true
                  )
                }
              >
                I
              </button>
              <button
                className={layer.textTransform === 'uppercase' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                style={{ padding: '6px 7px', fontSize: 11 }}
                title="Uppercase"
                onClick={() =>
                  onUpdateLayer(
                    layer.id,
                    { textTransform: layer.textTransform === 'uppercase' ? 'none' : 'uppercase' },
                    true
                  )
                }
              >
                AA
              </button>
              <input
                type="color"
                value={layer.color || '#111827'}
                onChange={(e) => onUpdateLayer(layer.id, { color: e.target.value }, true)}
                style={{ width: 32, height: 30, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
              {typeof window !== 'undefined' && 'EyeDropper' in window && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '6px 7px' }}
                  title="Pick any color from screen (Eyedropper)"
                  onClick={() => {
                    const Ctor = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
                    void new Ctor()
                      .open()
                      .then((res) => {
                        if (res?.sRGBHex) onUpdateLayer(layer.id, { color: res.sRGBHex }, true);
                      })
                      .catch(() => {});
                  }}
                >
                  <Pipette size={13} color="var(--accent)" />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {QUICK_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => onUpdateLayer(layer.id, { color: c }, true)}
                  title={c}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    background: c,
                    border:
                      layer.color?.toLowerCase() === c.toLowerCase()
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border-strong)',
                  }}
                />
              ))}
            </div>

            {/* Spacing & Line Height */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Letter Spacing ({layer.letterSpacing ?? 0}px)
                </label>
                <input
                  type="range"
                  min={-2}
                  max={12}
                  step={0.5}
                  value={layer.letterSpacing ?? 0}
                  onChange={(e) =>
                    onUpdateLayer(layer.id, { letterSpacing: Number(e.target.value) }, true)
                  }
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Line Height ({(layer.lineHeight ?? 1.25).toFixed(2)})
                </label>
                <input
                  type="range"
                  min={0.9}
                  max={2}
                  step={0.05}
                  value={layer.lineHeight ?? 1.25}
                  onChange={(e) =>
                    onUpdateLayer(layer.id, { lineHeight: Number(e.target.value) }, true)
                  }
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            {/* Text Effect Selector */}
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                Text Effect
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {(['none', 'shadow', 'neon', 'gradient', 'outline', 'pill', 'retro'] as const).map(
                  (eff) => (
                    <button
                      key={eff}
                      className={
                        (layer.textEffect || 'none') === eff
                          ? 'btn btn-primary btn-sm'
                          : 'btn btn-secondary btn-sm'
                      }
                      style={{ padding: '4px 4px', fontSize: 11, textTransform: 'capitalize' }}
                      onClick={() => onUpdateLayer(layer.id, { textEffect: eff }, true)}
                    >
                      {eff}
                    </button>
                  )
                )}
              </div>
            </div>

            {layer.textEffect === 'gradient' && (
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                  Gradient Palette
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {TEXT_GRADIENTS.map((g) => (
                    <button
                      key={g.name}
                      onClick={() => onUpdateLayer(layer.id, { textGradient: g.css }, true)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 7,
                        background: g.css,
                        color: '#090C11',
                        fontWeight: 700,
                        fontSize: 11,
                        border:
                          layer.textGradient === g.css
                            ? '2px solid #FFFFFF'
                            : '1px solid rgba(255,255,255,0.2)',
                      }}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {layer.textEffect === 'pill' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pill Background</label>
                <input
                  type="color"
                  value={layer.textBgColor || '#9AF2C1'}
                  onChange={(e) => onUpdateLayer(layer.id, { textBgColor: e.target.value }, true)}
                />
              </div>
            )}
          </div>
        </>
      )}

      {/* IMAGE CONTROLS (Easy Quick Tab vs Deeper Style Tab!) */}
      {layer.type === 'image' && (
        <>
          {layerTab === 'quick' && (
            <>
              <div className="panel-section panel-hero-aurora">
            <div className="panel-title">
              <span style={{ color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={12} /> AI Cutout Studio
              </span>
              <span
                className="badge"
                style={{
                  fontSize: 9,
                  padding: '2px 7px',
                  color: '#9AF2C1',
                  background: 'rgba(154, 242, 193, 0.14)',
                  borderColor: 'rgba(154, 242, 193, 0.35)',
                }}
              >
                NEURAL HD
              </span>
            </div>
            {onQuickRemoveBackgroundAI && (
              <button
                className="btn btn-primary btn-sm"
                style={{ width: '100%' }}
                onClick={() => onQuickRemoveBackgroundAI(layer.id)}
              >
                <Sparkles size={13} /> AI Remove BG
              </button>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {onOpenCropImage && (
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '6px 6px' }}
                  title="Interactive Crop, Straighten & Aspect Ratio Frame"
                  onClick={() => onOpenCropImage(layer.id)}
                >
                  <Crop size={12} color="var(--accent-secondary)" /> Crop Photo
                </button>
              )}
              {onQuickRemoveBackground && (
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '6px 6px' }}
                  title="Fast Studio Matte cutout with edge defringing & letter holes"
                  onClick={() => onQuickRemoveBackground(layer.id)}
                >
                  <Sparkles size={12} color="var(--accent)" /> Fast Logo
                </button>
              )}
              <button
                className="btn btn-ai btn-sm"
                style={{ fontSize: 11, padding: '6px 6px' }}
                title="Paint or trace exact areas to erase or keep"
                onClick={() => onOpenObjectImageEditor(layer.id, 'background', 'manual-draw')}
              >
                <Paintbrush size={12} color="var(--accent)" /> Draw Brush
              </button>
              <button
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11, padding: '6px 6px' }}
                onClick={() => onOpenObjectImageEditor(layer.id, 'person')}
              >
                <Wand2 size={12} /> Edit Face
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <label
                className="btn btn-secondary btn-sm"
                style={{ cursor: 'pointer', flex: 1, fontSize: 11, padding: '6px 8px' }}
              >
                <Upload size={12} /> Replace Image
                <input type="file" accept="image/*" hidden onChange={handleImageReplace} />
              </label>
              {layer.originalSrc && onRestoreOriginalImage && (
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--warning)', fontSize: 11, padding: '6px 8px' }}
                  onClick={() => onRestoreOriginalImage(layer.id)}
                >
                  Restore
                </button>
              )}
            </div>
          </div>

          <div className="panel-section">
            <div className="panel-title">
              <span>Quick Photo Looks</span>
              <button
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                onClick={() => setLayerTab('style')}
              >
                More Styles →
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {(
                [
                  { id: 'none', label: 'Original', grad: 'linear-gradient(135deg, #334155 0%, #64748B 52%, #CBD5E1 100%)' },
                  { id: 'warm', label: 'Warm', grad: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 55%, #FDE68A 100%)' },
                  { id: 'cool', label: 'Cool', grad: 'linear-gradient(135deg, #1D4ED8 0%, #0EA5E9 55%, #A5F3FC 100%)' },
                  { id: 'vivid', label: 'Vivid', grad: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 50%, #34D399 100%)' },
                  { id: 'studio', label: 'Studio', grad: 'linear-gradient(135deg, #0F172A 0%, #475569 52%, #9AF2C1 100%)' },
                  { id: 'bw', label: 'B&W', grad: 'linear-gradient(135deg, #09090B 0%, #52525B 52%, #F4F4F5 100%)' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`filter-swatch-card${filters.preset === preset.id ? ' active' : ''}`}
                  onClick={() => updateFilter({ preset: preset.id })}
                >
                  <span className="filter-swatch-preview" style={{ background: preset.grad }} />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel-section">
            <div className="panel-title">Quick Position</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11 }}
                onClick={() => {
                  onAlignLayer(layer.id, 'center');
                  onAlignLayer(layer.id, 'middle');
                }}
              >
                Center on Slide
              </button>
              {onFitToCanvas && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11 }}
                  onClick={() => onFitToCanvas(layer.id)}
                >
                  <Maximize size={11} /> Fill Slide
                </button>
              )}
            </div>
          </div>
            </>
          )}

          {layerTab === 'style' && (
            <>
          <div className="panel-section">
            <div className="panel-title">Frame, Mask, Border &amp; Shadow</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 0.85fr)', gap: 9 }}>
              <div style={{ minWidth: 0 }}>
                <label className="prop-field-label">Fit Mode</label>
                <select
                  className="input"
                  value={layer.fit || 'cover'}
                  onChange={(e) => onUpdateLayer(layer.id, { fit: e.target.value as 'cover' | 'contain' }, true)}
                >
                  <option value="cover">Fill (Cover)</option>
                  <option value="contain">Fit (Contain)</option>
                </select>
              </div>
              <div style={{ minWidth: 0 }}>
                <label className="prop-field-label">Radius (px)</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={500}
                  value={layer.cornerRadius || 0}
                  onChange={(e) => onUpdateLayer(layer.id, { cornerRadius: Number(e.target.value) }, true)}
                />
              </div>
            </div>

            <div className="prop-field-label" style={{ marginBottom: 0 }}>Shape Mask Cutout</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
              {IMAGE_MASK_OPTIONS.map((m) => {
                const active = (layer.maskShape || 'none') === m.id;
                const renderMaskGlyph = () => {
                  switch (m.id) {
                    case 'circle':
                      return <circle cx="10" cy="10" r="7" fill="currentColor" opacity={active ? 0.9 : 0.65} />;
                    case 'pill':
                      return <rect x="2" y="5" width="16" height="10" rx="5" fill="currentColor" opacity={active ? 0.9 : 0.65} />;
                    case 'arch':
                      return <path d="M4 17 V9 A6 6 0 0 1 16 9 V17 Z" fill="currentColor" opacity={active ? 0.9 : 0.65} />;
                    case 'hexagon':
                      return <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" fill="currentColor" opacity={active ? 0.9 : 0.65} />;
                    case 'diamond':
                      return <polygon points="10,2 18,10 10,18 2,10" fill="currentColor" opacity={active ? 0.9 : 0.65} />;
                    case 'star':
                      return (
                        <polygon
                          points="10,2 12.4,7.2 18,7.9 13.8,11.7 14.9,17.4 10,14.5 5.1,17.4 6.2,11.7 2,7.9 7.6,7.2"
                          fill="currentColor"
                          opacity={active ? 0.9 : 0.65}
                        />
                      );
                    case 'heart':
                      return (
                        <path
                          d="M10 17 C10 17 3 12.6 3 7.8 C3 5.2 5 3.5 7.2 3.5 C8.6 3.5 9.5 4.2 10 5.2 C10.5 4.2 11.4 3.5 12.8 3.5 C15 3.5 17 5.2 17 7.8 C17 12.6 10 17 10 17 Z"
                          fill="currentColor"
                          opacity={active ? 0.9 : 0.65}
                        />
                      );
                    default:
                      return (
                        <rect
                          x="3"
                          y="3"
                          width="14"
                          height="14"
                          rx="2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeDasharray="3 2"
                        />
                      );
                  }
                };
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`mask-chip-btn${active ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateLayer(
                        layer.id,
                        {
                          maskShape: m.id,
                          ...(m.id !== 'none' ? { cornerRadius: 0 } : {}),
                        },
                        true
                      )
                    }
                  >
                    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                      {renderMaskGlyph()}
                    </svg>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: 10, alignItems: 'end' }}>
              <div style={{ minWidth: 0 }}>
                <label className="prop-field-label">Blend Mode</label>
                <select
                  className="input"
                  value={layer.blendMode || 'normal'}
                  onChange={(e) =>
                    onUpdateLayer(layer.id, { blendMode: e.target.value as LayerBlendMode }, true)
                  }
                >
                  {BLEND_MODE_OPTIONS.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      {bm.label}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ minWidth: 0, paddingBottom: 6 }}>
                <label className="prop-field-label">
                  <span>Blur</span>
                  <span className="prop-val-chip">{layer.blurPx || 0}px</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={layer.blurPx || 0}
                  onChange={(e) =>
                    onUpdateLayer(layer.id, { blurPx: Number(e.target.value) }, true)
                  }
                  style={{ width: '100%', display: 'block', marginTop: 6 }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 9, alignItems: 'end' }}>
              <div style={{ minWidth: 0 }}>
                <label className="prop-field-label">Photo Border (px)</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={40}
                  value={layer.borderWidth || 0}
                  onChange={(e) => onUpdateLayer(layer.id, { borderWidth: Number(e.target.value) }, true)}
                />
              </div>
              <label className="prop-color-well" title="Border color">
                <input
                  type="color"
                  value={layer.borderColor || '#FFFFFF'}
                  onChange={(e) => onUpdateLayer(layer.id, { borderColor: e.target.value }, true)}
                />
              </label>
            </div>

            <div className="prop-field-label" style={{ marginBottom: 0 }}>Drop Shadow</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
              {(
                [
                  { id: 'none', label: 'None', glow: 'none' },
                  { id: 'soft', label: 'Soft', glow: '0 4px 10px rgba(0,0,0,0.65)' },
                  { id: 'elevated', label: 'Deep', glow: '0 8px 18px rgba(0,0,0,0.85)' },
                  { id: 'glow', label: 'Aurora', glow: '0 0 12px rgba(154,242,193,0.75)' },
                ] as const
              ).map((sh) => {
                const active = (layer.shadow || 'none') === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    className={`mask-chip-btn${active ? ' active' : ''}`}
                    onClick={() => onUpdateLayer(layer.id, { shadow: sh.id }, true)}
                  >
                    <span
                      style={{
                        width: 18,
                        height: 12,
                        borderRadius: 4,
                        background: active ? '#9AF2C1' : '#64748B',
                        boxShadow: sh.glow,
                        display: 'block',
                      }}
                    />
                    <span>{sh.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-section">
            <div className="panel-title">
              <span>Color Filters</span>
              <button
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 11 }}
                onClick={() => onUpdateLayer(layer.id, { filters: { ...DEFAULT_FILTERS } }, true)}
              >
                Reset
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {(
                [
                  { id: 'none', label: 'Original', grad: 'linear-gradient(135deg, #334155 0%, #64748B 52%, #CBD5E1 100%)' },
                  { id: 'warm', label: 'Warm', grad: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 55%, #FDE68A 100%)' },
                  { id: 'cool', label: 'Cool', grad: 'linear-gradient(135deg, #1D4ED8 0%, #0EA5E9 55%, #A5F3FC 100%)' },
                  { id: 'vivid', label: 'Vivid', grad: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 50%, #34D399 100%)' },
                  { id: 'studio', label: 'Studio', grad: 'linear-gradient(135deg, #0F172A 0%, #475569 52%, #9AF2C1 100%)' },
                  { id: 'bw', label: 'B&W', grad: 'linear-gradient(135deg, #09090B 0%, #52525B 52%, #F4F4F5 100%)' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`filter-swatch-card${filters.preset === preset.id ? ' active' : ''}`}
                  onClick={() => updateFilter({ preset: preset.id })}
                >
                  <span className="filter-swatch-preview" style={{ background: preset.grad }} />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
            <div>
              <label className="prop-field-label">
                <span>Exposure</span>
                <span className="prop-val-chip">{filters.exposure > 0 ? `+${filters.exposure}` : filters.exposure}</span>
              </label>
              <input
                type="range"
                min={-40}
                max={40}
                value={filters.exposure}
                onChange={(e) => updateFilter({ exposure: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="prop-field-label">
                <span>Contrast</span>
                <span className="prop-val-chip">{filters.contrast > 0 ? `+${filters.contrast}` : filters.contrast}</span>
              </label>
              <input
                type="range"
                min={-40}
                max={40}
                value={filters.contrast}
                onChange={(e) => updateFilter({ contrast: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="prop-field-label">
                <span>Saturation</span>
                <span className="prop-val-chip">{filters.saturation > 0 ? `+${filters.saturation}` : filters.saturation}</span>
              </label>
              <input
                type="range"
                min={-50}
                max={50}
                value={filters.saturation}
                onChange={(e) => updateFilter({ saturation: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
              <input
                type="checkbox"
                checked={filters.preserveProductColors}
                onChange={(e) => updateFilter({ preserveProductColors: e.target.checked })}
              />
              Preserve product colors
            </label>
          </div>
            </>
          )}
        </>
      )}

      {/* SHAPE & PEN STROKE CONTROLS */}
      {layer.type === 'shape' && (layerTab === 'quick' || layerTab === 'style') && (
        <div className="panel-section">
          <div className="panel-title">
            {layer.shapeKind === 'path' ? 'Pen Stroke Appearance' : 'Shape Appearance'}
          </div>

          {layer.shapeKind !== 'path' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
              {(
                [
                  ['rect', 'Rect'],
                  ['circle', 'Circle'],
                  ['pill', 'Pill'],
                  ['triangle', 'Triangle'],
                  ['star', 'Star'],
                  ['line', 'Arrow'],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  className={
                    (layer.shapeKind || 'rect') === kind ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'
                  }
                  style={{ fontSize: 10.5, padding: '4px 3px' }}
                  onClick={() => onUpdateLayer(layer.id, { shapeKind: kind }, true)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {layer.shapeKind === 'path' ? 'Stroke Color' : 'Fill Color'}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="color"
              value={
                layer.shapeKind === 'path'
                  ? layer.stroke || '#9AF2C1'
                  : layer.fill && layer.fill !== 'transparent'
                    ? layer.fill
                    : '#9AF2C1'
              }
              onChange={(e) =>
                onUpdateLayer(
                  layer.id,
                  layer.shapeKind === 'path'
                    ? { stroke: e.target.value }
                    : { fill: e.target.value, fillGradient: undefined },
                  true
                )
              }
              style={{ width: 34, height: 32, border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
            <input
              className="input"
              value={layer.shapeKind === 'path' ? layer.stroke || '#9AF2C1' : layer.fill || '#9AF2C1'}
              onChange={(e) =>
                onUpdateLayer(
                  layer.id,
                  layer.shapeKind === 'path'
                    ? { stroke: e.target.value }
                    : { fill: e.target.value, fillGradient: undefined },
                  true
                )
              }
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {QUICK_COLORS.map((c) => (
              <button
                key={c}
                className="swatch-dot"
                onClick={() =>
                  onUpdateLayer(
                    layer.id,
                    layer.shapeKind === 'path' ? { stroke: c } : { fill: c, fillGradient: undefined },
                    true
                  )
                }
                title={c}
                style={{
                  width: 22,
                  height: 22,
                  background: c,
                  border:
                    !layer.fillGradient &&
                    (layer.shapeKind === 'path' ? layer.stroke : layer.fill)?.toLowerCase() ===
                      c.toLowerCase()
                      ? '2px solid var(--accent)'
                      : '1px solid var(--border-strong)',
                }}
              />
            ))}
          </div>

          {layer.shapeKind !== 'path' && (
            <>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                <span>Gradient Fill</span>
                {layer.fillGradient && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: 0, fontSize: 10.5, color: 'var(--accent)' }}
                    onClick={() => onUpdateLayer(layer.id, { fillGradient: undefined }, true)}
                  >
                    Use Solid
                  </button>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {SHAPE_GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    title={g.label}
                    onClick={() => onUpdateLayer(layer.id, { fillGradient: g.css }, true)}
                    style={{
                      height: 24,
                      borderRadius: 7,
                      background: g.css,
                      border:
                        layer.fillGradient === g.css
                          ? '2px solid #FFFFFF'
                          : '1px solid rgba(255,255,255,0.2)',
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn btn-ai btn-sm"
                style={{ width: '100%', fontSize: 11, marginTop: 4 }}
                onClick={() =>
                  onUpdateLayer(
                    layer.id,
                    {
                      fill: 'rgba(255, 255, 255, 0.14)',
                      fillGradient: SHAPE_GRADIENT_PRESETS.find((p) => p.id === 'glass')?.css,
                      stroke: 'rgba(255, 255, 255, 0.34)',
                      strokeWidth: 1.5,
                      cornerRadius: Math.max(16, layer.cornerRadius || 0),
                      shadow: 'elevated',
                      opacity: 0.92,
                    },
                    true
                  )
                }
              >
                <Sparkles size={12} color="var(--accent)" /> Apply Glassmorphism Card Style
              </button>
            </>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Blend Mode</label>
              <select
                className="input"
                value={layer.blendMode || 'normal'}
                onChange={(e) =>
                  onUpdateLayer(layer.id, { blendMode: e.target.value as LayerBlendMode }, true)
                }
              >
                {BLEND_MODE_OPTIONS.map((bm) => (
                  <option key={bm.id} value={bm.id}>
                    {bm.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Glow Blur ({layer.blurPx || 0}px)
              </label>
              <input
                type="range"
                min={0}
                max={40}
                value={layer.blurPx || 0}
                onChange={(e) =>
                  onUpdateLayer(layer.id, { blurPx: Number(e.target.value) }, true)
                }
                style={{ width: '100%', marginTop: 9 }}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {layer.shapeKind === 'path' ? 'Stroke (px)' : 'Border (px)'}
              </label>
              <input
                className="input"
                type="number"
                min={0}
                max={30}
                value={layer.strokeWidth || 0}
                onChange={(e) => onUpdateLayer(layer.id, { strokeWidth: Number(e.target.value) }, true)}
              />
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Radius (px)</label>
              <input
                className="input"
                type="number"
                min={0}
                max={300}
                value={layer.cornerRadius || 0}
                onChange={(e) => onUpdateLayer(layer.id, { cornerRadius: Number(e.target.value) }, true)}
              />
            </div>
          </div>
        </div>
      )}

      {/* LAYOUT, TRANSFORM & ALIGNMENT */}
      {layerTab === 'arrange' && (
      <>
      <div className="panel-section">
        <div className="panel-title">
          <span>Transform &amp; Align</span>
          {onZoomToSelection && (
            <button
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 6px', fontSize: 10.5 }}
              onClick={() => onZoomToSelection(layer.id)}
              title="Zoom to Selection (Shift+2)"
            >
              <ScanSearch size={12} /> Focus
            </button>
          )}
        </div>

        {/* Quick Flip, Rotate & Fit Canvas */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
          <button
            className={layer.flipX ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            title="Flip Horizontal (Shift+H)"
            style={{ padding: '5px 4px' }}
            onClick={() => onUpdateLayer(layer.id, { flipX: !layer.flipX }, true)}
          >
            <FlipHorizontal2 size={13} />
          </button>
          <button
            className={layer.flipY ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            title="Flip Vertical (Shift+V)"
            style={{ padding: '5px 4px' }}
            onClick={() => onUpdateLayer(layer.id, { flipY: !layer.flipY }, true)}
          >
            <FlipVertical2 size={13} />
          </button>
          <button
            className="btn btn-secondary btn-sm"
            title="Rotate -90°"
            style={{ padding: '5px 4px' }}
            onClick={() => onUpdateLayer(layer.id, { rotation: ((layer.rotation || 0) - 90) % 360 }, true)}
          >
            <RotateCcw size={13} />
          </button>
          <button
            className="btn btn-secondary btn-sm"
            title="Rotate +90°"
            style={{ padding: '5px 4px' }}
            onClick={() => onUpdateLayer(layer.id, { rotation: ((layer.rotation || 0) + 90) % 360 }, true)}
          >
            <RotateCw size={13} />
          </button>
        </div>

        {/* Proportional Quick Scale + Fit Canvas */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: 5 }}>
          <button
            className="btn btn-secondary btn-sm"
            style={{ fontSize: 11, padding: '4px 6px' }}
            onClick={() => {
              const nextW = Math.max(24, Math.round(layer.width * 0.85));
              const nextH = Math.max(24, Math.round(layer.height * 0.85));
              onUpdateLayer(
                layer.id,
                {
                  width: nextW,
                  height: nextH,
                  x: Math.round(layer.x + (layer.width - nextW) / 2),
                  y: Math.round(layer.y + (layer.height - nextH) / 2),
                },
                true
              );
            }}
          >
            Scale −15%
          </button>
          <button
            className="btn btn-secondary btn-sm"
            style={{ fontSize: 11, padding: '4px 6px' }}
            onClick={() => {
              const nextW = Math.round(layer.width * 1.15);
              const nextH = Math.round(layer.height * 1.15);
              onUpdateLayer(
                layer.id,
                {
                  width: nextW,
                  height: nextH,
                  x: Math.round(layer.x - (nextW - layer.width) / 2),
                  y: Math.round(layer.y - (nextH - layer.height) / 2),
                },
                true
              );
            }}
          >
            Scale +15%
          </button>
          {onFitToCanvas && (
            <button
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11, padding: '4px 6px' }}
              onClick={() => onFitToCanvas(layer.id)}
              title="Scale & center layer to fill canvas"
            >
              <Maximize size={11} /> Fit Canvas
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'left')}>
            Left
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'center')}>
            Center
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'right')}>
            Right
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'top')}>
            Top
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'middle')}>
            Middle
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onAlignLayer(layer.id, 'bottom')}>
            Bottom
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>X</label>
            <input
              className="input"
              type="number"
              value={layer.x}
              onChange={(e) => onUpdateLayer(layer.id, { x: Number(e.target.value) }, true)}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Y</label>
            <input
              className="input"
              type="number"
              value={layer.y}
              onChange={(e) => onUpdateLayer(layer.id, { y: Number(e.target.value) }, true)}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Width</label>
            <input
              className="input"
              type="number"
              value={layer.width}
              onChange={(e) => onUpdateLayer(layer.id, { width: Math.max(10, Number(e.target.value)) }, true)}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Height</label>
            <input
              className="input"
              type="number"
              value={layer.height}
              onChange={(e) => onUpdateLayer(layer.id, { height: Math.max(10, Number(e.target.value)) }, true)}
            />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Rotation (°)</label>
            <input
              className="input"
              type="number"
              value={layer.rotation || 0}
              onChange={(e) => onUpdateLayer(layer.id, { rotation: Number(e.target.value) }, true)}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Opacity ({Math.round((layer.opacity ?? 1) * 100)}%)
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={layer.opacity ?? 1}
              onChange={(e) => onUpdateLayer(layer.id, { opacity: Number(e.target.value) }, true)}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>
        </div>
      </div>

      {/* TEMPLATE FIELD */}
      <div className="panel-section">
        <div className="panel-title">Template Field</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={Boolean(layer.isTemplateField)}
            onChange={(e) => onUpdateLayer(layer.id, { isTemplateField: e.target.checked }, true)}
          />
          Editable template field
        </label>
        {layer.isTemplateField && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <select
              className="input"
              value={layer.fieldKey || 'none'}
              onChange={(e) =>
                onUpdateLayer(layer.id, { fieldKey: e.target.value as TemplateFieldKey }, true)
              }
            >
              <option value="none">Custom field</option>
              <option value="productName">Product name</option>
              <option value="price">Price</option>
              <option value="description">Description</option>
              <option value="photo">Photo</option>
              <option value="logo">Logo</option>
              <option value="cta">CTA</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={Boolean(layer.requiredField)}
                onChange={(e) => onUpdateLayer(layer.id, { requiredField: e.target.checked }, true)}
              />
              Required before export
            </label>
          </div>
        )}
      </div>
      </>
      )}
    </aside>
  );
};
