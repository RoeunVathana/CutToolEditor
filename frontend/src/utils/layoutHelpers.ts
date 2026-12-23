import type { CanvasLayer } from '../types/studio';

export interface WorkspaceLayoutConfig {
  leftWidth: number; // 180 - 420 px
  rightWidth: number; // 240 - 460 px
  showLeftPanel: boolean;
  showRightPanel: boolean;
  swapped: boolean; // Swap Layers/Media dock and Properties panel left <-> right
  floatingInspector: boolean; // Undock Properties into a draggable floating window
  floatingPos: { x: number; y: number };
}

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayoutConfig = {
  leftWidth: 248,
  rightWidth: 308,
  showLeftPanel: true,
  showRightPanel: true,
  swapped: false,
  floatingInspector: false,
  floatingPos: { x: 820, y: 84 },
};

export function clampPanelWidth(width: number, min = 190, max = 460): number {
  if (!Number.isFinite(width)) return min;
  return Math.max(min, Math.min(max, Math.round(width)));
}

/**
 * Reorders an array by moving the item matching sourceId to the position of targetId.
 */
export function reorderById<T>(
  items: T[],
  sourceId: string,
  targetId: string,
  getId: (item: T) => string
): T[] {
  if (sourceId === targetId) return items;
  const fromIdx = items.findIndex((i) => getId(i) === sourceId);
  const toIdx = items.findIndex((i) => getId(i) === targetId);
  if (fromIdx === -1 || toIdx === -1) return items;
  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

/**
 * Moves all unlocked selected layers together by (dx, dy) as a single layout group.
 */
export function moveLayersByDelta(
  layers: CanvasLayer[],
  selectedIds: string[],
  dx: number,
  dy: number
): CanvasLayer[] {
  const idSet = new Set(selectedIds);
  const rdx = Math.round(dx);
  const rdy = Math.round(dy);
  return layers.map((layer) => {
    if (!idSet.has(layer.id) || layer.locked) return layer;
    return { ...layer, x: layer.x + rdx, y: layer.y + rdy };
  });
}

/**
 * Evenly distributes 3 or more unlocked selected layers along the horizontal or vertical axis.
 */
export function distributeLayers(
  layers: CanvasLayer[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical'
): CanvasLayer[] {
  const targets = layers.filter((l) => selectedIds.includes(l.id) && !l.locked);
  if (targets.length < 3) return layers;

  const sorted = [...targets].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  const totalSpan =
    axis === 'horizontal'
      ? last.x + last.width - first.x
      : last.y + last.height - first.y;
  const totalSize = sorted.reduce(
    (sum, item) => sum + (axis === 'horizontal' ? item.width : item.height),
    0
  );
  const gap = (totalSpan - totalSize) / (sorted.length - 1);

  const nextCoords = new Map<string, number>();
  let cursor = axis === 'horizontal' ? first.x : first.y;
  for (const item of sorted) {
    nextCoords.set(item.id, Math.round(cursor));
    cursor += (axis === 'horizontal' ? item.width : item.height) + gap;
  }

  return layers.map((layer) => {
    const pos = nextCoords.get(layer.id);
    if (pos === undefined) return layer;
    return axis === 'horizontal' ? { ...layer, x: pos } : { ...layer, y: pos };
  });
}
