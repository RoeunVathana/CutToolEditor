import type { CanvasLayer, DesignPage, SlideTransitionType } from '../types/studio';

export type SlideDeckCategory =
  | 'All'
  | 'Academic & Khmer'
  | 'Pitch Deck'
  | 'Marketing'
  | 'Business'
  | 'Portfolio';

export interface SlideDeckTemplate {
  id: string;
  name: string;
  category: Exclude<SlideDeckCategory, 'All'>;
  description: string;
  width: number;
  height: number;
  accentColor: string;
  badge?: string;
  pages: DesignPage[];
}

export interface SlideTransitionOption {
  id: SlideTransitionType;
  label: string;
  symbol: string;
}

export const SLIDE_TRANSITION_OPTIONS: SlideTransitionOption[] = [
  { id: 'none', label: 'None', symbol: '⊘' },
  { id: 'fade', label: 'Fade', symbol: '◐' },
  { id: 'slide', label: 'Slide', symbol: '→' },
  { id: 'dissolve', label: 'Dissolve', symbol: '◈' },
  { id: 'zoom', label: 'Zoom', symbol: '⊕' },
  { id: 'flip', label: '3D Flip', symbol: '⇄' },
  { id: 'wipe', label: 'Wipe', symbol: '◧' },
];

export type QuickSlideLayoutId =
  | 'blank'
  | 'title'
  | 'khmer-lecture'
  | 'two-column'
  | 'kpi-metrics'
  | 'closing';

export type SlideQuickBlockId =
  | 'ribbon-banner'
  | 'khmer-notes'
  | 'kpi-cards'
  | 'two-col-cards'
  | 'quote-card'
  | 'roadmap-steps'
  | 'page-badge';

function txt(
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
    lineHeight: 1.4,
    color: '#0F172A',
    ...opts,
  };
}

