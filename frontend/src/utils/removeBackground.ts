export interface RemoveBgOptions {
  tolerance: number; // 5 - 120
  softness: number; // 0 - 60
  removeInterior: boolean;
  keyColorHex?: string; // If omitted, auto-detects dominant border colors
  defringe?: boolean; // Un-mix background color spill from semi-transparent & border edges (default true)
  edgeSmooth?: boolean; // Despeckle + anti-alias boundary alpha (default true)
  edgeChoke?: number; // 0 - 2 px subtle shrink on foreground border to remove JPEG fringe
  trimTransparent?: boolean; // Auto-crop empty transparent padding around cutout
}

export interface RemoveBgResult {
  dataUrl: string;
  removedPercent: number;
  sampledHex: string;
  engine: 'ai-neural' | 'studio-matte';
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

/**
 * Perceptual Redmean color distance (normalized to ~0-441 range like RGB Euclidean)
 * Matches human visual perception much better on skin tones, gold, stone, and shadows.
 */
function perceptualDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const wR = 2 + rMean / 256;
  const wG = 4;
  const wB = 2 + (255 - rMean) / 256;
  return Math.sqrt((wR * dr * dr + wG * dg * dg + wB * db * db) / 3);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleEdgePalette(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Array<[number, number, number]> {
  const samples: Array<[number, number, number]> = [];
  const stepX = Math.max(1, Math.floor(width / 20));
  const stepY = Math.max(1, Math.floor(height / 20));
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

  for (let x = 0; x < width; x += stepX) {
    for (let d = 0; d < maxProbeY; d++) {
      if (pushIfOpaque(x, d)) break;
    }
    for (let d = 0; d < maxProbeY; d++) {
      if (pushIfOpaque(x, height - 1 - d)) break;
    }
  }
  for (let y = 0; y < height; y += stepY) {
    for (let d = 0; d < maxProbeX; d++) {
      if (pushIfOpaque(d, y)) break;
    }
    for (let d = 0; d < maxProbeX; d++) {
      if (pushIfOpaque(width - 1 - d, y)) break;
    }
  }

  if (samples.length === 0) return [[255, 255, 255]];

  const clusters: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (const [r, g, b] of samples) {
    let matched = false;
    for (const c of clusters) {
      if (perceptualDistance(r, g, b, c.r / c.count, c.g / c.count, c.b / c.count) < 34) {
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

function closestPaletteMatch(
  r: number,
  g: number,
  b: number,
  palette: Array<[number, number, number]>
): { dist: number; color: [number, number, number] } {
  let bestDist = Infinity;
  let bestColor: [number, number, number] = palette[0] || [255, 255, 255];
  for (const c of palette) {
    const d = perceptualDistance(r, g, b, c[0], c[1], c[2]);
    if (d < bestDist) {
      bestDist = d;
      bestColor = c;
    }
  }
  return { dist: bestDist, color: bestColor };
}

/**
 * Removes isolated 1px speckles & softly anti-aliases only boundary pixels
 * so interior crisp details remain razor sharp.
 */
function smoothAndDespeckleAlpha(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  edgeChoke: number
): void {
  if (width < 5 || height < 5) return;
  const total = width * height;
  const alphaIn = new Uint8Array(total);
  for (let i = 0; i < total; i++) alphaIn[i] = data[i * 4 + 3];

  // 1. Optional morphological choke (erodes 1-2px of JPEG fringe on border pixels)
  const working = new Uint8Array(alphaIn);
  for (let step = 0; step < Math.min(2, Math.max(0, Math.round(edgeChoke))); step++) {
    const prev = new Uint8Array(working);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (prev[idx] === 0) continue;
        const minN = Math.min(
          prev[idx - 1],
          prev[idx + 1],
          prev[idx - width],
          prev[idx + width]
        );
        if (minN < 180) {
          working[idx] = Math.round(prev[idx] * 0.25 + minN * 0.75);
        }
      }
    }
  }

  // 2. Despeckle isolated stray foreground dots + 3x3 Gaussian anti-alias strictly on edge band
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const a = working[idx];

      const n0 = working[idx - width - 1];
      const n1 = working[idx - width];
      const n2 = working[idx - width + 1];
      const n3 = working[idx - 1];
      const n5 = working[idx + 1];
      const n6 = working[idx + width - 1];
      const n7 = working[idx + width];
      const n8 = working[idx + width + 1];

      const transparentNeighbors =
        (n0 < 24 ? 1 : 0) +
        (n1 < 24 ? 1 : 0) +
        (n2 < 24 ? 1 : 0) +
        (n3 < 24 ? 1 : 0) +
        (n5 < 24 ? 1 : 0) +
        (n6 < 24 ? 1 : 0) +
        (n7 < 24 ? 1 : 0) +
        (n8 < 24 ? 1 : 0);

      // Kill isolated 1-2px speckles floating in removed background
      if (a > 0 && transparentNeighbors >= 7) {
        data[idx * 4 + 3] = 0;
        continue;
      }

      // Only smooth pixels along the actual alpha boundary (touching transparency or semi-transparent)
      if ((a > 0 && a < 255) || (a === 255 && transparentNeighbors >= 1)) {
        const blurred =
          (n0 + n2 + n6 + n8 + 2 * (n1 + n3 + n5 + n7) + 4 * a) / 16;
        // Blend slightly toward Gaussian alpha for silky anti-aliased silhouettes
        data[idx * 4 + 3] = Math.round(a * 0.45 + blurred * 0.55);
      } else {
        data[idx * 4 + 3] = a;
      }
    }
  }
}

/**
 * Color Decontamination (Defringing):
 * Un-mixes background color B from semi-transparent edge pixels (F = (C - (1-a)B) / a)
 * and suppresses dark/blue color spill on 1px halo pixels bordering transparency.
 */
function defringeEdges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  palette: Array<[number, number, number]>
): void {
  const snapshot = new Uint8ClampedArray(data);
  const bg = palette[0] || [0, 0, 0];

  const isOpaqueInterior = (px: number, py: number): boolean => {
    if (px <= 0 || px >= width - 1 || py <= 0 || py >= height - 1) return false;
    const pIdx = py * width + px;
    if (snapshot[pIdx * 4 + 3] < 245) return false;
    return (
      snapshot[(pIdx - 1) * 4 + 3] >= 245 &&
      snapshot[(pIdx + 1) * 4 + 3] >= 245 &&
      snapshot[(pIdx - width) * 4 + 3] >= 245 &&
      snapshot[(pIdx + width) * 4 + 3] >= 245
    );
  };

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const off = idx * 4;
      const aByte = snapshot[off + 3];
      if (aByte === 0) continue;

      const touchesTransparent =
        snapshot[(idx - 1) * 4 + 3] < 60 ||
        snapshot[(idx + 1) * 4 + 3] < 60 ||
        snapshot[(idx - width) * 4 + 3] < 60 ||
        snapshot[(idx + width) * 4 + 3] < 60;

      if (aByte < 245 || touchesTransparent) {
        // Sample ONLY true non-fringe interior foreground pixels (not touching transparency)
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (!isOpaqueInterior(nx, ny)) continue;
            const nOff = (ny * width + nx) * 4;
            const m = closestPaletteMatch(
              snapshot[nOff],
              snapshot[nOff + 1],
              snapshot[nOff + 2],
              palette
            );
            if (m.dist > 38) {
              sumR += snapshot[nOff];
              sumG += snapshot[nOff + 1];
              sumB += snapshot[nOff + 2];
              count++;
            }
          }
        }

