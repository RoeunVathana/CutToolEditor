import type { CanvasLayer, DesignPage, SlideTransitionType, StudioProject } from '../types/studio';
import type {
  AiGeneratedSlideSpec,
  AiSlideDeckOutlineResponse,
  AiSlideThemeId,
} from '../services/apiClient';
import { DEFAULT_BRAND_KIT } from '../data/presets';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../types/editor';

export interface AiSlideTheme {
  id: AiSlideThemeId;
  label: string;
  bg: string;
  surface: string;
  surfaceBorder: string;
  accent: string;
  accentSecondary: string;
  accentText: string;
  textPrimary: string;
  textSecondary: string;
  headingFont: string;
  bodyFont: string;
  ribbonCover?: boolean;
}

export const AI_SLIDE_THEMES: AiSlideTheme[] = [
  {
    id: 'khmer-vintage',
    label: 'Khmer Academic',
    bg: '#7CA0BE',
    surface: '#E6EFF6',
    surfaceBorder: '#6087A8',
    accent: '#F6EDB4',
    accentSecondary: '#0F172A',
    accentText: '#0F172A',
    textPrimary: '#0F172A',
    textSecondary: '#1E293B',
    headingFont: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
    ribbonCover: true,
  },
  {
    id: 'obsidian-aurora',
    label: 'Obsidian Aurora',
    bg: '#090E1A',
    surface: '#131C2E',
    surfaceBorder: '#283652',
    accent: '#9AF2C1',
    accentSecondary: '#BCA6FF',
    accentText: '#06120B',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    headingFont: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'editorial-cream',
    label: 'Editorial Cream',
    bg: '#F8F5EE',
    surface: '#EFE9DC',
    surfaceBorder: '#DDD4C0',
    accent: '#D97706',
    accentSecondary: '#0F172A',
    accentText: '#FFFFFF',
    textPrimary: '#111827',
    textSecondary: '#374151',
    headingFont: "'Playfair Display', 'Khmer OS Muol Light', serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'royal-navy',
    label: 'Executive Navy',
    bg: '#0F172A',
    surface: '#1E293B',
    surfaceBorder: '#334155',
    accent: '#38BDF8',
    accentSecondary: '#34D399',
    accentText: '#082F49',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    headingFont: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'marketing-pop',
    label: 'Vibrant Pop',
    bg: '#160D28',
    surface: '#241740',
    surfaceBorder: '#402B6D',
    accent: '#F472B6',
    accentSecondary: '#FACC15',
    accentText: '#1F0A18',
    textPrimary: '#FFFFFF',
    textSecondary: '#E2D9F3',
    headingFont: "'Syne', 'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
  {
    id: 'clean-studio',
    label: 'Clean Studio',
    bg: '#FFFFFF',
    surface: '#F1F5F9',
    surfaceBorder: '#CBD5E1',
    accent: '#2563EB',
    accentSecondary: '#0EA5E9',
    accentText: '#FFFFFF',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    headingFont: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
  },
];

export const AI_SLIDE_SAMPLE_PROMPTS: Array<{
  id: string;
  label: string;
  tag: string;
  prompt: string;
  slides: number;
  language: 'auto' | 'en' | 'khmer-en';
  themeId: 'auto' | AiSlideThemeId;
}> = [
  {
    id: 'angkor-khmer',
    label: 'ប្រវត្តិសាស្ត្រអង្គរវត្ត (Khmer + EN)',
    tag: 'KHMER',
    prompt: 'ប្រវត្តិសាស្ត្រអង្គរវត្ត និង ស្ថាបត្យកម្មខ្មែរ — History & Architecture of Angkor Wat',
    slides: 5,
    language: 'khmer-en',
    themeId: 'khmer-vintage',
  },
  {
    id: 'startup-pitch',
    label: 'AI SaaS Startup Pitch Deck',
    tag: 'PITCH',
    prompt: 'Investor Pitch Deck for CutTool AI Creative Platform: problem, product, growth metrics, roadmap',
    slides: 6,
    language: 'en',
    themeId: 'obsidian-aurora',
  },
  {
    id: 'digital-marketing',
    label: 'Digital Marketing Strategy 2026',
    tag: 'MARKETING',
    prompt: 'Social Media & Digital Marketing Strategy 2026 for growing e-commerce brands on TikTok and Instagram',
    slides: 5,
    language: 'en',
    themeId: 'marketing-pop',
  },
  {
    id: 'coffee-brand',
    label: 'Coffee Shop Grand Opening Deck',
    tag: 'BRAND',
    prompt: 'Artisan Coffee Shop Grand Opening Plan in Phnom Penh: concept, signature menu, pricing, launch plan',
    slides: 5,
    language: 'auto',
    themeId: 'editorial-cream',
  },
  {
    id: 'q4-business',
    label: 'Executive Quarterly Report',
    tag: 'BUSINESS',
    prompt: 'Q4 Executive Business Performance Review: revenue milestones, team wins, and next year priorities',
    slides: 6,
    language: 'en',
    themeId: 'royal-navy',
  },
];

export function getAiSlideTheme(themeId?: AiSlideThemeId | string): AiSlideTheme {
  return AI_SLIDE_THEMES.find((t) => t.id === themeId) || AI_SLIDE_THEMES[1];
}

function makeText(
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
    fontSize: 22,
    fontWeight: 500,
    textAlign: 'left',
    lineHeight: 1.45,
    color: '#0F172A',
    ...opts,
  };
}

