import { describe, expect, it, vi } from 'vitest';
import {
  composeGpuLayerTransform,
  computeSmartCanvasSnap,
  createDebouncedTask,
  createRafCoalescer,
} from './smoothMotion';

describe('smoothMotion', () => {
  it('composes GPU translate3d + rotate transforms without layout reflow', () => {
    expect(composeGpuLayerTransform(0, 0, 0)).toBe('');
    expect(composeGpuLayerTransform(0, 0, 45)).toBe('rotate(45deg)');
    expect(composeGpuLayerTransform(24.5, -12, 0)).toBe('translate3d(24.5px, -12px, 0)');
    expect(composeGpuLayerTransform(10, 20, -15)).toBe('translate3d(10px, 20px, 0) rotate(-15deg)');
  });

  it('snaps magnetically to canvas center, canvas edges, and sibling layer alignments', () => {
    const centerSnap = computeSmartCanvasSnap(588, 307, 100, 100, 1280, 720, []);
    expect(centerSnap.x).toBe(590);
    expect(centerSnap.y).toBe(310);
    expect(centerSnap.guideX).toBe(640);
    expect(centerSnap.guideY).toBe(360);

    const siblingSnap = computeSmartCanvasSnap(
      123,
      202,
      200,
      80,
      1280,
      720,
      [{ id: 's1', x: 120, y: 200, width: 300, height: 80 }]
    );
    expect(siblingSnap.x).toBe(120);
    expect(siblingSnap.y).toBe(200);
    expect(siblingSnap.guideX).toBe(120);
    expect(siblingSnap.guideY).toBe(240);
  });

  it('coalesces high-frequency events and debounces storage saves with flushNow support', () => {
    vi.useFakeTimers();
    const received: number[] = [];
    const coalescer = createRafCoalescer<number>((v) => received.push(v));
    coalescer.schedule(1);
    coalescer.schedule(2);
    coalescer.schedule(3);
    coalescer.flush();
    expect(received[received.length - 1]).toBe(3);

    let saves = 0;
    const saver = createDebouncedTask(() => {
      saves += 1;
    }, 300);
    saver.schedule();
    saver.schedule();
    saver.schedule();
    expect(saves).toBe(0);
    vi.advanceTimersByTime(310);
    expect(saves).toBe(1);

    saver.schedule();
    saver.flushNow();
    expect(saves).toBe(2);
    vi.useRealTimers();
  });
});
