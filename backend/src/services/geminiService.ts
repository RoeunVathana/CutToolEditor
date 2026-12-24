import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY ?? '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
export const isGeminiConfigured = Boolean(apiKey && apiKey !== 'your_gemini_api_key_here');

const ai = isGeminiConfigured ? new GoogleGenAI({ apiKey }) : null;

export async function generateText(prompt: string): Promise<{ text: string; demo: boolean }> {
  if (!isGeminiConfigured || !ai) {
    return {
      text: `[Demo Mode] Generated suggestion for: "${prompt.slice(0, 80)}..." — Add GEMINI_API_KEY in backend/.env for live Gemini 2.5 Flash output.`,
      demo: true,
    };
  }

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
  });

  return { text: response.text || '', demo: false };
}

export async function suggestObjectEdit(params: {
  target: string;
  mode: string;
  instruction: string;
  strength: number;
}) {
  const { target, mode, instruction, strength } = params;

  const variations = [
    {
      id: 'var-1',
      label: 'Natural Balanced',
      filterCss:
        target === 'background'
          ? 'brightness(1.04) saturate(0.92)'
          : mode === 'retouch'
            ? 'brightness(1.05) contrast(0.96) saturate(1.04)'
            : 'contrast(1.08) saturate(1.12)',
      note: 'Subtle studio adjustment preserving natural texture.',
    },
    {
      id: 'var-2',
      label: 'Warm Studio',
      filterCss: 'sepia(0.14) brightness(1.06) saturate(1.12)',
      note: 'Soft warm studio lighting with clean edge separation.',
    },
    {
      id: 'var-3',
      label: 'Crisp Editorial',
      filterCss: 'contrast(1.14) brightness(1.02) saturate(1.06)',
      note: 'Higher definition contrast while protecting surrounding regions.',
    },
  ];

  const fallbackSummary = `Applied ${mode} preview on ${target} (${strength}% strength)${
    instruction ? `: "${instruction}"` : ''
  }. Unselected areas remain protected.`;

  if (!isGeminiConfigured || !ai) {
    return { demo: true, summary: fallbackSummary, variations };
  }

  const prompt = `You are an assistant inside a non-destructive photo editor.
Target region: ${target}
Edit mode: ${mode}
Strength: ${strength}%
User instruction: "${instruction || 'Clean studio enhancement'}"
Reply in 1-2 concise sentences summarizing what this edit changes while keeping unselected areas intact.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
  });

  return {
    demo: false,
    summary: response.text || fallbackSummary,
    variations,
  };
}

export async function generateCaptions(topic: string, durationSec = 20) {
  const step = Number((durationSec / 3).toFixed(1));
  const fallbackCaptions = [
    { startSec: 0.4, durationSec: Math.min(4, step), text: `Introducing ${topic}.` },
    { startSec: Number((0.4 + step).toFixed(1)), durationSec: Math.min(4, step), text: 'Crafted for everyday performance.' },
    { startSec: Number((0.4 + step * 2).toFixed(1)), durationSec: Math.min(4, step), text: 'Discover more today.' },
  ];

  if (!isGeminiConfigured || !ai) {
    return { captions: fallbackCaptions, demo: true };
  }

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Write 3 short video caption lines (max 8 words each) for a ${durationSec}s video about: "${topic}". Return each line separated by a newline, no numbering.`,
  });

  const lines = (response.text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (lines.length === 0) {
    return { captions: fallbackCaptions, demo: false };
  }

  return {
    captions: lines.map((text, idx) => ({
      startSec: Number((0.4 + idx * step).toFixed(1)),
      durationSec: Math.min(4, step),
      text,
    })),
    demo: false,
  };
}

export type GeneratedSlideLayout =
  | 'cover'
  | 'agenda'
  | 'kpi'
  | 'two-col'
  | 'steps'
  | 'quote'
  | 'closing';

export type SlideThemeId =
  | 'khmer-vintage'
  | 'obsidian-aurora'
  | 'editorial-cream'
  | 'royal-navy'
  | 'marketing-pop'
  | 'clean-studio';

export interface GeneratedSlideSpec {
  slideNumber: number;
  layout: GeneratedSlideLayout;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  bullets?: string[];
  metrics?: Array<{ value: string; label: string; detail?: string }>;
  leftTitle?: string;
  leftBody?: string;
  rightTitle?: string;
  rightBody?: string;
  steps?: Array<{ step: string; title: string; detail: string }>;
  quote?: string;
  quoteAuthor?: string;
  notes: string;
}

