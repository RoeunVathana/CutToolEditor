import { describe, expect, it } from 'vitest';
import {
  PRESENTER_MAGIC_SHORTCUTS,
  buildBubbleParticles,
  buildConfettiParticles,
  computePresenterStageMetrics,
  formatCountdownClock,
  pointsToSvgPath,
  resolveCountdownDigit,
} from './presenterHelpers';

describe('presenterHelpers', () => {
  it('scales slides edge-to-edge in standard cinema mode and fits cleanly in split presenter view', () => {
    const standard = computePresenterStageMetrics(1920, 1080, 1280, 720, 'standard', false);
    expect(standard.stageW).toBeGreaterThan(1700);
    expect(standard.stageH).toBeGreaterThan(950);

    const split = computePresenterStageMetrics(1920, 1080, 1280, 720, 'presenter', false);
    expect(split.stageW).toBeLessThan(standard.stageW);
    expect(split.stageW).toBeGreaterThan(900);
  });

  it('resolves Canva-style countdown digit keys (0=10s, 1..9=1..9 min) and formats MM:SS', () => {
    expect(resolveCountdownDigit('0')).toBe(10);
    expect(resolveCountdownDigit('1')).toBe(60);
    expect(resolveCountdownDigit('5')).toBe(300);
    expect(resolveCountdownDigit('x')).toBeNull();

    expect(formatCountdownClock(305)).toBe('05:05');
    expect(formatCountdownClock(0)).toBe('00:00');
  });

  it('generates deterministic confetti/bubbles particles and valid SVG ink paths', () => {
    const confetti = buildConfettiParticles(24);
    const bubbles = buildBubbleParticles(12);
    expect(confetti).toHaveLength(24);
    expect(bubbles).toHaveLength(12);
    expect(PRESENTER_MAGIC_SHORTCUTS.some((s) => s.key === 'C')).toBe(true);

    expect(pointsToSvgPath([])).toBe('');
    expect(pointsToSvgPath([{ x: 10, y: 20 }, { x: 45, y: 80 }])).toBe('M 10.0 20.0 L 45.0 80.0');
  });
});
