export const MIN_ZOOM = 0.1; // 10%
export const MAX_ZOOM = 5.0; // 500%

export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value)).toFixed(2));
}

/**
 * Smooth exponential zoom step for toolbar buttons, shortcuts, and mouse wheel.
 */
export function stepZoom(current: number, direction: 'in' | 'out', factor = 1.2): number {
  const safeCurrent = clampZoom(current);
  const next = direction === 'in' ? safeCurrent * factor : safeCurrent / factor;
  return clampZoom(next);
}

/**
 * Computes the ideal zoom to fit the full artboard comfortably inside a viewport box.
 */
export function computeFitToViewport(
  canvasWidth: number,
  canvasHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 96
): number {
  const availW = Math.max(160, viewportWidth - padding);
  const availH = Math.max(160, viewportHeight - padding);
  const scale = Math.min(availW / Math.max(1, canvasWidth), availH / Math.max(1, canvasHeight));
  return clampZoom(Math.min(1.5, scale));
}

/**
 * Computes the ideal zoom to frame a selected layer clearly inside the viewport (Shift+2).
 */
export function computeZoomToSelection(
  layerWidth: number,
  layerHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 140
): number {
  const availW = Math.max(160, viewportWidth - padding);
  const availH = Math.max(160, viewportHeight - padding);
  const scale = Math.min(availW / Math.max(24, layerWidth), availH / Math.max(24, layerHeight));
  return clampZoom(Math.min(3.5, scale));
}
