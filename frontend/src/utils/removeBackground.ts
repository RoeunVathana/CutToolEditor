export interface RemoveBgOptions {
  tolerance: number; // 5 - 120
  softness: number; // 0 - 60
  removeInterior: boolean;
  keyColorHex?: string; // If omitted, auto-samples from the 4 corners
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

/**
 * Pure RGBA pixel-matting background removal algorithm.
 * Uses border-seeded BFS flood fill by default so matching highlights inside the subject stay protected.
 */
export function removeBackgroundFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: RemoveBgOptions
): { removedPercent: number; sampledHex: string } {
  const totalPixels = width * height;
  if (totalPixels === 0) return { removedPercent: 0, sampledHex: '#ffffff' };

  let keyR: number;
  let keyG: number;
  let keyB: number;

  if (options.keyColorHex) {
    [keyR, keyG, keyB] = hexToRgb(options.keyColorHex);
  } else {
    // Average the 4 corner pixels to auto-detect background color
    const corners = [
      0,
      width - 1,
      (height - 1) * width,
      height * width - 1,
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const idx of corners) {
      const off = idx * 4;
      sr += data[off];
      sg += data[off + 1];
      sb += data[off + 2];
    }
    keyR = Math.round(sr / corners.length);
    keyG = Math.round(sg / corners.length);
    keyB = Math.round(sb / corners.length);
  }

  const sampledHex = rgbToHex(keyR, keyG, keyB);
  const tol = Math.max(5, options.tolerance);
  const soft = Math.max(0, options.softness);
  const maxDist = tol + soft;
  let removedCount = 0;

  if (options.removeInterior) {
    for (let i = 0; i < totalPixels; i++) {
      const off = i * 4;
      if (data[off + 3] === 0) continue;
      const dist = colorDistance(data[off], data[off + 1], data[off + 2], keyR, keyG, keyB);
      if (dist <= tol) {
        data[off + 3] = 0;
        removedCount++;
      } else if (soft > 0 && dist < maxDist) {
        const factor = (dist - tol) / soft;
        data[off + 3] = Math.round(data[off + 3] * factor);
      }
    }
    return {
      removedPercent: Math.round((removedCount / totalPixels) * 100),
      sampledHex,
    };
  }

  // Border-seeded BFS flood fill so interior subject pixels remain protected
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    visited[p] = 1;
    const off = p * 4;
    const dist = colorDistance(data[off], data[off + 1], data[off + 2], keyR, keyG, keyB);
    if (dist <= maxDist) {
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

  while (head < tail) {
    const p = queue[head++];
    const off = p * 4;
    const dist = colorDistance(data[off], data[off + 1], data[off + 2], keyR, keyG, keyB);

    if (dist <= tol) {
      data[off + 3] = 0;
      removedCount++;
    } else if (soft > 0 && dist < maxDist) {
      const factor = (dist - tol) / soft;
      data[off + 3] = Math.round(data[off + 3] * factor);
      // Do not propagate aggressively past soft feather edge
      continue;
    }

    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x < width - 1) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y < height - 1) tryEnqueue(x, y + 1);
  }

  return {
    removedPercent: Math.round((removedCount / totalPixels) * 100),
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

  // Cap processing dimension at 1024px for crisp, fast client-side matting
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
