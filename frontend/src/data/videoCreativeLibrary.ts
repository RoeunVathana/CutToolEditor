import type React from 'react';
import type { ClipTransition } from '../types/studio';

export type FilterCategory =
  | 'All'
  | 'Favorites'
  | 'Featured'
  | 'Cinema'
  | 'Portrait'
  | 'Vlog'
  | 'Warm'
  | 'Cool'
  | 'Retro'
  | 'Mono';

export type EffectCategory =
  | 'All'
  | 'Favorites'
  | 'Trending'
  | 'Cinema'
  | 'Light'
  | 'Retro'
  | 'Glitch'
  | 'Frame';

export type TransitionCategory =
  | 'All'
  | 'Fade & Glow'
  | 'Zoom & Camera'
  | 'Slide & Wipe'
  | 'Spin & 3D'
  | 'Glitch & Beat';

export type VideoEffectOverlayStyle =
  | 'none'
  | 'vignette'
  | 'star-frame'
  | 'scanlines'
  | 'prism'
  | 'neon-border'
  | 'warm-flare'
  | 'mist'
  | 'grain'
  | 'letterbox'
  | 'aurora-glow'
  | 'sparkle-dust'
  | 'camcorder'
  | 'anamorphic-flare'
  | 'gold-frame'
  | 'chromatic-ring'
  | 'spotlight'
  | 'polaroid-frame';

export interface VideoFilterPreset {
  id: string;
  label: string;
  category: Exclude<FilterCategory, 'All' | 'Favorites'>;
  css: string;
  previewGradient: string;
  badge?: string;
}

export interface VideoEffectPreset {
  id: string;
  label: string;
  category: Exclude<EffectCategory, 'All' | 'Favorites'>;
  cssFilter?: string;
  overlayStyle?: VideoEffectOverlayStyle;
  previewGradient: string;
  accentColor: string;
  badge?: string;
}

export interface VideoTransitionPreset {
  id: ClipTransition;
  label: string;
  group: Exclude<TransitionCategory, 'All'>;
  gradient: string;
  symbol: string;
  badge?: string;
}