function shp(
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

export const SLIDE_DECK_TEMPLATES: SlideDeckTemplate[] = [
  // 1. Academic & History Khmer + English Vintage Ribbon Deck (inspired by classic lecture slides!)
  {
    id: 'deck-khmer-vintage',
    name: 'Vintage Academic (Khmer + EN)',
    category: 'Academic & Khmer',
    description: 'Clean ribbon-header study & history presentation with Khmer OS + English typography.',
    width: 1280,
    height: 720,
    accentColor: '#FDE68A',
    badge: 'POPULAR',
    pages: [
      {
        id: 'kv-1',
        name: '1. Cover',
        background: '#7CA0BE',
        transition: 'fade',
        notes: 'Introduce the topic and welcome the audience before moving to chapter points.',
        layers: [
          shp('kv1-rib', 'Title Ribbon Banner', 220, 176, 840, 108, '#F6EDB4', { cornerRadius: 12 }),
          txt('kv1-h1', 'Presentation Title', 240, 198, 800, 74, 'The Babylonians', {
            fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
            fontSize: 64,
            fontWeight: 800,
            textAlign: 'center',
            color: '#090D16',
          }),
          txt('kv1-sub', 'Khmer Subtitle', 180, 326, 920, 56, 'ប្រវត្តិសាស្ត្រ និង គំនិតសំខាន់ៗនៃសេដ្ឋកិច្ចបុរាណ', {
            fontFamily: "'Khmer OS Siemreap', 'Plus Jakarta Sans', sans-serif",
            fontSize: 30,
            fontWeight: 700,
            textAlign: 'center',
            color: '#0F172A',
          }),
          txt('kv1-meta', 'Presenter Info', 280, 466, 720, 44, 'Presented by Your Name  •  Academic Study Deck 2026', {
            fontSize: 21,
            fontWeight: 600,
            textAlign: 'center',
            color: '#1E293B',
          }),
          txt('kv1-pg', 'Slide Number', 1170, 622, 70, 64, '1', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            textAlign: 'right',
            color: '#090D16',
          }),
        ],
      },
      {
        id: 'kv-2',
        name: '2. Key Chapters',
        background: '#7CA0BE',
        transition: 'slide',
        notes: 'Walk through each numbered Khmer & English takeaway slowly — spend ~1 minute per bullet.',
        layers: [
          shp('kv2-rib', 'Header Ribbon', 248, 36, 784, 86, '#F6EDB4', { cornerRadius: 10 }),
          txt('kv2-title', 'Header Title', 268, 48, 744, 66, 'The Babylonians', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 52,
            fontWeight: 800,
            textAlign: 'center',
            color: '#090D16',
          }),
          txt('kv2-p1-h', 'Section 1 Heading', 86, 152, 1080, 40, '1. កិត្យានុភាពរបស់ក្រុងបាប៊ីឡូន (AN HISTORICAL SKETCH OF BABYLON)', {
            fontFamily: "'Khmer OS Siemreap', 'Playfair Display', serif",
            fontSize: 25,
            fontWeight: 700,
            color: '#0F172A',
          }),
          txt('kv2-p1-b', 'Section 1 Body', 114, 198, 1040, 82, '• បាប៊ីឡូនជាទីក្រុងដែលមានជាងគេបំផុតនៅសម័យបុរាណ កិត្យានុភាពនេះកើតចេញពីបញ្ញាញាណ និងសមត្ថភាពគ្រប់គ្រងទ្រព្យសម្បត្តិ។', {
            fontFamily: "'Khmer OS Siemreap', sans-serif",
            fontSize: 21,
            fontWeight: 500,
            lineHeight: 1.55,
            color: '#1E293B',
          }),
          txt('kv2-p2-h', 'Section 2 Heading', 86, 304, 1080, 40, '2. បុរសដែលចង់បានមាស (THE MAN WHO DESIRED GOLD)', {
            fontFamily: "'Khmer OS Siemreap', 'Playfair Display', serif",
            fontSize: 25,
            fontWeight: 700,
            color: '#0F172A',
          }),
          txt('kv2-p2-b', 'Section 2 Body', 114, 350, 1040, 82, '• រឿងរ៉ាវរបស់ Bansir និង Kobbi ដែលធ្វើការយ៉ាងធ្ងន់ធ្ងរជារៀងរាល់ថ្ងៃ ប៉ុន្តែសម្រេចចិត្តទៅរៀនវិធីសន្សំ និងវិនិយោគពី Arkad។', {
            fontFamily: "'Khmer OS Siemreap', sans-serif",
            fontSize: 21,
            fontWeight: 500,
            lineHeight: 1.55,
            color: '#1E293B',
          }),
          txt('kv2-p3-h', 'Section 3 Heading', 86, 456, 1080, 40, '3. កំពូលអ្នកមាននៅក្រុងបាប៊ីឡូន (THE RICHEST MAN IN BABYLON)', {
            fontFamily: "'Khmer OS Siemreap', 'Playfair Display', serif",
            fontSize: 25,
            fontWeight: 700,
            color: '#0F172A',
          }),
          txt('kv2-p3-b', 'Section 3 Body', 114, 502, 1040, 96, '• អាថ៌កំបាំងដំបូងបង្អស់គឺ «ចូរទុកលុយមួយផ្នែកសម្រាប់ខ្លួនឯង» — ដកយ៉ាងហោចណាស់ 10% ទុកសន្សំ មុននឹងចំណាយលើរបស់ផ្សេង។', {
            fontFamily: "'Khmer OS Siemreap', sans-serif",
            fontSize: 21,
            fontWeight: 500,
            lineHeight: 1.55,
            color: '#1E293B',
          }),
          txt('kv2-pg', 'Slide Number', 1170, 622, 70, 64, '2', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            textAlign: 'right',
            color: '#090D16',
          }),
        ],
      },
      {
        id: 'kv-3',
        name: '3. Core Comparison',
        background: '#7CA0BE',
        transition: 'slide',
        notes: 'Compare the two key approaches side-by-side.',
        layers: [
          shp('kv3-rib', 'Header Ribbon', 300, 38, 680, 82, '#F6EDB4', { cornerRadius: 10 }),
          txt('kv3-title', 'Comparison Heading', 320, 50, 640, 60, 'Core Financial Lessons', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 44,
            fontWeight: 800,
            textAlign: 'center',
            color: '#090D16',
          }),
          shp('kv3-c1', 'Left Column Card', 84, 168, 530, 420, '#F8FAFC', { cornerRadius: 20, opacity: 0.92 }),
          txt('kv3-c1-t', 'Left Title', 116, 200, 466, 44, 'Save First (10% Rule)', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 28,
            fontWeight: 800,
            color: '#0F172A',
          }),
          txt('kv3-c1-b', 'Left Points', 116, 262, 466, 290, '• Pay yourself at least 1/10th of everything you earn.\n\n• Control your expenses before lifestyle inflation grows.\n\n• Protect your principal from risky promises.', {
            fontSize: 21,
            fontWeight: 500,
            lineHeight: 1.55,
            color: '#334155',
          }),
          shp('kv3-c2', 'Right Column Card', 666, 168, 530, 420, '#0F172A', { cornerRadius: 20, opacity: 0.92 }),
          txt('kv3-c2-t', 'Right Title', 698, 200, 466, 44, 'Multiply Your Gold', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 28,
            fontWeight: 800,
            color: '#F6EDB4',
          }),
          txt('kv3-c2-b', 'Right Points', 698, 262, 466, 290, '• Make every saved coin work and compound for you.\n\n• Seek counsel only from proven experts.\n\n• Continuously improve your own earning skills.', {
            fontSize: 21,
            fontWeight: 500,
            lineHeight: 1.55,
            color: '#E2E8F0',
          }),
          txt('kv3-pg', 'Slide Number', 1170, 622, 70, 64, '3', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            textAlign: 'right',
            color: '#090D16',
          }),
        ],
      },
      {
        id: 'kv-4',
        name: '4. Q&A Summary',
        background: '#7CA0BE',
        transition: 'fade',
        notes: 'Open the floor for questions and summarize the 10% rule.',
        layers: [
          shp('kv4-rib', 'Closing Ribbon', 260, 210, 760, 108, '#F6EDB4', { cornerRadius: 12 }),
          txt('kv4-h1', 'Thank You Heading', 280, 230, 720, 70, 'Thank You & Q&A', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 58,
            fontWeight: 800,
            textAlign: 'center',
            color: '#090D16',
          }),
          txt('kv4-kh', 'Khmer Closing', 220, 356, 840, 52, 'សូមអរគុណសម្រាប់ការយកចិត្តទុកដាក់ស្តាប់!', {
            fontFamily: "'Khmer OS Siemreap', sans-serif",
            fontSize: 30,
            fontWeight: 700,
            textAlign: 'center',
            color: '#0F172A',
          }),
          txt('kv4-pg', 'Slide Number', 1170, 622, 70, 64, '4', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            textAlign: 'right',
            color: '#090D16',
          }),
        ],
      },
    ],
  },

  // 2. Startup Pitch Deck (Obsidian Mint)
  {
    id: 'deck-startup-pitch',
    name: 'Startup Pitch Deck',
    category: 'Pitch Deck',
    description: 'High-impact investor pitch deck with hero cover, metrics, product & roadmap.',
    width: 1280,
    height: 720,
    accentColor: '#9AF2C1',
    badge: 'PRO',
    pages: [
      {
        id: 'sp-1',
        name: '1. Hero Cover',
        background: '#090D16',
        transition: 'fade',
        notes: 'Hook investors with your one-sentence mission statement.',
        layers: [
          shp('sp1-pill', 'Tag Pill', 88, 92, 240, 40, '#132420', { cornerRadius: 999, stroke: '#9AF2C1', strokeWidth: 1.5 }),
          txt('sp1-tag', 'Badge Text', 88, 100, 240, 28, 'SERIES A · 2026', {
            fontSize: 15,
            fontWeight: 800,
            textAlign: 'center',
            letterSpacing: 2,
            color: '#9AF2C1',
          }),
          txt('sp1-h1', 'Headline', 88, 176, 980, 160, 'Build Faster.\nScale Without Limits.', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 76,
            fontWeight: 800,
            lineHeight: 1.08,
            color: '#F8FAFC',
          }),
          txt('sp1-sub', 'Subtitle', 88, 386, 780, 90, 'An all-in-one creative studio uniting design slides, 4K video editing, and AI workflows in a single workspace.', {
            fontSize: 25,
            fontWeight: 500,
            color: '#94A3B8',
          }),
          shp('sp1-bar', 'Mint Accent Bar', 88, 540, 160, 8, '#9AF2C1', { cornerRadius: 999 }),
          txt('sp1-foot', 'Footer', 88, 574, 620, 36, 'CutTool Studio  •  Investor Presentation', {
            fontSize: 19,
            fontWeight: 600,
            color: '#64748B',
          }),
        ],
      },
      {
        id: 'sp-2',
        name: '2. Traction Metrics',
        background: '#0B101B',
        transition: 'zoom',
        notes: 'Highlight YoY growth, active creators, and net retention.',
        layers: [
          txt('sp2-kicker', 'Section Label', 84, 64, 340, 32, 'KEY TRACTION & METRICS', {
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: 2,
            color: '#9AF2C1',
          }),
          txt('sp2-h1', 'Slide Heading', 84, 102, 920, 68, 'Explosive Creator Adoption', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 50,
            fontWeight: 800,
            color: '#F8FAFC',
          }),
          shp('sp2-c1', 'KPI Card 1', 84, 218, 348, 330, '#131B2B', { cornerRadius: 22, stroke: '#273449', strokeWidth: 1.5 }),
          txt('sp2-n1', 'Metric 1', 112, 268, 290, 90, '4.8×', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 72,
            fontWeight: 800,
            color: '#9AF2C1',
          }),
          txt('sp2-l1', 'Label 1', 112, 376, 290, 110, 'Faster workflow combining slides, graphics & 4K video cuts.', {
            fontSize: 20,
            color: '#CBD5E1',
          }),
          shp('sp2-c2', 'KPI Card 2', 466, 218, 348, 330, '#131B2B', { cornerRadius: 22, stroke: '#273449', strokeWidth: 1.5 }),
          txt('sp2-n2', 'Metric 2', 494, 268, 290, 90, '128K', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 72,
            fontWeight: 800,
            color: '#BCA6FF',
          }),
          txt('sp2-l2', 'Label 2', 494, 376, 290, 110, 'Monthly active teams publishing decks, reels & ads.', {
            fontSize: 20,
            color: '#CBD5E1',
          }),
          shp('sp2-c3', 'KPI Card 3', 848, 218, 348, 330, '#131B2B', { cornerRadius: 22, stroke: '#273449', strokeWidth: 1.5 }),
          txt('sp2-n3', 'Metric 3', 876, 268, 290, 90, '98.4%', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 72,
            fontWeight: 800,
            color: '#38BDF8',
          }),
          txt('sp2-l3', 'Label 3', 876, 376, 290, 110, 'Customer retention across annual studio workspaces.', {
            fontSize: 20,
            color: '#CBD5E1',
          }),
        ],
      },
      {
        id: 'sp-3',
        name: '3. Product Roadmap',
        background: '#090D16',
        transition: 'slide',
        notes: 'Review Q1–Q3 execution milestones.',
        layers: [
          txt('sp3-k', 'Kicker', 84, 64, 360, 32, 'EXECUTION ROADMAP', {
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: 2,
            color: '#BCA6FF',
          }),
          txt('sp3-h1', 'Heading', 84, 102, 860, 64, '2026 Product Milestones', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            color: '#F8FAFC',
          }),
          shp('sp3-line', 'Timeline Track', 110, 300, 1060, 6, '#273449', { cornerRadius: 999 }),
          shp('sp3-d1', 'Node 1', 180, 285, 36, 36, '#9AF2C1', { shapeKind: 'circle', cornerRadius: 999 }),
          txt('sp3-t1', 'Phase 1', 100, 354, 290, 180, 'Q1 · Foundation\nUnified Design Canvas, AI Cutout & Multi-Track Video', {
            fontSize: 21,
            color: '#E2E8F0',
          }),
          shp('sp3-d2', 'Node 2', 622, 285, 36, 36, '#BCA6FF', { shapeKind: 'circle', cornerRadius: 999 }),
          txt('sp3-t2', 'Phase 2', 500, 354, 290, 180, 'Q2 · 4K Studio\nHardware 4K HEVC Export, Slide Decks & Presenter', {
            fontSize: 21,
            color: '#E2E8F0',
          }),
          shp('sp3-d3', 'Node 3', 1060, 285, 36, 36, '#38BDF8', { shapeKind: 'circle', cornerRadius: 999 }),
          txt('sp3-t3', 'Phase 3', 910, 354, 290, 180, 'Q3 · Global Teams\nReal-time Co-Editing, Brand Kits & Cloud Render', {
            fontSize: 21,
            color: '#E2E8F0',
          }),
        ],
      },
      {
        id: 'sp-4',
        name: '4. Contact & Ask',
        background: '#090D16',
        transition: 'dissolve',
        notes: 'Close clearly with funding ask and direct contact email.',
        layers: [
          txt('sp4-h1', 'Closing Title', 140, 220, 1000, 96, 'Let’s Build Together.', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 74,
            fontWeight: 800,
            textAlign: 'center',
            color: '#9AF2C1',
          }),
          txt('sp4-sub', 'Contact Info', 220, 344, 840, 74, 'hello@cuttool.studio   •   www.cuttool.studio\nThank you for your time & questions', {
            fontSize: 24,
            textAlign: 'center',
            color: '#CBD5E1',
          }),
        ],
      },
    ],
  },

  // 3. Digital Marketing Strategy Deck
  {
    id: 'deck-digital-marketing',
    name: 'Digital Marketing Strategy',
    category: 'Marketing',
    description: 'Vibrant campaign deck with bold editorial typography, funnel & social strategy.',
    width: 1280,
    height: 720,
    accentColor: '#F472B6',
    badge: 'HOT',
    pages: [
      {
        id: 'dm-1',
        name: '1. Campaign Cover',
        background: 'linear-gradient(135deg, #1E1B4B 0%, #311042 52%, #0F172A 100%)',
        transition: 'zoom',
        notes: 'Introduce the campaign objective and launch window.',
        layers: [
          shp('dm1-accent', 'Neon Accent Block', 88, 120, 12, 240, '#F472B6', { cornerRadius: 999 }),
          txt('dm1-h1', 'Campaign Title', 124, 120, 960, 176, 'DIGITAL\nMARKETING 2026', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 78,
            fontWeight: 800,
            lineHeight: 1.04,
            color: '#FFFFFF',
          }),
          txt('dm1-sub', 'Tagline', 124, 326, 780, 64, 'Social Growth · Short-Form Reels · Paid Conversion Playbook', {
            fontSize: 24,
            fontWeight: 600,
            color: '#F9A8D4',
          }),
          shp('dm1-cta', 'Deck Pill', 124, 460, 290, 54, '#F472B6', { cornerRadius: 999 }),
          txt('dm1-cta-t', 'Pill Text', 124, 474, 290, 32, 'Q2 LAUNCH PLAN →', {
            fontSize: 18,
            fontWeight: 800,
            textAlign: 'center',
            color: '#090D16',
          }),
        ],
      },
      {
        id: 'dm-2',
        name: '2. 3-Channel Funnel',
        background: '#111625',
        transition: 'slide',
        notes: 'Explain Awareness → Engagement → Conversion.',
        layers: [
          txt('dm2-h1', 'Heading', 84, 64, 900, 64, '3-Stage Social Conversion Funnel', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 46,
            fontWeight: 800,
            color: '#FFFFFF',
          }),
          shp('dm2-b1', 'Stage 1', 84, 180, 1112, 124, '#1E293B', { cornerRadius: 18, stroke: '#38BDF8', strokeWidth: 2 }),
          txt('dm2-t1', 'Stage 1 Text', 118, 210, 1020, 68, '01  AWARENESS  —  Daily 9:16 TikTok & Reels Hooks + Khmer Subtitles', {
            fontSize: 25,
            fontWeight: 700,
            color: '#38BDF8',
          }),
          shp('dm2-b2', 'Stage 2', 144, 336, 992, 124, '#1E293B', { cornerRadius: 18, stroke: '#BCA6FF', strokeWidth: 2 }),
          txt('dm2-t2', 'Stage 2 Text', 178, 366, 920, 68, '02  ENGAGEMENT  —  Interactive Product Carousels & Creator Collaborations', {
            fontSize: 25,
            fontWeight: 700,
            color: '#BCA6FF',
          }),
          shp('dm2-b3', 'Stage 3', 204, 492, 872, 124, '#1E293B', { cornerRadius: 18, stroke: '#9AF2C1', strokeWidth: 2 }),
          txt('dm2-t3', 'Stage 3 Text', 238, 522, 800, 68, '03  CONVERSION  —  Retargeting Ads, Flash Offers & Direct Checkout', {
            fontSize: 25,
            fontWeight: 700,
            color: '#9AF2C1',
          }),
        ],
      },
      {
        id: 'dm-3',
        name: '3. Campaign Goals',
        background: '#0F1422',
        transition: 'fade',
        notes: 'Align stakeholders on target ROAS and reach.',
        layers: [
          txt('dm3-h1', 'Goals Title', 84, 70, 820, 64, 'Target KPIs & Success Benchmarks', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 46,
            fontWeight: 800,
            color: '#FFFFFF',
          }),
          shp('dm3-c1', 'Card 1', 84, 196, 534, 410, '#1B2236', { cornerRadius: 22 }),
          txt('dm3-c1-h', 'Reach', 120, 238, 460, 86, '2.5M+', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 72,
            fontWeight: 800,
            color: '#F472B6',
          }),
          txt('dm3-c1-b', 'Reach Desc', 120, 344, 460, 180, 'Organic + Paid Video Views across TikTok, Facebook Reels & YouTube Shorts within 60 days.', {
            fontSize: 22,
            color: '#CBD5E1',
          }),
          shp('dm3-c2', 'Card 2', 662, 196, 534, 410, '#1B2236', { cornerRadius: 22 }),
          txt('dm3-c2-h', 'ROAS', 698, 238, 460, 86, '4.2×', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 72,
            fontWeight: 800,
            color: '#9AF2C1',
          }),
          txt('dm3-c2-b', 'ROAS Desc', 698, 344, 460, 180, 'Return on Ad Spend powered by rapid creative testing and localized studio templates.', {
            fontSize: 22,
            color: '#CBD5E1',
          }),
        ],
      },
    ],
  },

  // 4. Clean Business Report Deck
  {
    id: 'deck-business-clean',
    name: 'Executive Business Report',
    category: 'Business',
    description: 'Crisp light-canvas corporate presentation with structured layouts & data cards.',
    width: 1280,
    height: 720,
    accentColor: '#38BDF8',
    pages: [
      {
        id: 'biz-1',
        name: '1. Executive Cover',
        background: '#F8FAFC',
        transition: 'fade',
        notes: 'Welcome leadership team to the quarterly business review.',
        layers: [
          shp('biz1-bar', 'Top Accent', 0, 0, 1280, 18, '#0F172A', { cornerRadius: 0 }),
          shp('biz1-side', 'Right Panel', 860, 18, 420, 702, '#0F172A', { cornerRadius: 0 }),
          txt('biz1-k', 'Tag', 84, 130, 420, 32, 'QUARTERLY BUSINESS REVIEW', {
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: 2,
            color: '#0284C7',
          }),
          txt('biz1-h1', 'Title', 84, 180, 720, 170, 'Annual Growth &\nOperations Report', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 64,
            fontWeight: 800,
            lineHeight: 1.1,
            color: '#0F172A',
          }),
          txt('biz1-sub', 'Subtitle', 84, 386, 680, 78, 'Performance analysis, customer highlights, and strategic priorities for the next fiscal year.', {
            fontSize: 22,
            color: '#475569',
          }),
          txt('biz1-r1', 'Year Stamp', 920, 280, 300, 110, '2026', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 88,
            fontWeight: 800,
            textAlign: 'center',
            color: '#9AF2C1',
          }),
        ],
      },
      {
        id: 'biz-2',
        name: '2. Agenda & Priorities',
        background: '#FFFFFF',
        transition: 'slide',
        notes: 'Outline the 3 main discussion topics.',
        layers: [
          txt('biz2-h1', 'Heading', 84, 68, 760, 62, 'Meeting Agenda', {
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 48,
            fontWeight: 800,
            color: '#0F172A',
          }),
          shp('biz2-l1', 'Divider', 84, 148, 120, 6, '#0284C7', { cornerRadius: 999 }),
          txt('biz2-b1', 'Items', 84, 200, 1100, 390, '01   Quarterly Revenue & Key Financial Highlights\n\n02   Product Delivery, Quality & Customer Satisfaction\n\n03   Team Expansion, Budget Allocation & Q3 Action Plan', {
            fontSize: 28,
            fontWeight: 600,
            lineHeight: 1.5,
            color: '#1E293B',
          }),
        ],
      },
    ],
  },

  // 5. Creative Portfolio Deck
  {
    id: 'deck-creative-portfolio',
    name: 'Creative Portfolio Deck',
    category: 'Portfolio',
    description: 'Minimal editorial portfolio presentation for designers, editors & agencies.',
    width: 1280,
    height: 720,
    accentColor: '#BCA6FF',
    pages: [
      {
        id: 'pf-1',
        name: '1. Portfolio Cover',
        background: '#111116',
        transition: 'dissolve',
        notes: 'Introduce yourself and your creative focus.',
        layers: [
          txt('pf1-k', 'Role', 96, 124, 520, 36, 'VISUAL DESIGNER & VIDEO EDITOR', {
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: 3,
            color: '#BCA6FF',
          }),
          txt('pf1-h1', 'Portfolio Title', 96, 186, 1080, 160, 'Selected Works\n2024 — 2026', {
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: 82,
            fontWeight: 700,
            lineHeight: 1.08,
            color: '#F8FAFC',
          }),
          txt('pf1-sub', 'Bio', 96, 424, 720, 86, 'Crafting original brand identities, high-retention video edits, and interactive digital stories.', {
            fontSize: 23,
            color: '#94A3B8',
          }),
        ],
      },
      {
        id: 'pf-2',
        name: '2. Featured Case Study',
        background: '#14151D',
        transition: 'wipe',
        notes: 'Walk through the problem, visual direction, and final impact.',
        layers: [
          shp('pf2-box', 'Visual Showcase', 84, 96, 540, 528, '#1E2233', { cornerRadius: 24, stroke: '#BCA6FF', strokeWidth: 1.5 }),
          txt('pf2-ph', 'Preview Label', 140, 330, 428, 60, 'Drop Project Visual Here', {
            fontSize: 24,
            fontWeight: 700,
            textAlign: 'center',
            color: '#94A3B8',
          }),
          txt('pf2-k', 'Client Tag', 684, 130, 480, 32, 'CASE STUDY 01', {
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: 2.5,
            color: '#9AF2C1',
          }),
          txt('pf2-h1', 'Project Title', 684, 174, 510, 84, 'AeroPulse Brand Launch', {
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: 48,
            fontWeight: 700,
            color: '#FFFFFF',
          }),
          txt('pf2-desc', 'Description', 684, 290, 510, 260, '• Reimagined complete visual system across print, web & 4K social reels.\n\n• Increased click-through rate by +64% during launch week.\n\n• Delivered reusable template kit for internal team.', {
            fontSize: 21,
            lineHeight: 1.55,
            color: '#CBD5E1',
          }),
        ],
      },
    ],
  },
];

