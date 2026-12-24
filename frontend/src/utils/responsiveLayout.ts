export type ViewportTier = 'mobile' | 'tablet' | 'laptop' | 'desktop';

export const BREAKPOINT_MOBILE = 768;
export const BREAKPOINT_TABLET = 1024;
export const BREAKPOINT_LAPTOP = 1280;

/**
 * Classifies the current viewport width into a clean responsive studio tier.
 */
export function getViewportTier(width: number): ViewportTier {
  if (!Number.isFinite(width) || width <= 0) return 'desktop';
  if (width < BREAKPOINT_MOBILE) return 'mobile';
  if (width < BREAKPOINT_TABLET) return 'tablet';
  if (width < BREAKPOINT_LAPTOP) return 'laptop';
  return 'desktop';
}

/**
 * Below 1024px (tablets & phones), editor side panels and video media/inspector docks
 * become slide-over overlay drawers so the active canvas/stage always gets maximum space.
 */
export function shouldUseCompactDrawers(width: number): boolean {
  if (!Number.isFinite(width) || width <= 0) return false;
  return width < BREAKPOINT_TABLET;
}

/**
 * Computes comfortable stage padding around the artboard based on viewport size.
 */
export function computeResponsiveStagePadding(width: number, showRulers: boolean): number {
  const tier = getViewportTier(width);
  if (tier === 'mobile') return showRulers ? 32 : 16;
  if (tier === 'tablet') return showRulers ? 44 : 28;
  return showRulers ? 72 : 56;
}

/**
 * Clamps a slide-over drawer width so it always leaves comfortable tap-to-close backdrop space
 * and never overflows narrow mobile viewports.
 */
export function clampResponsiveDrawerWidth(viewportWidth: number, preferredWidth: number): number {
  const safeViewport = Math.max(280, Math.round(viewportWidth));
  const maxAllowed = Math.max(240, safeViewport - 24);
  return Math.min(Math.round(preferredWidth), maxAllowed);
}
