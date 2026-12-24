import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../types/editor';
import type { CanvasLayer, DesignPage, StudioProject, VideoClip } from '../types/studio';
import {
  DEFAULT_BRAND_KIT,
  DEFAULT_FILTERS,
  DEFAULT_VIDEO_CLIPS,
  SAMPLE_PORTRAIT_SVG,
  SAMPLE_SNEAKER_SVG,
} from './presets';

export type QuickFormatId =
  | 'business-card'
  | 'doc'
  | 'presentation'
  | 'resume'
  | 'poster'
  | 'document-a4'
  | 'instagram-post'
  | 'landscape-video'
  | 'flyer'
  | 'whiteboard';

export interface QuickFormatSpec {
  id: QuickFormatId;
  label: string;
  width: number;
  height: number;
  mode: StudioProject['mode'];
  category: string;
  formatLabel: string;
}

export const QUICK_FORMAT_SPECS: Record<QuickFormatId, QuickFormatSpec> = {
  'business-card': {
    id: 'business-card',
    label: 'Business Card',
    width: 1050,
    height: 600,
    mode: 'design',
    category: 'Business Card',
    formatLabel: '1050 × 600 px · Business Card',
  },
  doc: {
    id: 'doc',
    label: 'Doc',
    width: 816,
    height: 1056,
    mode: 'design',
    category: 'Doc',
    formatLabel: '816 × 1056 px · Doc',
  },
  presentation: {
    id: 'presentation',
    label: 'Presentation',
    width: 1920,
    height: 1080,
    mode: 'design',
    category: 'Presentation',
    formatLabel: '1920 × 1080 px · 16:9 Slide Deck',
  },
  resume: {
    id: 'resume',
    label: 'Resume',
    width: 816,
    height: 1056,
    mode: 'design',
    category: 'Resume',
    formatLabel: '816 × 1056 px · Resume',
  },
  poster: {
    id: 'poster',
    label: 'Poster',
    width: 1080,
    height: 1620,
    mode: 'design',
    category: 'Poster',
    formatLabel: '1080 × 1620 px · Poster',
  },
  'document-a4': {
    id: 'document-a4',
    label: 'Document',
    width: 816,
    height: 1056,
    mode: 'design',
    category: 'Document',
    formatLabel: '816 × 1056 px · A4 Document',
  },
  'instagram-post': {
    id: 'instagram-post',
    label: 'Instagram Post',
    width: 1080,
    height: 1080,
    mode: 'design',
    category: 'Social Post',
    formatLabel: '1080 × 1080 px · Instagram Post',
  },
  'landscape-video': {
    id: 'landscape-video',
    label: 'Landscape Video',
    width: 1280,
    height: 720,
    mode: 'video',
    category: 'Video',
    formatLabel: '1280 × 720 px · 16:9 Video',
  },
  flyer: {
    id: 'flyer',
    label: 'Flyer',
    width: 1080,
    height: 1350,
    mode: 'design',
    category: 'Flyer',
    formatLabel: '1080 × 1350 px · Flyer',
  },
  whiteboard: {
    id: 'whiteboard',
    label: 'Whiteboard',
    width: 1920,
    height: 1200,
    mode: 'design',
    category: 'Whiteboard',
    formatLabel: '1920 × 1200 px · Whiteboard',
  },
};

function makeTextLayer(
  id: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  opts: Partial<CanvasLayer> = {}
): CanvasLayer {
  return {
    id,
    name,
    type: 'text',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    text,
    fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
    fontSize: 24,
    fontWeight: 600,
    textAlign: 'left',
    lineHeight: 1.35,
    color: '#0F172A',
    ...opts,
  };
}

function makeShapeLayer(
  id: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  opts: Partial<CanvasLayer> = {}
): CanvasLayer {
  return {
    id,
    name,
    type: 'shape',
    shapeKind: 'rect',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill,
    cornerRadius: 16,
    ...opts,
  };
}