export interface GeneratedSlideDeckOutline {
  deckTitle: string;
  subtitle: string;
  recommendedThemeId: SlideThemeId;
  language: 'en' | 'khmer-en';
  source: 'gemini' | 'smart-engine';
  slides: GeneratedSlideSpec[];
}

function detectLanguageAndTheme(
  prompt: string,
  requestedLang: string,
  requestedTheme: string
): { language: 'en' | 'khmer-en'; themeId: SlideThemeId } {
  const hasKhmerChars = /[\u1780-\u17FF]/.test(prompt);
  const lower = prompt.toLowerCase();
  const wantsKhmer =
    requestedLang === 'khmer-en' ||
    (requestedLang !== 'en' && (hasKhmerChars || /\b(khmer|cambodia|angkor|phnom penh|ខ្មែរ)\b/.test(lower)));
  const language: 'en' | 'khmer-en' = wantsKhmer ? 'khmer-en' : 'en';

  const validThemes: SlideThemeId[] = [
    'khmer-vintage',
    'obsidian-aurora',
    'editorial-cream',
    'royal-navy',
    'marketing-pop',
    'clean-studio',
  ];
  if (validThemes.includes(requestedTheme as SlideThemeId)) {
    return { language, themeId: requestedTheme as SlideThemeId };
  }

  if (wantsKhmer || /(history|study|school|university|lesson|lecture|babylon|class|academic|education)/.test(lower)) {
    return { language, themeId: 'khmer-vintage' };
  }
  if (/(marketing|social|tiktok|instagram|sale|promo|campaign|brand|fashion|coffee|shop)/.test(lower)) {
    return { language, themeId: 'marketing-pop' };
  }
  if (/(startup|pitch|ai|tech|saas|software|app|product|crypto|future)/.test(lower)) {
    return { language, themeId: 'obsidian-aurora' };
  }
  if (/(finance|business|report|quarterly|executive|strategy|corporate|bank)/.test(lower)) {
    return { language, themeId: 'royal-navy' };
  }
  if (/(portfolio|editorial|book|magazine|architecture|art|design)/.test(lower)) {
    return { language, themeId: 'editorial-cream' };
  }
  return { language, themeId: 'clean-studio' };
}

function buildLayoutSequence(slideCount: number): GeneratedSlideLayout[] {
  const count = Math.max(3, Math.min(10, Math.round(slideCount || 5)));
  const middlePool: GeneratedSlideLayout[] = ['agenda', 'kpi', 'two-col', 'steps', 'quote', 'agenda', 'two-col', 'kpi'];
  const middle = middlePool.slice(0, Math.max(1, count - 2));
  return ['cover', ...middle, 'closing'];
}