export const VIDEO_TRANSITION_CATALOG: VideoTransitionPreset[] = [
  // Fade & Glow (5)
  { id: 'fade', label: 'Fade Black', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #0F172A, #475569)', symbol: '◐' },
  { id: 'dissolve', label: 'Cross Dissolve', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #312E81, #9AF2C1)', symbol: '◈' },
  { id: 'flash', label: 'White Flash', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #F8FAFC, #38BDF8)', symbol: '⚡' },
  { id: 'black-flash', label: 'Black Beat', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #020617, #334155)', symbol: '◆', badge: 'NEW' },
  { id: 'light-leak', label: 'Light Leak', group: 'Fade & Glow', gradient: 'linear-gradient(135deg, #F59E0B, #EC4899)', symbol: '☀', badge: 'PRO' },

  // Zoom & Camera (6)
  { id: 'zoom', label: 'Zoom In Pop', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #10B981, #065F46)', symbol: '⊕' },
  { id: 'zoom-out', label: 'Zoom Out Pull', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #6366F1, #1E1B4B)', symbol: '⊖' },
  { id: 'zoom-blur', label: 'Hyper Zoom', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #06B6D4, #7C3AED)', symbol: '◎', badge: 'HOT' },
  { id: 'whip-pan-l', label: 'Whip Pan L', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #0284C7, #1E3A8A)', symbol: '⇐', badge: 'PRO' },
  { id: 'whip-pan-r', label: 'Whip Pan R', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #0D9488, #064E3B)', symbol: '⇒', badge: 'PRO' },
  { id: 'camera-shake', label: 'Impact Shake', group: 'Zoom & Camera', gradient: 'linear-gradient(135deg, #E11D48, #4C0519)', symbol: '❖', badge: 'HOT' },

  // Slide & Wipe (9)
  { id: 'slide', label: 'Slide Left', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #0EA5E9, #1D4ED8)', symbol: '←' },
  { id: 'slide-right', label: 'Slide Right', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #06B6D4, #0F766E)', symbol: '→' },
  { id: 'slide-up', label: 'Slide Up', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #8B5CF6, #4C1D95)', symbol: '↑' },
  { id: 'slide-down', label: 'Slide Down', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #EC4899, #831843)', symbol: '↓' },
  { id: 'wipe', label: 'Curtain Wipe', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #F59E0B, #92400E)', symbol: '◧' },
  { id: 'wipe-up', label: 'Wipe Up', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #14B8A6, #134E4A)', symbol: '◪', badge: 'NEW' },
  { id: 'split-open', label: 'Split Doors', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #6366F1, #EC4899)', symbol: '◫', badge: 'PRO' },
  { id: 'iris-open', label: 'Iris Circle', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #10B981, #38BDF8)', symbol: '◉', badge: 'NEW' },
  { id: 'diamond-wipe', label: 'Diamond Cut', group: 'Slide & Wipe', gradient: 'linear-gradient(135deg, #A855F7, #F59E0B)', symbol: '◇', badge: 'PRO' },

  // Spin & 3D (5)
  { id: 'spin', label: 'Spin Twist', group: 'Spin & 3D', gradient: 'linear-gradient(135deg, #A855F7, #EC4899)', symbol: '↻' },
  { id: 'swirl-in', label: 'Swirl Vortex', group: 'Spin & 3D', gradient: 'linear-gradient(135deg, #7C3AED, #0EA5E9)', symbol: '🌀', badge: 'HOT' },
  { id: 'flip-x', label: '3D Flip H', group: 'Spin & 3D', gradient: 'linear-gradient(135deg, #2563EB, #9333EA)', symbol: '⇄', badge: '3D' },
  { id: 'flip-y', label: '3D Flip V', group: 'Spin & 3D', gradient: 'linear-gradient(135deg, #059669, #0284C7)', symbol: '⇅', badge: '3D' },
  { id: 'tilt-drop', label: 'Tilt Drop', group: 'Spin & 3D', gradient: 'linear-gradient(135deg, #D97706, #7C2D12)', symbol: '⤹', badge: 'NEW' },

  // Glitch & Beat (5)
  { id: 'blur', label: 'Whip Blur', group: 'Glitch & Beat', gradient: 'linear-gradient(135deg, #38BDF8, #6366F1)', symbol: '≋' },
  { id: 'glitch', label: 'RGB Glitch', group: 'Glitch & Beat', gradient: 'linear-gradient(135deg, #22D3EE, #E11D48)', symbol: '⌘' },
  { id: 'bounce-pop', label: 'Elastic Pop', group: 'Glitch & Beat', gradient: 'linear-gradient(135deg, #34D399, #F59E0B)', symbol: '✦', badge: 'HOT' },
  { id: 'film-burn', label: '35mm Burn', group: 'Glitch & Beat', gradient: 'linear-gradient(135deg, #FB923C, #7F1D1D)', symbol: '✺', badge: 'PRO' },
  { id: 'rgb-split', label: 'Chromatic Beat', group: 'Glitch & Beat', gradient: 'linear-gradient(135deg, #EC4899, #22D3EE)', symbol: '✧', badge: 'NEW' },
];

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
  // Featured (4)
  { id: 'none', label: 'Original', category: 'Featured', css: 'none', previewGradient: 'linear-gradient(135deg, #334155, #0F172A)' },
  { id: 'vivid', label: 'Vivid Pop', category: 'Featured', css: 'contrast(1.12) saturate(1.38) brightness(1.03)', previewGradient: 'linear-gradient(135deg, #34D399, #8B5CF6)', badge: 'HOT' },
  { id: 'silver-soft', label: 'Silver Soft', category: 'Featured', css: 'saturate(0.75) contrast(1.06) brightness(1.06)', previewGradient: 'linear-gradient(135deg, #CBD5E1, #475569)' },
  { id: 'dreamy-soft', label: 'Dreamy Soft', category: 'Featured', css: 'brightness(1.08) contrast(0.94) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #FBCFE8, #818CF8)' },

  // Cinema (6)
  { id: 'cinema', label: 'Cinema Teal', category: 'Cinema', css: 'contrast(1.14) saturate(0.92) brightness(0.97) hue-rotate(-6deg)', previewGradient: 'linear-gradient(135deg, #14B8A6, #1E293B)' },
  { id: 'teal-orange', label: 'Teal & Orange', category: 'Cinema', css: 'contrast(1.2) saturate(1.26) sepia(0.14) hue-rotate(-10deg)', previewGradient: 'linear-gradient(135deg, #0D9488, #EA580C)', badge: 'PRO' },
  { id: 'neon-night', label: 'Neon Night', category: 'Cinema', css: 'contrast(1.22) saturate(1.42) hue-rotate(-18deg) brightness(0.94)', previewGradient: 'linear-gradient(135deg, #22D3EE, #A21CAF)' },
  { id: 'blade-cyber', label: 'Cyber Blade', category: 'Cinema', css: 'contrast(1.28) saturate(1.48) hue-rotate(16deg) brightness(0.92)', previewGradient: 'linear-gradient(135deg, #06B6D4, #EC4899)', badge: 'NEW' },
  { id: 'dune-sand', label: 'Desert Dune', category: 'Cinema', css: 'sepia(0.36) contrast(1.18) saturate(1.16) brightness(0.98)', previewGradient: 'linear-gradient(135deg, #F59E0B, #7C2D12)', badge: 'PRO' },
  { id: 'dark-academia', label: 'Dark Moody', category: 'Cinema', css: 'contrast(1.24) brightness(0.86) saturate(0.82) sepia(0.12)', previewGradient: 'linear-gradient(135deg, #475569, #090D16)', badge: 'NEW' },

  // Portrait (4)
  { id: 'peach-skin', label: 'Peach Beauty', category: 'Portrait', css: 'brightness(1.08) saturate(1.12) sepia(0.08) hue-rotate(-5deg) contrast(0.98)', previewGradient: 'linear-gradient(135deg, #FDBA74, #F472B6)', badge: 'HOT' },
  { id: 'porcelain-glow', label: 'Porcelain Soft', category: 'Portrait', css: 'brightness(1.12) contrast(0.93) saturate(0.92)', previewGradient: 'linear-gradient(135deg, #F8FAFC, #CBD5E1)', badge: 'NEW' },
  { id: 'clear-studio', label: 'Clear HD', category: 'Portrait', css: 'contrast(1.12) brightness(1.05) saturate(1.14)', previewGradient: 'linear-gradient(135deg, #9AF2C1, #38BDF8)', badge: 'PRO' },
  { id: 'rose-velvet', label: 'Rose Velvet', category: 'Portrait', css: 'sepia(0.12) hue-rotate(-18deg) saturate(1.2) brightness(1.04)', previewGradient: 'linear-gradient(135deg, #FB7185, #A855F7)' },

  // Vlog & Food (4)
  { id: 'fresh-vlog', label: 'Fresh Vlog', category: 'Vlog', css: 'brightness(1.06) contrast(1.08) saturate(1.28)', previewGradient: 'linear-gradient(135deg, #34D399, #38BDF8)', badge: 'HOT' },
  { id: 'crispy-food', label: 'Foodie Crisp', category: 'Vlog', css: 'contrast(1.16) saturate(1.42) sepia(0.1) brightness(1.04)', previewGradient: 'linear-gradient(135deg, #FB923C, #EF4444)', badge: 'NEW' },
  { id: 'matcha-cafe', label: 'Matcha Cafe', category: 'Vlog', css: 'sepia(0.14) hue-rotate(12deg) brightness(1.04) saturate(1.08)', previewGradient: 'linear-gradient(135deg, #86EFAC, #65A30D)' },
  { id: 'tropical-pop', label: 'Tropical Pop', category: 'Vlog', css: 'saturate(1.48) contrast(1.1) hue-rotate(-8deg) brightness(1.05)', previewGradient: 'linear-gradient(135deg, #22D3EE, #FACC15)' },

  // Warm (4)
  { id: 'sunny-glow', label: 'Sunny Glow', category: 'Warm', css: 'sepia(0.14) saturate(1.24) brightness(1.08)', previewGradient: 'linear-gradient(135deg, #FDE68A, #F97316)' },
  { id: 'warm-trio', label: 'Warm Trio', category: 'Warm', css: 'sepia(0.24) contrast(1.08) saturate(1.18)', previewGradient: 'linear-gradient(135deg, #FDBA74, #B45309)' },
  { id: 'scarlet-glow', label: 'Scarlet Glow', category: 'Warm', css: 'hue-rotate(-14deg) saturate(1.36) contrast(1.1)', previewGradient: 'linear-gradient(135deg, #FB7185, #9F1239)' },
  { id: 'warm', label: 'Golden Hour', category: 'Warm', css: 'sepia(0.18) saturate(1.18) brightness(1.04)', previewGradient: 'linear-gradient(135deg, #FCD34D, #EA580C)' },

  // Cool (4)
  { id: 'purple-dusk', label: 'Purple Dusk', category: 'Cool', css: 'hue-rotate(24deg) saturate(1.22) contrast(1.08)', previewGradient: 'linear-gradient(135deg, #C084FC, #4C1D95)' },
  { id: 'cool', label: 'Cool Studio', category: 'Cool', css: 'hue-rotate(-12deg) contrast(1.08) saturate(1.1)', previewGradient: 'linear-gradient(135deg, #38BDF8, #1E3A8A)' },
  { id: 'mint-breeze', label: 'Mint Breeze', category: 'Cool', css: 'hue-rotate(-20deg) brightness(1.05) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #9AF2C1, #0F766E)' },
  { id: 'arctic-blue', label: 'Arctic Ice', category: 'Cool', css: 'hue-rotate(-24deg) saturate(0.88) brightness(1.08) contrast(1.12)', previewGradient: 'linear-gradient(135deg, #BAE6FD, #0284C7)', badge: 'NEW' },

  // Retro (4)
  { id: 'autumn-beam', label: 'Autumn Beam', category: 'Retro', css: 'sepia(0.32) saturate(1.25) brightness(1.02)', previewGradient: 'linear-gradient(135deg, #F59E0B, #78350F)' },
  { id: 'kodak-retro', label: 'Kodak Gold', category: 'Retro', css: 'sepia(0.26) contrast(1.12) saturate(1.08) brightness(0.98)', previewGradient: 'linear-gradient(135deg, #FBBF24, #451A03)' },
  { id: 'fuji-classic', label: 'Fuji Classic', category: 'Retro', css: 'contrast(1.08) saturate(1.16) hue-rotate(8deg) sepia(0.12)', previewGradient: 'linear-gradient(135deg, #34D399, #1E3A8A)', badge: 'PRO' },
  { id: 'polaroid-70s', label: '70s Polaroid', category: 'Retro', css: 'sepia(0.28) contrast(0.92) brightness(1.06) saturate(0.9)', previewGradient: 'linear-gradient(135deg, #FDE68A, #94A3B8)', badge: 'NEW' },

  // Mono (3)
  { id: 'noir', label: 'Noir B&W', category: 'Mono', css: 'grayscale(1) contrast(1.24)', previewGradient: 'linear-gradient(135deg, #94A3B8, #020617)' },
  { id: 'silver-noir', label: 'Leica Mono', category: 'Mono', css: 'grayscale(1) contrast(1.42) brightness(0.96)', previewGradient: 'linear-gradient(135deg, #F1F5F9, #0F172A)', badge: 'PRO' },
  { id: 'sepia-memory', label: 'Vintage Sepia', category: 'Mono', css: 'grayscale(0.9) sepia(0.55) contrast(1.12)', previewGradient: 'linear-gradient(135deg, #D97706, #292524)' },
];

export const VIDEO_EFFECT_PRESETS: VideoEffectPreset[] = [
  // Trending (4)
  { id: 'none', label: 'Original', category: 'Trending', overlayStyle: 'none', previewGradient: 'linear-gradient(135deg, #1E293B, #090D16)', accentColor: '#94A3B8' },
  { id: 'neon-border', label: 'Neon Edge', category: 'Trending', overlayStyle: 'neon-border', cssFilter: 'contrast(1.08) saturate(1.16)', previewGradient: 'linear-gradient(135deg, #10B981, #8B5CF6)', accentColor: '#9AF2C1', badge: 'HOT' },
  { id: 'aurora-dream', label: 'Aurora Glow', category: 'Trending', overlayStyle: 'aurora-glow', cssFilter: 'brightness(1.05) saturate(1.18)', previewGradient: 'linear-gradient(135deg, #9AF2C1, #BCA6FF)', accentColor: '#9AF2C1', badge: 'NEW' },
  { id: 'vignette-cinema', label: 'Cinema Vignette', category: 'Trending', overlayStyle: 'vignette', cssFilter: 'contrast(1.1)', previewGradient: 'linear-gradient(135deg, #334155, #020617)', accentColor: '#CBD5E1' },

  // Cinema (4)
  { id: 'cinema-bars', label: 'Cinema 2.39:1', category: 'Cinema', overlayStyle: 'letterbox', cssFilter: 'contrast(1.14) saturate(0.96)', previewGradient: 'linear-gradient(135deg, #0F172A, #1E293B)', accentColor: '#F8FAFC', badge: 'PRO' },
  { id: 'anamorphic-flare', label: 'Sci-Fi Flare', category: 'Cinema', overlayStyle: 'anamorphic-flare', cssFilter: 'contrast(1.16) saturate(1.18) hue-rotate(-6deg)', previewGradient: 'linear-gradient(135deg, #06B6D4, #1E3A8A)', accentColor: '#38BDF8', badge: 'NEW' },
  { id: 'noir-spotlight', label: 'Stage Spotlight', category: 'Cinema', overlayStyle: 'spotlight', cssFilter: 'contrast(1.22) brightness(0.94)', previewGradient: 'linear-gradient(135deg, #FDE68A, #0F172A)', accentColor: '#FDE68A', badge: 'PRO' },
  { id: 'blockbuster-grade', label: 'IMAX Moody', category: 'Cinema', overlayStyle: 'letterbox', cssFilter: 'contrast(1.24) saturate(1.14) sepia(0.1) hue-rotate(-8deg)', previewGradient: 'linear-gradient(135deg, #0F766E, #B45309)', accentColor: '#5EEAD4' },

  // Light (6)
  { id: 'prism-bloom', label: 'Prism Bloom', category: 'Light', overlayStyle: 'prism', cssFilter: 'brightness(1.08) saturate(1.2)', previewGradient: 'linear-gradient(135deg, #EC4899, #38BDF8)', accentColor: '#F472B6' },
  { id: 'warm-flare', label: 'Sun Flare', category: 'Light', overlayStyle: 'warm-flare', cssFilter: 'brightness(1.06) saturate(1.16)', previewGradient: 'linear-gradient(135deg, #FDE047, #F97316)', accentColor: '#FDBA74' },
  { id: 'dreamy-mist', label: 'Dreamy Mist', category: 'Light', overlayStyle: 'mist', cssFilter: 'brightness(1.06) contrast(0.95)', previewGradient: 'linear-gradient(135deg, #E9D5FF, #93C5FD)', accentColor: '#DDD6FE' },
  { id: 'starlight-dust', label: 'Sparkle Dust', category: 'Light', overlayStyle: 'sparkle-dust', cssFilter: 'brightness(1.06) saturate(1.14)', previewGradient: 'linear-gradient(135deg, #FDE68A, #C084FC)', accentColor: '#FEF08A', badge: 'HOT' },
  { id: 'sunset-leak', label: 'Sunset Leak', category: 'Light', overlayStyle: 'warm-flare', cssFilter: 'sepia(0.2) saturate(1.36) hue-rotate(-10deg)', previewGradient: 'linear-gradient(135deg, #FB7185, #F59E0B)', accentColor: '#FB923C', badge: 'NEW' },
  { id: 'angel-halo', label: 'Angel Bloom', category: 'Light', overlayStyle: 'mist', cssFilter: 'brightness(1.14) contrast(0.92) saturate(1.08)', previewGradient: 'linear-gradient(135deg, #FFFFFF, #FBCFE8)', accentColor: '#FBCFE8' },

  // Retro (5)
  { id: 'retro-vhs', label: 'Retro VHS', category: 'Retro', overlayStyle: 'scanlines', cssFilter: 'sepia(0.18) contrast(1.14) saturate(1.12)', previewGradient: 'linear-gradient(135deg, #D97706, #4C1D95)', accentColor: '#FBBF24' },
  { id: 'camcorder-90s', label: '90s REC Cam', category: 'Retro', overlayStyle: 'camcorder', cssFilter: 'contrast(1.14) saturate(1.06) sepia(0.12)', previewGradient: 'linear-gradient(135deg, #EF4444, #1E293B)', accentColor: '#F87171', badge: 'HOT' },
  { id: 'film-grain', label: 'Film Grain', category: 'Retro', overlayStyle: 'grain', cssFilter: 'contrast(1.12) sepia(0.12)', previewGradient: 'linear-gradient(135deg, #64748B, #1E293B)', accentColor: '#94A3B8' },
  { id: 'super8-vintage', label: 'Super 8mm', category: 'Retro', overlayStyle: 'grain', cssFilter: 'sepia(0.32) contrast(1.18) saturate(1.12) brightness(0.96)', previewGradient: 'linear-gradient(135deg, #B45309, #292524)', accentColor: '#F59E0B', badge: 'NEW' },
  { id: 'crt-arcade', label: 'CRT Arcade', category: 'Retro', overlayStyle: 'scanlines', cssFilter: 'contrast(1.24) saturate(1.38) hue-rotate(-14deg)', previewGradient: 'linear-gradient(135deg, #22D3EE, #7C3AED)', accentColor: '#22D3EE' },

  // Glitch (5)
  { id: 'rgb-glitch', label: 'RGB Glitch', category: 'Glitch', overlayStyle: 'prism', cssFilter: 'contrast(1.22) saturate(1.45) hue-rotate(12deg)', previewGradient: 'linear-gradient(135deg, #06B6D4, #E11D48)', accentColor: '#22D3EE', badge: 'HOT' },
  { id: 'vhs-chromatic', label: 'Chromatic Ring', category: 'Glitch', overlayStyle: 'chromatic-ring', cssFilter: 'contrast(1.18) saturate(1.36)', previewGradient: 'linear-gradient(135deg, #EC4899, #06B6D4)', accentColor: '#F472B6', badge: 'PRO' },
  { id: 'cyber-pulse', label: 'Cyber Neon', category: 'Glitch', overlayStyle: 'neon-border', cssFilter: 'contrast(1.2) saturate(1.45) hue-rotate(-22deg)', previewGradient: 'linear-gradient(135deg, #2DD4BF, #C026D3)', accentColor: '#5EEAD4' },
  { id: 'matrix-pulse', label: 'Matrix Code', category: 'Glitch', overlayStyle: 'scanlines', cssFilter: 'hue-rotate(65deg) saturate(1.65) contrast(1.26) brightness(0.92)', previewGradient: 'linear-gradient(135deg, #10B981, #052E16)', accentColor: '#34D399', badge: 'NEW' },
  { id: 'color-invert', label: 'Color Invert', category: 'Glitch', overlayStyle: 'none', cssFilter: 'invert(1) hue-rotate(180deg)', previewGradient: 'linear-gradient(135deg, #E2E8F0, #4F46E5)', accentColor: '#BCA6FF' },

  // Frame (4)
  { id: 'star-frame', label: 'Star Frame', category: 'Frame', overlayStyle: 'star-frame', previewGradient: 'linear-gradient(135deg, #EF4444, #F59E0B)', accentColor: '#FDE68A' },
  { id: 'gold-luxury', label: 'Luxury Gold', category: 'Frame', overlayStyle: 'gold-frame', cssFilter: 'contrast(1.08) sepia(0.08)', previewGradient: 'linear-gradient(135deg, #FDE68A, #B45309)', accentColor: '#FDE68A', badge: 'PRO' },
  { id: 'polaroid-frame', label: 'Editorial Frame', category: 'Frame', overlayStyle: 'polaroid-frame', cssFilter: 'contrast(1.06) brightness(1.03)', previewGradient: 'linear-gradient(135deg, #F8FAFC, #64748B)', accentColor: '#F8FAFC', badge: 'NEW' },
  { id: 'emerald-aura', label: 'Emerald Aura', category: 'Frame', overlayStyle: 'aurora-glow', cssFilter: 'contrast(1.1) saturate(1.15)', previewGradient: 'linear-gradient(135deg, #34D399, #0F766E)', accentColor: '#9AF2C1' },
];

/**
 * Shared overlay CSS & animation class resolver used across miniature effect tiles AND live Video Monitor.
 */
export function getEffectOverlayVisual(
  overlayStyle: VideoEffectOverlayStyle | undefined,
  variant: 'tile' | 'stage'
): { className?: string; style: React.CSSProperties } | null {
  if (!overlayStyle || overlayStyle === 'none') return null;
  const isStage = variant === 'stage';
  const radius = isStage ? 16 : 9;

  switch (overlayStyle) {
    case 'vignette':
      return {
        style: {
          inset: 0,
          background: isStage
            ? 'radial-gradient(circle at center, transparent 48%, rgba(0,0,0,0.72) 100%)'
            : 'radial-gradient(circle, transparent 35%, rgba(0,0,0,0.78) 100%)',
        },
      };
    case 'star-frame':
      return {
        className: isStage ? 'cc-fx-live-starframe' : 'cc-fx-ov-starframe',
        style: {
          inset: 0,
          border: isStage ? '8px solid rgba(239, 68, 68, 0.85)' : '4px solid rgba(239, 68, 68, 0.92)',
          boxShadow: isStage
            ? 'inset 0 0 0 3px rgba(253, 230, 138, 0.9), inset 0 0 28px rgba(245, 158, 11, 0.45)'
            : 'inset 0 0 0 2px #FDE68A',
          borderRadius: radius,
        },
      };
    case 'neon-border':
      return {
        className: isStage ? 'cc-fx-live-neon' : 'cc-fx-ov-neon',
        style: {
          inset: 0,
          boxShadow: isStage
            ? 'inset 0 0 0 3px rgba(154, 242, 193, 0.88), inset 0 0 36px rgba(188, 166, 255, 0.46)'
            : 'inset 0 0 0 2.5px #9AF2C1, inset 0 0 18px rgba(188,166,255,0.6)',
          borderRadius: radius,
        },
      };
    case 'scanlines':
      return {
        className: isStage ? 'cc-fx-live-scanlines' : 'cc-fx-ov-scanlines',
        style: {
          inset: 0,
          background: isStage
            ? 'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 2px, transparent 2px, transparent 5px)'
            : 'repeating-linear-gradient(0deg, rgba(0,0,0,0.34) 0px, rgba(0,0,0,0.34) 2px, transparent 2px, transparent 4px)',
          backgroundSize: isStage ? '100% 10px' : '100% 8px',
        },
      };
    case 'prism':
      return {
        className: isStage ? 'cc-fx-live-prism' : 'cc-fx-ov-prism',
        style: {
          inset: isStage ? '-15%' : '-20%',
          background:
            'linear-gradient(125deg, rgba(236,72,153,0.34) 0%, transparent 45%, rgba(56,189,248,0.34) 100%)',
          mixBlendMode: 'screen',
        },
      };
    case 'warm-flare':
      return {
        className: isStage ? 'cc-fx-live-flare' : 'cc-fx-ov-flare',
        style: {
          inset: 0,
          background:
            'radial-gradient(circle at 18% 18%, rgba(253,224,71,0.48) 0%, rgba(249,115,22,0.2) 38%, transparent 72%)',
        },
      };
    case 'mist':
      return {
        className: isStage ? 'cc-fx-live-mist' : 'cc-fx-ov-mist',
        style: {
          inset: 0,
          background:
            'radial-gradient(circle at 50% 45%, rgba(233, 213, 255, 0.28) 0%, rgba(147, 197, 253, 0.2) 70%, rgba(255,255,255,0.08) 100%)',
        },
      };
    case 'grain':
      return {
        className: isStage ? 'cc-fx-live-grain' : 'cc-fx-ov-grain',
        style: {
          inset: -6,
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.24) 1px, transparent 0)',
          backgroundSize: isStage ? '6px 6px' : '5px 5px',
          opacity: 0.42,
        },
      };
    case 'letterbox':
      return {
        style: {
          inset: 0,
          background:
            'linear-gradient(180deg, #000000 0%, #000000 11%, transparent 11.2%, transparent 88.8%, #000000 89%, #000000 100%)',
        },
      };
    case 'aurora-glow':
      return {
        className: isStage ? 'cc-fx-live-aurora' : 'cc-fx-ov-aurora',
        style: {
          inset: 0,
          background:
            'radial-gradient(circle at 15% 15%, rgba(154,242,193,0.34) 0%, transparent 48%), radial-gradient(circle at 86% 82%, rgba(188,166,255,0.38) 0%, transparent 50%)',
          mixBlendMode: 'screen',
        },
      };
    case 'sparkle-dust':
      return {
        className: isStage ? 'cc-fx-live-sparkle' : 'cc-fx-ov-sparkle',
        style: {
          inset: 0,
          backgroundImage:
            'radial-gradient(circle, rgba(254,240,138,0.92) 1.4px, transparent 2.5px), radial-gradient(circle, rgba(255,255,255,0.85) 1px, transparent 2px), radial-gradient(circle, rgba(154,242,193,0.8) 1.2px, transparent 2.4px)',
          backgroundSize: isStage ? '54px 54px, 38px 38px, 68px 68px' : '22px 22px, 16px 16px, 28px 28px',
          backgroundPosition: '0 0, 12px 18px, 24px 8px',
        },
      };
    case 'camcorder':
      return {
        className: isStage ? 'cc-fx-live-scanlines' : 'cc-fx-ov-scanlines',
        style: {
          inset: 0,
          background:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 2px, transparent 2px, transparent 5px)',
          boxShadow: isStage
            ? 'inset 0 0 0 2px rgba(248,113,113,0.55), inset 0 0 38px rgba(0,0,0,0.55)'
            : 'inset 0 0 0 1.5px rgba(248,113,113,0.75)',
          borderRadius: radius,
        },
      };
    case 'anamorphic-flare':
      return {
        className: isStage ? 'cc-fx-live-anamorphic' : 'cc-fx-ov-anamorphic',
        style: {
          inset: 0,
          background:
            'linear-gradient(180deg, transparent 42%, rgba(56,189,248,0.14) 47%, rgba(186,230,253,0.55) 50%, rgba(56,189,248,0.14) 53%, transparent 58%)',
          mixBlendMode: 'screen',
        },
      };
    case 'gold-frame':
      return {
        className: isStage ? 'cc-fx-live-goldframe' : 'cc-fx-ov-goldframe',
        style: {
          inset: isStage ? 10 : 4,
          border: isStage ? '2px solid rgba(253, 230, 138, 0.88)' : '1.5px solid rgba(253, 230, 138, 0.9)',
          boxShadow: isStage
            ? '0 0 0 4px rgba(180, 83, 9, 0.35), inset 0 0 24px rgba(253, 230, 138, 0.25)'
            : '0 0 0 2px rgba(180, 83, 9, 0.45)',
          borderRadius: Math.max(4, radius - 4),
        },
      };
    case 'chromatic-ring':
      return {
        className: isStage ? 'cc-fx-live-chromatic' : 'cc-fx-ov-chromatic',
        style: {
          inset: 0,
          boxShadow: isStage
            ? 'inset 4px 0 24px rgba(236,72,153,0.55), inset -4px 0 24px rgba(34,211,238,0.55)'
            : 'inset 3px 0 12px rgba(236,72,153,0.68), inset -3px 0 12px rgba(34,211,238,0.68)',
          borderRadius: radius,
        },
      };
    case 'spotlight':
      return {
        style: {
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(254,249,195,0.14) 0%, transparent 40%, rgba(0,0,0,0.82) 95%)',
        },
      };
    case 'polaroid-frame':
      return {
        style: {
          inset: 0,
          borderStyle: 'solid',
          borderColor: 'rgba(248, 250, 252, 0.92)',
          borderWidth: isStage ? '12px 12px 34px 12px' : '5px 5px 12px 5px',
          borderRadius: radius,
        },
      };
    default:
      return null;
  }
}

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
    id: 'txt-khmer-cinema',
    label: 'Khmer Cinema Title',
    sampleText: 'រឿងរ៉ាវថ្មី · ផលិតកម្ម',
    category: 'Khmer',
    fontFamily: "'Khmer OS Siemreap', 'Siemreap', sans-serif",
    color: '#F8FAFC',
    previewBg: 'linear-gradient(135deg, #0F172A, #312E81)',
    overlayAnimation: 'slide-up',
    placement: 'bottom',
    scale: 1.12,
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
    id: 'txt-gold-editorial',
    label: 'Champagne Serif',
    sampleText: 'TIMELESS EDITION',
    category: 'Luxury',
    fontFamily: "'Playfair Display', Georgia, serif",
    color: '#FDE68A',
    previewBg: 'linear-gradient(135deg, #2B1F0F, #0E1118)',
    overlayAnimation: 'slide-up',
    placement: 'center',
    scale: 1.18,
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
    id: 'txt-tiktok-hook',
    label: 'TikTok Hook',
    sampleText: 'WATCH TILL THE END 🔥',
    category: 'Viral',
    fontFamily: "'Space Grotesk', sans-serif",
    color: '#FB7185',
    previewBg: 'linear-gradient(135deg, #4C0519, #0F172A)',
    overlayAnimation: 'pop',
    placement: 'top',
    scale: 1.22,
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
    id: 'txt-breaking-banner',
    label: 'Live News Bar',
    sampleText: 'EXCLUSIVE LAUNCH • 2026',
    category: 'Trending',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    color: '#F8FAFC',
    previewBg: 'linear-gradient(135deg, #991B1B, #0F172A)',
    overlayAnimation: 'slide-left',
    placement: 'bottom',
    scale: 1.02,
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
