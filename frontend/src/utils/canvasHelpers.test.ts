import { describe, expect, it } from 'vitest';
import { createProjectFromTemplate, DEFAULT_FILTERS, TEMPLATE_GALLERY } from '../data/presets';
import { buildFilterCss, isTextOverflowing, runPreflight } from './canvasHelpers';

describe('Canvas Helpers & Preflight Quality Checker', () => {
  it('builds CSS filter string from exposure, contrast, saturation, and presets', () => {
    const css = buildFilterCss({
      ...DEFAULT_FILTERS,
      preset: 'bw',
      exposure: 20,
      contrast: 10,
    });
    expect(css).toContain('brightness(1.20)');
    expect(css).toContain('contrast(1.10)');
    expect(css).toContain('saturate(0.00)');
  });

  it('detects overflowing text boxes', () => {
    const overflowing = isTextOverflowing({
      id: 't1',
      name: 'Title',
      type: 'text',
      x: 40,
      y: 40,
      width: 120,
      height: 24,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: 'This is a very long product headline that definitely overflows a tiny 120x24 box.',
      fontSize: 28,
      lineHeight: 1.3,
    });
    expect(overflowing).toBe(true);
  });

  it('flags empty required fields and missing image sources in preflight', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    const titleLayer = proj.pages[0].layers.find((l) => l.fieldKey === 'productName');
    const photoLayer = proj.pages[0].layers.find((l) => l.fieldKey === 'photo');
    if (titleLayer) titleLayer.text = '   ';
    if (photoLayer) photoLayer.src = '';

    const issues = runPreflight(proj);
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});