function buildStarterPages(formatId: QuickFormatId): DesignPage[] {
  switch (formatId) {
    case 'business-card':
      return [
        {
          id: 'page-1',
          name: 'Front Side',
          background: '#0F172A',
          layers: [
            makeShapeLayer('bc-accent', 'Accent Strip', 0, 0, 26, 600, '#7C3AED', { cornerRadius: 0 }),
            makeShapeLayer('bc-glow', 'Brand Emblem', 86, 84, 72, 72, '#38BDF8', {
              shapeKind: 'circle',
              cornerRadius: 999,
            }),
            makeTextLayer('bc-logo', 'Brand Initials', 86, 102, 72, 42, 'CT', {
              fontSize: 28,
              fontWeight: 800,
              textAlign: 'center',
              color: '#0F172A',
            }),
            makeTextLayer('bc-name', 'Full Name', 86, 224, 620, 62, 'Roeun Vathana', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 48,
              fontWeight: 800,
              color: '#FFFFFF',
            }),
            makeTextLayer('bc-role', 'Job Title', 86, 294, 540, 38, 'CREATIVE DIRECTOR · CUTTOOL STUDIO', {
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 2,
              color: '#9AF2C1',
            }),
            makeTextLayer(
              'bc-contact',
              'Contact Details',
              86,
              436,
              760,
              96,
              'hello@cuttool.studio   •   +855 12 345 678\nPhnom Penh, Cambodia   •   www.cuttool.studio',
              {
                fontSize: 19,
                fontWeight: 500,
                lineHeight: 1.65,
                color: '#CBD5E1',
              }
            ),
          ],
        },
      ];

    case 'doc':
      return [
        {
          id: 'page-1',
          name: 'Page 1',
          background: '#FFFFFF',
          layers: [
            makeShapeLayer('doc-bar', 'Header Accent', 0, 0, 816, 14, '#0D9488', { cornerRadius: 0 }),
            makeTextLayer('doc-tag', 'Document Category', 64, 56, 360, 28, 'QUOTATION & PROPOSAL', {
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: 2,
              color: '#0D9488',
            }),
            makeTextLayer('doc-title', 'Document Title', 64, 92, 688, 60, 'Creative Project Proposal 2026', {
              fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
              fontSize: 36,
              fontWeight: 800,
              color: '#0F172A',
            }),
            makeTextLayer(
              'doc-meta',
              'Date & Reference',
              64,
              158,
              688,
              32,
              'Prepared by CutTool Studio   •   Ref #CT-2026-01   •   Valid for 30 days',
              { fontSize: 14, fontWeight: 500, color: '#64748B' }
            ),
            makeShapeLayer('doc-divider', 'Divider', 64, 206, 688, 2, '#E2E8F0', { cornerRadius: 2 }),
            makeShapeLayer('doc-summary-box', 'Executive Box', 64, 236, 688, 178, '#F0FDFA', {
              cornerRadius: 14,
              stroke: '#99F6E4',
              strokeWidth: 1.5,
            }),
            makeTextLayer('doc-sec1', 'Section Heading', 88, 260, 640, 32, '1. Executive Summary', {
              fontSize: 19,
              fontWeight: 700,
              color: '#0F766E',
            }),
            makeTextLayer(
              'doc-body1',
              'Summary Body',
              88,
              300,
              640,
              96,
              'Double-click any text block on this document to customize your quotation, report, project scope, pricing table, or company letterhead.',
              { fontSize: 15, fontWeight: 400, lineHeight: 1.65, color: '#334155' }
            ),
            makeShapeLayer('doc-table-head', 'Table Header', 64, 452, 688, 46, '#0F172A', {
              cornerRadius: 10,
            }),
            makeTextLayer(
              'doc-table-cols',
              'Table Columns',
              84,
              464,
              648,
              24,
              'DELIVERABLE                                              QTY                 TOTAL',
              { fontSize: 13, fontWeight: 700, color: '#F8FAFC' }
            ),
            makeTextLayer(
              'doc-table-rows',
              'Line Items',
              84,
              520,
              648,
              160,
              'Brand Identity & Visual System                           1                  $850.00\nSocial Media & Promo Video Pack                      1                  $650.00\nPrint-Ready Flyer & Product Catalog                 1                  $400.00',
              { fontSize: 15, fontWeight: 500, lineHeight: 2.2, color: '#1E293B' }
            ),
          ],
        },
      ];

    case 'presentation':
      return [
        {
          id: 'page-1',
          name: 'Slide 1 — Cover',
          background: '#FFF7ED',
          layers: [
            makeShapeLayer('pr-circle', 'Accent Orb', 1240, -140, 820, 820, '#FDBA74', {
              shapeKind: 'circle',
              opacity: 0.35,
            }),
            makeShapeLayer('pr-pill', 'Tag Pill', 120, 170, 290, 48, '#EA580C', {
              cornerRadius: 999,
            }),
            makeTextLayer('pr-tag', 'Deck Badge', 120, 181, 290, 30, '2026 PITCH DECK', {
              fontSize: 18,
              fontWeight: 800,
              textAlign: 'center',
              letterSpacing: 2,
              color: '#FFFFFF',
            }),
            makeTextLayer(
              'pr-title',
              'Presentation Title',
              120,
              260,
              1220,
              240,
              'Next-Generation\nCreative Strategy',
              {
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 102,
                fontWeight: 800,
                lineHeight: 1.06,
                color: '#0F172A',
              }
            ),
            makeTextLayer(
              'pr-sub',
              'Subtitle',
              120,
              540,
              960,
              90,
              'Crafted in CutTool Studio — edit headlines, add product visuals, charts, and export cleanly to PDF or PNG.',
              { fontSize: 30, fontWeight: 500, color: '#475569' }
            ),
          ],
        },
        {
          id: 'page-2',
          name: 'Slide 2 — Key Highlights',
          background: '#FFFFFF',
          layers: [
            makeTextLayer('pr2-title', 'Slide Heading', 120, 96, 1200, 82, 'Three Pillars of Growth', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 64,
              fontWeight: 800,
              color: '#0F172A',
            }),
            makeShapeLayer('pr2-c1', 'Card 1', 120, 260, 520, 620, '#F8FAFC', {
              cornerRadius: 28,
              stroke: '#E2E8F0',
              strokeWidth: 2,
            }),
            makeShapeLayer('pr2-c2', 'Card 2', 700, 260, 520, 620, '#EEF2FF', {
              cornerRadius: 28,
              stroke: '#C7D2FE',
              strokeWidth: 2,
            }),
            makeShapeLayer('pr2-c3', 'Card 3', 1280, 260, 520, 620, '#ECFDF5', {
              cornerRadius: 28,
              stroke: '#A7F3D0',
              strokeWidth: 2,
            }),
            makeTextLayer('pr2-t1', 'Pillar 1', 160, 320, 440, 180, '01 · Design\n\nBuild cohesive visuals across web, social & print.', {
              fontSize: 32,
              fontWeight: 700,
              color: '#0F172A',
            }),
            makeTextLayer('pr2-t2', 'Pillar 2', 740, 320, 440, 180, '02 · Video\n\nCut, animate, caption & export high-impact clips.', {
              fontSize: 32,
              fontWeight: 700,
              color: '#312E81',
            }),
            makeTextLayer('pr2-t3', 'Pillar 3', 1320, 320, 440, 180, '03 · AI Studio\n\nCutout photos & generate campaign copy in seconds.', {
              fontSize: 32,
              fontWeight: 700,
              color: '#065F46',
            }),
          ],
        },
      ];

    case 'resume':
      return [
        {
          id: 'page-1',
          name: 'Resume Page 1',
          background: '#FFFFFF',
          layers: [
            makeShapeLayer('res-side', 'Sidebar Accent', 0, 0, 250, 1056, '#1E3A8A', { cornerRadius: 0 }),
            {
              id: 'res-photo',
              name: 'Profile Photo',
              type: 'image',
              x: 45,
              y: 54,
              width: 160,
              height: 160,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              src: SAMPLE_PORTRAIT_SVG,
              fit: 'cover',
              cornerRadius: 999,
              maskShape: 'circle',
              filters: { ...DEFAULT_FILTERS },
            },
            makeTextLayer('res-skills-h', 'Sidebar Info', 28, 252, 194, 420, 'CONTACT\nhello@studio.io\n+855 12 345 678\nPhnom Penh\n\nSKILLS\n• UI / UX Design\n• Brand Identity\n• Video Editing\n• Motion Graphics\n• React & TypeScript', {
              fontSize: 14,
              fontWeight: 500,
              lineHeight: 1.75,
              color: '#E0E7FF',
            }),
            makeTextLayer('res-name', 'Candidate Name', 292, 64, 470, 56, 'ALEXANDER CHEN', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 38,
              fontWeight: 800,
              color: '#0F172A',
            }),
            makeTextLayer('res-role', 'Target Role', 292, 124, 470, 32, 'SENIOR PRODUCT DESIGNER & CREATIVE LEAD', {
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: 1.6,
              color: '#2563EB',
            }),
            makeShapeLayer('res-hr', 'Divider', 292, 174, 468, 2, '#DBEAFE', { cornerRadius: 2 }),
            makeTextLayer(
              'res-exp',
              'Experience Section',
              292,
              204,
              468,
              520,
              'EXPERIENCE\n\nLead Designer — CutTool Creative Studio (2023 – Present)\n• Led visual design system across web design & video tools.\n• Delivered 120+ reusable social, print, and campaign templates.\n\nVisual Designer — Aurora Digital Agency (2020 – 2023)\n• Built promotional campaigns, product photography & motion reels.\n• Improved conversion rates by 38% across client launches.\n\nEDUCATION\n\nB.Sc. in Digital Design & Multimedia Technology',
              { fontSize: 15, fontWeight: 500, lineHeight: 1.65, color: '#334155' }
            ),
          ],
        },
      ];

    case 'poster':
      return [
        {
          id: 'page-1',
          name: 'Event Poster',
          background: '#3B0764',
          layers: [
            makeShapeLayer('pos-orb1', 'Aurora Circle', -120, -100, 680, 680, '#9333EA', {
              shapeKind: 'circle',
              opacity: 0.45,
            }),
            makeShapeLayer('pos-orb2', 'Mint Glow', 580, 980, 640, 640, '#2DD4BF', {
              shapeKind: 'circle',
              opacity: 0.25,
            }),
            makeTextLayer('pos-tag', 'Event Badge', 84, 110, 912, 46, 'LIVE DESIGN FESTIVAL · 2026', {
              fontSize: 24,
              fontWeight: 800,
              textAlign: 'center',
              letterSpacing: 4,
              color: '#E9D5FF',
            }),
            makeTextLayer('pos-title', 'Headline', 84, 210, 912, 340, 'SUMMER\nCREATIVE\nNIGHTS', {
              fontFamily: "'Bebas Neue', 'Space Grotesk', sans-serif",
              fontSize: 156,
              fontWeight: 800,
              textAlign: 'center',
              lineHeight: 0.96,
              color: '#FFFFFF',
            }),
            {
              id: 'pos-img',
              name: 'Hero Visual',
              type: 'image',
              x: 190,
              y: 640,
              width: 700,
              height: 520,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              src: SAMPLE_SNEAKER_SVG,
              fit: 'cover',
              cornerRadius: 36,
              shadow: 'elevated',
              filters: { ...DEFAULT_FILTERS },
            },
            makeShapeLayer('pos-cta', 'CTA Pill', 280, 1280, 520, 96, '#9AF2C1', {
              cornerRadius: 999,
            }),
            makeTextLayer('pos-cta-txt', 'CTA Text', 280, 1304, 520, 52, 'GET FREE TICKETS →', {
              fontSize: 32,
              fontWeight: 800,
              textAlign: 'center',
              color: '#0F172A',
            }),
          ],
        },
      ];

    case 'document-a4':
      return [
        {
          id: 'page-1',
          name: 'A4 Page 1',
          background: '#FFFFFF',
          layers: [
            makeShapeLayer('a4-head', 'Top Banner', 48, 48, 720, 118, '#EFF6FF', {
              cornerRadius: 16,
              stroke: '#BFDBFE',
              strokeWidth: 1.5,
            }),
            makeTextLayer('a4-title', 'Document Heading', 76, 74, 664, 44, 'Official A4 Document', {
              fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
              fontSize: 32,
              fontWeight: 800,
              color: '#1E3A8A',
            }),
            makeTextLayer('a4-sub', 'Subtitle', 76, 120, 664, 28, 'A4 Print-Ready Sheet · Clean Typography & Margins', {
              fontSize: 14,
              fontWeight: 600,
              color: '#3B82F6',
            }),
            makeTextLayer(
              'a4-body',
              'Main Content',
              56,
              204,
              704,
              640,
              'Start writing your report, contract, school announcement, or printable handout here.\n\n• Click any text to edit directly on the canvas.\n• Drag images, logos, or QR codes from the left Icons & Media dock.\n• Export crisp high-resolution PDF or PNG files anytime.',
              { fontSize: 16, fontWeight: 400, lineHeight: 1.75, color: '#1E293B' }
            ),
          ],
        },
      ];

    case 'instagram-post':
      return [
        {
          id: 'page-1',
          name: 'Instagram Post',
          background: '#FFF1F2',
          layers: [
            makeShapeLayer('ig-card', 'Content Card', 64, 64, 952, 952, '#FFFFFF', {
              cornerRadius: 42,
              shadow: 'elevated',
            }),
            makeShapeLayer('ig-badge', 'Tag', 118, 118, 250, 52, '#EC4899', { cornerRadius: 999 }),
            makeTextLayer('ig-badge-txt', 'Tag Label', 118, 130, 250, 32, 'NEW DROP · 2026', {
              fontSize: 20,
              fontWeight: 800,
              textAlign: 'center',
              color: '#FFFFFF',
            }),
            {
              id: 'ig-img',
              name: 'Featured Photo',
              type: 'image',
              x: 118,
              y: 204,
              width: 844,
              height: 490,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              src: SAMPLE_SNEAKER_SVG,
              fit: 'cover',
              cornerRadius: 28,
              filters: { ...DEFAULT_FILTERS },
            },
            makeTextLayer('ig-title', 'Post Headline', 118, 732, 844, 78, 'Designed for Everyday Motion', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 52,
              fontWeight: 800,
              color: '#0F172A',
            }),
            makeTextLayer('ig-sub', 'Post Caption', 118, 822, 844, 80, 'Tap to shop the limited edition collection — free shipping this week.', {
              fontSize: 26,
              fontWeight: 500,
              color: '#64748B',
            }),
          ],
        },
      ];

    case 'landscape-video':
      return [
        {
          id: 'page-1',
          name: 'Video Frame',
          background: '#0F172A',
          layers: [
            {
              id: 'lv-img',
              name: 'Hero Video Scene',
              type: 'image',
              x: 180,
              y: 80,
              width: 920,
              height: 520,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              src: SAMPLE_SNEAKER_SVG,
              fit: 'cover',
              cornerRadius: 24,
              filters: { ...DEFAULT_FILTERS },
            },
            makeTextLayer('lv-title', 'Video Title', 160, 560, 960, 74, 'CutTool Studio 16:9 Cinema Edit', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 44,
              fontWeight: 800,
              textAlign: 'center',
              color: '#FFFFFF',
            }),
          ],
        },
      ];

    case 'flyer':
      return [
        {
          id: 'page-1',
          name: 'Promo Flyer',
          background: '#F5F3FF',
          layers: [
            makeShapeLayer('fl-top', 'Header Band', 0, 0, 1080, 310, '#6D28D9', { cornerRadius: 0 }),
            makeTextLayer('fl-tag', 'Promo Label', 80, 62, 920, 40, 'LIMITED TIME OFFER · UP TO 40% OFF', {
              fontSize: 22,
              fontWeight: 700,
              textAlign: 'center',
              letterSpacing: 3,
              color: '#DDD6FE',
            }),
            makeTextLayer('fl-head', 'Flyer Headline', 80, 118, 920, 140, 'WEEKEND MEGA SALE', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 82,
              fontWeight: 800,
              textAlign: 'center',
              color: '#FFFFFF',
            }),
            {
              id: 'fl-img',
              name: 'Flyer Hero Image',
              type: 'image',
              x: 110,
              y: 368,
              width: 860,
              height: 540,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              src: SAMPLE_SNEAKER_SVG,
              fit: 'cover',
              cornerRadius: 28,
              shadow: 'soft',
              filters: { ...DEFAULT_FILTERS },
            },
            makeTextLayer('fl-footer', 'Location & Info', 110, 976, 860, 140, 'Visit our showroom or order online today.\nOpen Daily 8:00 AM – 9:00 PM · Phnom Penh', {
              fontSize: 28,
              fontWeight: 600,
              textAlign: 'center',
              lineHeight: 1.55,
              color: '#3B0764',
            }),
          ],
        },
      ];

    case 'whiteboard':
      return [
        {
          id: 'page-1',
          name: 'Brainstorm Board',
          background: '#F8FAFC',
          layers: [
            makeTextLayer('wb-title', 'Board Title', 80, 64, 900, 74, 'Product Brainstorm & Sprint Board', {
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 52,
              fontWeight: 800,
              color: '#0F172A',
            }),
            makeShapeLayer('wb-n1', 'Sticky Note 1', 80, 210, 420, 340, '#FEF08A', {
              cornerRadius: 20,
              shadow: 'soft',
            }),
            makeTextLayer('wb-t1', 'Note 1 Text', 114, 250, 352, 260, '💡 Ideas\n\n• Launch teaser reel\n• New hero product shots\n• Add Khmer captions', {
              fontSize: 28,
              fontWeight: 600,
              color: '#713F12',
            }),
            makeShapeLayer('wb-n2', 'Sticky Note 2', 560, 210, 420, 340, '#BBF7D0', {
              cornerRadius: 20,
              shadow: 'soft',
            }),
            makeTextLayer('wb-t2', 'Note 2 Text', 594, 250, 352, 260, '🚀 In Progress\n\n• Cutout product photos\n• Audio mix & pacing\n• Review brand colors', {
              fontSize: 28,
              fontWeight: 600,
              color: '#14532D',
            }),
            makeShapeLayer('wb-n3', 'Sticky Note 3', 1040, 210, 420, 340, '#DDD6FE', {
              cornerRadius: 20,
              shadow: 'soft',
            }),
            makeTextLayer('wb-t3', 'Note 3 Text', 1074, 250, 352, 260, '✅ Ready to Ship\n\n• Export 16:9 WebM\n• Export PNG thumbnails\n• Share review link', {
              fontSize: 28,
              fontWeight: 600,
              color: '#4C1D95',
            }),
          ],
        },
      ];
  }
}

