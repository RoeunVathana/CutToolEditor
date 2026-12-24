import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Component,
  Copy,
  Crop,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  Maximize,
  MessageSquare,
  Paintbrush,
  Palette,
  RotateCw,
  ScanSearch,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { CanvasLayer, CommentPin, ToolId } from '../../types/studio';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { getMaskClipPath } from '../../utils/editorCutterHelpers';
import { stepZoom } from '../../utils/zoomHelpers';
import { isTextInputTarget } from '../../utils/keyboardHelpers';
import {
  composeGpuLayerTransform,
  computeSmartCanvasSnap,
  createRafCoalescer,
  type SnapBox,
} from '../../utils/smoothMotion';
import { computeResponsiveStagePadding } from '../../utils/responsiveLayout';

export type LayerContextAction =
  | 'duplicate'
  | 'lock'
  | 'hide'
  | 'forward'
  | 'backward'
  | 'flip-x'
  | 'flip-y'
  | 'rotate-90'
  | 'fit-canvas'
  | 'zoom-selection'
  | 'remove-bg'
  | 'draw-remove-bg'
  | 'crop-image'
  | 'copy-style'
  | 'paste-style'
  | 'save-component'
  | 'delete';

interface StudioCanvasProps {
  width: number;
  height: number;
  pageName?: string;
  background: string;
  layers: CanvasLayer[];
  comments: CommentPin[];
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  zoom: number;
  zoomDirection?: 'in' | 'out';
  panOffset?: { x: number; y: number };
  penColor?: string;
  penStrokeWidth?: number;
  showGrid: boolean;
  showRulers?: boolean;
  previewMode: boolean;
  activeTool: ToolId;
  onZoomChange?: (nextZoom: number) => void;
  onPanOffsetChange?: (next: { x: number; y: number }) => void;
  onPenStrokeComplete?: (stroke: {
    x: number;
    y: number;
    width: number;
    height: number;
    pathData: string;
    stroke: string;
    strokeWidth: number;
  }) => void;
  onViewportSizeChange?: (w: number, h: number) => void;
  onSelectLayer: (id: string | null, shiftKey?: boolean) => void;
  onSelectMultipleLayers?: (ids: string[]) => void;
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commitHistory?: boolean) => void;
  onMoveMultipleLayers?: (ids: string[], dx: number, dy: number) => void;
  onCanvasToolClick: (x: number, y: number) => void;
  onClickCommentPin?: (commentId: string) => void;
  onDropExternalImageFile?: (file: File, x: number, y: number) => void;
  onDropExternalFiles?: (files: File[], x: number, y: number) => void;
  onLayerContextAction?: (layerId: string, action: LayerContextAction) => void;
  onLockedNotice?: (layerName: string) => void;
  onQuickAdd?: (kind: 'text' | 'image' | 'shape') => void;
  onAltDuplicateDrop?: (layerId: string, nextX: number, nextY: number) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const SHADOW_CSS: Record<NonNullable<CanvasLayer['shadow']>, string> = {
  none: 'none',
  soft: '0 10px 26px rgba(0, 0, 0, 0.28)',
  elevated: '0 22px 48px rgba(0, 0, 0, 0.48), 0 6px 14px rgba(0, 0, 0, 0.24)',
  glow: '0 0 28px rgba(154, 242, 193, 0.55), 0 8px 24px rgba(188, 166, 255, 0.35)',
};

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  width,
  height,
  pageName,
  background,
  layers,
  comments,
  selectedLayerId,
  selectedLayerIds = [],
  zoom,
  zoomDirection = 'in',
  panOffset = { x: 0, y: 0 },
  penColor = '#9AF2C1',
  penStrokeWidth = 5,
  showGrid,
  showRulers = false,
  previewMode,
  activeTool,
  onZoomChange,
  onPanOffsetChange,
  onPenStrokeComplete,
  onViewportSizeChange,
  onSelectLayer,
  onSelectMultipleLayers,
  onUpdateLayer,
  onMoveMultipleLayers,
  onCanvasToolClick,
  onClickCommentPin,
  onDropExternalImageFile,
  onDropExternalFiles,
  onLayerContextAction,
  onLockedNotice,
  onQuickAdd,
  onAltDuplicateDrop,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const layerNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const vGuideRef = useRef<HTMLDivElement | null>(null);
  const hGuideRef = useRef<HTMLDivElement | null>(null);
  const gpuHudRef = useRef<HTMLDivElement | null>(null);
  const updateLayerRef = useRef(onUpdateLayer);
  const moveMultiRef = useRef(onMoveMultipleLayers);
  const selectMultiRef = useRef(onSelectMultipleLayers);
  const altDupRef = useRef(onAltDuplicateDrop);
  const zoomRef = useRef(zoom);
  const onZoomChangeRef = useRef(onZoomChange);
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isDragFileOver, setIsDragFileOver] = useState(false);
  const [isGpuInteracting, setIsGpuInteracting] = useState(false);
  const [stageViewportW, setStageViewportW] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [livePenPoints, setLivePenPoints] = useState<Array<{ x: number; y: number }>>([]);
  const panOffsetRef = useRef(panOffset);

  const updateGpuGuide = (
    el: HTMLDivElement | null,
    axis: 'x' | 'y',
    pos: number | null
  ) => {
    if (!el) return;
    if (pos === null) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    if (axis === 'x') {
      el.style.transform = `translate3d(${pos}px, 0, 0)`;
    } else {
      el.style.transform = `translate3d(0, ${pos}px, 0)`;
    }
  };

  const updateGpuHud = (text: string | null) => {
    const el = gpuHudRef.current;
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      return;
    }
    el.textContent = text;
    el.style.display = 'block';
  };

  useEffect(() => {
    panOffsetRef.current = panOffset;
  }, [panOffset]);

  useEffect(() => {
    updateLayerRef.current = onUpdateLayer;
    moveMultiRef.current = onMoveMultipleLayers;
    selectMultiRef.current = onSelectMultipleLayers;
    altDupRef.current = onAltDuplicateDrop;
    zoomRef.current = zoom;
    onZoomChangeRef.current = onZoomChange;
  }, [onUpdateLayer, onMoveMultipleLayers, onSelectMultipleLayers, onAltDuplicateDrop, zoom, onZoomChange]);

  // Measure viewport so Fit-to-Screen, Zoom-to-Selection & responsive padding calculate accurately
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const report = () => {
      setStageViewportW(el.clientWidth || window.innerWidth);
      onViewportSizeChange?.(el.clientWidth, el.clientHeight);
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onViewportSizeChange]);

  // Smooth Ctrl / Cmd / Alt + Mouse Wheel & Trackpad Pinch Zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey) return;
      e.preventDefault();
      const cb = onZoomChangeRef.current;
      if (!cb) return;
      const factor = Math.abs(e.deltaY) < 25 ? 1.08 : 1.15;
      const next = stepZoom(zoomRef.current, e.deltaY < 0 ? 'in' : 'out', factor);
      cb(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltPressed(true);
      if (e.code === 'Space' && !isTextInputTarget(e.target)) {
        setSpacePressed(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltPressed(false);
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const canPanNow = spacePressed || activeTool === 'hand';

  const startPan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPanNow && e.button !== 1) return;
    e.preventDefault();
    setIsPanning(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const origPan = { ...panOffsetRef.current };
    let latestPan = origPan;
    const stageEl = stageFrameRef.current;
    if (stageEl) stageEl.style.willChange = 'transform';

    const raf = createRafCoalescer<{ x: number; y: number }>((next) => {
      if (stageEl) {
        stageEl.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
      } else {
        onPanOffsetChange?.(next);
      }
    });

    const onMove = (ev: PointerEvent) => {
      latestPan = {
        x: Math.round(origPan.x + (ev.clientX - startX)),
        y: Math.round(origPan.y + (ev.clientY - startY)),
      };
      raf.schedule(latestPan);
    };
    const onUp = () => {
      raf.flush();
      raf.cancel();
      if (stageEl) stageEl.style.willChange = '';
      setIsPanning(false);
      onPanOffsetChange?.(latestPan);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startPenDraw = (e: React.PointerEvent<HTMLDivElement>) => {
    if (previewMode || activeTool !== 'pen' || e.button !== 0 || !boardRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = boardRef.current.getBoundingClientRect();
    const toPt = (ev: { clientX: number; clientY: number }) => ({
      x: Math.round((ev.clientX - rect.left) / zoom),
      y: Math.round((ev.clientY - rect.top) / zoom),
    });
    const pts = [toPt(e)];
    setLivePenPoints([...pts]);
    const raf = createRafCoalescer<Array<{ x: number; y: number }>>((snapshot) => {
      setLivePenPoints(snapshot);
    });

    const onMove = (ev: PointerEvent) => {
      const p = toPt(ev);
      const last = pts[pts.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) >= 3) {
        pts.push(p);
        raf.schedule([...pts]);
      }
    };

    const onUp = () => {
      raf.cancel();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setLivePenPoints([]);
      if (pts.length < 2 || !onPenStrokeComplete) return;
      const pad = Math.max(8, penStrokeWidth * 2);
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs) - pad;
      const minY = Math.min(...ys) - pad;
      const maxX = Math.max(...xs) + pad;
      const maxY = Math.max(...ys) + pad;
      const bw = Math.max(24, maxX - minX);
      const bh = Math.max(24, maxY - minY);
      const pathData = pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x - minX} ${p.y - minY}`)
        .join(' ');
      onPenStrokeComplete({
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.round(bw),
        height: Math.round(bh),
        pathData,
        stroke: penColor,
        strokeWidth: penStrokeWidth,
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; layerId: string } | null>(
    null
  );
  const [marquee, setMarquee] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const suppressBoardClickRef = useRef(false);

  const startMarqueeSelect = (e: React.PointerEvent<HTMLDivElement>) => {
    if (previewMode || canPanNow || activeTool !== 'select' || e.button !== 0) return;
    if (e.target !== boardRef.current || !boardRef.current) return;
    e.preventDefault();
    const rect = boardRef.current.getBoundingClientRect();
    const startX = (e.clientX - rect.left) / zoom;
    const startY = (e.clientY - rect.top) / zoom;
    let currentBox = { x1: startX, y1: startY, x2: startX, y2: startY };
    let moved = false;
    const raf = createRafCoalescer<{ x1: number; y1: number; x2: number; y2: number }>((box) => {
      setMarquee(box);
    });

    const onMove = (ev: PointerEvent) => {
      const curX = (ev.clientX - rect.left) / zoom;
      const curY = (ev.clientY - rect.top) / zoom;
      if (Math.abs(curX - startX) > 4 || Math.abs(curY - startY) > 4) moved = true;
      currentBox = { x1: startX, y1: startY, x2: curX, y2: curY };
      if (moved) raf.schedule(currentBox);
    };

    const onUp = () => {
      raf.cancel();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setMarquee(null);
      if (!moved) return;
      suppressBoardClickRef.current = true;
      const minX = Math.min(currentBox.x1, currentBox.x2);
      const maxX = Math.max(currentBox.x1, currentBox.x2);
      const minY = Math.min(currentBox.y1, currentBox.y2);
      const maxY = Math.max(currentBox.y1, currentBox.y2);
      const hits = layers
        .filter(
          (l) =>
            l.visible &&
            l.x + l.width >= minX &&
            l.x <= maxX &&
            l.y + l.height >= minY &&
            l.y <= maxY
        )
        .map((l) => l.id);
      if (hits.length > 0 && selectMultiRef.current) {
        selectMultiRef.current(hits);
      } else {
        onSelectLayer(null);
      }
      setTimeout(() => {
        suppressBoardClickRef.current = false;
      }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startDrag = (e: React.PointerEvent, layer: CanvasLayer) => {
    if (previewMode || editingTextId === layer.id || canPanNow || activeTool === 'zoom') return;
    if (layer.locked) {
      e.stopPropagation();
      onSelectLayer(layer.id, false);
      onLockedNotice?.(layer.name);
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const isGroupDrag =
      !e.altKey && selectedLayerIds.length > 1 && selectedLayerIds.includes(layer.id);
    if (!isGroupDrag) {
      onSelectLayer(layer.id, false);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = layer.x;
    const origY = layer.y;
    const origRot = layer.rotation || 0;
    const isAltDuplicate = e.altKey;
    const groupIds = isGroupDrag ? [...selectedLayerIds] : [layer.id];
    const groupEntries = groupIds
      .map((id) => {
        const l = layers.find((item) => item.id === id);
        return l && !l.locked
          ? { id, rot: l.rotation || 0, node: layerNodesRef.current.get(id) || null }
          : null;
      })
      .filter((x): x is { id: string; rot: number; node: HTMLDivElement | null } => x !== null);

    // Pre-collect sibling boxes once for ultra-fast magnetic alignment guides
    const siblingBoxes: SnapBox[] = isGroupDrag
      ? []
      : layers
          .filter((l) => l.visible && l.id !== layer.id)
          .map((l) => ({ id: l.id, x: l.x, y: l.y, width: l.width, height: l.height }));

    let latestPos = { x: origX, y: origY };
    let latestDelta = { dx: 0, dy: 0 };
    let didMove = false;
    let activatedGpu = false;

    const raf = createRafCoalescer<{ clientX: number; clientY: number; altKey: boolean }>(
      ({ clientX, clientY, altKey }) => {
        const dx = (clientX - startX) / zoom;
        const dy = (clientY - startY) / zoom;
        if (!didMove && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return;
        if (!didMove) {
          didMove = true;
          activatedGpu = true;
          setIsGpuInteracting(true);
          groupEntries.forEach((entry) => {
            if (entry.node) entry.node.style.willChange = 'transform';
          });
        }

        if (isGroupDrag) {
          const rdx = Math.round(dx);
          const rdy = Math.round(dy);
          latestDelta = { dx: rdx, dy: rdy };
          groupEntries.forEach((entry) => {
            if (entry.node) {
              entry.node.style.transform = composeGpuLayerTransform(rdx, rdy, entry.rot);
            }
          });
          updateGpuHud(`Move ${groupEntries.length} layers · ΔX ${rdx}  ΔY ${rdy}`);
          return;
        }

        // Hold Alt/Option to bypass magnetic snap only when not alt-duplicating; otherwise snap smoothly
        const snap = computeSmartCanvasSnap(
          origX + dx,
          origY + dy,
          layer.width,
          layer.height,
          width,
          height,
          siblingBoxes,
          altKey ? 0 : 7
        );
        latestPos = { x: snap.x, y: snap.y };
        const appliedDx = snap.x - origX;
        const appliedDy = snap.y - origY;

        const targetNode = layerNodesRef.current.get(layer.id);
        if (targetNode) {
          targetNode.style.transform = composeGpuLayerTransform(appliedDx, appliedDy, origRot);
        }
        updateGpuGuide(vGuideRef.current, 'x', snap.guideX);
        updateGpuGuide(hGuideRef.current, 'y', snap.guideY);
        updateGpuHud(`X: ${snap.x}   Y: ${snap.y}`);
      }
    );

    const handleMove = (ev: PointerEvent) => {
      raf.schedule({ clientX: ev.clientX, clientY: ev.clientY, altKey: ev.altKey });
    };

    const handleUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      updateGpuGuide(vGuideRef.current, 'x', null);
      updateGpuGuide(hGuideRef.current, 'y', null);
      updateGpuHud(null);
      groupEntries.forEach((entry) => {
        if (entry.node) {
          entry.node.style.transform = entry.rot ? `rotate(${entry.rot}deg)` : '';
          entry.node.style.willChange = '';
        }
      });
      if (activatedGpu) setIsGpuInteracting(false);
      if (didMove) {
        if (isGroupDrag && moveMultiRef.current) {
          moveMultiRef.current(groupIds, latestDelta.dx, latestDelta.dy);
        } else if (isAltDuplicate && altDupRef.current) {
          altDupRef.current(layer.id, latestPos.x, latestPos.y);
        } else {
          updateLayerRef.current(layer.id, latestPos, true);
        }
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const startResize = (e: React.PointerEvent, layer: CanvasLayer, handle: ResizeHandle) => {
    if (previewMode || layer.locked) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: layer.x, y: layer.y, w: layer.width, h: layer.height };
    const origRot = layer.rotation || 0;
    const ratio = orig.w / Math.max(1, orig.h);
    let latestBox = { x: orig.x, y: orig.y, width: orig.w, height: orig.h };
    let didResize = false;
    const targetNode = layerNodesRef.current.get(layer.id) || null;

    const raf = createRafCoalescer<{ clientX: number; clientY: number; shiftKey: boolean }>(
      ({ clientX, clientY, shiftKey }) => {
        const dx = (clientX - startX) / zoom;
        const dy = (clientY - startY) / zoom;
        if (!didResize && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return;
        if (!didResize) {
          didResize = true;
          setIsGpuInteracting(true);
          if (targetNode) targetNode.style.willChange = 'transform, width, height';
        }

        let x = orig.x;
        let y = orig.y;
        let w = orig.w;
        let h = orig.h;

        if (handle.includes('e')) w = Math.max(24, Math.round(orig.w + dx));
        if (handle.includes('s')) h = Math.max(24, Math.round(orig.h + dy));
        if (handle.includes('w')) {
          w = Math.max(24, Math.round(orig.w - dx));
          x = Math.round(orig.x + (orig.w - w));
        }
        if (handle.includes('n')) {
          h = Math.max(24, Math.round(orig.h - dy));
          y = Math.round(orig.y + (orig.h - h));
        }

        // Hold Shift on corner handles to maintain exact aspect ratio
        if (shiftKey && handle.length === 2) {
          const lockedH = Math.max(24, Math.round(w / ratio));
          if (handle.includes('n')) {
            y = Math.round(orig.y + (orig.h - lockedH));
          }
          h = lockedH;
        }

        latestBox = { x, y, width: w, height: h };
        if (targetNode) {
          targetNode.style.transform = composeGpuLayerTransform(x - orig.x, y - orig.y, origRot);
          targetNode.style.width = `${w}px`;
          targetNode.style.height = `${h}px`;
        }
        updateGpuHud(`${w} × ${h} px`);
      }
    );

    const handleMove = (ev: PointerEvent) => {
      raf.schedule({ clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey });
    };

    const handleUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      updateGpuHud(null);
      if (targetNode) {
        targetNode.style.transform = origRot ? `rotate(${origRot}deg)` : '';
        targetNode.style.width = `${layer.width}px`;
        targetNode.style.height = `${layer.height}px`;
        targetNode.style.willChange = '';
      }
      if (didResize) {
        setIsGpuInteracting(false);
        updateLayerRef.current(layer.id, latestBox, true);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const startRotate = (e: React.PointerEvent, layer: CanvasLayer) => {
    if (previewMode || layer.locked || !boardRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const boardRect = boardRef.current.getBoundingClientRect();
    const cx = boardRect.left + (layer.x + layer.width / 2) * zoom;
    const cy = boardRect.top + (layer.y + layer.height / 2) * zoom;
    let latestAngle = layer.rotation || 0;
    let didRotate = false;
    const targetNode = layerNodesRef.current.get(layer.id) || null;

    const raf = createRafCoalescer<{ clientX: number; clientY: number; shiftKey: boolean }>(
      ({ clientX, clientY, shiftKey }) => {
        const radians = Math.atan2(clientY - cy, clientX - cx);
        let deg = Math.round((radians * 180) / Math.PI + 90);
        if (shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        deg = ((deg % 360) + 360) % 360;
        if (deg > 180) deg -= 360;
        if (!didRotate) {
          didRotate = true;
          setIsGpuInteracting(true);
          if (targetNode) targetNode.style.willChange = 'transform';
        }
        latestAngle = deg;
        if (targetNode) {
          targetNode.style.transform = `rotate(${deg}deg)`;
        }
        updateGpuHud(`Rotate ${deg}°${shiftKey ? ' · 15° snap' : ''}`);
      }
    );

    const handleMove = (ev: PointerEvent) => {
      raf.schedule({ clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey });
    };

    const handleUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      updateGpuHud(null);
      if (targetNode) {
        targetNode.style.willChange = '';
      }
      if (didRotate) {
        setIsGpuInteracting(false);
        updateLayerRef.current(layer.id, { rotation: latestAngle }, true);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const handleBoardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (previewMode || suppressBoardClickRef.current) return;
    setContextMenu(null);

    if (activeTool === 'hand' || activeTool === 'pen') return;

    if (activeTool === 'zoom' && onZoomChange) {
      e.stopPropagation();
      const dir = e.altKey ? (zoomDirection === 'in' ? 'out' : 'in') : zoomDirection;
      onZoomChange(stepZoom(zoom, dir, 1.25));
      return;
    }

    if (activeTool !== 'select' && boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const x = Math.round((e.clientX - rect.left) / zoom);
      const y = Math.round((e.clientY - rect.top) / zoom);
      onCanvasToolClick(x, y);
      return;
    }

    if (e.target === boardRef.current) {
      onSelectLayer(null);
    }
  };

  const singleSelectedLayer =
    !previewMode && selectedLayerIds.length <= 1 && selectedLayerId
      ? layers.find((l) => l.id === selectedLayerId && l.visible) || null
      : null;

  const isTransparentBg = background === 'transparent';
  const boardBgStyle: React.CSSProperties = isTransparentBg
    ? {
        backgroundColor: '#1E2430',
        backgroundImage:
          'linear-gradient(45deg, #2D3546 25%, transparent 25%), linear-gradient(-45deg, #2D3546 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2D3546 75%), linear-gradient(-45deg, transparent 75%, #2D3546 75%)',
        backgroundSize: '20px 20px',
        backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
      }
    : { background };

  const rulerStep = zoom < 0.4 ? 200 : zoom < 0.8 ? 100 : 50;
  const hTicks = showRulers
    ? Array.from({ length: Math.floor(width / rulerStep) + 1 }, (_, i) => i * rulerStep)
    : [];
  const vTicks = showRulers
    ? Array.from({ length: Math.floor(height / rulerStep) + 1 }, (_, i) => i * rulerStep)
    : [];

  const viewportCursor = isPanning
    ? 'grabbing'
    : canPanNow
      ? 'grab'
      : activeTool === 'zoom'
        ? (altPressed ? zoomDirection === 'in' : zoomDirection === 'out')
          ? 'zoom-out'
          : 'zoom-in'
        : activeTool === 'pen'
          ? 'crosshair'
          : 'default';

  const handlePositions: Record<ResizeHandle, React.CSSProperties> = {
    nw: { top: -5, left: -5, cursor: 'nwse-resize' },
    n: { top: -5, left: '50%', transform: 'translateX(-50%)', cursor: 'ns-resize' },
    ne: { top: -5, right: -5, cursor: 'nesw-resize' },
    e: { top: '50%', right: -5, transform: 'translateY(-50%)', cursor: 'ew-resize' },
    se: { bottom: -5, right: -5, cursor: 'nwse-resize' },
    s: { bottom: -5, left: '50%', transform: 'translateX(-50%)', cursor: 'ns-resize' },
    sw: { bottom: -5, left: -5, cursor: 'nesw-resize' },
    w: { top: '50%', left: -5, transform: 'translateY(-50%)', cursor: 'ew-resize' },
  };

  return (
    <div
      ref={viewportRef}
      className="studio-stage"
      onPointerDown={startPan}
      onDragOver={(e) => {
        if ((!onDropExternalFiles && !onDropExternalImageFile) || !e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        setIsDragFileOver(true);
      }}
      onDragLeave={() => setIsDragFileOver(false)}
      onDrop={(e) => {
        setIsDragFileOver(false);
        if (!onDropExternalFiles && !onDropExternalImageFile) return;
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        if (droppedFiles.length === 0) return;
        e.preventDefault();
        const rect = boardRef.current?.getBoundingClientRect();
        const baseX = rect ? Math.round((e.clientX - rect.left) / zoom) : Math.round(width / 2);
        const baseY = rect ? Math.round((e.clientY - rect.top) / zoom) : Math.round(height / 2);
        if (onDropExternalFiles) {
          onDropExternalFiles(droppedFiles, baseX, baseY);
        } else if (onDropExternalImageFile) {
          droppedFiles.forEach((file, idx) => {
            onDropExternalImageFile(file, baseX + idx * 24, baseY + idx * 24);
          });
        }
      }}
      style={{
        flex: 1,
        overflow: 'auto',
        display: 'flex',
        padding: computeResponsiveStagePadding(stageViewportW, showRulers),
        position: 'relative',
        cursor: viewportCursor,
        touchAction: canPanNow ? 'none' : 'manipulation',
      }}
      onClick={(e) => {
        setContextMenu(null);
        if (suppressBoardClickRef.current) return;
        if (activeTool === 'zoom' && onZoomChange) {
          const dir = e.altKey ? (zoomDirection === 'in' ? 'out' : 'in') : zoomDirection;
          onZoomChange(stepZoom(zoom, dir, 1.25));
          return;
        }
        if (activeTool === 'select') onSelectLayer(null);
      }}
    >
      <div
        ref={stageFrameRef}
        className="artboard-stage-frame"
        style={{
          margin: 'auto',
          width: width * zoom,
          height: height * zoom,
          transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)`,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {/* Figma-Style Frosted Floating Artboard Header Pill */}
        {!previewMode && !showRulers && (
          <div
            className="artboard-header-pill"
            style={{
              position: 'absolute',
              top: -36,
              left: 0,
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--accent)',
                boxShadow: '0 0 8px var(--accent)',
                flexShrink: 0,
              }}
            />
            <span style={{ color: '#F1F5F9', fontWeight: 700 }}>{pageName || 'Artboard'}</span>
            <span
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 10,
                color: '#9AF2C1',
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(154, 242, 193, 0.1)',
                border: '1px solid rgba(154, 242, 193, 0.25)',
              }}
            >
              {width} × {height}
            </span>
          </div>
        )}
        {/* Optional Pixel Rulers (Shift+R) */}
        {showRulers && !previewMode && (
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: -22,
                left: 0,
                width: width * zoom,
                height: 20,
                background: 'rgba(16, 21, 30, 0.92)',
                borderBottom: '1px solid var(--border-strong)',
                borderRadius: '4px 4px 0 0',
                overflow: 'hidden',
                pointerEvents: 'none',
              }}
            >
              {hTicks.map((px) => (
                <div
                  key={px}
                  style={{
                    position: 'absolute',
                    left: px * zoom,
                    top: 0,
                    bottom: 0,
                    borderLeft: '1px solid rgba(154, 242, 193, 0.3)',
                    paddingLeft: 3,
                    fontSize: 9,
                    fontFamily: 'var(--mono)',
                    color: 'var(--text-muted)',
                    lineHeight: '18px',
                  }}
                >
                  {px}
                </div>
              ))}
            </div>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: -26,
                width: 24,
                height: height * zoom,
                background: 'rgba(16, 21, 30, 0.92)',
                borderRight: '1px solid var(--border-strong)',
                borderRadius: '4px 0 0 4px',
                overflow: 'hidden',
                pointerEvents: 'none',
              }}
            >
              {vTicks.map((px) => (
                <div
                  key={px}
                  style={{
                    position: 'absolute',
                    top: px * zoom,
                    left: 0,
                    right: 0,
                    borderTop: '1px solid rgba(154, 242, 193, 0.3)',
                    fontSize: 8.5,
                    fontFamily: 'var(--mono)',
                    color: 'var(--text-muted)',
                    paddingLeft: 2,
                    paddingTop: 1,
                  }}
                >
                  {px}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Floating Quick-Action Pill above Selected Element (Centered & Clear of Rotate Knob!) */}
        {singleSelectedLayer && !isGpuInteracting && onLayerContextAction && activeTool === 'select' && (
          <div
            className="floating-action-pill"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: Math.max(
                120,
                Math.min(
                  Math.max(120, width * zoom - 120),
                  (singleSelectedLayer.x + singleSelectedLayer.width / 2) * zoom
                )
              ),
              transform: 'translateX(-50%)',
              top:
                singleSelectedLayer.y * zoom > 84
                  ? singleSelectedLayer.y * zoom - 68
                  : (singleSelectedLayer.y + singleSelectedLayer.height) * zoom + 16,
              zIndex: 55,
            }}
          >
            {singleSelectedLayer.type === 'image' && (
              <>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '3px 9px', fontSize: 10.5, borderRadius: 999 }}
                  title="AI Neural HD Remove Background"
                  onClick={() => onLayerContextAction(singleSelectedLayer.id, 'remove-bg')}
                >
                  <Sparkles size={11} /> AI Cutout
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '3px 8px', fontSize: 10.5, borderRadius: 999 }}
                  title="Draw / Brush exact area to remove or keep"
                  onClick={() => onLayerContextAction(singleSelectedLayer.id, 'draw-remove-bg')}
                >
                  <Paintbrush size={11} color="var(--accent)" /> Draw
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '3px 8px', fontSize: 10.5, borderRadius: 999 }}
                  title="Crop & Straighten Photo"
                  onClick={() => onLayerContextAction(singleSelectedLayer.id, 'crop-image')}
                >
                  <Crop size={11} color="var(--accent-secondary)" /> Crop
                </button>
                <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.12)', margin: '0 2px' }} />
              </>
            )}
            <button
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              title="Fit to Canvas"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'fit-canvas')}
            >
              <Maximize size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              title="Flip Horizontal (Shift+H)"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'flip-x')}
            >
              <FlipHorizontal2 size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              title="Rotate 90°"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'rotate-90')}
            >
              <RotateCw size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              title="Zoom to Selection (Shift+2)"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'zoom-selection')}
            >
              <ScanSearch size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              title="Duplicate (Ctrl+J)"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'duplicate')}
            >
              <Copy size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 26, height: 26, color: 'var(--danger)' }}
              title="Delete (Del)"
              onClick={() => onLayerContextAction(singleSelectedLayer.id, 'delete')}
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}

        <div
          ref={boardRef}
          onPointerDown={(e) => {
            if (activeTool === 'pen') {
              startPenDraw(e);
            } else {
              startMarqueeSelect(e);
            }
          }}
          onClick={handleBoardClick}
          style={{
            width,
            height,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            ...boardBgStyle,
            position: 'relative',
            overflow: 'hidden',
            touchAction: 'none',
            cursor:
              activeTool === 'select'
                ? 'default'
                : activeTool === 'hand'
                  ? isPanning
                    ? 'grabbing'
                    : 'grab'
                  : activeTool === 'zoom'
                    ? altPressed
                      ? 'zoom-out'
                      : 'zoom-in'
                    : 'crosshair',
          }}
        >
          {/* Optional Grid & Safe Area */}
          {showGrid && !previewMode && (
            <>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundImage:
                    'linear-gradient(to right, rgba(99,102,241,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.12) 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 24,
                  border: '1px dashed rgba(99, 102, 241, 0.4)',
                  pointerEvents: 'none',
                }}
              />
            </>
          )}

          {/* Empty State with Real 1-Click Quick-Add Buttons */}
          {layers.length === 0 && !previewMode && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 16,
                padding: 32,
                textAlign: 'center',
              }}
            >
              <div style={{ color: '#475569', fontSize: 20, fontWeight: 700 }}>
                Start designing on your blank canvas
              </div>
              <div style={{ color: '#64748b', fontSize: 14 }}>
                Click any option below or use the left toolbar to add elements:
              </div>
              {onQuickAdd && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    className="btn btn-primary"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('text');
                    }}
                  >
                    + Add Text
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ background: '#1e293b', color: '#f8fafc' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('image');
                    }}
                  >
                    + Add Image
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ background: '#1e293b', color: '#f8fafc' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('shape');
                    }}
                  >
                    + Add Shape
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Layers */}
          {layers.map((layer) => {
            if (!layer.visible) return null;
            const isSelected =
              !previewMode &&
              (layer.id === selectedLayerId || selectedLayerIds.includes(layer.id));
            const activeObjectEdits = (layer.objectEdits || []).filter((oe) => oe.enabled);
            const extraFilter = activeObjectEdits
              .map((oe) => oe.appliedFilterCss)
              .filter(Boolean)
              .join(' ');
            const bgOverride = activeObjectEdits.find((oe) => oe.backgroundOverride)?.backgroundOverride;
            const filterCss = buildFilterCss(layer.filters, extraFilter);
            const curRot = layer.rotation || 0;
            const contentFlipTransform =
              layer.flipX || layer.flipY
                ? `scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`
                : undefined;
            const boxShadow = layer.shadow && layer.shadow !== 'none' ? SHADOW_CSS[layer.shadow] : undefined;

            return (
              <div
                key={layer.id}
                ref={(el) => {
                  if (el) {
                    layerNodesRef.current.set(layer.id, el);
                  } else {
                    layerNodesRef.current.delete(layer.id);
                  }
                }}
                onPointerDown={(e) => {
                  if (activeTool !== 'select' || canPanNow) return;
                  if (e.button === 0 && !e.shiftKey) startDrag(e, layer);
                }}
                onClick={(e) => {
                  if (activeTool !== 'select') {
                    return;
                  }
                  e.stopPropagation();
                  setContextMenu(null);
                  if (!previewMode) onSelectLayer(layer.id, e.shiftKey);
                }}
                onContextMenu={(e) => {
                  if (previewMode) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectLayer(layer.id, false);
                  setContextMenu({ x: e.clientX, y: e.clientY, layerId: layer.id });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (!previewMode && !layer.locked && layer.type === 'text') {
                    setEditingTextId(layer.id);
                  }
                }}
                style={{
                  position: 'absolute',
                  left: layer.x,
                  top: layer.y,
                  width: layer.width,
                  height: layer.height,
                  transform: curRot ? `rotate(${curRot}deg)` : undefined,
                  opacity: layer.opacity ?? 1,
                  mixBlendMode: layer.blendMode || 'normal',
                  cursor: previewMode
                    ? 'default'
                    : canPanNow
                      ? 'grab'
                      : activeTool === 'zoom'
                        ? altPressed
                          ? 'zoom-out'
                          : 'zoom-in'
                        : layer.locked
                          ? 'not-allowed'
                          : 'move',
                  outline: isSelected ? '1.5px solid #9AF2C1' : 'none',
                  outlineOffset: 1,
                  boxShadow: isSelected ? '0 0 0 1px rgba(6, 9, 15, 0.35)' : undefined,
                  userSelect: editingTextId === layer.id ? 'text' : 'none',
                  touchAction: 'none',
                }}
              >
                {layer.type === 'shape' &&
                  (layer.shapeKind === 'path' && layer.pathData ? (
                    <svg
                      width="100%"
                      height="100%"
                      viewBox={`0 0 ${Math.max(1, layer.width)} ${Math.max(1, layer.height)}`}
                      preserveAspectRatio="none"
                      style={{ overflow: 'visible', transform: contentFlipTransform, display: 'block' }}
                    >
                      <path
                        d={layer.pathData}
                        fill="none"
                        stroke={layer.stroke || layer.fill || '#9AF2C1'}
                        strokeWidth={layer.strokeWidth || 5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : layer.shapeKind === 'triangle' ? (
                    <svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ transform: contentFlipTransform, display: 'block' }}
                    >
                      <polygon
                        points="50,4 96,96 4,96"
                        fill={layer.fill || '#9AF2C1'}
                        stroke={layer.strokeWidth ? layer.stroke || '#111827' : 'none'}
                        strokeWidth={layer.strokeWidth || 0}
                      />
                    </svg>
                  ) : layer.shapeKind === 'star' ? (
                    <svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ transform: contentFlipTransform, display: 'block' }}
                    >
                      <polygon
                        points="50,4 63,36 97,38 71,60 79,94 50,76 21,94 29,60 3,38 37,36"
                        fill={layer.fill || '#F4C56B'}
                        stroke={layer.strokeWidth ? layer.stroke || '#111827' : 'none'}
                        strokeWidth={layer.strokeWidth || 0}
                      />
                    </svg>
                  ) : layer.shapeKind === 'line' ? (
                    <svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 100 24"
                      preserveAspectRatio="none"
                      style={{ transform: contentFlipTransform, display: 'block' }}
                    >
                      <line
                        x1="2"
                        y1="12"
                        x2="92"
                        y2="12"
                        stroke={layer.fill || '#9AF2C1'}
                        strokeWidth={Math.max(3, layer.strokeWidth || 5)}
                        strokeLinecap="round"
                      />
                      <polygon points="98,12 85,5 85,19" fill={layer.fill || '#9AF2C1'} />
                    </svg>
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        background: layer.fillGradient || layer.fill || '#6366f1',
                        filter: layer.blurPx && layer.blurPx > 0 ? `blur(${layer.blurPx}px)` : undefined,
                        transform: contentFlipTransform,
                        boxShadow,
                        border:
                          layer.strokeWidth && layer.strokeWidth > 0
                            ? `${layer.strokeWidth}px solid ${layer.stroke || '#111827'}`
                            : 'none',
                        borderRadius:
                          layer.shapeKind === 'circle'
                            ? '50%'
                            : layer.shapeKind === 'pill'
                              ? 999
                              : layer.cornerRadius ?? 8,
                      }}
                    />
                  ))}

                {layer.type === 'image' && (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: layer.maskShape && layer.maskShape !== 'none' ? 0 : (layer.cornerRadius ?? 0),
                      clipPath: getMaskClipPath(layer.maskShape),
                      overflow: 'hidden',
                      background: bgOverride || 'transparent',
                      boxShadow,
                      border:
                        layer.borderWidth && layer.borderWidth > 0
                          ? `${layer.borderWidth}px solid ${layer.borderColor || '#FFFFFF'}`
                          : 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    {layer.src ? (
                      <img
                        src={layer.src}
                        alt={layer.name}
                        draggable={false}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: layer.fit || 'cover',
                          filter:
                            layer.blurPx && layer.blurPx > 0
                              ? `${filterCss === 'none' ? '' : filterCss} blur(${layer.blurPx}px)`.trim()
                              : filterCss,
                          transform: contentFlipTransform,
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          background: '#e2e8f0',
                          color: '#475569',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 13,
                        }}
                      >
                        Missing image
                      </div>
                    )}
                  </div>
                )}

                {layer.type === 'text' &&
                  (editingTextId === layer.id ? (
                    <textarea
                      autoFocus
                      value={layer.text || ''}
                      onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value }, false)}
                      onBlur={() => {
                        setEditingTextId(null);
                        onUpdateLayer(layer.id, {}, true);
                      }}
                      style={{
                        width: '100%',
                        height: '100%',
                        background: 'rgba(255,255,255,0.12)',
                        border: '1px dashed #6366f1',
                        resize: 'none',
                        padding: 0,
                        margin: 0,
                        fontFamily: layer.fontFamily || 'Inter, sans-serif',
                        fontSize: layer.fontSize || 24,
                        fontWeight: layer.fontWeight || 600,
                        textAlign: layer.textAlign || 'left',
                        lineHeight: layer.lineHeight || 1.25,
                        color: layer.color || '#111827',
                      }}
                    />
                  ) : (
                    (() => {
                      const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
                      const baseColor = layer.color || '#111827';
                      const effectStyle: React.CSSProperties = {};

                      if (effect === 'shadow') {
                        effectStyle.textShadow =
                          '0 6px 20px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.22)';
                      } else if (effect === 'neon') {
                        effectStyle.textShadow = `0 0 8px ${baseColor}, 0 0 22px ${baseColor}, 0 0 42px ${baseColor}`;
                      } else if (effect === 'retro') {
                        effectStyle.textShadow = `3px 3px 0px ${layer.textStrokeColor || '#0F172A'}, 6px 6px 0px rgba(99,102,241,0.45)`;
                      } else if (effect === 'outline') {
                        effectStyle.WebkitTextStroke = `2px ${layer.textStrokeColor || '#0F172A'}`;
                        effectStyle.paintOrder = 'stroke fill';
                      } else if (effect === 'gradient') {
                        effectStyle.backgroundImage =
                          layer.textGradient || 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)';
                        effectStyle.WebkitBackgroundClip = 'text';
                        effectStyle.backgroundClip = 'text';
                        effectStyle.WebkitTextFillColor = 'transparent';
                      } else if (effect === 'pill') {
                        effectStyle.background = layer.textBgColor || '#111827';
                        effectStyle.padding = '8px 18px';
                        effectStyle.borderRadius = 999;
                        effectStyle.boxShadow = '0 8px 24px rgba(0,0,0,0.28)';
                        effectStyle.display = 'flex';
                        effectStyle.alignItems = 'center';
                        effectStyle.justifyContent =
                          layer.textAlign === 'center'
                            ? 'center'
                            : layer.textAlign === 'right'
                              ? 'flex-end'
                              : 'flex-start';
                      }

                      return (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            transform: contentFlipTransform,
                            fontFamily: layer.fontFamily || 'Plus Jakarta Sans, Inter, sans-serif',
                            fontSize: layer.fontSize || 24,
                            fontWeight: layer.fontWeight || 600,
                            fontStyle: layer.fontStyle || 'normal',
                            textAlign: layer.textAlign || 'left',
                            lineHeight: layer.lineHeight || 1.25,
                            letterSpacing: layer.letterSpacing ? `${layer.letterSpacing}px` : undefined,
                            textTransform: layer.textTransform || 'none',
                            color: baseColor,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            ...effectStyle,
                          }}
                        >
                          {layer.text}
                        </div>
                      );
                    })()
                  ))}

                {/* 8 Resize Handles + Top Circular Rotation Handle */}
                {isSelected && !layer.locked && (
                  <>
                    {(Object.keys(handlePositions) as ResizeHandle[]).map((handle) => (
                      <div
                        key={handle}
                        onPointerDown={(e) => startResize(e, layer, handle)}
                        style={{
                          position: 'absolute',
                          width: handle.length === 2 ? 12 : 10,
                          height: handle.length === 2 ? 12 : 10,
                          background: '#ffffff',
                          border: '2px solid #10B981',
                          borderRadius: handle.length === 2 ? 3 : 99,
                          boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                          touchAction: 'none',
                          ...handlePositions[handle],
                        }}
                      />
                    ))}

                    {/* Stem + Circular Rotation Grab Handle */}
                    <div
                      style={{
                        position: 'absolute',
                        top: -28,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                      }}
                    >
                      <div
                        onPointerDown={(e) => startRotate(e, layer)}
                        title="Drag to rotate (hold Shift for 15° snap)"
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: '50%',
                          background: '#9AF2C1',
                          border: '2px solid #090C11',
                          cursor: 'grab',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                          touchAction: 'none',
                        }}
                      />
                      <div style={{ width: 1.5, height: 14, background: '#9AF2C1' }} />
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* Live Freehand Pen Stroke Preview */}
          {livePenPoints.length > 1 && (
            <svg
              width={width}
              height={height}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 62 }}
            >
              <path
                d={livePenPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                fill="none"
                stroke={penColor}
                strokeWidth={penStrokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}

          {/* Marquee Box Drag-Select Overlay */}
          {marquee && !previewMode && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: Math.min(marquee.x1, marquee.x2),
                top: Math.min(marquee.y1, marquee.y2),
                width: Math.abs(marquee.x2 - marquee.x1),
                height: Math.abs(marquee.y2 - marquee.y1),
                background: 'rgba(154, 242, 193, 0.14)',
                border: '1.5px solid #9AF2C1',
                pointerEvents: 'none',
                zIndex: 60,
              }}
            />
          )}

          {/* Direct-DOM GPU Alignment Snapping Guides (Zero React re-renders during drag) */}
          <div
            ref={vGuideRef}
            aria-hidden="true"
            style={{
              display: 'none',
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: 1.5,
              background: '#ec4899',
              boxShadow: '0 0 6px rgba(236, 72, 153, 0.7)',
              pointerEvents: 'none',
              zIndex: 64,
            }}
          />
          <div
            ref={hGuideRef}
            aria-hidden="true"
            style={{
              display: 'none',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 1.5,
              background: '#ec4899',
              boxShadow: '0 0 6px rgba(236, 72, 153, 0.7)',
              pointerEvents: 'none',
              zIndex: 64,
            }}
          />

          {/* Comment Pins (Clickable to inspect/resolve!) */}
          {!previewMode &&
            comments.map((c) => (
              <button
                key={c.id}
                type="button"
                title={`${c.author}: ${c.text} (Click to manage)`}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickCommentPin?.(c.id);
                }}
                style={{
                  position: 'absolute',
                  left: c.x - 13,
                  top: c.y - 13,
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: c.resolved ? '#10b981' : '#f59e0b',
                  color: '#090C11',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid #FFFFFF',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
                  zIndex: 50,
                }}
              >
                <MessageSquare size={12} />
              </button>
            ))}
        </div>
      </div>

      {/* Desktop Drag-and-Drop Image Overlay */}
      {isDragFileOver && (
        <div
          style={{
            position: 'fixed',
            inset: 84,
            borderRadius: 20,
            border: '2px dashed #9AF2C1',
            background: 'rgba(10, 14, 22, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 85,
            pointerEvents: 'none',
          }}
        >
          <div className="glass-pill" style={{ padding: '12px 22px', fontSize: 14, color: '#9AF2C1', borderColor: '#9AF2C1' }}>
            Drop Photos, Videos, or Audio here to add to your project
          </div>
        </div>
      )}

      {/* Direct-DOM Live Drag / Resize / Rotate Coordinates HUD Badge (0 React re-renders!) */}
      <div
        ref={gpuHudRef}
        aria-hidden="true"
        style={{
          display: 'none',
          position: 'fixed',
          bottom: 54,
          right: 24,
          zIndex: 85,
          padding: '5px 11px',
          borderRadius: 999,
          background: 'rgba(9, 13, 21, 0.94)',
          border: '1px solid rgba(154, 242, 193, 0.5)',
          color: '#9AF2C1',
          fontFamily: 'var(--mono)',
          fontSize: 11.5,
          fontWeight: 700,
          boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
          pointerEvents: 'none',
        }}
      />

      {/* Flagship Grouped Frosted-Glass Context Menu */}
      {contextMenu && onLayerContextAction && (() => {
        const ctxLayer = layers.find((l) => l.id === contextMenu.layerId);
        const menuW = 248;
        const menuH = 486;
        const clampedX =
          typeof window !== 'undefined'
            ? Math.max(10, Math.min(contextMenu.x, window.innerWidth - menuW - 10))
            : contextMenu.x;
        const clampedY =
          typeof window !== 'undefined'
            ? Math.max(10, Math.min(contextMenu.y, window.innerHeight - menuH - 10))
            : contextMenu.y;

        type CtxEntry =
          | { divider: true; key: string }
          | {
              divider?: false;
              action: LayerContextAction;
              label: string;
              kbd?: string;
              icon: React.ReactNode;
              danger?: boolean;
            };

        const menuItems: CtxEntry[] = [
          { action: 'zoom-selection', label: 'Zoom to Selection', kbd: '⇧2', icon: <ScanSearch size={13.5} /> },
          { action: 'fit-canvas', label: 'Fit to Canvas', icon: <Maximize size={13.5} /> },
          { divider: true, key: 'div-transform' },
          { action: 'flip-x', label: 'Flip Horizontal', kbd: '⇧H', icon: <FlipHorizontal2 size={13.5} /> },
          { action: 'flip-y', label: 'Flip Vertical', kbd: '⇧V', icon: <FlipVertical2 size={13.5} /> },
          { action: 'rotate-90', label: 'Rotate 90° CW', icon: <RotateCw size={13.5} /> },
          { divider: true, key: 'div-style' },
          { action: 'copy-style', label: 'Copy Style', kbd: '⌃⌥C', icon: <Palette size={13.5} /> },
          { action: 'paste-style', label: 'Paste Style', kbd: '⌃⌥V', icon: <ClipboardPaste size={13.5} /> },
          { action: 'save-component', label: 'Save as Component', icon: <Component size={13.5} /> },
          { divider: true, key: 'div-arrange' },
          { action: 'duplicate', label: 'Duplicate Layer', kbd: '⌃J', icon: <Copy size={13.5} /> },
          { action: 'forward', label: 'Bring Forward', kbd: '⌃]', icon: <ArrowUp size={13.5} /> },
          { action: 'backward', label: 'Send Backward', kbd: '⌃[', icon: <ArrowDown size={13.5} /> },
          {
            action: 'lock',
            label: ctxLayer?.locked ? 'Unlock Layer' : 'Lock Layer',
            kbd: '⌃L',
            icon: ctxLayer?.locked ? <Unlock size={13.5} /> : <Lock size={13.5} />,
          },
          {
            action: 'hide',
            label: ctxLayer?.visible === false ? 'Show Layer' : 'Hide Layer',
            kbd: '⌃H',
            icon: ctxLayer?.visible === false ? <Eye size={13.5} /> : <EyeOff size={13.5} />,
          },
          { divider: true, key: 'div-danger' },
          { action: 'delete', label: 'Delete Layer', kbd: 'Del', icon: <Trash2 size={13.5} />, danger: true },
        ];

        return (
          <div
            className="ctx-menu"
            role="menu"
            style={{ left: clampedX, top: clampedY }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ctx-menu-header">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {ctxLayer?.name || 'Selected Layer'}
              </span>
              <span className="badge" style={{ fontSize: 9, padding: '1px 6px', textTransform: 'uppercase' }}>
                {ctxLayer?.type || 'layer'}
              </span>
            </div>

            {menuItems.map((entry) =>
              entry.divider ? (
                <div key={entry.key} className="ctx-menu-divider" />
              ) : (
                <button
                  key={entry.action}
                  type="button"
                  role="menuitem"
                  className={`ctx-menu-item${entry.danger ? ' danger' : ''}`}
                  onClick={() => {
                    onLayerContextAction(contextMenu.layerId, entry.action);
                    setContextMenu(null);
                  }}
                >
                  <span className="ctx-menu-left">
                    <span className="ctx-menu-icon">{entry.icon}</span>
                    <span>{entry.label}</span>
                  </span>
                  {entry.kbd && <kbd className="ctx-menu-kbd">{entry.kbd}</kbd>}
                </button>
              )
            )}
          </div>
        );
      })()}
    </div>
  );
};
