export type FilterCategory = 'All' | 'Favorites' | 'Featured' | 'Cinema' | 'Warm' | 'Cool' | 'Retro' | 'Mono';
export type EffectCategory = 'All' | 'Favorites' | 'Trending' | 'Light' | 'Retro' | 'Glitch' | 'Frame';

export interface VideoFilterPreset {
  id: string;
  label: string;
  category: Exclude<FilterCategory, 'All' | 'Favorites'>;
  css: string;
  previewGradient: string;
}

export interface VideoEffectPreset {
  id: string;
  label: string;
  category: Exclude<EffectCategory, 'All' | 'Favorites'>;
  cssFilter?: string;
  overlayStyle?: 'none' | 'vignette' | 'star-frame' | 'scanlines' | 'prism' | 'neon-border' | 'warm-flare' | 'mist' | 'grain';
  previewGradient: string;
  accentColor: string;
}

export const SONG_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: '★ Favs' },
  { id: 'vlog', label: 'Vlog' },
  { id: 'phonk', label: 'Phonk' },
  { id: 'chill', label: 'Chill' },
  { id: 'cinematic', label: 'Cinema' },
  { id: 'romantic', label: 'Love' },
  { id: 'pop', label: 'Pop' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'sfx', label: 'SFX' },
];

export const VIDEO_FILTER_PRESETS: VideoFilterPreset[] = [
  { id: 'none', label: 'Original', category: 'Featured', css: 'none', previewGradient: 'linear-gradient(135deg, #334155, #0F172A)' },
  { id: 'silver-soft', label: 'Silver Soft', category: 'Featured', css: 'saturate(0.75) contrast(1.06) brightness(1.06)', previewGradient: 'linear-gradient(135deg, #CBD5E1, #475569)' },
  { id: 'sunny-glow', label: 'Sunny Glow', category: 'Warm', css: 'sepia(0.14) saturate(1.24) brightness(1.08)', previewGradient: 'linear-gradient(135deg, #FDE68A, #F97316)' },
  { id: 'purple-dusk', label: 'Purple Dusk', category: 'Cool', css: 'hue-rotate(24deg) saturate(1.22) contrast(1.08)', previewGradient: 'linear-gradient(135deg, #C084FC, #4C1D95)' },
  { id: 'warm-trio', label: 'Warm Trio', category: 'Warm', css: 'sepia(0.24) contrast(1.08) saturate(1.18)', previewGradient: 'linear-gradient(135deg, #FDBA74, #B45309)' },
  { id: 'dreamy-soft', label: 'Dreamy Soft', category: 'Featured', css: 'brightness(1.08) contrast(0.94) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #FBCFE8, #818CF8)' },
  { id: 'scarlet-glow', label: 'Scarlet Glow', category: 'Warm', css: 'hue-rotate(-14deg) saturate(1.36) contrast(1.1)', previewGradient: 'linear-gradient(135deg, #FB7185, #9F1239)' },
  { id: 'autumn-beam', label: 'Autumn Beam', category: 'Retro', css: 'sepia(0.32) saturate(1.25) brightness(1.02)', previewGradient: 'linear-gradient(135deg, #F59E0B, #78350F)' },
  { id: 'cinema', label: 'Cinema Teal', category: 'Cinema', css: 'contrast(1.14) saturate(0.92) brightness(0.97) hue-rotate(-6deg)', previewGradient: 'linear-gradient(135deg, #14B8A6, #1E293B)' },
  { id: 'warm', label: 'Warm Glow', category: 'Warm', css: 'sepia(0.18) saturate(1.18) brightness(1.04)', previewGradient: 'linear-gradient(135deg, #FCD34D, #EA580C)' },
  { id: 'cool', label: 'Cool Studio', category: 'Cool', css: 'hue-rotate(-12deg) contrast(1.08) saturate(1.1)', previewGradient: 'linear-gradient(135deg, #38BDF8, #1E3A8A)' },
  { id: 'vivid', label: 'Vivid Pop', category: 'Featured', css: 'contrast(1.12) saturate(1.38) brightness(1.03)', previewGradient: 'linear-gradient(135deg, #34D399, #8B5CF6)' },
  { id: 'neon-night', label: 'Neon Night', category: 'Cinema', css: 'contrast(1.22) saturate(1.42) hue-rotate(-18deg) brightness(0.94)', previewGradient: 'linear-gradient(135deg, #22D3EE, #A21CAF)' },
  { id: 'kodak-retro', label: 'Kodak Retro', category: 'Retro', css: 'sepia(0.26) contrast(1.12) saturate(1.08) brightness(0.98)', previewGradient: 'linear-gradient(135deg, #FBBF24, #451A03)' },
  { id: 'mint-breeze', label: 'Mint Breeze', category: 'Cool', css: 'hue-rotate(-20deg) brightness(1.05) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #9AF2C1, #0F766E)' },
  { id: 'noir', label: 'Noir B&W', category: 'Mono', css: 'grayscale(1) contrast(1.24)', previewGradient: 'linear-gradient(135deg, #94A3B8, #020617)' },
];