export function createQuickFormatProject(formatId: QuickFormatId, customName?: string): StudioProject {
  const spec = QUICK_FORMAT_SPECS[formatId];
  const now = new Date().toISOString();
  const pages = buildStarterPages(formatId);
  const videoClips: VideoClip[] =
    spec.mode === 'video' ? JSON.parse(JSON.stringify(DEFAULT_VIDEO_CLIPS)) : [];

  return {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || `Untitled ${spec.label}`,
    mode: spec.mode,
    width: spec.width,
    height: spec.height,
    unit: 'px',
    category: spec.category,
    formatLabel: spec.formatLabel,
    pages,
    videoClips,
    editorState: { ...DEFAULT_SCHOOL_PROMO_EDITOR_STATE },
    exportHistory: [],
    brandKit: { ...DEFAULT_BRAND_KIT },
    checkpoints: [
      {
        id: `chk-${Date.now()}`,
        label: `Starter ${spec.label}`,
        timestamp: now,
        pages: JSON.parse(JSON.stringify(pages)),
      },
    ],
    comments: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createPhotoStudioProject(opts: {
  name: string;
  dataUrl: string;
  width?: number;
  height?: number;
  category?: string;
}): StudioProject {
  const now = new Date().toISOString();
  const w = Math.max(400, Math.min(1920, Math.round(opts.width || 1080)));
  const h = Math.max(400, Math.min(1920, Math.round(opts.height || 1080)));
  const pad = Math.round(Math.min(w, h) * 0.06);
  const pages: DesignPage[] = [
    {
      id: 'page-1',
      name: 'Photo Canvas',
      background: '#F8FAFC',
      layers: [
        {
          id: `photo-${Date.now()}`,
          name: opts.name.replace(/\.[^.]+$/, '') || 'Uploaded Photo',
          type: 'image',
          x: pad,
          y: pad,
          width: w - pad * 2,
          height: h - pad * 2,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src: opts.dataUrl,
          originalSrc: opts.dataUrl,
          fit: 'contain',
          cornerRadius: 12,
          filters: { ...DEFAULT_FILTERS },
        },
      ],
    },
  ];

  return {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name.replace(/\.[^.]+$/, '') || 'Photo Edit',
    mode: 'design',
    width: w,
    height: h,
    unit: 'px',
    category: opts.category || 'Photo Editor',
    formatLabel: `${w} × ${h} px · Photo`,
    pages,
    videoClips: [],
    editorState: { ...DEFAULT_SCHOOL_PROMO_EDITOR_STATE },
    exportHistory: [],
    brandKit: { ...DEFAULT_BRAND_KIT },
    checkpoints: [
      {
        id: `chk-${Date.now()}`,
        label: 'Original uploaded photo',
        timestamp: now,
        pages: JSON.parse(JSON.stringify(pages)),
      },
    ],
    comments: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createAiGeneratedDesignProject(prompt: string, aiText: string): StudioProject {
  const now = new Date().toISOString();
  const isDemoPlaceholder = /^\s*\[demo mode\]/i.test(aiText);
  const cleanLines = isDemoPlaceholder
    ? []
    : aiText
        .split('\n')
        .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter(Boolean);
  const headline = (cleanLines[0] || prompt.trim() || 'CutTool AI Concept').slice(0, 68);
  const body = (
    cleanLines.slice(1, 4).join('\n') ||
    'Generated with CutTool AI Studio. Click any text or shape to customize typography, colors, images, or slides.'
  ).slice(0, 240);

  const pages: DesignPage[] = [
    {
      id: 'page-1',
      name: 'AI Concept',
      background: '#EEF2FF',
      layers: [
        makeShapeLayer('ai-card', 'Hero Card', 64, 64, 952, 952, '#FFFFFF', {
          cornerRadius: 36,
          shadow: 'elevated',
        }),
        makeShapeLayer('ai-pill', 'AI Tag', 118, 120, 260, 48, '#7C3AED', { cornerRadius: 999 }),
        makeTextLayer('ai-pill-txt', 'Tag Label', 118, 131, 260, 28, '✦ CUTTOOL AI', {
          fontSize: 18,
          fontWeight: 800,
          textAlign: 'center',
          letterSpacing: 2,
          color: '#FFFFFF',
        }),
        makeTextLayer('ai-head', 'AI Headline', 118, 224, 844, 240, headline, {
          fontFamily: "'Space Grotesk', 'Khmer OS Siemreap', sans-serif",
          fontSize: 64,
          fontWeight: 800,
          lineHeight: 1.12,
          color: '#0F172A',
        }),
        makeTextLayer('ai-body', 'AI Copy', 118, 500, 844, 260, body, {
          fontSize: 28,
          fontWeight: 500,
          lineHeight: 1.55,
          color: '#475569',
        }),
        makeShapeLayer('ai-cta', 'CTA Button', 118, 840, 340, 84, '#0F172A', {
          cornerRadius: 999,
        }),
        makeTextLayer('ai-cta-txt', 'CTA Text', 118, 862, 340, 44, 'LEARN MORE →', {
          fontSize: 24,
          fontWeight: 800,
          textAlign: 'center',
          color: '#9AF2C1',
        }),
      ],
    },
  ];

  return {
    id: `proj-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: headline.slice(0, 38) || 'AI Studio Design',
    mode: 'design',
    width: 1080,
    height: 1080,
    unit: 'px',
    category: 'AI Design',
    formatLabel: '1080 × 1080 px · AI Concept',
    pages,
    videoClips: [],
    editorState: { ...DEFAULT_SCHOOL_PROMO_EDITOR_STATE },
    exportHistory: [],
    brandKit: { ...DEFAULT_BRAND_KIT },
    checkpoints: [
      {
        id: `chk-${Date.now()}`,
        label: 'Generated by CutTool AI',
        timestamp: now,
        pages: JSON.parse(JSON.stringify(pages)),
      },
    ],
    comments: [],
    createdAt: now,
    updatedAt: now,
  };
}