export const SLIDE_QUICK_BLOCKS: Array<{
  id: SlideQuickBlockId;
  label: string;
  description: string;
  accent: string;
}> = [
  { id: 'ribbon-banner', label: 'Ribbon Title Banner', description: 'Classic cream title ribbon like study slides', accent: '#F6EDB4' },
  { id: 'khmer-notes', label: 'Khmer + EN Section', description: 'Numbered heading + Khmer bullet body', accent: '#9AF2C1' },
  { id: 'kpi-cards', label: '3 Metric KPI Cards', description: 'Side-by-side stat cards for decks', accent: '#BCA6FF' },
  { id: 'two-col-cards', label: '2-Column Split', description: 'Balanced side-by-side comparison cards', accent: '#38BDF8' },
  { id: 'quote-card', label: 'Highlight Quote', description: 'Editorial callout quote with accent bar', accent: '#F472B6' },
  { id: 'roadmap-steps', label: '3-Step Process', description: 'Horizontal milestone bar with 3 nodes', accent: '#F4C56B' },
  { id: 'page-badge', label: 'Slide Number', description: 'Clean corner page number label', accent: '#CBD5E1' },
];

export function cloneSlideDeckPages(deck: SlideDeckTemplate): DesignPage[] {
  const ts = Date.now();
  return deck.pages.map((pg, idx) => ({
    ...structuredClone(pg),
    id: `slide-${ts}-${idx + 1}`,
    layers: pg.layers.map((l, lIdx) => ({
      ...structuredClone(l),
      id: `sl-${ts}-${idx}-${lIdx}`,
    })),
  }));
}

