import type { CanvasLayer, DesignPage, TemplateItem } from '../types/studio';
import type { SlideDeckCategory, SlideDeckTemplate } from '../data/slideDeckTemplates';
import type { StudioAdminTemplate } from '../services/apiClient';

export interface TemplateSizePreset {
  id: string;
  label: string;
  width: number;
  height: number;
  kind: 'slide-deck' | 'design';
  formatLabel: string;
}

export const TEMPLATE_SIZE_PRESETS: TemplateSizePreset[] = [
  {
    id: 'slide-16-9',
    label: 'Presentation 16:9',
    width: 1280,
    height: 720,
    kind: 'slide-deck',
    formatLabel: '1280 × 720 px · Slides',
  },
  {
    id: 'product-card',
    label: 'Product Card 1:1',
    width: 800,
    height: 800,
    kind: 'design',
    formatLabel: '800 × 800 px · Square',
  },
  {
    id: 'social-post',
    label: 'Social Post 1:1',
    width: 1080,
    height: 1080,
    kind: 'design',
    formatLabel: '1080 × 1080 px · Social',
  },
  {
    id: 'flyer-portrait',
    label: 'Flyer / Poster 4:5',
    width: 1080,
    height: 1350,
    kind: 'design',
    formatLabel: '1080 × 1350 px · Flyer',
  },
  {
    id: 'story-9-16',
    label: 'Story / Reel 9:16',
    width: 1080,
    height: 1920,
    kind: 'design',
    formatLabel: '1080 × 1920 px · Story',
  },
];

export const TEMPLATE_BG_SWATCHES = [
  { id: 'obsidian', label: 'Obsidian Studio', bg: '#0B101B', accent: '#9AF2C1', dark: true },
  { id: 'vintage-blue', label: 'Khmer Academic', bg: '#7CA0BE', accent: '#F6EDB4', dark: false },
  { id: 'cream', label: 'Editorial Cream', bg: '#F8F5EE', accent: '#0F172A', dark: false },
  { id: 'royal-navy', label: 'Executive Navy', bg: '#0F172A', accent: '#60A5FA', dark: true },
  { id: 'emerald-noir', label: 'Emerald Noir', bg: '#071A17', accent: '#34D399', dark: true },
  { id: 'violet-glow', label: 'Creative Violet', bg: '#161129', accent: '#BCA6FF', dark: true },
  { id: 'clean-white', label: 'Clean White', bg: '#FFFFFF', accent: '#2563EB', dark: false },
] as const;

export interface CustomTemplateBuilderInput {
  headline: string;
  subtitle: string;
  bodyText: string;
  width: number;
  height: number;
  background: string;
  accentColor: string;
  coverImageUrl?: string;
  ribbonHeader?: boolean;
  includeSecondSlide?: boolean;
}

export function isDarkHexColor(hex: string): boolean {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6 && cleaned.length !== 3) return true;
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return true;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

