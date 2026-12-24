export interface RafCoalescer<T> {
  schedule: (value: T) => void;
  flush: () => void;
  cancel: () => void;
}

/**
 * Coalesces high-frequency pointer/mousemove events (120–1000 Hz) so the handler
 * runs at most once per display frame (requestAnimationFrame) with the latest payload.
 */
export function createRafCoalescer<T>(onFrame: (value: T) => void): RafCoalescer<T> {
  let rafId: number | null = null;
  let hasPending = false;
  let latestValue: T | undefined;

  const invoke = () => {
    rafId = null;
    if (!hasPending) return;
    hasPending = false;
    onFrame(latestValue as T);
  };

  return {
    schedule(value: T) {
      latestValue = value;
      hasPending = true;
      if (rafId === null) {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          rafId = window.requestAnimationFrame(invoke);
        } else {
          invoke();
        }
      }
    },
    flush() {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (hasPending) {
        hasPending = false;
        onFrame(latestValue as T);
      }
    },
    cancel() {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      hasPending = false;
      latestValue = undefined;
    },
  };
}

/**
 * Builds a pure GPU-composited transform string (`translate3d` + `rotate`) so moving
 * elements never triggers CSS layout reflows on the main thread.
 */
export function composeGpuLayerTransform(dx: number, dy: number, rotationDeg = 0): string {
  const rx = Math.round(dx * 100) / 100;
  const ry = Math.round(dy * 100) / 100;
  if (rx === 0 && ry === 0) {
    return rotationDeg ? `rotate(${rotationDeg}deg)` : '';
  }
  return rotationDeg
    ? `translate3d(${rx}px, ${ry}px, 0) rotate(${rotationDeg}deg)`
    : `translate3d(${rx}px, ${ry}px, 0)`;
}

export interface SnapBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SmartSnapResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Fast Figma/Canva magnetic snapping to canvas center, canvas edges,
 * and sibling layer edges/centers during live 120fps drag.
 */
export function computeSmartCanvasSnap(
  rawX: number,
  rawY: number,
  layerW: number,
  layerH: number,
  canvasW: number,
  canvasH: number,
  siblings: SnapBox[],
  threshold = 7
): SmartSnapResult {
  let x = Math.round(rawX);
  let y = Math.round(rawY);
  let guideX: number | null = null;
  let guideY: number | null = null;

  const centerX = canvasW / 2;
  const centerY = canvasH / 2;

  // 1. Canvas center & edges (highest priority)
  const layerCX = x + layerW / 2;
  const layerCY = y + layerH / 2;

  if (Math.abs(layerCX - centerX) <= threshold) {
    x = Math.round(centerX - layerW / 2);
    guideX = centerX;
  } else if (Math.abs(x) <= threshold - 1) {
    x = 0;
    guideX = 0;
  } else if (Math.abs(x + layerW - canvasW) <= threshold - 1) {
    x = Math.round(canvasW - layerW);
    guideX = canvasW;
  }

  if (Math.abs(layerCY - centerY) <= threshold) {
    y = Math.round(centerY - layerH / 2);
    guideY = centerY;
  } else if (Math.abs(y) <= threshold - 1) {
    y = 0;
    guideY = 0;
  } else if (Math.abs(y + layerH - canvasH) <= threshold - 1) {
    y = Math.round(canvasH - layerH);
    guideY = canvasH;
  }

  // 2. Sibling edge/center alignment if not already snapped to canvas
  if (guideX === null || guideY === null) {
    for (let i = 0; i < siblings.length; i += 1) {
      const s = siblings[i];
      if (guideX === null) {
        const sCX = s.x + s.width / 2;
        if (Math.abs(x + layerW / 2 - sCX) <= threshold - 1) {
          x = Math.round(sCX - layerW / 2);
          guideX = sCX;
        } else if (Math.abs(x - s.x) <= threshold - 2) {
          x = Math.round(s.x);
          guideX = s.x;
        } else if (Math.abs(x + layerW - (s.x + s.width)) <= threshold - 2) {
          x = Math.round(s.x + s.width - layerW);
          guideX = s.x + s.width;
        }
      }
      if (guideY === null) {
        const sCY = s.y + s.height / 2;
        if (Math.abs(y + layerH / 2 - sCY) <= threshold - 1) {
          y = Math.round(sCY - layerH / 2);
          guideY = sCY;
        } else if (Math.abs(y - s.y) <= threshold - 2) {
          y = Math.round(s.y);
          guideY = s.y;
        } else if (Math.abs(y + layerH - (s.y + s.height)) <= threshold - 2) {
          y = Math.round(s.y + s.height - layerH);
          guideY = s.y + s.height;
        }
      }
      if (guideX !== null && guideY !== null) break;
    }
  }

  return { x, y, guideX, guideY };
}

export interface DebouncedTask {
  schedule: () => void;
  flushNow: () => void;
  cancel: () => void;
}

/**
 * Debounces expensive synchronous work (such as localStorage JSON serialization)
 * so UI drags & animations stay locked at 60–120fps, while guaranteeing flush on exit.
 */
export function createDebouncedTask(fn: () => void, delayMs = 320): DebouncedTask {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;

  return {
    schedule() {
      dirty = true;
      if (timerId !== null) clearTimeout(timerId);
      timerId = setTimeout(() => {
        timerId = null;
        if (dirty) {
          dirty = false;
          fn();
        }
      }, delayMs);
    },
    flushNow() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (dirty) {
        dirty = false;
        fn();
      }
    },
    cancel() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      dirty = false;
    },
  };
}