function makeShape(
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

const SLIDE_TRANSITIONS: SlideTransitionType[] = ['fade', 'slide', 'dissolve', 'zoom', 'slide', 'fade'];

function buildSingleSlidePage(
  spec: AiGeneratedSlideSpec,
  theme: AiSlideTheme,
  idx: number,
  total: number,
  seedTs: number
): DesignPage {
  const prefix = `ais-${seedTs}-${idx + 1}`;
  const layers: CanvasLayer[] = [];

  // Subtle decorative accent orb / corner bar for depth
  if (!theme.ribbonCover) {
    layers.push(
      makeShape(`${prefix}-bar`, 'Top Accent Strip', 0, 0, 1280, 7, theme.accent, {
        cornerRadius: 0,
      })
    );
  }

  switch (spec.layout) {
    case 'cover': {
      if (theme.ribbonCover) {
        layers.push(
          makeShape(`${prefix}-rib`, 'Title Ribbon Banner', 180, 168, 920, 118, theme.accent, {
            cornerRadius: 14,
            shadow: 'soft',
          }),
          makeText(`${prefix}-h1`, 'Cover Title', 204, 192, 872, 78, spec.title, {
            fontFamily: theme.headingFont,
            fontSize: spec.title.length > 36 ? 42 : 54,
            fontWeight: 800,
            textAlign: 'center',
            lineHeight: 1.18,
            color: theme.accentText,
          }),
          makeText(
            `${prefix}-sub`,
            'Cover Subtitle',
            180,
            330,
            920,
            106,
            spec.subtitle || 'Editable presentation slides generated with CutTool AI.',
            {
              fontFamily: theme.bodyFont,
              fontSize: 27,
              fontWeight: 600,
              textAlign: 'center',
              lineHeight: 1.48,
              color: theme.textPrimary,
            }
          ),
          makeText(`${prefix}-meta`, 'Presenter Tag', 240, 560, 800, 38, spec.eyebrow || 'CREATIVE STUDIO PRESENTATION', {
            fontFamily: theme.bodyFont,
            fontSize: 16,
            fontWeight: 700,
            textAlign: 'center',
            letterSpacing: 2,
            color: theme.textSecondary,
          })
        );
      } else {
        layers.push(
          makeShape(`${prefix}-glow`, 'Ambient Accent Orb', 940, -90, 440, 440, theme.accent, {
            shapeKind: 'circle',
            cornerRadius: 999,
            opacity: 0.14,
          }),
          makeShape(`${prefix}-pill`, 'Eyebrow Pill', 88, 128, 340, 40, theme.accent, {
            shapeKind: 'pill',
            cornerRadius: 999,
          }),
          makeText(`${prefix}-eyebrow`, 'Eyebrow Label', 100, 136, 316, 26, (spec.eyebrow || 'AI PRESENTATION').slice(0, 34), {
            fontFamily: theme.bodyFont,
            fontSize: 13,
            fontWeight: 800,
            textAlign: 'center',
            letterSpacing: 1.6,
            color: theme.accentText,
          }),
          makeText(`${prefix}-h1`, 'Cover Headline', 88, 206, 1080, 178, spec.title, {
            fontFamily: theme.headingFont,
            fontSize: spec.title.length > 42 ? 48 : 62,
            fontWeight: 800,
            lineHeight: 1.12,
            color: theme.textPrimary,
          }),
          makeText(
            `${prefix}-sub`,
            'Cover Subtitle',
            88,
            408,
            980,
            116,
            spec.subtitle || 'Generated with Creative Studio CutTool AI.',
            {
              fontFamily: theme.bodyFont,
              fontSize: 26,
              fontWeight: 500,
              lineHeight: 1.5,
              color: theme.textSecondary,
            }
          ),
          makeShape(`${prefix}-rule`, 'Accent Divider', 88, 568, 180, 5, theme.accent, {
            cornerRadius: 99,
          })
        );
      }
      break;
    }

    case 'kpi': {
      layers.push(
        makeText(`${prefix}-ey`, 'Section Tag', 80, 62, 700, 26, spec.eyebrow || 'KEY METRICS', {
          fontFamily: theme.bodyFont,
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: 2,
          color: theme.ribbonCover ? theme.textSecondary : theme.accent,
        }),
        makeText(`${prefix}-h`, 'Slide Heading', 80, 96, 1120, 68, spec.title, {
          fontFamily: theme.headingFont,
          fontSize: 42,
          fontWeight: 800,
          lineHeight: 1.16,
          color: theme.textPrimary,
        })
      );

      const metrics = (spec.metrics && spec.metrics.length > 0
        ? spec.metrics
        : [
            { value: '3×', label: 'Faster Workflow', detail: 'Structured layout ready for instant editing' },
            { value: '95%', label: 'Visual Clarity', detail: 'High-contrast typography for any screen' },
            { value: '100%', label: 'Customizable', detail: 'Edit colors, shapes, and text freely' },
          ]
      ).slice(0, 3);

      metrics.forEach((m, mi) => {
        const cardX = 80 + mi * 384;
        layers.push(
          makeShape(`${prefix}-kc-${mi}`, `KPI Card ${mi + 1}`, cardX, 206, 352, 396, theme.surface, {
            cornerRadius: 22,
            stroke: theme.surfaceBorder,
            strokeWidth: 1.5,
            shadow: 'soft',
          }),
          makeShape(`${prefix}-ka-${mi}`, `KPI Accent ${mi + 1}`, cardX + 28, 234, 68, 6, mi === 1 ? theme.accentSecondary : theme.accent, {
            cornerRadius: 99,
          }),
          makeText(`${prefix}-kv-${mi}`, `Metric Value ${mi + 1}`, cardX + 28, 268, 296, 92, m.value, {
            fontFamily: theme.headingFont,
            fontSize: 66,
            fontWeight: 800,
            color: theme.ribbonCover ? theme.textPrimary : theme.accent,
          }),
          makeText(`${prefix}-kl-${mi}`, `Metric Label ${mi + 1}`, cardX + 28, 376, 296, 44, m.label, {
            fontFamily: theme.bodyFont,
            fontSize: 22,
            fontWeight: 700,
            color: theme.textPrimary,
          }),
          makeText(`${prefix}-kd-${mi}`, `Metric Detail ${mi + 1}`, cardX + 28, 434, 296, 136, m.detail || '', {
            fontFamily: theme.bodyFont,
            fontSize: 17,
            fontWeight: 400,
            lineHeight: 1.5,
            color: theme.textSecondary,
          })
        );
      });
      break;
    }

    case 'two-col': {
      layers.push(
        makeText(`${prefix}-ey`, 'Section Tag', 80, 62, 700, 26, spec.eyebrow || 'COMPARISON', {
          fontFamily: theme.bodyFont,
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: 2,
          color: theme.ribbonCover ? theme.textSecondary : theme.accent,
        }),
        makeText(`${prefix}-h`, 'Slide Heading', 80, 96, 1120, 68, spec.title, {
          fontFamily: theme.headingFont,
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.18,
          color: theme.textPrimary,
        }),
        // Left Card
        makeShape(`${prefix}-lc`, 'Left Column Card', 80, 198, 540, 424, theme.surface, {
          cornerRadius: 22,
          stroke: theme.surfaceBorder,
          strokeWidth: 1.5,
          shadow: 'soft',
        }),
        makeShape(`${prefix}-la`, 'Left Accent Bar', 80, 198, 540, 8, theme.accent, {
          cornerRadius: 8,
        }),
        makeText(`${prefix}-lt`, 'Left Title', 112, 232, 476, 48, spec.leftTitle || '01 · Core Context', {
          fontFamily: theme.headingFont,
          fontSize: 26,
          fontWeight: 800,
          color: theme.textPrimary,
        }),
        makeText(`${prefix}-lb`, 'Left Body', 112, 298, 476, 296, spec.leftBody || '• Key point one\n• Key point two', {
          fontFamily: theme.bodyFont,
          fontSize: 20,
          fontWeight: 400,
          lineHeight: 1.62,
          color: theme.textSecondary,
        }),
        // Right Card
        makeShape(`${prefix}-rc`, 'Right Column Card', 660, 198, 540, 424, theme.surface, {
          cornerRadius: 22,
          stroke: theme.surfaceBorder,
          strokeWidth: 1.5,
          shadow: 'soft',
        }),
        makeShape(`${prefix}-ra`, 'Right Accent Bar', 660, 198, 540, 8, theme.accentSecondary, {
          cornerRadius: 8,
        }),
        makeText(`${prefix}-rt`, 'Right Title', 692, 232, 476, 48, spec.rightTitle || '02 · Key Solution', {
          fontFamily: theme.headingFont,
          fontSize: 26,
          fontWeight: 800,
          color: theme.textPrimary,
        }),
        makeText(`${prefix}-rb`, 'Right Body', 692, 298, 476, 296, spec.rightBody || '• Solution highlight\n• Clear outcome', {
          fontFamily: theme.bodyFont,
          fontSize: 20,
          fontWeight: 400,
          lineHeight: 1.62,
          color: theme.textSecondary,
        })
      );
      break;
    }

    case 'steps': {
      layers.push(
        makeText(`${prefix}-ey`, 'Section Tag', 80, 62, 700, 26, spec.eyebrow || 'ROADMAP', {
          fontFamily: theme.bodyFont,
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: 2,
          color: theme.ribbonCover ? theme.textSecondary : theme.accent,
        }),
        makeText(`${prefix}-h`, 'Slide Heading', 80, 96, 1120, 68, spec.title, {
          fontFamily: theme.headingFont,
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.18,
          color: theme.textPrimary,
        }),
        makeShape(`${prefix}-line`, 'Progress Track', 140, 250, 1000, 4, theme.accent, {
          opacity: 0.45,
          cornerRadius: 99,
        })
      );

      const steps = (spec.steps && spec.steps.length > 0
        ? spec.steps
        : [
            { step: '01', title: 'Research', detail: 'Clarify audience & goals' },
            { step: '02', title: 'Create', detail: 'Design clear visual stories' },
            { step: '03', title: 'Launch', detail: 'Present & share results' },
          ]
      ).slice(0, 3);

      steps.forEach((st, si) => {
        const sx = 80 + si * 384;
        layers.push(
          makeShape(`${prefix}-sc-${si}`, `Step Card ${si + 1}`, sx, 296, 352, 314, theme.surface, {
            cornerRadius: 20,
            stroke: theme.surfaceBorder,
            strokeWidth: 1.5,
            shadow: 'soft',
          }),
          makeShape(`${prefix}-sb-${si}`, `Step Circle ${si + 1}`, sx + 144, 220, 64, 64, theme.accent, {
            shapeKind: 'circle',
            cornerRadius: 999,
          }),
          makeText(`${prefix}-sn-${si}`, `Step Num ${si + 1}`, sx + 144, 236, 64, 36, st.step || `0${si + 1}`, {
            fontFamily: theme.headingFont,
            fontSize: 22,
            fontWeight: 800,
            textAlign: 'center',
            color: theme.accentText,
          }),
          makeText(`${prefix}-st-${si}`, `Step Title ${si + 1}`, sx + 26, 330, 300, 48, st.title, {
            fontFamily: theme.headingFont,
            fontSize: 24,
            fontWeight: 800,
            textAlign: 'center',
            color: theme.textPrimary,
          }),
          makeText(`${prefix}-sd-${si}`, `Step Detail ${si + 1}`, sx + 26, 392, 300, 188, st.detail, {
            fontFamily: theme.bodyFont,
            fontSize: 18,
            fontWeight: 400,
            textAlign: 'center',
            lineHeight: 1.55,
            color: theme.textSecondary,
          })
        );
      });
      break;
    }

    case 'quote': {
      layers.push(
        makeShape(`${prefix}-qc`, 'Quote Surface Card', 110, 146, 1060, 428, theme.surface, {
          cornerRadius: 28,
          stroke: theme.surfaceBorder,
          strokeWidth: 1.5,
          shadow: 'elevated',
        }),
        makeShape(`${prefix}-qb`, 'Quote Accent Bar', 110, 146, 14, 428, theme.accent, {
          cornerRadius: 12,
        }),
        makeText(`${prefix}-ey`, 'Takeaway Tag', 168, 188, 600, 28, spec.eyebrow || 'KEY TAKEAWAY', {
          fontFamily: theme.bodyFont,
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: 2.2,
          color: theme.ribbonCover ? theme.textSecondary : theme.accent,
        }),
        makeText(
          `${prefix}-qt`,
          'Featured Quote',
          168,
          240,
          944,
          208,
          spec.quote || `“${spec.title}”`,
          {
            fontFamily: theme.headingFont,
            fontSize: 38,
            fontWeight: 700,
            lineHeight: 1.35,
            color: theme.textPrimary,
          }
        ),
        makeText(`${prefix}-qa`, 'Quote Attribution', 168, 486, 860, 40, spec.quoteAuthor || '— Creative Studio Deck', {
          fontFamily: theme.bodyFont,
          fontSize: 20,
          fontWeight: 700,
          color: theme.textSecondary,
        })
      );
      break;
    }

    case 'closing': {
      layers.push(
        makeShape(`${prefix}-orb`, 'Closing Glow', 420, 120, 440, 440, theme.accent, {
          shapeKind: 'circle',
          cornerRadius: 999,
          opacity: 0.14,
        }),
        makeShape(`${prefix}-badge`, 'Closing Pill', 490, 180, 300, 42, theme.accent, {
          shapeKind: 'pill',
          cornerRadius: 999,
        }),
        makeText(`${prefix}-ey`, 'Closing Tag', 500, 190, 280, 24, (spec.eyebrow || 'THANK YOU').slice(0, 28), {
          fontFamily: theme.bodyFont,
          fontSize: 13,
          fontWeight: 800,
          textAlign: 'center',
          letterSpacing: 1.8,
          color: theme.accentText,
        }),
        makeText(`${prefix}-h1`, 'Closing Title', 140, 256, 1000, 130, spec.title, {
          fontFamily: theme.headingFont,
          fontSize: 56,
          fontWeight: 800,
          textAlign: 'center',
          lineHeight: 1.15,
          color: theme.textPrimary,
        }),
        makeText(
          `${prefix}-sub`,
          'Closing Subtitle',
          200,
          410,
          880,
          90,
          spec.subtitle || 'Questions & Discussion',
          {
            fontFamily: theme.bodyFont,
            fontSize: 25,
            fontWeight: 500,
            textAlign: 'center',
            lineHeight: 1.5,
            color: theme.textSecondary,
          }
        )
      );
      break;
    }

    case 'agenda':
    default: {
      if (theme.ribbonCover) {
        layers.push(
          makeShape(`${prefix}-rib`, 'Section Ribbon', 180, 46, 920, 82, theme.accent, {
            cornerRadius: 12,
          }),
          makeText(`${prefix}-h`, 'Slide Heading', 200, 62, 880, 56, spec.title, {
            fontFamily: theme.headingFont,
            fontSize: 36,
            fontWeight: 800,
            textAlign: 'center',
            color: theme.accentText,
          })
        );
      } else {
        layers.push(
          makeText(`${prefix}-ey`, 'Section Tag', 80, 56, 700, 26, spec.eyebrow || 'OVERVIEW', {
            fontFamily: theme.bodyFont,
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: 2,
            color: theme.accent,
          }),
          makeText(`${prefix}-h`, 'Slide Heading', 80, 90, 1120, 66, spec.title, {
            fontFamily: theme.headingFont,
            fontSize: 40,
            fontWeight: 800,
            lineHeight: 1.18,
            color: theme.textPrimary,
          })
        );
      }

      const bullets = (spec.bullets && spec.bullets.length > 0
        ? spec.bullets
        : ['Key point 1', 'Key point 2', 'Key point 3']
      ).slice(0, 4);

      const startY = theme.ribbonCover ? 168 : 186;
      const rowHeight = Math.min(110, Math.floor(470 / Math.max(1, bullets.length)));

      bullets.forEach((b, bi) => {
        const y = startY + bi * (rowHeight + 12);
        layers.push(
          makeShape(`${prefix}-bc-${bi}`, `Point Card ${bi + 1}`, 80, y, 1120, rowHeight, theme.surface, {
            cornerRadius: 16,
            stroke: theme.surfaceBorder,
            strokeWidth: 1,
          }),
          makeShape(`${prefix}-bd-${bi}`, `Point Badge ${bi + 1}`, 104, y + Math.round((rowHeight - 40) / 2), 40, 40, theme.accent, {
            shapeKind: 'circle',
            cornerRadius: 999,
          }),
          makeText(`${prefix}-bn-${bi}`, `Point Num ${bi + 1}`, 104, y + Math.round((rowHeight - 26) / 2), 40, 28, String(bi + 1), {
            fontFamily: theme.headingFont,
            fontSize: 18,
            fontWeight: 800,
            textAlign: 'center',
            color: theme.accentText,
          }),
          makeText(`${prefix}-bt-${bi}`, `Point Text ${bi + 1}`, 166, y + Math.round((rowHeight - 36) / 2), 1006, rowHeight - 16, b, {
            fontFamily: theme.bodyFont,
            fontSize: 22,
            fontWeight: 600,
            lineHeight: 1.38,
            color: theme.textPrimary,
          })
        );
      });
      break;
    }
  }

  // Clean slide number indicator in bottom-right corner (except cover)
  if (idx > 0) {
    layers.push(
      makeText(`${prefix}-pgnum`, 'Slide Number', 1156, 668, 86, 32, `${idx + 1} / ${total}`, {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 15,
        fontWeight: 700,
        textAlign: 'right',
        color: theme.textSecondary,
        opacity: 0.72,
      })
    );
  }

  return {
    id: `ai-slide-${seedTs}-${idx + 1}`,
    name: `${idx + 1}. ${spec.title.slice(0, 26)}`,
    background: theme.bg,
    transition: SLIDE_TRANSITIONS[idx % SLIDE_TRANSITIONS.length],
    notes: spec.notes,
    layers,
  };
}

export function buildDesignPagesFromAiOutline(
  outline: AiSlideDeckOutlineResponse,
  overrideThemeId?: AiSlideThemeId
): DesignPage[] {
  const theme = getAiSlideTheme(overrideThemeId || outline.recommendedThemeId);
  const seedTs = Date.now();
  const total = outline.slides.length;
  return outline.slides.map((spec, idx) => buildSingleSlidePage(spec, theme, idx, total, seedTs));
}

export function buildProjectFromAiSlideDeck(
  outline: AiSlideDeckOutlineResponse,
  overrideThemeId?: AiSlideThemeId
): StudioProject {
  const now = new Date().toISOString();
  const pages = buildDesignPagesFromAiOutline(outline, overrideThemeId);
  return {
    id: `proj-slides-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: outline.deckTitle.slice(0, 48) || 'AI Slide Presentation',
    mode: 'design',
    width: 1280,
    height: 720,
    unit: 'px',
    category: 'Presentation',
    formatLabel: '1280 × 720 px · AI Slides',
    pages,
    videoClips: [],
    editorState: { ...DEFAULT_SCHOOL_PROMO_EDITOR_STATE },
    exportHistory: [],
    brandKit: { ...DEFAULT_BRAND_KIT },
    checkpoints: [
      {
        id: `chk-${Date.now()}`,
        label: `AI Generated (${pages.length} slides)`,
        timestamp: now,
        pages: JSON.parse(JSON.stringify(pages)),
      },
    ],
    comments: [],
    createdAt: now,
    updatedAt: now,
  };
}
