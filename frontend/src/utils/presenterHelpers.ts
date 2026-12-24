export type PresenterViewMode = 'standard' | 'presenter';

export interface PresenterStageMetrics {
  scale: number;
  stageW: number;
  stageH: number;
}

export interface PresenterMagicShortcut {
  key: string;
  label: string;
  description: string;
  accent: string;
}

export const PRESENTER_MAGIC_SHORTCUTS: PresenterMagicShortcut[] = [
  { key: 'C', label: 'Confetti', description: 'Celebrate with falling confetti', accent: '#F472B6' },
  { key: 'B', label: 'Blur', description: 'Blur the slide while speaking', accent: '#60A5FA' },
  { key: 'Q', label: 'Quiet', description: 'Show a calm "Shhh" pause overlay', accent: '#BCA6FF' },
  { key: 'O', label: 'Bubbles', description: 'Float translucent studio bubbles', accent: '#38BDF8' },
  { key: 'P', label: 'Draw Pen', description: 'Annotate directly over the slide', accent: '#9AF2C1' },
  { key: 'L', label: 'Laser', description: 'Glowing live laser pointer', accent: '#FF3B6B' },
  { key: '1–9', label: 'Timer', description: 'Start a 1–9 min countdown timer', accent: '#F4C56B' },
  { key: 'V', label: 'Presenter View', description: 'Split notes + Up Next preview', accent: '#34D399' },
  { key: 'G', label: 'All Slides', description: 'Open bottom slide thumbnail strip', accent: '#A78BFA' },
  { key: 'K', label: 'Blackout', description: 'Fade screen to dark pause', accent: '#94A3B8' },
];

export const PRESENTER_PEN_COLORS = [
  { id: 'coral', hex: '#FF4D6D', label: 'Coral Red' },
  { id: 'amber', hex: '#FACC15', label: 'Highlight Yellow' },
  { id: 'mint', hex: '#9AF2C1', label: 'Studio Mint' },
  { id: 'sky', hex: '#38BDF8', label: 'Electric Blue' },
  { id: 'white', hex: '#FFFFFF', label: 'Pure White' },
] as const;

export function computePresenterStageMetrics(
  viewportW: number,
  viewportH: number,
  slideW: number,
  slideH: number,
  viewMode: PresenterViewMode,
  showStrip: boolean
): PresenterStageMetrics {
  const safeW = Math.max(200, slideW || 1280);
  const safeH = Math.max(200, slideH || 720);

  if (viewMode === 'presenter') {
    const leftPaneW = Math.max(320, Math.round(viewportW * 0.64) - 44);
    const leftPaneH = Math.max(220, viewportH - 196);
    const scale = Math.min(leftPaneW / safeW, leftPaneH / safeH);
    return {
      scale,
      stageW: Math.round(safeW * scale),
      stageH: Math.round(safeH * scale),
    };
  }

  // Canva-style edge-to-edge cinema stage
  const availW = Math.max(320, viewportW - 36);
  const availH = Math.max(240, viewportH - (showStrip ? 184 : 44));
  const scale = Math.min(availW / safeW, availH / safeH);
  return {
    scale,
    stageW: Math.round(safeW * scale),
    stageH: Math.round(safeH * scale),
  };
}

export function resolveCountdownDigit(key: string): number | null {
  if (!/^[0-9]$/.test(key)) return null;
  const digit = Number(key);
  if (digit === 0) return 10; // 10 seconds quick timer
  return digit * 60; // 1..9 minutes just like Canva!
}

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ConfettiPiece {
  id: number;
  leftPct: number;
  delaySec: number;
  durationSec: number;
  color: string;
  width: number;
  height: number;
  rotateDeg: number;
}

const CONFETTI_COLORS = ['#9AF2C1', '#BCA6FF', '#F4C56B', '#FF4D6D', '#38BDF8', '#F97316', '#34D399'];

export function buildConfettiParticles(count = 42): ConfettiPiece[] {
  return Array.from({ length: count }, (_, idx) => {
    const seed = (idx * 37 + 13) % 100;
    return {
      id: idx,
      leftPct: (idx * (100 / count) + (seed % 7)) % 98,
      delaySec: Number(((seed % 18) * 0.045).toFixed(2)),
      durationSec: Number((2.1 + (seed % 14) * 0.12).toFixed(2)),
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      width: 7 + (idx % 5) * 2,
      height: 11 + ((idx + 2) % 4) * 3,
      rotateDeg: (idx * 47) % 360,
    };
  });
}

export interface BubblePiece {
  id: number;
  leftPct: number;
  sizePx: number;
  delaySec: number;
  durationSec: number;
}

export function buildBubbleParticles(count = 20): BubblePiece[] {
  return Array.from({ length: count }, (_, idx) => {
    const seed = (idx * 29 + 7) % 100;
    return {
      id: idx,
      leftPct: (idx * (100 / count) + (seed % 6)) % 94,
      sizePx: 26 + (idx % 5) * 14,
      delaySec: Number(((seed % 16) * 0.08).toFixed(2)),
      durationSec: Number((2.8 + (seed % 10) * 0.22).toFixed(2)),
    };
  });
}

export interface InkPoint {
  x: number;
  y: number;
}

export interface InkStroke {
  id: string;
  color: string;
  width: number;
  points: InkPoint[];
}

export function pointsToSvgPath(points: InkPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }
  return points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
}