function extractCleanTopic(prompt: string): { title: string; extraPoints: string[] } {
  const lines = prompt
    .split(/\n|;|•/)
    .map((l) => l.trim())
    .filter(Boolean);
  const first = (lines[0] || prompt).trim();
  const stripped = first
    .replace(/^(please\s+)?(create|make|build|generate|design|write)\s+(me\s+)?(a\s+|an\s+)?(\d+\s*-?\s*slides?\s+)?/i, '')
    .replace(/\b(presentation|slide\s*deck|slides?|powerpoint|ppt)\b/gi, '')
    .replace(/^\s*(about|on|for|of)\s+/i, '')
    .replace(/\s+in\s+\d+\s+slides?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  const title = stripped.length >= 2 ? stripped.slice(0, 74) : first.slice(0, 74) || 'Creative Presentation';
  const extraPoints = lines.slice(1, 6);
  return { title, extraPoints };
}

function buildSmartFallbackDeck(
  prompt: string,
  slideCount: number,
  language: 'en' | 'khmer-en',
  themeId: SlideThemeId
): GeneratedSlideDeckOutline {
  const { title, extraPoints } = extractCleanTopic(prompt);
  const seq = buildLayoutSequence(slideCount);
  const isKh = language === 'khmer-en';

  const slides: GeneratedSlideSpec[] = seq.map((layout, idx) => {
    const n = idx + 1;
    switch (layout) {
      case 'cover':
        return {
          slideNumber: n,
          layout: 'cover',
          eyebrow: isKh ? 'បទបង្ហាញពិសេស · STUDIO PRESENTATION' : 'CREATIVE STUDIO DECK',
          title,
          subtitle: isKh
            ? `សេចក្ដីសង្ខេប និង ចំណុចសំខាន់ៗអំពី ${title}`
            : `Key insights, strategy, and visual overview for ${title}`,
          notes: `Welcome your audience and introduce "${title}". Pause briefly before advancing to the agenda.`,
        };
      case 'agenda':
        return {
          slideNumber: n,
          layout: 'agenda',
          eyebrow: isKh ? `ផ្នែកទី ${n - 1} · OVERVIEW` : `SECTION 0${n - 1} · OVERVIEW`,
          title: isKh ? `ចំណុចសំខាន់ៗ — ${title}` : `Core Pillars of ${title}`,
          bullets:
            extraPoints.length >= 2
              ? extraPoints.slice(0, 4)
              : isKh
                ? [
                    `១. សេចក្ដីផ្ដើម និង ប្រវត្តិសង្ខេបនៃ ${title}`,
                    `២. គុណតម្លៃស្នូល និង លក្ខណៈពិសេសដែលគួរស្វែងយល់`,
                    `៣. ការអនុវត្តជាក់ស្ដែង និង ផលប្រយោជន៍សំខាន់ៗ`,
                    `៤. ទិសដៅអនាគត និង សេចក្ដីសន្និដ្ឋាន`,
                  ]
                : [
                    `Foundational context & why ${title} matters right now`,
                    `Core concepts, audience needs, and standout advantages`,
                    `Real-world examples and measurable outcomes`,
                    `Actionable next steps to execute with clarity`,
                  ],
          notes: `Walk through each key pillar of "${title}" so the audience knows the structure of the presentation.`,
        };
      case 'kpi':
        return {
          slideNumber: n,
          layout: 'kpi',
          eyebrow: isKh ? 'ទិន្នន័យសំខាន់ · KEY METRICS' : 'IMPACT & HIGHLIGHTS',
          title: isKh ? `តួលេខ និង សមិទ្ធផលសំខាន់ៗ` : `Key Highlights & Impact`,
          metrics: isKh
            ? [
                { value: '3×', label: 'ប្រសិទ្ធភាពខ្ពស់', detail: 'ការយល់ដឹង និង ការចងចាំលឿនជាងមុន' },
                { value: '95%', label: 'ភាពច្បាស់លាស់', detail: 'រចនាសម្ព័ន្ធងាយស្រួលអាន និង ទាក់ទាញ' },
                { value: '100%', label: 'ត្រៀមរួចរាល់', detail: 'អាចកែសម្រួល និង បង្ហាញបានភ្លាមៗ' },
              ]
            : [
                { value: '3×', label: 'Faster Clarity', detail: 'Structured storytelling that keeps viewers focused' },
                { value: '94%', label: 'Audience Recall', detail: 'Visual hierarchy designed for immediate comprehension' },
                { value: '24/7', label: 'Ready to Scale', detail: 'Reusable slides adaptable to any channel or pitch' },
              ],
          notes: 'Highlight these three numbers — replace any metric directly on the canvas with your exact live data.',
        };
      case 'two-col':
        return {
          slideNumber: n,
          layout: 'two-col',
          eyebrow: isKh ? 'ការប្រៀបធៀប · DEEP DIVE' : 'STRATEGIC COMPARISON',
          title: isKh ? `បញ្ហាប្រឈម vs ដំណោះស្រាយ` : `Current Challenge vs. Smart Approach`,
          leftTitle: isKh ? '០១. បញ្ហា និង តម្រូវការ' : '01 · The Challenge',
          leftBody: isKh
            ? `• ព័ត៌មានអំពី ${title} នៅរាយប៉ាយ និង ពិបាកយល់\n• ខ្វះរចនាសម្ព័ន្ធច្បាស់លាស់សម្រាប់អ្នកស្ដាប់\n• ចំណាយពេលច្រើនក្នុងការរៀបចំឯកសារ`
            : `• Key ideas around ${title} often feel scattered\n• Audiences lose focus without visual contrast\n• Manual formatting slows down iteration`,
          rightTitle: isKh ? '០២. ដំណោះស្រាយល្អបំផុត' : '02 · The Solution',
          rightBody: isKh
            ? `• រៀបចំខ្លឹមសារជាជំហានច្បាស់លាស់ និង ទាក់ទាញ\n• ផ្ដោតលើចំណុចសំខាន់ៗដែលមានប្រយោជន៍ពិតប្រាកដ\n• បង្កើនទំនុកចិត្ត និង លទ្ធផលខ្ពស់ជាងមុន`
            : `• Focus each slide on one unmistakable insight\n• Pair clear headings with scannable visual blocks\n• Deliver a memorable story ready for Q&A`,
          notes: 'Contrast the left and right cards to emphasize why your approach stands out.',
        };
      case 'steps':
        return {
          slideNumber: n,
          layout: 'steps',
          eyebrow: isKh ? 'ផែនការសកម្មភាព · ROADMAP' : 'EXECUTION ROADMAP',
          title: isKh ? `ដំណើរការអនុវត្ត ៣ ជំហាន` : `3-Step Plan for ${title}`,
          steps: isKh
            ? [
                { step: '01', title: 'រៀបចំ និង សិក្សា', detail: `ប្រមូលព័ត៌មានសំខាន់ៗ និង កំណត់គោលដៅសម្រាប់ ${title}` },
                { step: '02', title: 'អភិវឌ្ឍ និង អនុវត្ត', detail: 'បង្កើតដំណោះស្រាយជាក់ស្ដែងជាមួយគុណភាពខ្ពស់' },
                { step: '03', title: 'វាយតម្លៃ និង ពង្រីក', detail: 'តាមដានលទ្ធផល និង បន្តកែលម្អឱ្យកាន់តែប្រសើរ' },
              ]
            : [
                { step: '01', title: 'Discover & Plan', detail: `Define the core goals, audience, and scope for ${title}.` },
                { step: '02', title: 'Build & Execute', detail: 'Launch key deliverables with clean visual craft and focus.' },
                { step: '03', title: 'Measure & Grow', detail: 'Review results, gather feedback, and scale what works.' },
              ],
          notes: 'Explain the timeline from Step 01 to Step 03 and call out the very next milestone.',
        };
      case 'quote':
        return {
          slideNumber: n,
          layout: 'quote',
          eyebrow: isKh ? 'គំនិតសំខាន់ · KEY TAKEAWAY' : 'KEY TAKEAWAY',
          title: isKh ? 'សារសំខាន់ដែលគួរចងចាំ' : 'Big Idea to Remember',
          quote: isKh
            ? `«ភាពជោគជ័យនៃ ${title} កើតចេញពីការយល់ដឹងច្បាស់លាស់ ភាពច្នៃប្រឌិត និង ការអនុវត្តប្រកបដោយវិន័យ។»`
            : `“Clarity turns ${title} from a good idea into lasting impact.”`,
          quoteAuthor: isKh ? `— ${title} · បទបង្ហាញសង្ខេប` : `— ${title} Presentation`,
          notes: 'Slow down on this quote slide so the key takeaway resonates with the room.',
        };
      case 'closing':
      default:
        return {
          slideNumber: n,
          layout: 'closing',
          eyebrow: isKh ? 'សូមអរគុណ · THANK YOU' : 'THANK YOU & Q&A',
          title: isKh ? 'សូមអរគុណសម្រាប់ការយកចិត្តទុកដាក់!' : 'Thank You for Watching!',
          subtitle: isKh
            ? `មានសំណួរ ឬ មតិយោបល់អំពី ${title} ដែរឬទេ?`
            : `Questions & Discussion · ${title}`,
          notes: 'Thank everyone for their time and invite questions from the audience.',
        };
    }
  });

  return {
    deckTitle: title,
    subtitle: isKh ? `បទបង្ហាញ ${slides.length} ស្លាយ បង្កើតដោយ AI` : `${slides.length}-slide AI generated presentation`,
    recommendedThemeId: themeId,
    language,
    source: 'smart-engine',
    slides,
  };
}

export async function generateSlideDeckOutline(opts: {
  prompt: string;
  slideCount?: number;
  language?: string;
  themeId?: string;
}): Promise<GeneratedSlideDeckOutline> {
  const cleanPrompt = opts.prompt.trim();
  const slideCount = Math.max(3, Math.min(10, Math.round(opts.slideCount || 5)));
  const { language, themeId } = detectLanguageAndTheme(
    cleanPrompt,
    opts.language || 'auto',
    opts.themeId || 'auto'
  );
  const fallback = buildSmartFallbackDeck(cleanPrompt, slideCount, language, themeId);

  if (!isGeminiConfigured || !ai) {
    return fallback;
  }

  try {
    const layoutSeq = buildLayoutSequence(slideCount);
    const langInstruction =
      language === 'khmer-en'
        ? 'Write rich bilingual Khmer + English content (use natural Khmer Unicode for headings/bullets alongside clear English keywords where helpful).'
        : 'Write crisp, compelling, modern English presentation copy.';

    const systemPrompt = `You are an expert presentation designer (like Canva Magic Design / Gamma).
Create a ${slideCount}-slide presentation deck for this user prompt:
"${cleanPrompt}"

Language requirement: ${langInstruction}
Required slide layouts in exact order: ${JSON.stringify(layoutSeq)}

Return ONLY valid JSON (no markdown code fences) matching this exact shape:
{
  "deckTitle": "Short punchy presentation title (max 56 chars)",
  "subtitle": "Short deck subtitle",
  "slides": [
    {
      "slideNumber": 1,
      "layout": "cover | agenda | kpi | two-col | steps | quote | closing",
      "eyebrow": "Short uppercase category label",
      "title": "Clear concise slide title",
      "subtitle": "Used on cover/closing",
      "bullets": ["Point 1", "Point 2", "Point 3", "Point 4"],
      "metrics": [{"value": "95%", "label": "Short Label", "detail": "Short explanation"}],
      "leftTitle": "Left column heading",
      "leftBody": "• Bullet A\\n• Bullet B\\n• Bullet C",
      "rightTitle": "Right column heading",
      "rightBody": "• Bullet A\\n• Bullet B\\n• Bullet C",
      "steps": [{"step": "01", "title": "Step 1", "detail": "Short detail"}, {"step": "02", "title": "Step 2", "detail": "Short detail"}, {"step": "03", "title": "Step 3", "detail": "Short detail"}],
      "quote": "Impactful short quote",
      "quoteAuthor": "— Attribution",
      "notes": "1-2 sentence speaker note for presenter view"
    }
  ]
}
Keep every text concise and presentation-ready so it never overflows a 1280x720 slide.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: systemPrompt,
    });

    const raw = (response.text || '')
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(raw) as Partial<GeneratedSlideDeckOutline>;
    if (!Array.isArray(parsed.slides) || parsed.slides.length < 2) {
      return fallback;
    }

    const validLayouts: GeneratedSlideLayout[] = [
      'cover',
      'agenda',
      'kpi',
      'two-col',
      'steps',
      'quote',
      'closing',
    ];

    const normalizedSlides: GeneratedSlideSpec[] = parsed.slides.slice(0, 10).map((s, idx) => {
      const fb = fallback.slides[Math.min(idx, fallback.slides.length - 1)]!;
      const layout = validLayouts.includes(s.layout as GeneratedSlideLayout)
        ? (s.layout as GeneratedSlideLayout)
        : fb.layout;
      return {
        slideNumber: idx + 1,
        layout,
        eyebrow: typeof s.eyebrow === 'string' && s.eyebrow.trim() ? s.eyebrow.trim() : fb.eyebrow || '',
        title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : fb.title,
        subtitle: typeof s.subtitle === 'string' && s.subtitle.trim() ? s.subtitle.trim() : fb.subtitle || '',
        bullets: Array.isArray(s.bullets) && s.bullets.length > 0 ? s.bullets.map(String).slice(0, 5) : fb.bullets || [],
        metrics: Array.isArray(s.metrics) && s.metrics.length > 0 ? s.metrics.slice(0, 3) : fb.metrics || [],
        leftTitle: typeof s.leftTitle === 'string' && s.leftTitle.trim() ? s.leftTitle.trim() : fb.leftTitle || '',
        leftBody: typeof s.leftBody === 'string' && s.leftBody.trim() ? s.leftBody.trim() : fb.leftBody || '',
        rightTitle: typeof s.rightTitle === 'string' && s.rightTitle.trim() ? s.rightTitle.trim() : fb.rightTitle || '',
        rightBody: typeof s.rightBody === 'string' && s.rightBody.trim() ? s.rightBody.trim() : fb.rightBody || '',
        steps: Array.isArray(s.steps) && s.steps.length > 0 ? s.steps.slice(0, 3) : fb.steps || [],
        quote: typeof s.quote === 'string' && s.quote.trim() ? s.quote.trim() : fb.quote || '',
        quoteAuthor: typeof s.quoteAuthor === 'string' && s.quoteAuthor.trim() ? s.quoteAuthor.trim() : fb.quoteAuthor || '',
        notes: typeof s.notes === 'string' && s.notes.trim() ? s.notes.trim() : fb.notes,
      };
    });

    return {
      deckTitle:
        typeof parsed.deckTitle === 'string' && parsed.deckTitle.trim()
          ? parsed.deckTitle.trim().slice(0, 74)
          : fallback.deckTitle,
      subtitle:
        typeof parsed.subtitle === 'string' && parsed.subtitle.trim()
          ? parsed.subtitle.trim().slice(0, 140)
          : fallback.subtitle,
      recommendedThemeId: themeId,
      language,
      source: 'gemini',
      slides: normalizedSlides,
    };
  } catch {
    return fallback;
  }
}
