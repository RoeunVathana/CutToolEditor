import type { DesignPage } from '../types/studio';

export type FrameResizeMode = 'scale-artwork' | 'center-artwork' | 'canvas-only';

export function applyFrameResize(
  pages: DesignPage[],
  oldWidth: number,
  oldHeight: number,
  newWidth: number,
  newHeight: number,
  mode: FrameResizeMode
): DesignPage[] {
  const safeOldW = Math.max(1, oldWidth);
  const safeOldH = Math.max(1, oldHeight);
  const safeNewW = Math.max(100, Math.round(newWidth));
  const safeNewH = Math.max(100, Math.round(newHeight));

  if (mode === 'canvas-only') {
    return structuredClone(pages);
  }

  if (mode === 'center-artwork') {
    const dx = Math.round((safeNewW - safeOldW) / 2);
    const dy = Math.round((safeNewH - safeOldH) / 2);
    return pages.map((page) => ({
      ...page,
      layers: page.layers.map((layer) => ({
        ...layer,
        x: layer.x + dx,
        y: layer.y + dy,
      })),
    }));
  }

  // 'scale-artwork': preserve aspect ratio and center scaled content inside new frame
  const scale = Math.min(safeNewW / safeOldW, safeNewH / safeOldH);
  const offsetX = (safeNewW - safeOldW * scale) / 2;
  const offsetY = (safeNewH - safeOldH * scale) / 2;

  return pages.map((page) => ({
    ...page,
    layers: page.layers.map((layer) => ({
      ...layer,
      x: Math.round(layer.x * scale + offsetX),
      y: Math.round(layer.y * scale + offsetY),
      width: Math.max(16, Math.round(layer.width * scale)),
      height: Math.max(16, Math.round(layer.height * scale)),
      fontSize: layer.fontSize ? Math.max(8, Math.round(layer.fontSize * scale)) : layer.fontSize,
      cornerRadius: layer.cornerRadius
        ? Math.round(layer.cornerRadius * scale)
        : layer.cornerRadius,
    })),
  }));
}

export function computeFitZoom(frameWidth: number, frameHeight: number): number {
  const targetW = 760;
  const targetH = 560;
  const raw = Math.min(targetW / Math.max(1, frameWidth), targetH / Math.max(1, frameHeight));
  return Number(Math.max(0.2, Math.min(1.1, raw)).toFixed(2));
}
