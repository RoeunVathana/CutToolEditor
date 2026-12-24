import React, { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { MAGIC_RESIZE_PRESETS, type MagicFormatPreset } from '../../utils/designerToolkit';

interface MagicResizeModalProps {
  currentPageName: string;
  currentWidth: number;
  currentHeight: number;
  onClose: () => void;
  onGenerateFormats: (presets: MagicFormatPreset[]) => void;
}

export const MagicResizeModal: React.FC<MagicResizeModalProps> = ({
  currentPageName,
  currentWidth,
  currentHeight,
  onClose,
  onGenerateFormats,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(['ig-story', 'fb-banner', 'yt-thumb']);

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const chosen = MAGIC_RESIZE_PRESETS.filter((p) => selectedIds.includes(p.id));

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 115 }}>
      <div
        className="modal-card modal-card-spring"
        style={{ width: 520, maxWidth: '95vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '15px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              className="kpi-icon-badge"
              style={{ width: 32, height: 32, background: 'rgba(188,166,255,0.16)', color: 'var(--accent-secondary)' }}
            >
              <Sparkles size={16} />
            </div>
            <div>
              <div className="display-title" style={{ fontWeight: 700, fontSize: 15 }}>
                Magic Resize Campaign
              </div>
              <div className="subtext-meta" style={{ fontSize: 11 }}>
                Reflow &ldquo;{currentPageName}&rdquo; ({currentWidth} × {currentHeight}) into multiple campaign formats
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {MAGIC_RESIZE_PRESETS.map((preset) => {
              const active = selectedIds.includes(preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => toggle(preset.id)}
                  className="panel-section"
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    gap: 4,
                    cursor: 'pointer',
                    borderColor: active ? 'rgba(154, 242, 193, 0.55)' : undefined,
                    background: active
                      ? 'linear-gradient(135deg, rgba(154,242,193,0.12), rgba(188,166,255,0.08))'
                      : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span style={{ fontWeight: 700, fontSize: 12.5, color: active ? 'var(--accent)' : '#F8FAFC' }}>
                      {preset.name}
                    </span>
                    <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 9.5 }}>
                      {preset.tag}
                    </span>
                  </div>
                  <div className="subtext-meta" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>
                    {preset.width} × {preset.height} px
                  </div>
                </button>
              );
            })}
          </div>

          <div className="subtext-card" style={{ fontSize: 11.5 }}>
            Each selected format is created as a separate editable project in your Dashboard &amp; synced to PostgreSQL (your original design stays untouched).
          </div>
        </div>

        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span className="badge">{chosen.length} format(s) selected</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary btn-sm"
              disabled={chosen.length === 0}
              onClick={() => {
                onGenerateFormats(chosen);
                onClose();
              }}
            >
              <Check size={14} /> Generate {chosen.length} Campaign Design{chosen.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
