import { describe, expect, it } from 'vitest';
import {
  adminTemplateToGalleryItem,
  adminTemplateToSlideDeck,
  buildCustomAdminTemplatePages,
  isDarkHexColor,
  parseImportedTemplateJson,
} from './adminTemplateHelpers';
import type { StudioAdminTemplate } from '../services/apiClient';

describe('adminTemplateHelpers', () => {
  it('detects dark vs light hex colors accurately for readable text contrast', () => {
    expect(isDarkHexColor('#0B101B')).toBe(true);
    expect(isDarkHexColor('#0F172A')).toBe(true);
    expect(isDarkHexColor('#FFFFFF')).toBe(false);
    expect(isDarkHexColor('#F8F5EE')).toBe(false);
    expect(isDarkHexColor('#7CA0BE')).toBe(false);
  });

  it('builds 1-slide or 2-slide custom admin templates with editable layers and cover image', () => {
    const single = buildCustomAdminTemplatePages({
      headline: 'Spring Khmer Workshop',
      subtitle: 'Welcome students & designers',
      bodyText: '• Interactive slides\n• Live export',
      width: 1280,
      height: 720,
      background: '#7CA0BE',
      accentColor: '#F6EDB4',
      ribbonHeader: true,
      includeSecondSlide: false,
    });

    expect(single).toHaveLength(1);
    expect(single[0].layers.some((l) => l.name === 'Title Ribbon Banner')).toBe(true);
    expect(single[0].layers.some((l) => l.text === 'Spring Khmer Workshop')).toBe(true);

    const multi = buildCustomAdminTemplatePages({
      headline: 'Q4 Launch Pitch',
      subtitle: 'Growth & roadmap',
      bodyText: '',
      width: 1280,
      height: 720,
      background: '#0B101B',
      accentColor: '#9AF2C1',
      coverImageUrl: 'data:image/png;base64,abc',
      ribbonHeader: false,
      includeSecondSlide: true,
    });

    expect(multi).toHaveLength(2);
    expect(multi[0].layers.some((l) => l.type === 'image' && l.src === 'data:image/png;base64,abc')).toBe(true);
    expect(multi[1].name).toBe('2. Key Points');
  });

  it('parses valid .cuttool.json templates and rejects invalid JSON safely', () => {
    const parsed = parseImportedTemplateJson(
      JSON.stringify({
        name: 'Company Deck',
        width: 1280,
        height: 720,
        pages: [{ id: 'p1', name: 'Cover', background: '#111827', layers: [] }],
      })
    );
    expect(parsed.name).toBe('Company Deck');
    expect(parsed.width).toBe(1280);
    expect(parsed.pages).toHaveLength(1);

    expect(() => parseImportedTemplateJson('{bad json')).toThrow(/Invalid JSON/i);
    expect(() => parseImportedTemplateJson(JSON.stringify({ name: 'Empty', pages: [] }))).toThrow(
      /does not contain any slides/i
    );
  });

  it('converts StudioAdminTemplate cleanly into SlideDeckTemplate and TemplateItem', () => {
    const sample: StudioAdminTemplate = {
      id: 'tpl-admin-1',
      name: 'Cambodia Heritage Deck',
      kind: 'slide-deck',
      category: 'Academic & Khmer',
      style: 'Editorial',
      description: 'Published by admin for classes',
      badge: 'ADMIN',
      accentColor: '#9AF2C1',
      width: 1280,
      height: 720,
      formatLabel: '1280 × 720 px · Slides',
      pages: [{ id: 's1', name: 'Cover', background: '#7CA0BE', layers: [] }],
    };

    const deck = adminTemplateToSlideDeck(sample);
    expect(deck.id).toBe('tpl-admin-1');
    expect(deck.category).toBe('Academic & Khmer');
    expect(deck.badge).toBe('ADMIN');
    expect(deck.pages).toHaveLength(1);

    const galleryItem = adminTemplateToGalleryItem(sample);
    expect(galleryItem.id).toBe('tpl-admin-1');
    expect(galleryItem.category).toBe('Catalog');
    expect(galleryItem.style).toBe('Editorial');
    expect(galleryItem.popularity).toBe(99);
  });
});