export const VIDEO_EFFECT_PRESETS: VideoEffectPreset[] = [
  { id: 'none', label: 'Original', category: 'Trending', overlayStyle: 'none', previewGradient: 'linear-gradient(135deg, #1E293B, #090D16)', accentColor: '#94A3B8' },
  { id: 'star-frame', label: 'Star Frame', category: 'Frame', overlayStyle: 'star-frame', previewGradient: 'linear-gradient(135deg, #EF4444, #F59E0B)', accentColor: '#FDE68A' },
  { id: 'neon-border', label: 'Neon Edge', category: 'Trending', overlayStyle: 'neon-border', cssFilter: 'contrast(1.08) saturate(1.16)', previewGradient: 'linear-gradient(135deg, #10B981, #8B5CF6)', accentColor: '#9AF2C1' },
  { id: 'prism-bloom', label: 'Prism Bloom', category: 'Light', overlayStyle: 'prism', cssFilter: 'brightness(1.08) saturate(1.2)', previewGradient: 'linear-gradient(135deg, #EC4899, #38BDF8)', accentColor: '#F472B6' },
  { id: 'vignette-cinema', label: 'Cinema Vignette', category: 'Trending', overlayStyle: 'vignette', cssFilter: 'contrast(1.1)', previewGradient: 'linear-gradient(135deg, #334155, #020617)', accentColor: '#CBD5E1' },
  { id: 'retro-vhs', label: 'Retro VHS', category: 'Retro', overlayStyle: 'scanlines', cssFilter: 'sepia(0.18) contrast(1.14) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #D97706, #4C1D95)', accentColor: '#FBBF24' },
  { id: 'rgb-glitch', label: 'RGB Glitch', category: 'Glitch', overlayStyle: 'prism', cssFilter: 'contrast(1.22) saturate(1.45) hue-rotate(12deg)', previewGradient: 'linear-gradient(135deg, #06B6D4, #E11D48)', accentColor: '#22D3EE' },
  { id: 'color-invert', label: 'Color Invert', category: 'Glitch', overlayStyle: 'none', cssFilter: 'invert(1) hue-rotate(180deg)', previewGradient: 'linear-gradient(135deg, #E2E8F0, #4F46E5)', accentColor: '#BCA6FF' },
  { id: 'warm-flare', label: 'Sun Flare', category: 'Light', overlayStyle: 'warm-flare', cssFilter: 'brightness(1.06) saturate(1.16)', previewGradient: 'linear-gradient(135deg, #FDE047, #F97316)', accentColor: '#FDBA74' },
  { id: 'dreamy-mist', label: 'Dreamy Mist', category: 'Light', overlayStyle: 'mist', cssFilter: 'brightness(1.06) contrast(0.95)', previewGradient: 'linear-gradient(135deg, #E9D5FF, #93C5FD)', accentColor: '#DDD6FE' },
  { id: 'film-grain', label: 'Film Grain', category: 'Retro', overlayStyle: 'grain', cssFilter: 'contrast(1.12) sepia(0.12)', previewGradient: 'linear-gradient(135deg, #64748B, #1E293B)', accentColor: '#94A3B8' },
  { id: 'cyber-pulse', label: 'Cyber Neon', category: 'Glitch', overlayStyle: 'neon-border', cssFilter: 'contrast(1.2) saturate(1.45) hue-rotate(-22deg)', previewGradient: 'linear-gradient(135deg, #2DD4BF, #C026D3)', accentColor: '#5EEAD4' },
];