export function buildCustomAdminTemplatePages(input: CustomTemplateBuilderInput): DesignPage[] {
  const w = Math.max(300, Math.round(input.width || 1280));
  const h = Math.max(300, Math.round(input.height || 720));
  const dark = isDarkHexColor(input.background);
  const primaryText = dark ? '#F8FAFC' : '#0F172A';
  const secondaryText = dark ? '#CBD5E1' : '#334155';
  const ts = Date.now();
  const hasImg = Boolean(input.coverImageUrl?.trim());
  const isWide = w >= h;

  const layers: CanvasLayer[] = [];

  // Accent bar or Ribbon header
  if (input.ribbonHeader) {
    layers.push({
      id: `adm-rib-${ts}`,
      name: 'Title Ribbon Banner',
      type: 'shape',
      shapeKind: 'rect',
      x: Math.round(w * 0.14),
      y: Math.round(h * 0.1),
      width: Math.round(w * 0.72),
      height: Math.round(Math.min(108, h * 0.15)),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: input.accentColor || '#F6EDB4',
      cornerRadius: 12,
    });
  } else {
    layers.push({
      id: `adm-pill-${ts}`,
      name: 'Accent Pill',
      type: 'shape',
      shapeKind: 'pill',
      x: Math.round(w * 0.07),
      y: Math.round(h * 0.11),
      width: Math.round(Math.min(220, w * 0.24)),
      height: 36,
      rotation: 0,
      opacity: 0.95,
      visible: true,
      locked: false,
      fill: input.accentColor || '#9AF2C1',
      cornerRadius: 999,
    });
    layers.push({
      id: `adm-badge-txt-${ts}`,
      name: 'Category Label',
      type: 'text',
      x: Math.round(w * 0.07) + 14,
      y: Math.round(h * 0.11) + 7,
      width: Math.round(Math.min(192, w * 0.22)),
      height: 24,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: 'STUDIO TEMPLATE',
      fontFamily: "'Space Grotesk', 'Plus Jakarta Sans', sans-serif",
      fontSize: 13,
      fontWeight: 800,
      textAlign: 'center',
      color: isDarkHexColor(input.accentColor || '#9AF2C1') ? '#FFFFFF' : '#06120B',
    });
  }

  const textWidth = hasImg && isWide ? Math.round(w * 0.5) : Math.round(w * 0.84);
  const titleY = input.ribbonHeader
    ? Math.round(h * 0.1) + Math.round(Math.min(108, h * 0.15) * 0.18)
    : Math.round(h * 0.22);

  layers.push({
    id: `adm-title-${ts}`,
    name: 'Headline',
    type: 'text',
    x: input.ribbonHeader ? Math.round(w * 0.16) : Math.round(w * 0.07),
    y: titleY,
    width: input.ribbonHeader ? Math.round(w * 0.68) : textWidth,
    height: Math.round(Math.min(140, h * 0.22)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    isTemplateField: true,
    fieldKey: 'productName',
    text: input.headline.trim() || 'Creative Studio Presentation',
    fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    fontSize: Math.round(Math.min(58, Math.max(30, w * 0.044))),
    fontWeight: 800,
    textAlign: input.ribbonHeader ? 'center' : 'left',
    lineHeight: 1.15,
    color: input.ribbonHeader
      ? isDarkHexColor(input.accentColor || '#F6EDB4')
        ? '#FFFFFF'
        : '#0F172A'
      : primaryText,
  });

  layers.push({
    id: `adm-sub-${ts}`,
    name: 'Subtitle',
    type: 'text',
    x: Math.round(w * 0.07),
    y: input.ribbonHeader ? Math.round(h * 0.34) : Math.round(h * 0.45),
    width: textWidth,
    height: Math.round(h * 0.16),
    rotation: 0,
    opacity: 0.94,
    visible: true,
    locked: false,
    isTemplateField: true,
    fieldKey: 'description',
    text: input.subtitle.trim() || 'Editable Khmer & English layout ready for your team.',
    fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
    fontSize: Math.round(Math.min(26, Math.max(16, w * 0.022))),
    fontWeight: 600,
    textAlign: 'left',
    lineHeight: 1.4,
    color: primaryText,
  });

  if (input.bodyText.trim()) {
    layers.push({
      id: `adm-body-${ts}`,
      name: 'Body Copy',
      type: 'text',
      x: Math.round(w * 0.07),
      y: input.ribbonHeader ? Math.round(h * 0.5) : Math.round(h * 0.63),
      width: textWidth,
      height: Math.round(h * 0.26),
      rotation: 0,
      opacity: 0.9,
      visible: true,
      locked: false,
      text: input.bodyText.trim(),
      fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
      fontSize: Math.round(Math.min(20, Math.max(14, w * 0.017))),
      fontWeight: 400,
      textAlign: 'left',
      lineHeight: 1.55,
      color: secondaryText,
    });
  }

  if (hasImg && input.coverImageUrl) {
    layers.push({
      id: `adm-img-${ts}`,
      name: 'Cover Visual',
      type: 'image',
      x: isWide ? Math.round(w * 0.61) : Math.round(w * 0.12),
      y: isWide ? Math.round(h * 0.14) : Math.round(h * 0.64),
      width: isWide ? Math.round(w * 0.32) : Math.round(w * 0.76),
      height: isWide ? Math.round(h * 0.72) : Math.round(h * 0.28),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      isTemplateField: true,
      fieldKey: 'photo',
      src: input.coverImageUrl,
      fit: 'cover',
      cornerRadius: 18,
    });
  }

  const page1: DesignPage = {
    id: `adm-slide-1-${ts}`,
    name: '1. Cover',
    background: input.background || '#0B101B',
    transition: 'fade',
    notes: 'Admin-published studio template slide.',
    layers,
  };

  if (!input.includeSecondSlide) {
    return [page1];
  }

  const cardBg = dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.06)';
  const page2: DesignPage = {
    id: `adm-slide-2-${ts}`,
    name: '2. Key Points',
    background: input.background || '#0B101B',
    transition: 'slide',
    notes: 'Second content slide ready for customization.',
    layers: [
      {
        id: `adm-p2-h-${ts}`,
        name: 'Section Title',
        type: 'text',
        x: Math.round(w * 0.07),
        y: Math.round(h * 0.1),
        width: Math.round(w * 0.86),
        height: 68,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: 'Key Highlights & Agenda',
        fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
        fontSize: Math.round(Math.min(44, Math.max(26, w * 0.034))),
        fontWeight: 800,
        textAlign: 'left',
        color: primaryText,
      },
      {
        id: `adm-p2-c1-${ts}`,
        name: 'Left Card',
        type: 'shape',
        shapeKind: 'rect',
        x: Math.round(w * 0.07),
        y: Math.round(h * 0.26),
        width: Math.round(w * 0.41),
        height: Math.round(h * 0.56),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: cardBg,
        stroke: input.accentColor || '#9AF2C1',
        strokeWidth: 2,
        cornerRadius: 18,
      },
      {
        id: `adm-p2-t1-${ts}`,
        name: 'Left Card Text',
        type: 'text',
        x: Math.round(w * 0.095),
        y: Math.round(h * 0.32),
        width: Math.round(w * 0.36),
        height: Math.round(h * 0.44),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: '01 · Core Objective\n\nReplace this card with your own project overview, metrics, or Khmer lecture notes.',
        fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
        fontSize: Math.round(Math.min(22, Math.max(14, w * 0.018))),
        fontWeight: 500,
        textAlign: 'left',
        lineHeight: 1.5,
        color: primaryText,
      },
      {
        id: `adm-p2-c2-${ts}`,
        name: 'Right Card',
        type: 'shape',
        shapeKind: 'rect',
        x: Math.round(w * 0.52),
        y: Math.round(h * 0.26),
        width: Math.round(w * 0.41),
        height: Math.round(h * 0.56),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: cardBg,
        stroke: 'rgba(255,255,255,0.14)',
        strokeWidth: 1,
        cornerRadius: 18,
      },
      {
        id: `adm-p2-t2-${ts}`,
        name: 'Right Card Text',
        type: 'text',
        x: Math.round(w * 0.545),
        y: Math.round(h * 0.32),
        width: Math.round(w * 0.36),
        height: Math.round(h * 0.44),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: '02 · Next Milestone\n\nCustomize typography, imagery, and transition effects directly in the editor.',
        fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
        fontSize: Math.round(Math.min(22, Math.max(14, w * 0.018))),
        fontWeight: 500,
        textAlign: 'left',
        lineHeight: 1.5,
        color: primaryText,
      },
    ],
  };

  return [page1, page2];
}

