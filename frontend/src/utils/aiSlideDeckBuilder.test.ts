import { describe, expect, it } from 'vitest';
import {
  AI_SLIDE_THEMES,
  buildDesignPagesFromAiOutline,
  buildProjectFromAiSlideDeck,
  getAiSlideTheme,
} from './aiSlideDeckBuilder';
import type { AiSlideDeckOutlineResponse } from '../services/apiClient';

const sampleOutline: AiSlideDeckOutlineResponse = {
  deckTitle: 'History of Angkor Wat',
  subtitle: 'Bilingual Khmer & English Study Deck',
  recommendedThemeId: 'khmer-vintage',
  language: 'khmer-en',
  source: 'smart-engine',
  slides: [
    {
      slideNumber: 1,
      layout: 'cover',
      eyebrow: 'KHMER HERITAGE',
      title: 'ប្រវត្តិសាស្ត្រអង្គរវត្ត',
      subtitle: 'History & Architecture of Angkor Wat',
      notes: 'Welcome students to today’s lesson.',
    },
    {
      slideNumber: 2,
      layout: 'agenda',
      title: 'Key Historical Periods',
      bullets: ['12th Century Construction', 'King Suryavarman II', 'UNESCO Heritage'],
      notes: 'Overview of the timeline.',
    },
    {
      slideNumber: 3,
      layout: 'kpi',
      title: 'Monumental Scale',
      metrics: [
        { value: '162 ha', label: 'Temple Area', detail: 'Largest religious monument in the world' },
        { value: '5', label: 'Lotus Towers', detail: 'Symbolizing Mount Meru' },
        { value: '1992', label: 'UNESCO Year', detail: 'World Heritage designation' },
      ],
      notes: 'Highlight these three facts.',
    },
    {
      slideNumber: 4,
      layout: 'two-col',
      title: 'Art vs Engineering',
      leftTitle: 'Bas-Reliefs',
      leftBody: '• Sandstone carvings\n• Epic stories',
      rightTitle: 'Hydraulics',
      rightBody: '• Baray reservoirs\n• Moat stability',
      notes: 'Compare artistic and structural mastery.',
    },
    {
      slideNumber: 5,
      layout: 'closing',
      title: 'សូមអរគុណ · Thank You',
      subtitle: 'Questions & Discussion',
      notes: 'Open floor for student questions.',
    },
  ],
};

describe('aiSlideDeckBuilder', () => {
  it('builds complete editable 16:9 DesignPages for every layout type with speaker notes', () => {
    const pages = buildDesignPagesFromAiOutline(sampleOutline);
    expect(pages).toHaveLength(5);
    expect(pages[0].background).toBe('#7CA0BE');
    expect(pages[0].layers.some((l) => l.name === 'Title Ribbon Banner')).toBe(true);
    expect(pages[2].layers.filter((l) => l.name.startsWith('KPI Card'))).toHaveLength(3);
    expect(pages[3].layers.some((l) => l.name === 'Left Column Card')).toBe(true);
    expect(pages[3].layers.some((l) => l.name === 'Right Column Card')).toBe(true);
    expect(pages[4].notes).toContain('student questions');
  });

  it('supports switching themes cleanly and creating a ready-to-open 1280x720 StudioProject', () => {
    expect(AI_SLIDE_THEMES.length).toBeGreaterThanOrEqual(6);
    expect(getAiSlideTheme('obsidian-aurora').bg).toBe('#090E1A');

    const proj = buildProjectFromAiSlideDeck(sampleOutline, 'obsidian-aurora');
    expect(proj.width).toBe(1280);
    expect(proj.height).toBe(720);
    expect(proj.mode).toBe('design');
    expect(proj.pages).toHaveLength(5);
    expect(proj.pages[0].background).toBe('#090E1A');
  });
});