export interface VideoTextTemplate {
  id: string;
  label: string;
  sampleText: string;
  category: 'Trending' | 'Khmer' | 'Luxury' | 'Viral';
  fontFamily: string;
  color: string;
  previewBg: string;
  overlayAnimation: 'fade' | 'pop' | 'slide-up' | 'slide-left' | 'credits-roll';
  placement: 'top' | 'center' | 'bottom';
  scale: number;
}

export const VIDEO_TEXT_TEMPLATES: VideoTextTemplate[] = [
  {
    id: 'txt-khmer-gold',
    label: 'Khmer Royal Gold',
    sampleText: 'សួស្តីឆ្នាំថ្មី · ប្រូម៉ូសិនពិសេស',
    category: 'Khmer',
    fontFamily: "'Khmer OS Muol Light', 'Moul', serif",
    color: '#FDE68A',
    previewBg: 'linear-gradient(135deg, #271C0B, #0B0F1A)',
    overlayAnimation: 'fade',
    placement: 'center',
    scale: 1.1,
  },
  {
    id: 'txt-khmer-poster',
    label: 'Khmer Neon Poster',
    sampleText: 'បញ្ចុះតម្លៃ 50% ថ្ងៃនេះ',
    category: 'Khmer',
    fontFamily: "'Khmer OS Koulen', 'Koulen', sans-serif",
    color: '#9AF2C1',
    previewBg: 'linear-gradient(135deg, #062820, #161032)',
    overlayAnimation: 'pop',
    placement: 'top',
    scale: 1.2,
  },
  {
    id: 'txt-vogue-luxury',
    label: 'Vogue Luxury',
    sampleText: 'NEW COLLECTION',
    category: 'Luxury',
    fontFamily: "'Bodoni Moda', Georgia, serif",
    color: '#FFFFFF',
    previewBg: 'linear-gradient(135deg, #1E1B2E, #0A0D16)',
    overlayAnimation: 'fade',
    placement: 'center',
    scale: 1.15,
  },
  {
    id: 'txt-viral-bold',
    label: 'Viral Impact',
    sampleText: 'WAIT FOR IT...',
    category: 'Viral',
    fontFamily: "'Anton', sans-serif",
    color: '#FACC15',
    previewBg: 'linear-gradient(135deg, #3B0764, #0F172A)',
    overlayAnimation: 'pop',
    placement: 'center',
    scale: 1.3,
  },
  {
    id: 'txt-pretty-script',
    label: 'Aesthetic Script',
    sampleText: 'Dream Moments',
    category: 'Luxury',
    fontFamily: "'Great Vibes', cursive",
    color: '#FBCFE8',
    previewBg: 'linear-gradient(135deg, #4A0E2E, #111827)',
    overlayAnimation: 'slide-up',
    placement: 'center',
    scale: 1.25,
  },
  {
    id: 'txt-mint-sale',
    label: 'Studio Promo',
    sampleText: 'LIMITED OFFER • 20% OFF',
    category: 'Trending',
    fontFamily: "'Space Grotesk', sans-serif",
    color: '#9AF2C1',
    previewBg: 'linear-gradient(135deg, #052E2B, #090D16)',
    overlayAnimation: 'slide-left',
    placement: 'top',
    scale: 1.0,
  },
  {
    id: 'txt-cyber-glow',
    label: 'Cyber Neon',
    sampleText: 'FUTURE READY',
    category: 'Viral',
    fontFamily: "'Syne', sans-serif",
    color: '#38BDF8',
    previewBg: 'linear-gradient(135deg, #082F49, #2E1065)',
    overlayAnimation: 'pop',
    placement: 'bottom',
    scale: 1.15,
  },
  {
    id: 'txt-cinema-credits',
    label: 'Cinema Credits Roll',
    sampleText: 'DIRECTED BY CUTTOOL',
    category: 'Trending',
    fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
    color: '#F8FAFC',
    previewBg: 'linear-gradient(180deg, #090D18, #1E1B4B)',
    overlayAnimation: 'credits-roll',
    placement: 'center',
    scale: 1.0,
  },
];

