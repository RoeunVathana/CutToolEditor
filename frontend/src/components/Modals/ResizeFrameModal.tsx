import React, { useState } from 'react';
import { ArrowLeftRight, Check, Maximize2, X } from 'lucide-react';
import type { Unit } from '../../types/studio';
import type { FrameResizeMode } from '../../utils/resizeFrame';

interface ResizeFrameModalProps {
  currentWidth: number;
  currentHeight: number;
  currentUnit: Unit;
  onClose: () => void;
  onApply: (opts: {
    width: number;
    height: number;
    unit: Unit;
    mode: FrameResizeMode;
    formatLabel: string;
  }) => void;
}

const FRAME_PRESETS: Array<{ name: string; width: number; height: number; tag: string }> = [
  { name: 'Instagram Post', width: 1080, height: 1080, tag: '1:1' },
  { name: 'Story / TikTok', width: 1080, height: 1920, tag: '9:16' },
  { name: 'YouTube / HD', width: 1280, height: 720, tag: '16:9' },
  { name: 'Facebook / Ad', width: 1200, height: 628, tag: 'Ad' },
  { name: 'Product Card', width: 800, height: 800, tag: '1:1' },
  { name: 'A4 Flyer / Print', width: 794, height: 1123, tag: 'A4' },
];

export const ResizeFrameModal: React.FC<ResizeFrameModalProps> = ({
  currentWidth,
  currentHeight,
  currentUnit,
  onClose,
  onApply,
}) => {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [unit, setUnit] = useState<Unit>(currentUnit);
  const [lockRatio, setLockRatio] = useState(false);
  const [mode, setMode] = useState<FrameResizeMode>('scale-artwork');

  const ratio = currentWidth / Math.max(1, currentHeight);

  const handleWidthChange = (nextW: number) => {
    const cleanW = Math.max(100, Math.min(4096, nextW || 100));
    setWidth(cleanW);
    if (lockRatio) {
      setHeight(Math.max(100, Math.min(4096, Math.round(cleanW / ratio))));
    }
  };

  const handleHeightChange = (nextH: number) => {
    const cleanH = Math.max(100, Math.min(4096, nextH || 100));
    setHeight(cleanH);
    if (lockRatio) {
      setWidth(Math.max(100, Math.min(4096, Math.round(cleanH * ratio))));
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 580, maxWidth: '95vw' }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            padding: '15px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Maximize2 size={17} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Custom Frame &amp; Canvas Size</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Current: {currentWidth} × {currentHeight} {currentUnit}
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
          {/* Quick Presets */}
          <div>
            <div className="panel-title" style={{ marginBottom: 8 }}>Quick Frame Presets</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {FRAME_PRESETS.map((p) => {
                const active = width === p.width && height === p.height;
                return (
                  <button
                    key={p.name}
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                      setUnit('px');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '9px 10px',
                      borderRadius: 9,
                      background: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 600, fontSize: 12 }}>{p.name}</span>
                      <span className="badge" style={{ fontSize: 9.5 }}>{p.tag}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {p.width} × {p.height} px
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Dimensions */}
          <div className="panel-section">
            <div className="panel-title">Custom Dimensions</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto 92px', gap: 8, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Width</label>
                <input
                  className="input"
                  type="number"
                  min={100}
                  max={4096}
                  value={width}
                  onChange={(e) => handleWidthChange(Number(e.target.value))}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Height</label>
                <input
                  className="input"
                  type="number"
                  min={100}
                  max={4096}
                  value={height}
                  onChange={(e) => handleHeightChange(Number(e.target.value))}
                />
              </div>
              <button
                className="btn btn-secondary"
                title="Swap portrait / landscape"
                onClick={() => {
                  setWidth(height);
                  setHeight(width);
                }}
              >
                <ArrowLeftRight size={14} />
              </button>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Unit</label>
                <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                  <option value="px">px</option>
                  <option value="in">in</option>
                  <option value="mm">mm</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={lockRatio}
                onChange={(e) => setLockRatio(e.target.checked)}
              />
              Lock aspect ratio
            </label>
          </div>

          {/* Resize Behavior Mode */}
          <div className="panel-section">
            <div className="panel-title">How should existing artwork adjust?</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(
                [
                  ['scale-artwork', 'Scale artwork', 'Proportionally scales all layers to fit'],
                  ['center-artwork', 'Center artwork', 'Keeps layer sizes, centers in new frame'],
                  ['canvas-only', 'Canvas only', 'Changes frame edges, keeps exact coords'],
                ] as const
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  style={{
                    textAlign: 'left',
                    padding: 10,
                    borderRadius: 9,
                    background: mode === id ? 'var(--accent-soft)' : '#0B0F16',
                    border: `1px solid ${mode === id ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, color: mode === id ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {title}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    {desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              onApply({
                width,
                height,
                unit,
                mode,
                formatLabel: `${width} × ${height} ${unit}`,
              });
              onClose();
            }}
          >
            <Check size={14} /> Apply Frame Size
          </button>
        </div>
      </div>
    </div>
  );
};
