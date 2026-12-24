import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Lasso,
  Paintbrush,
  Redo2,
  RotateCcw,
  Scissors,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  applyBrushStroke,
  applyLassoMask,
  applyMagicClickErase,
  type BrushPoint,
} from '../../utils/cutoutBrush';
import { isTextInputTarget } from '../../utils/keyboardHelpers';

export type DrawCutoutTool =
  | 'erase'
  | 'restore'
  | 'lasso-erase'
  | 'lasso-keep'
  | 'magic-click';

interface CutoutBrushCanvasProps {
  originalSrc: string;
  initialCutoutSrc: string | null;
  backdropCss: string;
  onChangeCutout: (dataUrl: string, note: string) => void;
}

const MAX_DIM = 960;

export const CutoutBrushCanvas: React.FC<CutoutBrushCanvasProps> = ({
  originalSrc,
  initialCutoutSrc,
  backdropCss,
  onChangeCutout,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalDataRef = useRef<Uint8ClampedArray | null>(null);
  const workingDataRef = useRef<Uint8ClampedArray | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const historyPastRef = useRef<Uint8ClampedArray[]>([]);
  const historyFutureRef = useRef<Uint8ClampedArray[]>([]);
  const isDrawingRef = useRef(false);
  const strokePointsRef = useRef<BrushPoint[]>([]);
  const lastPtRef = useRef<BrushPoint | null>(null);

  const [tool, setTool] = useState<DrawCutoutTool>('erase');
  const [brushSize, setBrushSize] = useState(28);
  const [hardness, setHardness] = useState(75); // %
  const [magicTolerance, setMagicTolerance] = useState(34);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [canvasDim, setCanvasDim] = useState({ w: 400, h: 300 });
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [statusNote, setStatusNote] = useState(
    'Draw directly on the image to erase or keep any area.'
  );
  const [loading, setLoading] = useState(true);

  const syncCanvasFromWorking = () => {
    const canvas = canvasRef.current;
    const working = workingDataRef.current;
    const { w, h } = sizeRef.current;
    if (!canvas || !working || w <= 0 || h <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = new ImageData(new Uint8ClampedArray(working), w, h);
    ctx.putImageData(imgData, 0, 0);
  };

  const commitExportToParent = (note: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStatusNote(note);
    onChangeCutout(canvas.toDataURL('image/png'), note);
  };

  const pushHistorySnapshot = () => {
    if (!workingDataRef.current) return;
    historyPastRef.current = [
      ...historyPastRef.current.slice(-19),
      new Uint8ClampedArray(workingDataRef.current),
    ];
    historyFutureRef.current = [];
    setHistoryCounts({ past: historyPastRef.current.length, future: 0 });
  };

  // Load originalSrc and current cutout into synchronized pixel buffers
  useEffect(() => {
    if (!originalSrc) return;
    let cancelled = false;

    const loadImage = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = src;
      });

    void (async () => {
      try {
        const origImg = await loadImage(originalSrc);
        if (cancelled) return;
        const scale = Math.min(
          1,
          MAX_DIM / Math.max(origImg.naturalWidth || 400, origImg.naturalHeight || 400)
        );
        const w = Math.max(1, Math.round((origImg.naturalWidth || 400) * scale));
        const h = Math.max(1, Math.round((origImg.naturalHeight || 400) * scale));
        sizeRef.current = { w, h };
        setCanvasDim({ w, h });

        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const tctx = tmp.getContext('2d');
        if (!tctx) return;

        tctx.drawImage(origImg, 0, 0, w, h);
        const origPixels = new Uint8ClampedArray(tctx.getImageData(0, 0, w, h).data);
        originalDataRef.current = origPixels;

        if (initialCutoutSrc) {
          try {
            const cutImg = await loadImage(initialCutoutSrc);
            if (!cancelled) {
              tctx.clearRect(0, 0, w, h);
              tctx.drawImage(cutImg, 0, 0, w, h);
              workingDataRef.current = new Uint8ClampedArray(tctx.getImageData(0, 0, w, h).data);
            }
          } catch {
            workingDataRef.current = new Uint8ClampedArray(origPixels);
          }
        } else {
          workingDataRef.current = new Uint8ClampedArray(origPixels);
        }

        if (cancelled) return;
        historyPastRef.current = [];
        historyFutureRef.current = [];
        setHistoryCounts({ past: 0, future: 0 });
        setLoading(false);
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [originalSrc, initialCutoutSrc]);

  // Always repaint canvas AFTER React commits the mounted <canvas> & updated dimensions
  useEffect(() => {
    if (loading) return;
    syncCanvasFromWorking();
  }, [loading, canvasDim]);

  const toImagePoint = (e: React.PointerEvent<HTMLCanvasElement>): BrushPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = sizeRef.current.w / Math.max(1, rect.width);
    const scaleY = sizeRef.current.h / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const clearOverlay = () => {
    const ov = overlayCanvasRef.current;
    if (!ov) return;
    const ctx = ov.getContext('2d');
    ctx?.clearRect(0, 0, ov.width, ov.height);
  };

  const drawLassoPreview = (pts: BrushPoint[]) => {
    const ov = overlayCanvasRef.current;
    if (!ov || pts.length < 2) return;
    const ctx = ov.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ov.width, ov.height);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle =
      tool === 'lasso-keep' ? 'rgba(154, 242, 193, 0.18)' : 'rgba(243, 140, 140, 0.22)';
    ctx.fill();
    ctx.strokeStyle = tool === 'lasso-keep' ? '#9AF2C1' : '#F38C8C';
    ctx.lineWidth = Math.max(2, sizeRef.current.w / 220);
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!workingDataRef.current || !originalDataRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = toImagePoint(e);
    const { w, h } = sizeRef.current;

    if (tool === 'magic-click') {
      pushHistorySnapshot();
      const erased = applyMagicClickErase(
        workingDataRef.current,
        w,
        h,
        pt.x,
        pt.y,
        magicTolerance
      );
      syncCanvasFromWorking();
      commitExportToParent(
        erased > 0
          ? `Magic Click removed ${erased.toLocaleString()} pixels at that spot.`
          : 'Spot is already transparent or matched 0 pixels.'
      );
      return;
    }

    pushHistorySnapshot();
    isDrawingRef.current = true;
    strokePointsRef.current = [pt];
    lastPtRef.current = pt;

    if (tool === 'erase' || tool === 'restore') {
      applyBrushStroke(workingDataRef.current, originalDataRef.current, w, h, [pt], {
        mode: tool,
        radius: brushSize / 2,
        hardness: hardness / 100,
      });
      syncCanvasFromWorking();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (!isDrawingRef.current || !workingDataRef.current || !originalDataRef.current) return;

    const pt = toImagePoint(e);
    const { w, h } = sizeRef.current;

    if (tool === 'erase' || tool === 'restore') {
      const prev = lastPtRef.current || pt;
      applyBrushStroke(workingDataRef.current, originalDataRef.current, w, h, [prev, pt], {
        mode: tool,
        radius: brushSize / 2,
        hardness: hardness / 100,
      });
      lastPtRef.current = pt;
      syncCanvasFromWorking();
    } else if (tool === 'lasso-erase' || tool === 'lasso-keep') {
      strokePointsRef.current.push(pt);
      drawLassoPreview(strokePointsRef.current);
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !workingDataRef.current || !originalDataRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    const { w, h } = sizeRef.current;

    if (tool === 'lasso-erase' || tool === 'lasso-keep') {
      const poly = strokePointsRef.current;
      clearOverlay();
      if (poly.length >= 3) {
        applyLassoMask(
          workingDataRef.current,
          originalDataRef.current,
          w,
          h,
          poly,
          tool === 'lasso-keep' ? 'keep-inside' : 'erase-inside'
        );
        syncCanvasFromWorking();
        commitExportToParent(
          tool === 'lasso-keep'
            ? 'Kept only your drawn area & removed everything outside.'
            : 'Removed the area inside your drawn outline.'
        );
      }
      strokePointsRef.current = [];
      return;
    }

    commitExportToParent(
      tool === 'erase'
        ? 'Applied manual Erase brush stroke.'
        : 'Restored original pixels with Restore brush.'
    );
  };

  const handleUndoStroke = () => {
    if (historyPastRef.current.length === 0 || !workingDataRef.current) return;
    historyFutureRef.current = [
      new Uint8ClampedArray(workingDataRef.current),
      ...historyFutureRef.current.slice(0, 19),
    ];
    const prev = historyPastRef.current.pop()!;
    workingDataRef.current = prev;
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });
    syncCanvasFromWorking();
    commitExportToParent('Undid last draw stroke.');
  };

  const handleRedoStroke = () => {
    if (historyFutureRef.current.length === 0 || !workingDataRef.current) return;
    historyPastRef.current = [
      ...historyPastRef.current,
      new Uint8ClampedArray(workingDataRef.current),
    ];
    const next = historyFutureRef.current.shift()!;
    workingDataRef.current = next;
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });
    syncCanvasFromWorking();
    commitExportToParent('Redid draw stroke.');
  };

  const handleResetToOriginal = () => {
    if (!originalDataRef.current) return;
    pushHistorySnapshot();
    workingDataRef.current = new Uint8ClampedArray(originalDataRef.current);
    syncCanvasFromWorking();
    commitExportToParent('Reset canvas to full original image — draw any area you want to remove.');
  };

  // Photoshop-style keyboard shortcuts inside Draw Cutout Studio (capture phase so background editor ignores them)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) handleRedoStroke();
        else handleUndoStroke();
        return;
      }
      if (mod && lower === 'y') {
        e.preventDefault();
        e.stopPropagation();
        handleRedoStroke();
        return;
      }
      if (!mod && lower === 'e') {
        e.preventDefault();
        e.stopPropagation();
        setTool('erase');
        setStatusNote('Erase Brush (E) — paint over background to remove.');
        return;
      }
      if (!mod && (lower === 'b' || lower === 'r')) {
        e.preventDefault();
        e.stopPropagation();
        setTool('restore');
        setStatusNote('Keep / Restore Brush (B) — paint back original image.');
        return;
      }
      if (!mod && lower === 'l') {
        e.preventDefault();
        e.stopPropagation();
        setTool('lasso-erase');
        setStatusNote('Draw Remove Area (L) — trace around area to erase.');
        return;
      }
      if (!mod && lower === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setTool('lasso-keep');
        setStatusNote('Draw Keep Area (K) — trace around subject to keep.');
        return;
      }
      if (!mod && lower === 'w') {
        e.preventDefault();
        e.stopPropagation();
        setTool('magic-click');
        setStatusNote('Magic Click (W) — click inside a hole (O, A, R) to erase it.');
        return;
      }
      if (!mod && e.key === '[') {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 16 : 6;
        setBrushSize((s) => Math.max(6, s - step));
        return;
      }
      if (!mod && e.key === ']') {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 16 : 6;
        setBrushSize((s) => Math.min(120, s + step));
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        e.stopPropagation();
        setCanvasZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))));
        return;
      }
      if (e.key === '-') {
        e.preventDefault();
        e.stopPropagation();
        setCanvasZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        e.stopPropagation();
        setCanvasZoom(1);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // Calculate display size to fit cleanly inside the modal stage, multiplied by canvasZoom
  const baseScale = Math.min(440 / Math.max(1, canvasDim.w), 310 / Math.max(1, canvasDim.h));
  const dispW = Math.round(canvasDim.w * baseScale * canvasZoom);
  const dispH = Math.round(canvasDim.h * baseScale * canvasZoom);
  const cursorDiameterPx = Math.max(6, Math.round(brushSize * baseScale * canvasZoom));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Single Balanced 5-Tool Pill Strip (Zero awkward 2-row wrapping!) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 5 }}>
        {[
          { id: 'erase' as const, label: 'Erase', key: 'E', icon: <Eraser size={12} />, tip: 'Erase Brush (E) — Paint over background to erase' },
          { id: 'restore' as const, label: 'Restore', key: 'B', icon: <Paintbrush size={12} />, tip: 'Keep / Restore Brush (B) — Paint back original subject' },
          { id: 'lasso-erase' as const, label: 'Cut Area', key: 'L', icon: <Lasso size={12} />, tip: 'Lasso Remove (L) — Trace outline around area to erase' },
          { id: 'lasso-keep' as const, label: 'Keep Area', key: 'K', icon: <Scissors size={12} />, tip: 'Lasso Keep (K) — Trace outline around subject to keep' },
          { id: 'magic-click' as const, label: 'Magic', key: 'W', icon: <Sparkles size={12} />, tip: 'Magic Click (W) — Click inside holes (O, A, R) to erase' },
        ].map((item) => {
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.tip}
              className={active ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
              style={{
                fontSize: 11,
                padding: '6px 4px',
                gap: 4,
                borderRadius: 9,
                justifyContent: 'center',
              }}
              onClick={() => setTool(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              <span
                style={{
                  fontSize: 9,
                  fontFamily: 'var(--mono)',
                  opacity: active ? 0.72 : 0.55,
                  fontWeight: 800,
                }}
              >
                {item.key}
              </span>
            </button>
          );
        })}
      </div>

      {/* Crisp Symmetrical Brush / Tolerance + History + Zoom Control Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 11px',
          borderRadius: 11,
          background: 'rgba(14, 19, 31, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.09)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
        }}
      >
        {(tool === 'erase' || tool === 'restore') && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
              <span>Size</span>
              <input
                type="range"
                min={6}
                max={120}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                style={{ flex: 1, minWidth: 52 }}
              />
              <span className="prop-val-chip">{brushSize}px</span>
            </label>
            <label style={{ fontSize: 11, fontWeight: 600, color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
              <span>Soft</span>
              <input
                type="range"
                min={10}
                max={100}
                value={hardness}
                onChange={(e) => setHardness(Number(e.target.value))}
                style={{ flex: 1, minWidth: 48 }}
              />
              <span className="prop-val-chip">{hardness}%</span>
            </label>
          </div>
        )}

        {tool === 'magic-click' && (
          <label style={{ fontSize: 11, fontWeight: 600, color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            <span>Tolerance</span>
            <input
              type="range"
              min={8}
              max={90}
              value={magicTolerance}
              onChange={(e) => setMagicTolerance(Number(e.target.value))}
              style={{ flex: 1, maxWidth: 150 }}
            />
            <span className="prop-val-chip">{magicTolerance}</span>
          </label>
        )}

        {(tool === 'lasso-erase' || tool === 'lasso-keep') && (
          <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600, flex: 1 }}>
            {tool === 'lasso-keep'
              ? 'Trace around your subject — outside background is removed'
              : 'Trace around any spot — inside area is erased'}
          </span>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
          <button
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            disabled={historyCounts.past === 0}
            onClick={handleUndoStroke}
            title="Undo stroke (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            disabled={historyCounts.future === 0}
            onClick={handleRedoStroke}
            title="Redo stroke"
          >
            <Redo2 size={13} />
          </button>
          <button
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            onClick={handleResetToOriginal}
            title="Reset to original photo"
          >
            <RotateCcw size={13} />
          </button>
          <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.12)', margin: '0 3px' }} />
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => setCanvasZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            title="Zoom Out (-)"
          >
            <ZoomOut size={12} />
          </button>
          <span style={{ fontSize: 10.5, fontFamily: 'var(--mono)', fontWeight: 700, minWidth: 36, textAlign: 'center', color: '#E2E8F0' }}>
            {Math.round(canvasZoom * 100)}%
          </span>
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => setCanvasZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))}
            title="Zoom In (+)"
          >
            <ZoomIn size={12} />
          </button>
        </div>
      </div>

      {/* Interactive Scrollable Drawing Stage */}
      <div
        onWheel={(e) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          setCanvasZoom((z) =>
            e.deltaY < 0
              ? Math.min(3.5, Number((z + 0.2).toFixed(2)))
              : Math.max(0.5, Number((z - 0.2).toFixed(2)))
          );
        }}
        style={{
          height: 368,
          borderRadius: 14,
          overflow: 'auto',
          background: backdropCss,
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          padding: 12,
        }}
      >
        {loading ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Preparing interactive canvas…</div>
        ) : (
          <div
            style={{
              position: 'relative',
              width: dispW,
              height: dispH,
              flexShrink: 0,
              boxShadow: '0 0 0 1px rgba(255,255,255,0.2)',
            }}
          >
            <canvas
              ref={canvasRef}
              width={canvasDim.w}
              height={canvasDim.h}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                setHoverPos(null);
                if (isDrawingRef.current) handlePointerUp();
              }}
              style={{
                width: dispW,
                height: dispH,
                display: 'block',
                touchAction: 'none',
                cursor:
                  tool === 'erase' || tool === 'restore'
                    ? 'none'
                    : tool === 'magic-click'
                      ? 'cell'
                      : 'crosshair',
              }}
            />

            {/* Lasso Overlay Canvas */}
            <canvas
              ref={overlayCanvasRef}
              width={canvasDim.w}
              height={canvasDim.h}
              style={{
                position: 'absolute',
                inset: 0,
                width: dispW,
                height: dispH,
                pointerEvents: 'none',
              }}
            />

            {/* Live Circular Brush Ring Cursor */}
            {hoverPos && (tool === 'erase' || tool === 'restore') && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: hoverPos.x - cursorDiameterPx / 2,
                  top: hoverPos.y - cursorDiameterPx / 2,
                  width: cursorDiameterPx,
                  height: cursorDiameterPx,
                  borderRadius: '50%',
                  border: `2px solid ${tool === 'erase' ? '#F38C8C' : '#9AF2C1'}`,
                  background:
                    tool === 'erase'
                      ? 'rgba(243, 140, 140, 0.16)'
                      : 'rgba(154, 242, 193, 0.16)',
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
                  pointerEvents: 'none',
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Single Unified Status & Shortcut Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          padding: '7px 12px',
          borderRadius: 10,
          background: 'rgba(154, 242, 193, 0.08)',
          border: '1px solid rgba(154, 242, 193, 0.22)',
        }}
      >
        <span style={{ fontSize: 11.5, color: '#9AF2C1', fontWeight: 600 }}>
          {statusNote}
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
          Ctrl+Z Undo · [ ] Size · +/− Zoom
        </span>
      </div>
    </div>
  );
};
