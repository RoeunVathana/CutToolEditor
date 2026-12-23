export interface SeedAsset {
  id: string;
  name: string;
  category: 'icon' | 'badge' | 'image' | 'logo' | 'background';
  tags: string;
  mimeType: string;
  dataUrl: string;
}

const toSvgDataUrl = (svg: string) =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(svg.trim());

export const STARTER_STUDIO_ASSETS: SeedAsset[] = [
  {
    id: 'icon-star-gold',
    name: 'Golden Star',
    category: 'icon',
    tags: 'star, rating, favorite, best, top, award',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><polygon points="60,10 74,42 110,46 82,70 90,106 60,88 30,106 38,70 10,46 46,42" fill="#F4C56B" stroke="#D97706" stroke-width="4" stroke-linejoin="round"/></svg>`
    ),
  },
  {
    id: 'icon-heart-pink',
    name: 'Love Heart',
    category: 'icon',
    tags: 'heart, love, like, favorite, social, cute',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M60 104 C20 76 10 52 10 36 C10 20 24 10 38 10 C48 10 56 16 60 24 C64 16 72 10 82 10 C96 10 110 20 110 36 C110 52 100 76 60 104 Z" fill="#EC4899"/></svg>`
    ),
  },
  {
    id: 'icon-verified-mint',
    name: 'Verified Check',
    category: 'icon',
    tags: 'check, verified, approved, trust, official, badge',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="#10B981"/><path d="M36 62 L52 78 L86 42" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    ),
  },
  {
    id: 'icon-crown-vip',
    name: 'VIP Crown',
    category: 'icon',
    tags: 'crown, vip, king, luxury, premium, gold',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M16 90 L24 38 L46 62 L60 26 L74 62 L96 38 L104 90 Z" fill="#F59E0B" stroke="#B45309" stroke-width="4" stroke-linejoin="round"/><rect x="16" y="92" width="88" height="12" rx="6" fill="#D97706"/></svg>`
    ),
  },
  {
    id: 'icon-flame-hot',
    name: 'Hot Flame',
    category: 'icon',
    tags: 'fire, flame, hot, trending, deal, promo',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M62 10 C78 32 98 46 98 72 C98 94 82 110 60 110 C38 110 22 94 22 72 C22 54 34 40 44 30 C44 42 50 48 54 48 C50 32 54 20 62 10 Z" fill="#F97316"/><path d="M60 56 C70 68 76 76 76 86 C76 96 69 102 60 102 C51 102 44 96 44 86 C44 76 52 66 60 56 Z" fill="#FDE047"/></svg>`
    ),
  },
  {
    id: 'icon-sparkle-ai',
    name: 'Studio Sparkle',
    category: 'icon',
    tags: 'sparkle, magic, ai, shine, glow, star',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M60 8 L70 48 L112 60 L70 72 L60 112 L50 72 L8 60 L50 48 Z" fill="#9AF2C1"/><circle cx="94" cy="26" r="8" fill="#BCA6FF"/></svg>`
    ),
  },
  {
    id: 'icon-shopping-bag',
    name: 'Shop Bag',
    category: 'icon',
    tags: 'shop, bag, store, buy, ecommerce, cart',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M40 42 C40 24 80 24 80 42" fill="none" stroke="#6366F1" stroke-width="8" stroke-linecap="round"/><rect x="20" y="40" width="80" height="68" rx="14" fill="#6366F1"/><circle cx="44" cy="56" r="5" fill="#FFFFFF"/><circle cx="76" cy="56" r="5" fill="#FFFFFF"/></svg>`
    ),
  },
  {
    id: 'badge-sale-50',
    name: '50% OFF Badge',
    category: 'badge',
    tags: 'sale, discount, 50, off, promo, offer, price',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 90"><rect x="4" y="4" width="212" height="82" rx="41" fill="#EF4444"/><text x="110" y="56" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">50% OFF</text></svg>`
    ),
  },
  {
    id: 'badge-new-drop',
    name: 'NEW ARRIVAL Pill',
    category: 'badge',
    tags: 'new, arrival, drop, fresh, launch, badge',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80"><defs><linearGradient id="ng" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9AF2C1"/><stop offset="100%" stop-color="#BCA6FF"/></linearGradient></defs><rect x="4" y="4" width="232" height="72" rx="36" fill="url(#ng)"/><text x="120" y="50" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="900" fill="#090C11">NEW ARRIVAL</text></svg>`
    ),
  },
  {
    id: 'icon-play-btn',
    name: 'Video Play Button',
    category: 'icon',
    tags: 'play, video, media, youtube, reel, tiktok',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="#6366F1"/><polygon points="48,36 88,60 48,84" fill="#FFFFFF"/></svg>`
    ),
  },
  {
    id: 'logo-atelier-mark',
    name: 'Atelier Emblem Logo',
    category: 'logo',
    tags: 'logo, brand, studio, emblem, mark, minimal',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 80"><rect x="4" y="4" width="72" height="72" rx="18" fill="#111827"/><text x="40" y="53" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="900" fill="#9AF2C1">A</text><text x="92" y="52" font-family="sans-serif" font-size="30" font-weight="800" fill="#111827">ATELIER</text></svg>`
    ),
  },
  {
    id: 'icon-arrow-cta',
    name: 'Mint CTA Arrow',
    category: 'icon',
    tags: 'arrow, next, cta, swipe, right, pointer',
    mimeType: 'image/svg+xml',
    dataUrl: toSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="#0F172A"/><path d="M36 60 H80 M64 42 L84 60 L64 78" fill="none" stroke="#9AF2C1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    ),
  },
];