        if (count > 0) {
          const cleanR = sumR / count;
          const cleanG = sumG / count;
          const cleanB = sumB / count;
          const curDist = closestPaletteMatch(
            snapshot[off],
            snapshot[off + 1],
            snapshot[off + 2],
            palette
          ).dist;
          // Stronger decontamination when edge pixel is semi-transparent or close to bg halo color
          const blend = aByte < 220 ? 0.9 : curDist < 110 ? 0.72 : 0.42;
          data[off] = Math.round(snapshot[off] * (1 - blend) + cleanR * blend);
          data[off + 1] = Math.round(snapshot[off + 1] * (1 - blend) + cleanG * blend);
          data[off + 2] = Math.round(snapshot[off + 2] * (1 - blend) + cleanB * blend);
        } else if (aByte >= 25 && aByte < 245) {
          // Exact alpha un-premultiplication against closest background color
          const alpha = aByte / 255;
          const match = closestPaletteMatch(
            snapshot[off],
            snapshot[off + 1],
            snapshot[off + 2],
            palette
          );
          const bCol = match.color || bg;
          data[off] = Math.max(0, Math.min(255, Math.round((snapshot[off] - (1 - alpha) * bCol[0]) / alpha)));
          data[off + 1] = Math.max(
            0,
            Math.min(255, Math.round((snapshot[off + 1] - (1 - alpha) * bCol[1]) / alpha))
          );
          data[off + 2] = Math.max(
            0,
            Math.min(255, Math.round((snapshot[off + 2] - (1 - alpha) * bCol[2]) / alpha))
          );
        }
      }
    }
  }
}

