import { describe, expect, it } from 'vitest';
import {
  clampResponsiveDrawerWidth,
  computeResponsiveStagePadding,
  getViewportTier,
  shouldUseCompactDrawers,
} from './responsiveLayout';

describe('responsiveLayout helpers', () => {
  it('classifies mobile, tablet, laptop, and desktop viewport tiers accurately', () => {
    expect(getViewportTier(390)).toBe('mobile');
    expect(getViewportTier(767)).toBe('mobile');
    expect(getViewportTier(768)).toBe('tablet');
    expect(getViewportTier(1023)).toBe('tablet');
    expect(getViewportTier(1024)).toBe('laptop');
    expect(getViewportTier(1279)).toBe('laptop');
    expect(getViewportTier(1440)).toBe('desktop');
  });

  it('activates overlay compact drawers strictly below 1024px', () => {
    expect(shouldUseCompactDrawers(390)).toBe(true);
    expect(shouldUseCompactDrawers(900)).toBe(true);
    expect(shouldUseCompactDrawers(1023)).toBe(true);
    expect(shouldUseCompactDrawers(1024)).toBe(false);
    expect(shouldUseCompactDrawers(1920)).toBe(false);
  });

  it('computes compact stage padding and safe drawer widths on narrow screens', () => {
    expect(computeResponsiveStagePadding(390, false)).toBe(16);
    expect(computeResponsiveStagePadding(390, true)).toBe(32);
    expect(computeResponsiveStagePadding(820, false)).toBe(28);
    expect(computeResponsiveStagePadding(1440, false)).toBe(56);
    expect(computeResponsiveStagePadding(1440, true)).toBe(72);

    expect(clampResponsiveDrawerWidth(360, 380)).toBe(336);
    expect(clampResponsiveDrawerWidth(1280, 340)).toBe(340);
  });
});