/**
 * Rich vibrant skyline-sunset SVG scene used as the real visual thumbnail inside
 * CapCut-style Filter & Video Effect preview cards when no uploaded clip thumbnail exists yet.
 */
export const FILTER_PREVIEW_SCENE_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1E3A8A"/>
          <stop offset="48%" stop-color="#EC4899"/>
          <stop offset="82%" stop-color="#F59E0B"/>
          <stop offset="100%" stop-color="#FEF08A"/>
        </linearGradient>
        <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#312E81"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
      </defs>
      <rect width="160" height="120" fill="url(#sky)"/>
      <circle cx="116" cy="46" r="18" fill="#FEF9C3" fill-opacity="0.92"/>
      <circle cx="116" cy="46" r="28" fill="#FDE047" fill-opacity="0.28"/>
      <path d="M0 78 L18 52 L32 64 L54 34 L72 58 L96 42 L118 60 L142 46 L160 66 L160 88 L0 88 Z" fill="#1E1B4B" fill-opacity="0.88"/>
      <rect x="26" y="48" width="12" height="36" fill="#0F172A"/>
      <rect x="42" y="32" width="14" height="52" fill="#1E293B"/>
      <rect x="60" y="42" width="11" height="42" fill="#0F172A"/>
      <rect x="76" y="24" width="15" height="60" fill="#1E293B"/>
      <rect x="96" y="50" width="12" height="34" fill="#0F172A"/>
      <rect x="45" y="38" width="3" height="3" fill="#FDE047"/>
      <rect x="50" y="45" width="3" height="3" fill="#9AF2C1"/>
      <rect x="80" y="32" width="3" height="3" fill="#FDE047"/>
      <rect x="85" y="40" width="3" height="3" fill="#38BDF8"/>
      <rect x="80" y="48" width="3" height="3" fill="#F472B6"/>
      <rect y="84" width="160" height="36" fill="url(#water)"/>
      <ellipse cx="116" cy="96" rx="22" ry="3" fill="#FDE047" fill-opacity="0.55"/>
      <ellipse cx="116" cy="104" rx="14" ry="2" fill="#FDE047" fill-opacity="0.35"/>
    </svg>`
  );

export function combineStageFilterAndEffect(filterId: string, effectId: string): string {
  const f = VIDEO_FILTER_PRESETS.find((x) => x.id === filterId)?.css;
  const e = VIDEO_EFFECT_PRESETS.find((x) => x.id === effectId)?.cssFilter;
  const parts = [f && f !== 'none' ? f : '', e && e !== 'none' ? e : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function formatSongDuration(sec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function getCategoryCoverGradient(category: string): string {
  switch (category.toLowerCase()) {
    case 'phonk':
      return 'linear-gradient(135deg, #6D28D9, #EC4899)';
    case 'chill':
      return 'linear-gradient(135deg, #1E3A8A, #7C3AED)';
    case 'cinematic':
      return 'linear-gradient(135deg, #B45309, #F59E0B)';
    case 'romantic':
      return 'linear-gradient(135deg, #BE185D, #FB7185)';
    case 'holiday':
      return 'linear-gradient(135deg, #047857, #DC2626)';
    case 'pop':
      return 'linear-gradient(135deg, #059669, #8B5CF6)';
    case 'sfx':
      return 'linear-gradient(135deg, #0284C7, #06B6D4)';
    case 'vlog':
    default:
      return 'linear-gradient(135deg, #10B981, #0EA5E9)';
  }
}

const FAV_STORAGE_KEY = 'cuttool_video_creative_favs_v1';

export function loadCreativeFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleCreativeFavorite(current: string[], key: string): string[] {
  const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