export function createSlideFromLayout(
  layoutId: QuickSlideLayoutId,
  slideNumber: number,
  width: number,
  height: number,
  referenceBackground = '#0F172A'
): DesignPage {
  const ts = Date.now();
  const isLight =
    referenceBackground.toLowerCase().startsWith('#f') ||
    referenceBackground.toLowerCase().startsWith('#e') ||
    referenceBackground.toLowerCase() === '#ffffff' ||
    referenceBackground.toLowerCase().startsWith('#7c');
  const fg = isLight ? '#0F172A' : '#F8FAFC';
  const muted = isLight ? '#334155' : '#94A3B8';
  const sx = width / 1280;
  const sy = height / 720;
  const S = (v: number, axis: 'x' | 'y' = 'x') => Math.round(v * (axis === 'x' ? sx : sy));

  const id = `slide-${ts}-${slideNumber}`;
  const base: DesignPage = {
    id,
    name: `Slide ${slideNumber}`,
    background: referenceBackground,
    transition: 'slide',
    notes: '',
    layers: [],
  };

  if (layoutId === 'blank') return base;

  if (layoutId === 'title') {
    base.layers = [
      txt(`${id}-h`, 'Slide Title', S(140), S(210, 'y'), S(1000), S(120, 'y'), `Section ${slideNumber} Headline`, {
        fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
        fontSize: Math.max(28, S(60)),
        fontWeight: 800,
        textAlign: 'center',
        color: fg,
      }),
      txt(`${id}-s`, 'Subtitle', S(220), S(350, 'y'), S(840), S(70, 'y'), 'Add your subtitle, date, or presenter name here', {
        fontSize: Math.max(16, S(24)),
        textAlign: 'center',
        color: muted,
      }),
    ];
    return base;
  }

  if (layoutId === 'khmer-lecture') {
    base.background = '#7CA0BE';
    base.layers = [
      shp(`${id}-rib`, 'Title Ribbon', S(248), S(36, 'y'), S(784), S(84, 'y'), '#F6EDB4', { cornerRadius: 10 }),
      txt(`${id}-t`, 'Slide Title', S(268), S(48, 'y'), S(744), S(62, 'y'), `Topic ${slideNumber}`, {
        fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
        fontSize: Math.max(24, S(48)),
        fontWeight: 800,
        textAlign: 'center',
        color: '#090D16',
      }),
      txt(`${id}-b1`, 'Khmer Point 1', S(86), S(164, 'y'), S(1080), S(130, 'y'), '1. ចំណុចសំខាន់ទីមួយ (KEY CONCEPT)\n• បញ្ចូលខ្លឹមសារពន្យល់របស់អ្នកនៅទីនេះដោយចុចពីរដងដើម្បីកែសម្រួល។', {
        fontFamily: "'Khmer OS Siemreap', 'Plus Jakarta Sans', sans-serif",
        fontSize: Math.max(15, S(23)),
        lineHeight: 1.6,
        color: '#0F172A',
      }),
      txt(`${id}-b2`, 'Khmer Point 2', S(86), S(340, 'y'), S(1080), S(130, 'y'), '2. ឧទាហរណ៍ និង ការអនុវត្ត (PRACTICAL EXAMPLE)\n• ពន្យល់ពីលទ្ធផល និងចំណុចសង្ខេបសំខាន់ៗសម្រាប់អ្នកស្តាប់។', {
        fontFamily: "'Khmer OS Siemreap', 'Plus Jakarta Sans', sans-serif",
        fontSize: Math.max(15, S(23)),
        lineHeight: 1.6,
        color: '#0F172A',
      }),
      txt(`${id}-pg`, 'Slide Number', S(1165), S(620, 'y'), S(75), S(64, 'y'), String(slideNumber), {
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: Math.max(22, S(46)),
        fontWeight: 800,
        textAlign: 'right',
        color: '#090D16',
      }),
    ];
    return base;
  }

  if (layoutId === 'two-column') {
    base.layers = [
      txt(`${id}-h`, 'Heading', S(84), S(56, 'y'), S(1000), S(64, 'y'), 'Two-Column Comparison', {
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: Math.max(24, S(44)),
        fontWeight: 800,
        color: fg,
      }),
      shp(`${id}-c1`, 'Left Card', S(84), S(156, 'y'), S(536), S(470, 'y'), isLight ? '#FFFFFF' : '#161F33', { cornerRadius: 20 }),
      txt(`${id}-t1`, 'Left Text', S(118), S(196, 'y'), S(468), S(380, 'y'), 'Column One\n\n• First supporting point\n• Second supporting point\n• Clear measurable outcome', {
        fontSize: Math.max(15, S(22)),
        color: fg,
      }),
      shp(`${id}-c2`, 'Right Card', S(660), S(156, 'y'), S(536), S(470, 'y'), isLight ? '#FFFFFF' : '#161F33', { cornerRadius: 20 }),
      txt(`${id}-t2`, 'Right Text', S(694), S(196, 'y'), S(468), S(380, 'y'), 'Column Two\n\n• Alternative approach\n• Key comparison insight\n• Recommended next step', {
        fontSize: Math.max(15, S(22)),
        color: fg,
      }),
    ];
    return base;
  }

  if (layoutId === 'kpi-metrics') {
    base.layers = [
      txt(`${id}-h`, 'Heading', S(84), S(60, 'y'), S(1000), S(64, 'y'), 'Key Performance Metrics', {
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: Math.max(24, S(44)),
        fontWeight: 800,
        color: fg,
      }),
      ...[
        { num: '94%', lbl: 'Completion Rate', col: '#9AF2C1', x: 84 },
        { num: '3.2×', lbl: 'Faster Delivery', col: '#BCA6FF', x: 466 },
        { num: '$420K', lbl: 'Annual Impact', col: '#38BDF8', x: 848 },
      ].flatMap((m, i) => [
        shp(`${id}-kc-${i}`, `KPI Card ${i + 1}`, S(m.x), S(190, 'y'), S(348), S(340, 'y'), isLight ? '#FFFFFF' : '#141D2F', { cornerRadius: 22 }),
        txt(`${id}-kn-${i}`, `Metric ${i + 1}`, S(m.x + 28), S(245, 'y'), S(292), S(90, 'y'), m.num, {
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: Math.max(28, S(64)),
          fontWeight: 800,
          color: m.col,
        }),
        txt(`${id}-kl-${i}`, `Label ${i + 1}`, S(m.x + 28), S(365, 'y'), S(292), S(80, 'y'), m.lbl, {
          fontSize: Math.max(15, S(22)),
          color: muted,
        }),
      ]),
    ];
    return base;
  }

  // Closing Q&A
  base.layers = [
    txt(`${id}-h`, 'Closing Heading', S(140), S(240, 'y'), S(1000), S(100, 'y'), 'Thank You!', {
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: Math.max(32, S(72)),
      fontWeight: 800,
      textAlign: 'center',
      color: isLight ? '#0F172A' : '#9AF2C1',
    }),
    txt(`${id}-s`, 'Closing Subtitle', S(220), S(368, 'y'), S(840), S(64, 'y'), 'Questions & Discussion  •  hello@cuttool.studio', {
      fontSize: Math.max(16, S(24)),
      textAlign: 'center',
      color: muted,
    }),
  ];
  return base;
}