export interface ParsedImportedTemplate {
  name: string;
  width: number;
  height: number;
  pages: DesignPage[];
  description: string;
}

export function parseImportedTemplateJson(rawText: string): ParsedImportedTemplate {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Export a .cuttool.json project or template file first.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Template JSON must be an object containing a pages array.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawPages = Array.isArray(obj.pages) ? obj.pages : [];
  if (rawPages.length === 0) {
    throw new Error('JSON file does not contain any slides/pages to import.');
  }

  const pages: DesignPage[] = rawPages.map((pg, idx) => {
    const p = (pg && typeof pg === 'object' ? pg : {}) as Record<string, unknown>;
    return {
      id: typeof p.id === 'string' && p.id ? p.id : `imp-page-${idx + 1}`,
      name: typeof p.name === 'string' && p.name ? p.name : `Slide ${idx + 1}`,
      background: typeof p.background === 'string' && p.background ? p.background : '#FFFFFF',
      transition: (p.transition as DesignPage['transition']) || 'fade',
      notes: typeof p.notes === 'string' ? p.notes : undefined,
      layers: Array.isArray(p.layers) ? (p.layers as CanvasLayer[]) : [],
    };
  });

  const width = Math.max(100, Math.min(8000, Math.round(Number(obj.width) || 1280)));
  const height = Math.max(100, Math.min(8000, Math.round(Number(obj.height) || 720)));
  const name =
    typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Studio Template';
  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.trim()
      : `Imported template (${pages.length} slide${pages.length > 1 ? 's' : ''})`;

  return { name, width, height, pages, description };
}

