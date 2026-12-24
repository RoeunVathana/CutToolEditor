import { describe, expect, it } from 'vitest';
import { ALERT_THEMES, inferAlertVariant } from './alertHelpers';

describe('alertHelpers — animated alert variant inference & themes', () => {
  it('classifies success, error, warning, ai, and info messages accurately', () => {
    expect(inferAlertVariant('All changes saved.')).toBe('success');
    expect(inferAlertVariant('Published "Star" to PostgreSQL!')).toBe('success');
    expect(inferAlertVariant('Razor cut "Intro" at 00:03.2.')).toBe('success');

    expect(inferAlertVariant('Upload failed. Please try again.')).toBe('error');
    expect(inferAlertVariant('Deleted "Promo" permanently.')).toBe('error');

    expect(inferAlertVariant('Admin Dashboard requires Owner role.')).toBe('warning');
    expect(inferAlertVariant('Offline mode — changes are safely saved locally.')).toBe('warning');

    expect(inferAlertVariant('AI Neural HD Cutout applied cleanly.')).toBe('ai');
    expect(inferAlertVariant('Workspace layout reset to default.')).toBe('info');
  });

  it('defines complete color tokens for every alert variant', () => {
    for (const key of ['success', 'warning', 'error', 'ai', 'info'] as const) {
      expect(ALERT_THEMES[key].accent).toMatch(/^#/);
      expect(ALERT_THEMES[key].border).toContain('rgba');
    }
  });
});
