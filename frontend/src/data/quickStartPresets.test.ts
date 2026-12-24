import { describe, expect, it } from 'vitest';
import {
  QUICK_FORMAT_SPECS,
  createAiGeneratedDesignProject,
  createPhotoStudioProject,
  createQuickFormatProject,
  type QuickFormatId,
} from './quickStartPresets';

describe('quickStartPresets', () => {
  it('creates valid pre-populated editable projects for every quick-launch format', () => {
    const ids = Object.keys(QUICK_FORMAT_SPECS) as QuickFormatId[];
    expect(ids.length).toBe(10);

    for (const id of ids) {
      const proj = createQuickFormatProject(id);
      expect(proj.width).toBe(QUICK_FORMAT_SPECS[id].width);
      expect(proj.height).toBe(QUICK_FORMAT_SPECS[id].height);
      expect(proj.mode).toBe(QUICK_FORMAT_SPECS[id].mode);
      expect(proj.pages.length).toBeGreaterThanOrEqual(1);
      expect(proj.pages[0].layers.length).toBeGreaterThanOrEqual(2);
      if (id === 'landscape-video') {
        expect(proj.videoClips.length).toBeGreaterThan(0);
      }
      if (id === 'presentation') {
        expect(proj.pages.length).toBe(2);
      }
    }
  });

  it('creates a photo studio project with preserved originalSrc for AI Cutout', () => {
    const proj = createPhotoStudioProject({
      name: 'portrait.png',
      dataUrl: 'data:image/png;base64,abc',
      width: 1200,
      height: 900,
      category: 'Magic Layers',
    });
    expect(proj.name).toBe('portrait');
    expect(proj.width).toBe(1200);
    expect(proj.height).toBe(900);
    expect(proj.pages[0].layers[0].type).toBe('image');
    expect(proj.pages[0].layers[0].originalSrc).toBe('data:image/png;base64,abc');
  });

  it('creates an editable AI design project from generated prompt output', () => {
    const proj = createAiGeneratedDesignProject(
      'Sneaker launch',
      '1. AeroPulse Summer Drop\n2. Lightweight knit comfort for daily runners.'
    );
    expect(proj.mode).toBe('design');
    expect(proj.pages[0].layers.some((l) => l.text?.includes('AeroPulse Summer Drop'))).toBe(true);
  });
});