const VALID_SLIDE_CATEGORIES: Exclude<SlideDeckCategory, 'All'>[] = [
  'Academic & Khmer',
  'Pitch Deck',
  'Marketing',
  'Business',
  'Portfolio',
];

const VALID_GALLERY_CATEGORIES: TemplateItem['category'][] = [
  'Product Card',
  'Catalog',
  'Social Post',
  'Flyer',
  'Ad Banner',
  'Video Ad',
];

export function adminTemplateToSlideDeck(tpl: StudioAdminTemplate): SlideDeckTemplate {
  const matchedCat = VALID_SLIDE_CATEGORIES.find(
    (c) => c.toLowerCase() === (tpl.category || '').toLowerCase()
  );
  return {
    id: tpl.id,
    name: tpl.name,
    category: matchedCat || 'Business',
    description: tpl.description || 'Admin-published template',
    width: tpl.width || 1280,
    height: tpl.height || 720,
    accentColor: tpl.accentColor || '#9AF2C1',
    badge: tpl.badge || 'ADMIN',
    pages: Array.isArray(tpl.pages) && tpl.pages.length > 0 ? tpl.pages : [],
  };
}

export function adminTemplateToGalleryItem(tpl: StudioAdminTemplate): TemplateItem {
  const matchedCat = VALID_GALLERY_CATEGORIES.find(
    (c) => c.toLowerCase() === (tpl.category || '').toLowerCase()
  );
  const validStyles: TemplateItem['style'][] = ['Minimal', 'Bold', 'Editorial', 'Studio'];
  const matchedStyle = validStyles.find(
    (s) => s.toLowerCase() === (tpl.style || '').toLowerCase()
  );
  return {
    id: tpl.id,
    name: tpl.name,
    category: matchedCat || (tpl.kind === 'slide-deck' ? 'Catalog' : 'Product Card'),
    style: matchedStyle || 'Studio',
    popularity: 99,
    formatLabel: tpl.formatLabel || `${tpl.width} × ${tpl.height} px`,
    width: tpl.width || 1280,
    height: tpl.height || 720,
    mode: 'design',
    accentColor: tpl.accentColor || '#9AF2C1',
    description: tpl.description || 'Published by Studio Admin',
    pages: Array.isArray(tpl.pages) && tpl.pages.length > 0 ? tpl.pages : [],
  };
}
