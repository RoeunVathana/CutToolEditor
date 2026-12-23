export interface BrushPoint {
  x: number;
  y: number;
}

export interface BrushStrokeOptions {
  mode: 'erase' | 'restore';
  radius: number; // px in image coordinates
  hardness: number; // 0 (very soft) - 1 (hard crisp edge)
}

/**
 * Applies a continuous, gap-free interpolated circular brush stroke to RGBA pixel data.
 * - 'erase': smoothly lowers alpha to 0
 * - 'restore': restores original RGB & alpha from originalData
 */
export function applyBrushStroke(
  targetData: Uint8ClampedArray,
  originalData: Uint8ClampedArray,
  width: number,
  height: number,
  points: BrushPoint[],
  options: BrushStrokeOptions
): void {
  if (points.length === 0 || width <= 0 || height <= 0) return;

  const radius = Math.max(1, options.radius);
  const hardness = Math.max(0, Math.min(1, options.hardness));
  const innerRadius = radius * hardness;
  const rCeil = Math.ceil(radius);

  const stampAt = (cx: number, cy: number) => {
    const minX = Math.max(0, Math.floor(cx - rCeil));
    const maxX = Math.min(width - 1, Math.ceil(cx + rCeil));
    const minY = Math.max(0, Math.floor(cy - rCeil));
    const maxY = Math.min(height - 1, Math.ceil(cy + rCeil));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;

        let strength = 1;
        if (dist > innerRadius && radius > innerRadius) {
          const t = (dist - innerRadius) / (radius - innerRadius);
          // Smooth cosine falloff for natural feathered edges
          strength = 0.5 * (1 + Math.cos(Math.PI * t));
        }

        const off = (y * width + x) * 4;
        if (options.mode === 'erase') {
          const nextAlpha = Math.round(targetData[off + 3] * (1 - strength));
          targetData[off + 3] = Math.min(targetData[off + 3], nextAlpha);
        } else {
          const origA = originalData[off + 3];
          const curA = targetData[off + 3];
          const nextA = Math.round(curA + (origA - curA) * strength);
          targetData[off] = originalData[off];
          targetData[off + 1] = originalData[off + 1];
          targetData[off + 2] = originalData[off + 2];
          targetData[off + 3] = Math.max(curA, nextA);
        }
      }
    }
  };

  stampAt(points[0].x, points[0].y);
  const stepSpacing = Math.max(1, radius * 0.25);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(1, Math.ceil(dist / stepSpacing));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      stampAt(a.x + dx * t, a.y + dy * t);
    }
  }
}

export function isPointInPolygon(x: number, y: number, polygon: BrushPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Applies a user-drawn freehand lasso polygon mask to RGBA data:
 * - 'erase-inside': removes everything inside the drawn shape
 * - 'keep-inside': keeps ONLY what is inside the drawn shape (removes everything outside!)
 * - 'restore-inside': restores original pixels inside the drawn shape
 */
export function applyLassoMask(
  targetData: Uint8ClampedArray,
  originalData: Uint8ClampedArray,
  width: number,
  height: number,
  polygon: BrushPoint[],
  mode: 'erase-inside' | 'keep-inside' | 'restore-inside'
): void {
  if (polygon.length < 3 || width <= 0 || height <= 0) return;

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (const pt of polygon) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const startX = mode === 'keep-inside' ? 0 : Math.max(0, Math.floor(minX));
  const endX = mode === 'keep-inside' ? width - 1 : Math.min(width - 1, Math.ceil(maxX));
  const startY = mode === 'keep-inside' ? 0 : Math.max(0, Math.floor(minY));
  const endY = mode === 'keep-inside' ? height - 1 : Math.min(height - 1, Math.ceil(maxY));

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const inside = isPointInPolygon(x + 0.5, y + 0.5, polygon);
      const off = (y * width + x) * 4;
      if (mode === 'erase-inside' && inside) {
        targetData[off + 3] = 0;
      } else if (mode === 'keep-inside' && !inside) {
        targetData[off + 3] = 0;
      } else if (mode === 'restore-inside' && inside) {
        targetData[off] = originalData[off];
        targetData[off + 1] = originalData[off + 1];
        targetData[off + 2] = originalData[off + 2];
        targetData[off + 3] = originalData[off + 3];
      }
    }
  }
}

/**
 * Magic Click / Flood Erase: clicks a single spot (e.g. inside letter O or A)
 * and erases only that connected color region with smooth feathered edges.
 */
export function applyMagicClickErase(
  targetData: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  tolerance = 36
): number {
  const sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const seedOff = (sy * width + sx) * 4;
  if (targetData[seedOff + 3] < 20) return 0;

  const sr = targetData[seedOff];
  const sg = targetData[seedOff + 1];
  const sb = targetData[seedOff + 2];
  const tol = Math.max(5, tolerance);
  const soft = Math.round(tol * 0.5);
  const maxDist = tol + soft;

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const startIdx = sy * width + sx;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;
  let erased = 0;

  const colorDist = (off: number) => {
    const dr = targetData[off] - sr;
    const dg = targetData[off + 1] - sg;
    const db = targetData[off + 2] - sb;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  while (head < tail) {
    const idx = queue[head++];
    const off = idx * 4;
    if (targetData[off + 3] < 20) continue;

    const d = colorDist(off);
    if (d <= tol) {
      targetData[off + 3] = 0;
      erased++;
    } else if (d < maxDist) {
      const f = (d - tol) / Math.max(1, soft);
      targetData[off + 3] = Math.round(targetData[off + 3] * f);
      erased++;
      continue;
    } else {
      continue;
    }

    const x = idx % width;
    const y = (idx - x) / width;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < width - 1 ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y < height - 1 ? idx + width : -1,
    ];
    for (const n of neighbors) {
      if (n >= 0 && !visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  return erased;
}