export function buildSlideQuickBlockLayers(
  blockId: SlideQuickBlockId,
  canvasWidth: number,
  canvasHeight: number,
  slideNumber = 1
): CanvasLayer[] {
  const ts = Date.now();
  const sx = canvasWidth / 1280;
  const sy = canvasHeight / 720;
  const S = (v: number, axis: 'x' | 'y' = 'x') => Math.round(v * (axis === 'x' ? sx : sy));

  switch (blockId) {
    case 'ribbon-banner':
      return [
        shp(`blk-rib-${ts}`, 'Ribbon Banner BG', S(240), S(42, 'y'), S(800), S(86, 'y'), '#F6EDB4', { cornerRadius: 10 }),
        txt(`blk-ribt-${ts}`, 'Ribbon Heading', S(260), S(54, 'y'), S(760), S(62, 'y'), 'Slide Chapter Title', {
          fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
          fontSize: Math.max(22, S(48)),
          fontWeight: 800,
          textAlign: 'center',
          color: '#090D16',
        }),
      ];
    case 'khmer-notes':
      return [
        txt(
          `blk-kh-${ts}`,
          'Khmer + EN Notes',
          S(90),
          S(180, 'y'),
          S(1080),
          S(150, 'y'),
          '1. ចំណងជើងសំខាន់ (KEY SECTION TITLE)\n• បញ្ចូលខ្លឹមសារពន្យល់លម្អិតជាភាសាខ្មែរ ឬ ភាសាអង់គ្លេសនៅទីនេះ។',
          {
            fontFamily: "'Khmer OS Siemreap', 'Plus Jakarta Sans', sans-serif",
            fontSize: Math.max(15, S(24)),
            lineHeight: 1.55,
            color: '#F8FAFC',
          }
        ),
      ];
    case 'kpi-cards':
      return [
        shp(`blk-k1-${ts}`, 'KPI Box 1', S(96), S(260, 'y'), S(330), S(210, 'y'), '#162033', { cornerRadius: 18, stroke: '#9AF2C1', strokeWidth: 1.5 }),
        txt(`blk-kt1-${ts}`, 'KPI 1', S(120), S(295, 'y'), S(280), S(140, 'y'), '98%\nSuccess Rate', {
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: Math.max(20, S(38)),
          fontWeight: 800,
          color: '#9AF2C1',
        }),
        shp(`blk-k2-${ts}`, 'KPI Box 2', S(474), S(260, 'y'), S(330), S(210, 'y'), '#162033', { cornerRadius: 18, stroke: '#BCA6FF', strokeWidth: 1.5 }),
        txt(`blk-kt2-${ts}`, 'KPI 2', S(498), S(295, 'y'), S(280), S(140, 'y'), '4.5×\nGrowth Speed', {
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: Math.max(20, S(38)),
          fontWeight: 800,
          color: '#BCA6FF',
        }),
        shp(`blk-k3-${ts}`, 'KPI Box 3', S(852), S(260, 'y'), S(330), S(210, 'y'), '#162033', { cornerRadius: 18, stroke: '#38BDF8', strokeWidth: 1.5 }),
        txt(`blk-kt3-${ts}`, 'KPI 3', S(876), S(295, 'y'), S(280), S(140, 'y'), '24/7\nLive Studio', {
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: Math.max(20, S(38)),
          fontWeight: 800,
          color: '#38BDF8',
        }),
      ];
    case 'two-col-cards':
      return [
        shp(`blk-2c1-${ts}`, 'Left Column', S(84), S(190, 'y'), S(530), S(380, 'y'), '#151E30', { cornerRadius: 20 }),
        txt(`blk-2t1-${ts}`, 'Left Body', S(116), S(228, 'y'), S(466), S(300, 'y'), 'Before\n\n• Manual scattered tools\n• Slow layout adjustments', {
          fontSize: Math.max(15, S(24)),
          color: '#E2E8F0',
        }),
        shp(`blk-2c2-${ts}`, 'Right Column', S(666), S(190, 'y'), S(530), S(380, 'y'), '#151E30', { cornerRadius: 20, stroke: '#9AF2C1', strokeWidth: 1.5 }),
        txt(`blk-2t2-${ts}`, 'Right Body', S(698), S(228, 'y'), S(466), S(300, 'y'), 'After\n\n• Unified slides & 4K video\n• Instant team templates', {
          fontSize: Math.max(15, S(24)),
          color: '#9AF2C1',
        }),
      ];
    case 'quote-card':
      return [
        shp(`blk-qbg-${ts}`, 'Quote Card', S(160), S(220, 'y'), S(960), S(240, 'y'), '#141B2D', { cornerRadius: 22 }),
        shp(`blk-qbar-${ts}`, 'Quote Bar', S(160), S(220, 'y'), S(12), S(240, 'y'), '#F472B6', { cornerRadius: 6 }),
        txt(`blk-qtxt-${ts}`, 'Quote Text', S(204), S(258, 'y'), S(880), S(170, 'y'), '“Great presentations turn complex ideas into clear stories everyone remembers.”\n— Creative Studio CutTool', {
          fontFamily: "'Playfair Display', Georgia, serif",
          fontStyle: 'italic',
          fontSize: Math.max(18, S(30)),
          color: '#F8FAFC',
        }),
      ];
    case 'roadmap-steps':
      return [
        shp(`blk-rml-${ts}`, 'Roadmap Line', S(120), S(360, 'y'), S(1040), S(6, 'y'), '#334155', { cornerRadius: 999 }),
        shp(`blk-rn1-${ts}`, 'Step 1 Dot', S(210), S(345, 'y'), S(36), S(36, 'y'), '#9AF2C1', { shapeKind: 'circle', cornerRadius: 999 }),
        txt(`blk-rt1-${ts}`, 'Step 1 Text', S(110), S(402, 'y'), S(240), S(90, 'y'), '01 · Plan\nOutline slides', { textAlign: 'center', fontSize: Math.max(14, S(20)), color: '#F8FAFC' }),
        shp(`blk-rn2-${ts}`, 'Step 2 Dot', S(622), S(345, 'y'), S(36), S(36, 'y'), '#BCA6FF', { shapeKind: 'circle', cornerRadius: 999 }),
        txt(`blk-rt2-${ts}`, 'Step 2 Text', S(520), S(402, 'y'), S(240), S(90, 'y'), '02 · Design\nCustomize style', { textAlign: 'center', fontSize: Math.max(14, S(20)), color: '#F8FAFC' }),
        shp(`blk-rn3-${ts}`, 'Step 3 Dot', S(1034), S(345, 'y'), S(36), S(36, 'y'), '#38BDF8', { shapeKind: 'circle', cornerRadius: 999 }),
        txt(`blk-rt3-${ts}`, 'Step 3 Text', S(932), S(402, 'y'), S(240), S(90, 'y'), '03 · Present\nGo fullscreen', { textAlign: 'center', fontSize: Math.max(14, S(20)), color: '#F8FAFC' }),
      ];
    case 'page-badge':
    default:
      return [
        txt(`blk-pg-${ts}`, 'Slide Number', S(1156), S(620, 'y'), S(80), S(64, 'y'), String(slideNumber), {
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: Math.max(22, S(46)),
          fontWeight: 800,
          textAlign: 'right',
          color: '#9AF2C1',
        }),
      ];
  }
}

export function applySlideTransitionToAll(
  pages: DesignPage[],
  transition: SlideTransitionType
): DesignPage[] {
  return pages.map((p) => ({ ...p, transition }));
}

export function formatPresenterTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