/**
 * Studio-grade RGBA pixel-matting background removal algorithm.
 * Features perceptual color distance, smoothstep alpha matting, edge decontamination (defringing),
 * speckle cleanup, gradient continuation, and optional interior hole removal (inside letters like O, A, R).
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
  const doDefringe = options.defringe !== false;
  const doSmooth = options.edgeSmooth !== false && width >= 12 && height >= 12;
  const edgeChoke = options.edgeChoke ?? 0;

  let initiallyOpaque = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (data[i * 4 + 3] > 20) initiallyOpaque++;
  }
  const denom = Math.max(1, initiallyOpaque);

  if (options.removeInterior) {
    for (let i = 0; i < totalPixels; i++) {
      const off = i * 4;
      const alpha = data[off + 3];
      if (alpha === 0) continue;
      const { dist } = closestPaletteMatch(data[off], data[off + 1], data[off + 2], palette);
      if (dist <= tol) {
        data[off + 3] = 0;
      } else if (soft > 0 && dist < maxDist) {
        const factor = smoothstep(tol, maxDist, dist);
        data[off + 3] = Math.round(alpha * factor);
      }
    }
  } else {
    // Border-seeded BFS flood fill that also traverses transparent rounded-corner padding
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;
    const origSnapshot = new Uint8ClampedArray(data);

    const tryEnqueue = (x: number, y: number, prevOff = -1) => {
      const p = y * width + x;
      if (visited[p]) return;
      const off = p * 4;
      const alpha = origSnapshot[off + 3];

      if (alpha < 20) {
        visited[p] = 1;
        queue[tail++] = p;
        return;
      }

      const { dist } = closestPaletteMatch(
        origSnapshot[off],
        origSnapshot[off + 1],
        origSnapshot[off + 2],
        palette
      );
      let matches = dist <= maxDist;

      // Gentle gradient continuation for studio backdrops
      if (!matches && prevOff >= 0 && origSnapshot[prevOff + 3] > 20) {
        const stepDist = perceptualDistance(
          origSnapshot[off],
          origSnapshot[off + 1],
          origSnapshot[off + 2],
          origSnapshot[prevOff],
          origSnapshot[prevOff + 1],
          origSnapshot[prevOff + 2]
        );
        if (stepDist <= 13 && dist <= maxDist * 1.4) {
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

    while (head < tail) {
      const p = queue[head++];
      const off = p * 4;
      const alpha = origSnapshot[off + 3];

      if (alpha >= 20) {
        const { dist } = closestPaletteMatch(
          origSnapshot[off],
          origSnapshot[off + 1],
          origSnapshot[off + 2],
          palette
        );
        if (dist <= tol * 1.15) {
          data[off + 3] = 0;
        } else if (soft > 0 && dist < maxDist * 1.4) {
          const factor = smoothstep(tol, maxDist * 1.35, dist);
          data[off + 3] = Math.round(alpha * factor);
          if (factor > 0.55) continue;
        } else {
          data[off + 3] = 0;
        }
      }

      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) tryEnqueue(x - 1, y, off);
      if (x < width - 1) tryEnqueue(x + 1, y, off);
      if (y > 0) tryEnqueue(x, y - 1, off);
      if (y < height - 1) tryEnqueue(x, y + 1, off);
    }
  }

  // Post-processing: smooth edges, remove stray speckles, and defringe halos
  if (doSmooth) {
    smoothAndDespeckleAlpha(data, width, height, edgeChoke);
  }
  if (doDefringe && width >= 6 && height >= 6) {
    defringeEdges(data, width, height, palette);
  }

  let removedCount = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (data[i * 4 + 3] < 20) removedCount++;
  }
  const newlyRemoved = Math.max(0, removedCount - (totalPixels - initiallyOpaque));

  return {
    removedPercent: Math.min(100, Math.round((newlyRemoved / denom) * 100)),
    sampledHex,
  };
}

function cropTransparentPadding(
  sourceCanvas: HTMLCanvasElement,
  padding = 8
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return sourceCanvas;
  const img = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (img[(y * w + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found) return sourceCanvas;
  const sx = Math.max(0, minX - padding);
  const sy = Math.max(0, minY - padding);
  const sw = Math.min(w - sx, maxX - minX + 1 + padding * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + padding * 2);

  if (sw >= w * 0.92 && sh >= h * 0.92) return sourceCanvas;

  const out = document.createElement('canvas');
  out.width = Math.max(1, sw);
  out.height = Math.max(1, sh);
  const outCtx = out.getContext('2d');
  if (!outCtx) return sourceCanvas;
  outCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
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

  const maxDim = 1280;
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

  const finalCanvas = options.trimTransparent ? cropTransparentPadding(canvas) : canvas;

  return {
    dataUrl: finalCanvas.toDataURL('image/png'),
    removedPercent,
    sampledHex,
    engine: 'studio-matte',
  };
}

/**
 * True AI Neural Segmentation (@imgly/background-removal via ONNX/WASM in browser).
 * Produces Photoshop / remove.bg-grade hair, portrait, and complex scene cutouts.
 */
