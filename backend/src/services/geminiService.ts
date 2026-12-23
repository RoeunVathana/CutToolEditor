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
