export interface RemoveBgOptions {
  tolerance: number; // 5 - 120
  softness: number; // 0 - 60
  removeInterior: boolean;
  keyColorHex?: string; // If omitted, auto-detects dominant border colors
}

export interface RemoveBgResult {
  dataUrl: string;
  removedPercent: number;
  sampledHex: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleEdgePalette(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Array<[number, number, number]> {
  const samples: Array<[number, number, number]> = [];

  // Probe inward from top, left, right, and bottom edges to find the first opaque pixels
  // (handles rounded corners / transparent padding around cards & stickers)
  const stepX = Math.max(1, Math.floor(width / 16));
  const stepY = Math.max(1, Math.floor(height / 16));
  const maxProbeX = Math.max(1, Math.floor(width * 0.2));
  const maxProbeY = Math.max(1, Math.floor(height * 0.2));

  const pushIfOpaque = (x: number, y: number): boolean => {
    const off = (y * width + x) * 4;
    if (data[off + 3] > 200) {
      samples.push([data[off], data[off + 1], data[off + 2]]);
      return true;
    }
    return false;
  };

  // Top edge (most reliable background region even on portraits)
  for (let x = 0; x < width; x += stepX) {
    for (let d = 0; d < maxProbeY; d++) {
      if (pushIfOpaque(x, d)) break;
    }
  }
  // Left & Right upper-to-mid edges
  for (let y = 0; y < Math.floor(height * 0.75); y += stepY) {
    for (let d = 0; d < maxProbeX; d++) {
      if (pushIfOpaque(d, y)) break;
    }
    for (let d = 0; d < maxProbeX; d++) {
      if (pushIfOpaque(width - 1 - d, y)) break;
    }
  }

  if (samples.length === 0) return [[255, 255, 255]];

  // Cluster samples into up to 4 dominant edge colors (handles smooth gradients cleanly)
  const clusters: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (const [r, g, b] of samples) {
    let matched = false;
    for (const c of clusters) {
      if (colorDistance(r, g, b, c.r / c.count, c.g / c.count, c.b / c.count) < 36) {
        c.r += r;
        c.g += g;
        c.b += b;
        c.count += 1;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ r, g, b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  return clusters
    .slice(0, 4)
    .filter((c) => c.count >= Math.max(1, Math.floor(samples.length * 0.08)))
    .map((c) => [Math.round(c.r / c.count), Math.round(c.g / c.count), Math.round(c.b / c.count)]);
}

function minPaletteDistance(
  r: number,
  g: number,
  b: number,
  palette: Array<[number, number, number]>
): number {
  let best = Infinity;
  for (const [pr, pg, pb] of palette) {
    const d = colorDistance(r, g, b, pr, pg, pb);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Pure RGBA pixel-matting background removal algorithm.
 * Handles rounded-corner transparent borders and gradient backdrops while protecting foreground subjects.
 */
export function removeBackgroundFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: RemoveBgOptions
): { removedPercent: number; sampledHex: string } {
  const totalPixels = width * height;
  if (totalPixels === 0) return { removedPercent: 0, sampledHex: '#ffffff' };

  const palette: Array<[number, number, number]> = options.keyColorHex
    ? [hexToRgb(options.keyColorHex)]
    : sampleEdgePalette(data, width, height);

  const primary = palette[0] || [255, 255, 255];
  const sampledHex = rgbToHex(primary[0], primary[1], primary[2]);
  const tol = Math.max(5, options.tolerance);
  const soft = Math.max(0, options.softness);
  const maxDist = tol + soft;
  let removedCount = 0;
  let initiallyOpaque = 0;

  for (let i = 0; i < totalPixels; i++) {
    if (data[i * 4 + 3] > 20) initiallyOpaque++;
  }
  const denom = Math.max(1, initiallyOpaque);

  if (options.removeInterior) {
    for (let i = 0; i < totalPixels; i++) {
      const off = i * 4;
      if (data[off + 3] === 0) continue;
      const dist = minPaletteDistance(data[off], data[off + 1], data[off + 2], palette);
      if (dist <= tol) {
        data[off + 3] = 0;
        removedCount++;
      } else if (soft > 0 && dist < maxDist) {
        const factor = (dist - tol) / soft;
        data[off + 3] = Math.round(data[off + 3] * factor);
      }
    }
    return {
      removedPercent: Math.round((removedCount / denom) * 100),
      sampledHex,
    };
  }

  // Border-seeded BFS flood fill that also traverses transparent rounded-corner padding
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number, prevOff = -1) => {
    const p = y * width + x;
    if (visited[p]) return;
    const off = p * 4;
    const alpha = data[off + 3];

    // Walk freely through already-transparent margin pixels (e.g. rounded SVG corners)
    if (alpha < 20) {
      visited[p] = 1;
      queue[tail++] = p;
      return;
    }

    const dist = minPaletteDistance(data[off], data[off + 1], data[off + 2], palette);
    let matches = dist <= maxDist;

    // Gentle gradient continuation: if adjacent to an already-matched background pixel and close in color
    if (!matches && prevOff >= 0 && data[prevOff + 3] > 20) {
      const stepDist = colorDistance(
        data[off],
        data[off + 1],
        data[off + 2],
        data[prevOff],
        data[prevOff + 1],
        data[prevOff + 2]
      );
      if (stepDist <= 14 && dist <= maxDist * 1.45) {
        matches = true;
      }
    }

    if (matches) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  // Keep a read-only snapshot of original RGB for smooth neighbor gradient checks
  const origSnapshot = new Uint8ClampedArray(data);

  while (head < tail) {
    const p = queue[head++];
    const off = p * 4;
    const alpha = origSnapshot[off + 3];

    if (alpha >= 20) {
      const dist = minPaletteDistance(
        origSnapshot[off],
        origSnapshot[off + 1],
        origSnapshot[off + 2],
        palette
      );
      if (dist <= tol * 1.25) {
        data[off + 3] = 0;
        removedCount++;
      } else if (soft > 0 && dist < maxDist * 1.45) {
        const factor = Math.min(1, Math.max(0, (dist - tol) / Math.max(1, soft)));
        data[off + 3] = Math.round(alpha * factor);
        if (factor > 0.6) continue;
      } else {
        data[off + 3] = 0;
        removedCount++;
      }
    }

    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) tryEnqueue(x - 1, y, off);
    if (x < width - 1) tryEnqueue(x + 1, y, off);
    if (y > 0) tryEnqueue(x, y - 1, off);
    if (y < height - 1) tryEnqueue(x, y + 1, off);
  }

  return {
    removedPercent: Math.min(100, Math.round((removedCount / denom) * 100)),
    sampledHex,
  };
}

export async function removeImageBackground(
  imageSrc: string,
  options: RemoveBgOptions
): Promise<RemoveBgResult> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not load image for background removal.'));
    img.src = imageSrc;
  });

  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 400, img.naturalHeight || 400));
  const width = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 400) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const { removedPercent, sampledHex } = removeBackgroundFromRgba(
    imageData.data,
    width,
    height,
    options
  );
  ctx.putImageData(imageData, 0, 0);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    removedPercent,
    sampledHex,
  };
}