export async function removeImageBackgroundAI(
  imageSrc: string,
  onProgress?: (status: string, percent: number) => void,
  trimTransparent = false
): Promise<RemoveBgResult> {
  onProgress?.('Loading AI cutout engine…', 10);
  const { removeBackground } = await import('@imgly/background-removal');

  const blob = await removeBackground(imageSrc, {
    model: 'isnet_fp16',
    output: { format: 'image/png', quality: 0.95 },
    progress: (key, current, total) => {
      if (total > 0) {
        const pct = Math.min(95, Math.max(12, Math.round((current / total) * 100)));
        const label = key.includes('fetch') ? 'Downloading AI model (cached after 1st run)…' : 'AI segmenting subject…';
        onProgress?.(label, pct);
      }
    },
  });

  onProgress?.('Refining transparent edges…', 96);

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to encode AI cutout PNG.'));
    reader.readAsDataURL(blob);
  });

  if (!trimTransparent) {
    return {
      dataUrl: rawDataUrl,
      removedPercent: 100,
      sampledHex: 'AI Neural',
      engine: 'ai-neural',
    };
  }

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to post-process AI cutout.'));
    img.src = rawDataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 400;
  canvas.height = img.naturalHeight || 400;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0);
    const trimmed = cropTransparentPadding(canvas);
    return {
      dataUrl: trimmed.toDataURL('image/png'),
      removedPercent: 100,
      sampledHex: 'AI Neural',
      engine: 'ai-neural',
    };
  }

  return {
    dataUrl: rawDataUrl,
    removedPercent: 100,
    sampledHex: 'AI Neural',
    engine: 'ai-neural',
  };
}
