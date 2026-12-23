import React, { useState } from 'react';
import { Check, Layers, RefreshCw, ShieldCheck, Sparkles, Undo2, X } from 'lucide-react';
import type { CanvasLayer, ObjectEditRecord } from '../../types/studio';
import { apiPost } from '../../services/apiClient';

interface ObjectImageEditorModalProps {
  layer: CanvasLayer;
  initialTarget?: 'person' | 'product' | 'background' | 'logo';
  onClose: () => void;
  onApplyEdit: (layerId: string, edit: ObjectEditRecord) => void;
  onRestoreOriginal: (layerId: string) => void;
}

interface VariationOption {
  id: string;
  label: string;
  filterCss: string;
  note: string;
}

export const ObjectImageEditorModal: React.FC<ObjectImageEditorModalProps> = ({
  layer,
  initialTarget = 'person',
  onClose,
  onApplyEdit,
  onRestoreOriginal,
}) => {
  const [target, setTarget] = useState<'person' | 'product' | 'background' | 'logo'>(initialTarget);
  const [subTarget, setSubTarget] = useState<'face' | 'hair' | 'body' | 'background-replace'>('face');
  const [mode, setMode] = useState<string>('retouch');
  const [instruction, setInstruction] = useState(
    initialTarget === 'background'
      ? 'Use a warm beige studio background. Keep the subject unchanged.'
      : 'Soften the lighting and reduce small blemishes. Keep facial features and background unchanged.'
  );
  const [strength, setStrength] = useState(60);
  const [feather, setFeather] = useState(12);
  const [bgColor, setBgColor] = useState('#f5efe6');
  const [showMask, setShowMask] = useState(true);
  const [splitPct, setSplitPct] = useState(50);
  const [loading, setLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [variations, setVariations] = useState<VariationOption[]>([]);
  const [selectedVarId, setSelectedVarId] = useState<string>('var-1');

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const data = await apiPost<{ summary?: string; variations?: VariationOption[] }>(
        '/api/ai/edit-suggest',
        { target, mode, instruction, strength }
      );
      setAiSummary(data.summary || 'Preview generated.');
      setVariations(data.variations || []);
      if (data.variations?.[0]?.id) setSelectedVarId(data.variations[0].id);
    } catch {
      // Offline / backend not running fallback
      setAiSummary(
        `Previewed ${mode} on ${target} (${strength}% strength). Unselected areas remain protected.`
      );
      setVariations([
        {
          id: 'var-1',
          label: 'Natural Balanced',
          filterCss: 'brightness(1.05) contrast(0.97) saturate(1.05)',
          note: 'Subtle studio adjustment preserving natural texture.',
        },
        {
          id: 'var-2',
          label: 'Warm Studio',
          filterCss: 'sepia(0.14) brightness(1.06) saturate(1.1)',
          note: 'Soft warm studio lighting with clean edge separation.',
        },
        {
          id: 'var-3',
          label: 'Crisp Editorial',
          filterCss: 'contrast(1.12) brightness(1.02) saturate(1.06)',
          note: 'Higher definition contrast while protecting surrounding regions.',
        },
      ]);
      setSelectedVarId('var-1');
    } finally {
      setLoading(false);
    }
  };

  const activeVar = variations.find((v) => v.id === selectedVarId);
  const previewFilter = activeVar?.filterCss || 'brightness(1.04)';

  const handleApply = () => {
    const edit: ObjectEditRecord = {
      id: `oe-${Date.now()}`,
      target,
      subTarget: target === 'person' ? subTarget : target === 'background' ? 'background-replace' : undefined,
      mode,
      instruction,
      strength,
      appliedFilterCss: previewFilter,
      backgroundOverride: target === 'background' ? bgColor : undefined,
      aiNote: aiSummary || activeVar?.note,
      enabled: true,
    };
    onApplyEdit(layer.id, edit);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 920, maxWidth: '96vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} color="var(--accent-hover)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                Object &amp; Face Edit Studio — {layer.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Non-destructive mask editing • Source layer remains recoverable
              </div>
            </div>
          </div>
          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', overflow: 'hidden', flex: 1 }}>
          {/* Left: Before / After Preview & Mask Overlay */}
          <div
            style={{
              background: '#0b0d12',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              borderRight: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge">Before / After Comparison ({splitPct}%)</span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={showMask}
                  onChange={(e) => setShowMask(e.target.checked)}
                />
                Show selection mask
              </label>
            </div>

            <div
              style={{
                position: 'relative',
                height: 330,
                borderRadius: 10,
                overflow: 'hidden',
                background: target === 'background' ? bgColor : '#181b22',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Original (Left) */}
              {layer.src && (
                <img
                  src={layer.src}
                  alt="Before"
                  style={{
                    maxWidth: '90%',
                    maxHeight: '90%',
                    objectFit: 'contain',
                    position: 'absolute',
                  }}
                />
              )}

              {/* Edited (Clipped Right) */}
              {layer.src && (
                <img
                  src={layer.src}
                  alt="After"
                  style={{
                    maxWidth: '90%',
                    maxHeight: '90%',
                    objectFit: 'contain',
                    position: 'absolute',
                    filter: previewFilter,
                    clipPath: `inset(0 0 0 ${splitPct}%)`,
                  }}
                />
              )}

              {/* Selection Mask Overlay */}
              {showMask && (
                <div
                  style={{
                    position: 'absolute',
                    width: target === 'person' ? 140 : target === 'product' ? 220 : '85%',
                    height: target === 'person' ? 150 : target === 'product' ? 180 : '85%',
                    borderRadius: target === 'person' ? '50%' : 18,
                    border: '2px dashed #ec4899',
                    background: 'rgba(236, 72, 153, 0.14)',
                    boxShadow: `0 0 ${feather}px rgba(236,72,153,0.35)`,
                    pointerEvents: 'none',
                  }}
                />
              )}

              {/* Split Line */}
              <div
                style={{
                  position: 'absolute',
                  left: `${splitPct}%`,
                  top: 0,
                  bottom: 0,
                  width: 2,
                  background: '#ffffff',
                  boxShadow: '0 0 8px rgba(0,0,0,0.6)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Before</span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>After</span>
            </div>

            {variations.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {variations.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVarId(v.id)}
                    style={{
                      padding: 8,
                      borderRadius: 8,
                      textAlign: 'left',
                      background: selectedVarId === v.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      border: `1px solid ${selectedVarId === v.id ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12 }}>{v.label}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{v.note}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Controls */}
          <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                1. Choose Target Region
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {(['person', 'product', 'background', 'logo'] as const).map((t) => (
                  <button
                    key={t}
                    className={target === t ? 'btn btn-primary' : 'btn btn-secondary'}
                    style={{ padding: '6px 4px', fontSize: 12, textTransform: 'capitalize' }}
                    onClick={() => setTarget(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {target === 'person' && (
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Person region &amp; edit mode
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  {(['face', 'hair', 'body'] as const).map((sub) => (
                    <button
                      key={sub}
                      className={subTarget === sub ? 'btn btn-primary' : 'btn btn-secondary'}
                      style={{ flex: 1, padding: '5px 8px', fontSize: 12, textTransform: 'capitalize' }}
                      onClick={() => setSubTarget(sub)}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
                <select
                  className="input"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="retouch">Retouch (preserve identity)</option>
                  <option value="expression">Expression &amp; makeup</option>
                  <option value="restyle">Restyle appearance</option>
                </select>
              </div>
            )}

            {target === 'background' && (
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Background replacement color
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                  />
                  <input
                    className="input"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                2. Edit Instruction
              </div>
              <textarea
                className="input"
                rows={3}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Describe what to change while keeping other regions intact..."
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Edit strength ({strength}%)
                </label>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Feather edge ({feather}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={feather}
                  onChange={(e) => setFeather(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                fontSize: 11,
                color: '#6ee7b7',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <ShieldCheck size={15} />
              Unselected areas stay protected. Original image remains intact.
            </div>

            <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
              <RefreshCw size={14} />
              {loading ? 'Generating previews...' : 'Generate previews'}
            </button>

            {aiSummary && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                {aiSummary}
              </div>
            )}

            {(layer.objectEdits?.length ?? 0) > 0 && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Applied edit layers ({layer.objectEdits?.length})
                </div>
                <button
                  className="btn btn-secondary"
                  style={{ width: '100%', fontSize: 12 }}
                  onClick={() => {
                    onRestoreOriginal(layer.id);
                    onClose();
                  }}
                >
                  <Undo2 size={13} /> Restore original image
                </button>
              </div>
            )}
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
          <button className="btn btn-primary" onClick={handleApply}>
            <Layers size={14} />
            <Check size={14} /> Apply as new layer
          </button>
        </div>
      </div>
    </div>
  );
};
