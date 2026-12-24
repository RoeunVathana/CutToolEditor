import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import type { CanvasLayer } from '../../types/studio';
import {
  clampCropRect,
  fitAspectCropRect,
  type CropRectNormalized,
} from '../../utils/editorCutterHelpers';
import { createRafCoalescer } from '../../utils/smoothMotion';

interface ImageCropModalProps {
  layer: CanvasLayer;
  onClose: () => void;
  onApplyCrop: (croppedDataUrl: string, newAspectRatio: number) => void;
}

const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
  { id: '4:5', label: '4:5 Social', ratio: 4 / 5 },
  { id: '3:4', label: '3:4 ID', ratio: 3 / 4 },
  { id: '16:9', label: '16:9 Wide', ratio: 16 / 9 },
  { id: '9:16', label: '9:16 Story', ratio: 9 / 16 },
];

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  layer,
  onClose,
  onApplyCrop,
}) => {
  const sourceSrc = layer.src || layer.originalSrc || '';
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [naturalSize, setNaturalSize] = useState({ w: 800, h: 600 });
  const [aspectId, setAspectId] = useState<string>('free');
  const [crop, setCrop] = useState<CropRectNormalized>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);

  const activeRatio = ASPECT_PRESETS.find((p) => p.id === aspectId)?.ratio ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSelectAspect = (presetId: string) => {
    setAspectId(presetId);
    const ratio = ASPECT_PRESETS.find((p) => p.id === presetId)?.ratio ?? null;
    if (ratio) {
      setCrop(fitAspectCropRect(naturalSize.w, naturalSize.h, ratio));
    }
  };

  const startDragBox = (
    e: React.MouseEvent,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...crop };
    const raf = createRafCoalescer<CropRectNormalized>((nextCrop) => {
      setCrop(nextCrop);
    });

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / box.width;
      const dy = (ev.clientY - startY) / box.height;

      if (mode === 'move') {
        raf.schedule(clampCropRect({ x: orig.x + dx, y: orig.y + dy, w: orig.w, h: orig.h }));
        return;
      }

      let nextX = orig.x;
      let nextY = orig.y;
      let nextW = orig.w;
      let nextH = orig.h;

      if (mode.includes('e')) nextW = Math.max(0.1, orig.w + dx);
      if (mode.includes('s')) nextH = Math.max(0.1, orig.h + dy);
      if (mode.includes('w')) {
        const clampedDx = Math.min(orig.w - 0.1, Math.max(-orig.x, dx));
        nextX = orig.x + clampedDx;
        nextW = orig.w - clampedDx;
      }
      if (mode.includes('n')) {
        const clampedDy = Math.min(orig.h - 0.1, Math.max(-orig.y, dy));
        nextY = orig.y + clampedDy;
        nextH = orig.h - clampedDy;
      }

      if (activeRatio) {
        const imgAspect = naturalSize.w / Math.max(1, naturalSize.h);
        // Keep exact aspect ratio: (nextW * imgW) / (nextH * imgH) = activeRatio
        nextH = Math.min(1 - nextY, (nextW * imgAspect) / activeRatio);
        nextW = (nextH * activeRatio) / imgAspect;
      }

      raf.schedule(clampCropRect({ x: nextX, y: nextY, w: nextW, h: nextH }, 0.1));
    };

    const onUp = () => {
      raf.flush();
      raf.cancel();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || naturalSize.w <= 0 || naturalSize.h <= 0) return;

    // 1. Render rotated/flipped source first onto full-res temp canvas
    const temp = document.createElement('canvas');
    temp.width = naturalSize.w;
    temp.height = naturalSize.h;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;

    tCtx.save();
    tCtx.translate(temp.width / 2, temp.height / 2);
    if (rotateDeg) tCtx.rotate((rotateDeg * Math.PI) / 180);
    if (flipX || flipY) tCtx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    tCtx.drawImage(img, -temp.width / 2, -temp.height / 2, temp.width, temp.height);
    tCtx.restore();

    // 2. Extract exact cropped region
    const sx = Math.round(crop.x * temp.width);
    const sy = Math.round(crop.y * temp.height);
    const sw = Math.max(16, Math.round(crop.w * temp.width));
    const sh = Math.max(16, Math.round(crop.h * temp.height));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const oCtx = out.getContext('2d');
    if (!oCtx) return;
    oCtx.drawImage(temp, sx, sy, sw, sh, 0, 0, sw, sh);

    onApplyCrop(out.toDataURL('image/png'), sw / sh);
    onClose();
  };

  const outW = Math.max(1, Math.round(crop.w * naturalSize.w));
  const outH = Math.max(1, Math.round(crop.h * naturalSize.h));

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 115 }}>
      <div
        className="modal-card modal-card-spring"
        style={{ width: 860, maxWidth: '96vw', maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              className="kpi-icon-badge"
              style={{ width: 32, height: 32, background: 'rgba(154,242,193,0.14)', color: 'var(--accent)' }}
            >
              <Crop size={16} />
            </div>
            <div>
              <div className="display-title" style={{ fontWeight: 700, fontSize: 15 }}>
                Crop &amp; Straighten — {layer.name}
              </div>
              <div className="subtext-meta" style={{ fontSize: 11 }}>
                Drag corners or move frame · Original photo stays safely preserved
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 252px',
            gap: 0,
            flex: 1,
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          {/* Left Interactive Rule-of-Thirds Crop Stage */}
          <div
            className="studio-stage"
            style={{
              padding: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              minHeight: 380,
            }}
          >
            <div
              ref={stageRef}
              style={{
                position: 'relative',
                display: 'inline-block',
                maxWidth: '100%',
                maxHeight: 420,
                userSelect: 'none',
                borderRadius: 10,
                overflow: 'hidden',
                boxShadow: '0 24px 60px rgba(0,0,0,0.75)',
              }}
            >
              <img
                ref={imgRef}
                src={sourceSrc}
                alt={layer.name}
                crossOrigin="anonymous"
                draggable={false}
                onLoad={(e) => {
                  const im = e.currentTarget;
                  if (im.naturalWidth > 0 && im.naturalHeight > 0) {
                    setNaturalSize({ w: im.naturalWidth, h: im.naturalHeight });
                  }
                }}
                style={{
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: 410,
                  transform: `rotate(${rotateDeg}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`,
                  transition: 'transform 0.14s ease',
                }}
              />

              {/* Darkened Exterior Vignette Around Crop Frame */}
              <div
                onMouseDown={(e) => startDragBox(e, 'move')}
                style={{
                  position: 'absolute',
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                  border: '2px solid #9AF2C1',
                  boxShadow: '0 0 0 9999px rgba(4, 7, 13, 0.68)',
                  cursor: 'move',
                  boxSizing: 'border-box',
                }}
              >
                {/* Rule-of-Thirds Grid */}
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                  <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.28)' }} />
                  <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.28)' }} />
                  <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.28)' }} />
                  <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.28)' }} />
                </div>

                {/* Live Pixel Size Pill */}
                <div
                  className="glass-pill"
                  style={{
                    position: 'absolute',
                    bottom: 8,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontFamily: 'var(--mono)',
                    fontSize: 10,
                    pointerEvents: 'none',
                  }}
                >
                  {outW} × {outH} px
                </div>

                {/* 4 Corner Handles */}
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <div
                    key={corner}
                    onMouseDown={(e) => startDragBox(e, corner)}
                    style={{
                      position: 'absolute',
                      width: 14,
                      height: 14,
                      borderRadius: 4,
                      background: '#FFFFFF',
                      border: '2px solid #10B981',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                      cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize',
                      top: corner.includes('n') ? -7 : undefined,
                      bottom: corner.includes('s') ? -7 : undefined,
                      left: corner.includes('w') ? -7 : undefined,
                      right: corner.includes('e') ? -7 : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right Crop Controls */}
          <div
            style={{
              borderLeft: '1px solid var(--border)',
              background: 'var(--bg-panel)',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              overflowY: 'auto',
            }}
          >
            <div className="panel-section">
              <div className="panel-title">Aspect Ratio</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    className={aspectId === p.id ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                    style={{ fontSize: 11, padding: '6px 4px' }}
                    onClick={() => handleSelectAspect(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="panel-section">
              <div className="panel-title">
                <span>Straighten &amp; Flip</span>
                <span className="badge" style={{ fontFamily: 'var(--mono)' }}>{rotateDeg}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={rotateDeg}
                onChange={(e) => setRotateDeg(Number(e.target.value))}
                style={{ width: '100%' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '5px 4px' }}
                  onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                  title="Rotate 90°"
                >
                  <RotateCw size={12} /> 90°
                </button>
                <button
                  className={flipX ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{ fontSize: 11, padding: '5px 4px' }}
                  onClick={() => setFlipX((v) => !v)}
                  title="Flip Horizontal"
                >
                  <FlipHorizontal2 size={12} /> Flip H
                </button>
                <button
                  className={flipY ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  style={{ fontSize: 11, padding: '5px 4px' }}
                  onClick={() => setFlipY((v) => !v)}
                  title="Flip Vertical"
                >
                  <FlipVertical2 size={12} /> Flip V
                </button>
              </div>
            </div>

            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setAspectId('free');
                setCrop({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
                setRotateDeg(0);
                setFlipX(false);
                setFlipY(false);
              }}
            >
              <RotateCcw size={12} /> Reset Crop Frame
            </button>
          </div>
        </div>

        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleApply}>
            <Check size={14} /> Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
};
