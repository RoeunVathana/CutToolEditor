import React, { useEffect, useState } from 'react';
import {
  Check,
  Eraser,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type { CanvasLayer, ObjectEditRecord } from '../../types/studio';
import { apiPost } from '../../services/apiClient';
import { removeImageBackground, removeImageBackgroundAI } from '../../utils/removeBackground';
import { CutoutBrushCanvas } from './CutoutBrushCanvas';

interface ObjectImageEditorModalProps {
  layer: CanvasLayer;
  initialTarget?: 'person' | 'product' | 'background' | 'logo';
  initialCutoutEngine?: 'studio' | 'ai-neural' | 'manual-draw';
  onClose: () => void;
  onApplyEdit: (layerId: string, edit: ObjectEditRecord, cutoutDataUrl?: string) => void;
  onRestoreOriginal: (layerId: string) => void;
}

interface VariationOption {
  id: string;
  label: string;
  filterCss: string;
  note: string;
}

const CHECKERBOARD_BG =
  'repeating-conic-gradient(#1f2735 0% 25%, #131924 0% 50%) 50% / 18px 18px';

export const ObjectImageEditorModal: React.FC<ObjectImageEditorModalProps> = ({
  layer,
  initialTarget = 'person',
  initialCutoutEngine = 'studio',
  onClose,
  onApplyEdit,
  onRestoreOriginal,
}) => {
  const sourceImage = layer.originalSrc || layer.src || '';

  const [target, setTarget] = useState<'person' | 'product' | 'background' | 'logo'>(initialTarget);
  const [subTarget, setSubTarget] = useState<'face' | 'hair' | 'body' | 'background-replace'>('face');
  const [mode, setMode] = useState<string>('retouch');
  const [instruction, setInstruction] = useState(
    initialTarget === 'background'
      ? 'Remove background cleanly and preserve subject edges.'
      : 'Soften the lighting and reduce small blemishes. Keep facial features and background unchanged.'
  );
  const [strength, setStrength] = useState(60);
  const [feather, setFeather] = useState(14);
  const [showMask, setShowMask] = useState(initialTarget !== 'background');
  const [splitPct, setSplitPct] = useState(50);
  const [loading, setLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [variations, setVariations] = useState<VariationOption[]>([]);
  const [selectedVarId, setSelectedVarId] = useState<string>('var-1');

  // 3-Engine Remove Background controls (Draw / Brush, AI Neural HD, Smart Studio Matte)
  const [cutoutEngine, setCutoutEngine] = useState<'studio' | 'ai-neural' | 'manual-draw'>(
    initialCutoutEngine
  );
  const [drawSeedSrc, setDrawSeedSrc] = useState<string | null>(
    initialCutoutEngine === 'manual-draw' ? layer.src || null : null
  );
  const [bgMode, setBgMode] = useState<'transparent' | 'solid' | 'gradient'>('transparent');
  const [bgColor, setBgColor] = useState('#f5efe6');
  const [bgGradient, setBgGradient] = useState('linear-gradient(135deg, #0f172a 0%, #312e81 100%)');
  const [tolerance, setTolerance] = useState(40);
  const [softness, setSoftness] = useState(24);
  const [edgeChoke, setEdgeChoke] = useState(1);
  const [defringe, setDefringe] = useState(true);
  const [removeInterior, setRemoveInterior] = useState(true);
  const [trimTransparent, setTrimTransparent] = useState(false);
  const [useCustomKey, setUseCustomKey] = useState(false);
  const [customKeyColor, setCustomKeyColor] = useState('#ffffff');
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [bgStats, setBgStats] = useState<string>('');
  const [aiProgressText, setAiProgressText] = useState<string>('');
  const [aiProgressPct, setAiProgressPct] = useState<number>(0);
  const [removingBg, setRemovingBg] = useState(false);
  const [bgError, setBgError] = useState('');

  // Auto-preview live studio matte cutout whenever sliders change in Studio mode
  useEffect(() => {
    if (target !== 'background' || cutoutEngine !== 'studio' || !sourceImage) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setRemovingBg(true);
      setBgError('');
      void removeImageBackground(sourceImage, {
        tolerance,
        softness,
        edgeChoke,
        defringe,
        edgeSmooth: true,
        removeInterior,
        trimTransparent,
        keyColorHex: useCustomKey ? customKeyColor : undefined,
      })
        .then((res) => {
          if (cancelled) return;
          setCutoutUrl(res.dataUrl);
          setShowMask(false);
          setBgStats(
            `Studio Matte • Removed ${res.removedPercent}% • Key ${res.sampledHex}${defringe ? ' • Defringed' : ''}`
          );
        })
        .catch((err) => {
          if (cancelled) return;
          setBgError(err instanceof Error ? err.message : 'Background removal failed.');
        })
        .finally(() => {
          if (!cancelled) setRemovingBg(false);
        });
    }, 110);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    target,
    cutoutEngine,
    sourceImage,
    tolerance,
    softness,
    edgeChoke,
    defringe,
    removeInterior,
    trimTransparent,
    useCustomKey,
    customKeyColor,
  ]);

  const handleRemoveBackground = async (forcedEngine?: 'studio' | 'ai-neural') => {
    if (!sourceImage) return;
    const engine = forcedEngine || cutoutEngine;
    setRemovingBg(true);
    setBgError('');
    setAiProgressText('');
    setAiProgressPct(0);
    try {
      if (engine === 'ai-neural') {
        const res = await removeImageBackgroundAI(
          sourceImage,
          (text, pct) => {
            setAiProgressText(text);
            setAiProgressPct(pct);
          },
          trimTransparent
        );
        setCutoutUrl(res.dataUrl);
        setShowMask(false);
        setSplitPct(0);
        setBgStats('AI Neural HD Cutout (ISNet) • Clean hair & portrait edges');
      } else {
        const res = await removeImageBackground(sourceImage, {
          tolerance,
          softness,
          edgeChoke,
          defringe,
          edgeSmooth: true,
          removeInterior,
          trimTransparent,
          keyColorHex: useCustomKey ? customKeyColor : undefined,
        });
        setCutoutUrl(res.dataUrl);
        setShowMask(false);
        setSplitPct(0);
        setBgStats(
          `Studio Matte • Removed ${res.removedPercent}% • Key ${res.sampledHex}${defringe ? ' • Defringed' : ''}`
        );
      }
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Background removal failed. Try another image.');
    } finally {
      setRemovingBg(false);
      setAiProgressText('');
    }
  };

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
  const previewFilter = activeVar?.filterCss || (target === 'background' ? 'none' : 'brightness(1.04)');

  const stageBackdrop =
    target === 'background'
      ? bgMode === 'transparent'
        ? CHECKERBOARD_BG
        : bgMode === 'solid'
          ? bgColor
          : bgGradient
      : '#131822';

  const handleApply = () => {
    const resolvedBgOverride =
      target === 'background'
        ? bgMode === 'transparent'
          ? 'transparent'
          : bgMode === 'solid'
            ? bgColor
            : bgGradient
        : undefined;

    const edit: ObjectEditRecord = {
      id: `oe-${Date.now()}`,
      target,
      subTarget:
        target === 'person'
          ? subTarget
          : target === 'background'
            ? 'background-replace'
            : undefined,
      mode: target === 'background' ? (cutoutUrl ? 'remove-bg' : 'replace-bg') : mode,
      instruction,
      strength,
      appliedFilterCss: previewFilter === 'none' ? undefined : previewFilter,
      backgroundOverride: resolvedBgOverride,
      aiNote: bgStats || aiSummary || activeVar?.note,
      enabled: true,
    };

    onApplyEdit(layer.id, edit, cutoutUrl || undefined);
    onClose();
  };

  useEffect(() => {
    const onModalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleApply();
      }
    };
    window.addEventListener('keydown', onModalKey);
    return () => window.removeEventListener('keydown', onModalKey);
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 960, maxWidth: '96vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '15px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {target === 'background'
                  ? `Remove & Replace Background — ${layer.name}`
                  : `Object & Face Edit Studio — ${layer.name}`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Non-destructive cutout &amp; mask editing • Original image stays recoverable
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', overflow: 'hidden', flex: 1 }}>
          {/* Left: Interactive Draw-to-Remove Canvas OR Before / After Comparison Stage */}
          <div
            style={{
              background: '#090C11',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              borderRight: '1px solid var(--border)',
              overflowY: 'auto',
            }}
          >
            {target === 'background' && cutoutEngine === 'manual-draw' ? (
              <CutoutBrushCanvas
                originalSrc={sourceImage}
                initialCutoutSrc={drawSeedSrc}
                backdropCss={stageBackdrop}
                onChangeCutout={(dataUrl, note) => {
                  setCutoutUrl(dataUrl);
                  setBgStats(`Manual Draw Cutout • ${note}`);
                }}
              />
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="badge">
                    {cutoutUrl ? 'Cutout Ready • Drag slider for Before / After' : `Before / After (${splitPct}%)`}
                  </span>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={showMask}
                      onChange={(e) => setShowMask(e.target.checked)}
                    />
                    Show mask guide
                  </label>
                </div>

                <div
                  style={{
                    position: 'relative',
                    height: 340,
                    borderRadius: 12,
                    overflow: 'hidden',
                    background: stageBackdrop,
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {/* Original (Left side of split) */}
                  {sourceImage && (
                    <img
                      src={sourceImage}
                      alt="Before"
                      style={{
                        maxWidth: '90%',
                        maxHeight: '90%',
                        objectFit: 'contain',
                        position: 'absolute',
                        clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                      }}
                    />
                  )}

                  {/* Edited / Transparent Cutout (Right side of split) */}
                  {(cutoutUrl || sourceImage) && (
                    <img
                      src={cutoutUrl || sourceImage}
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
                        border: '2px dashed #9AF2C1',
                        background: 'rgba(154, 242, 193, 0.12)',
                        boxShadow: `0 0 ${feather}px rgba(154,242,193,0.35)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}

                  {/* Split Line */}
                  {splitPct > 0 && splitPct < 100 && (
                    <div
                      style={{
                        position: 'absolute',
                        left: `${splitPct}%`,
                        top: 0,
                        bottom: 0,
                        width: 2,
                        background: '#9AF2C1',
                        boxShadow: '0 0 10px rgba(0,0,0,0.7)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>After (Cutout)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Before (Original)</span>
                </div>
              </>
            )}

            {bgStats && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'rgba(154, 242, 193, 0.12)',
                  border: '1px solid rgba(154, 242, 193, 0.3)',
                  color: 'var(--accent)',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {bgStats}
              </div>
            )}

            {variations.length > 0 && target !== 'background' && (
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
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>{v.note}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Controls */}
          <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="panel-title" style={{ marginBottom: 8 }}>
                1. Target Region
              </div>
              <div className="pill-tabs" style={{ width: '100%' }}>
                {(['background', 'person', 'product', 'logo'] as const).map((t) => (
                  <button
                    key={t}
                    className={`pill-tab${target === t ? ' active' : ''}`}
                    style={{ flex: 1, padding: '6px 4px', fontSize: 12, textTransform: 'capitalize' }}
                    onClick={() => {
                      setTarget(t);
                      setShowMask(t !== 'background');
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {target === 'background' ? (
              <>
                <div className="panel-section">
                  <div className="panel-title">2. Cutout Engine</div>

                  <div className="pill-tabs" style={{ width: '100%' }}>
                    <button
                      className={`pill-tab${cutoutEngine === 'manual-draw' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 3px' }}
                      onClick={() => {
                        setDrawSeedSrc(cutoutUrl || layer.src || sourceImage);
                        setCutoutEngine('manual-draw');
                      }}
                    >
                      Draw / Brush
                    </button>
                    <button
                      className={`pill-tab${cutoutEngine === 'ai-neural' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 3px' }}
                      onClick={() => {
                        setCutoutEngine('ai-neural');
                        void handleRemoveBackground('ai-neural');
                      }}
                    >
                      AI Neural HD
                    </button>
                    <button
                      className={`pill-tab${cutoutEngine === 'studio' ? ' active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '6px 3px' }}
                      onClick={() => setCutoutEngine('studio')}
                    >
                      Studio Matte
                    </button>
                  </div>

                  {cutoutEngine !== 'manual-draw' && (
                    <button
                      className="btn btn-primary"
                      onClick={() => void handleRemoveBackground()}
                      disabled={removingBg || !sourceImage}
                      style={{ width: '100%', padding: '10px 14px' }}
                    >
                      <Eraser size={15} />
                      {removingBg
                        ? aiProgressText || 'Processing cutout…'
                        : cutoutEngine === 'ai-neural'
                          ? 'Run AI Neural HD Cutout'
                          : 'Re-run Studio Matte Cutout'}
                    </button>
                  )}

                  {removingBg && aiProgressPct > 0 && (
                    <div
                      style={{
                        height: 6,
                        borderRadius: 999,
                        background: 'var(--bg-surface)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${aiProgressPct}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, #9AF2C1, #BCA6FF)',
                          transition: 'width 0.2s',
                        }}
                      />
                    </div>
                  )}

                  {bgError && (
                    <div style={{ fontSize: 11.5, color: 'var(--danger)' }}>{bgError}</div>
                  )}

                  {cutoutEngine === 'manual-draw' ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.5,
                      }}
                    >
                      <div>
                        Draw directly on the left canvas to choose the exact position to remove or keep:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <li><strong>Erase Brush:</strong> paint over any background area to erase it.</li>
                        <li><strong>Keep / Restore:</strong> paint back original pixels if too much was removed.</li>
                        <li><strong>Draw Remove Area:</strong> trace an outline to erase everything inside.</li>
                        <li><strong>Draw Keep Area:</strong> trace around your subject to cut away everything outside.</li>
                        <li><strong>Magic Click:</strong> click inside any letter hole (O, A, R) to erase it cleanly.</li>
                      </ul>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setCutoutEngine('ai-neural');
                            void handleRemoveBackground('ai-neural');
                          }}
                        >
                          Auto AI First → Then Draw
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => setDrawSeedSrc(sourceImage)}
                        >
                          Start from Full Original
                        </button>
                      </div>
                    </div>
                  ) : cutoutEngine === 'studio' ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setTolerance(42);
                            setSoftness(24);
                            setEdgeChoke(1);
                            setDefringe(true);
                            setRemoveInterior(true);
                          }}
                        >
                          Preset: Logo / Text
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setTolerance(36);
                            setSoftness(28);
                            setEdgeChoke(1);
                            setDefringe(true);
                            setRemoveInterior(false);
                          }}
                        >
                          Preset: Solid Photo BG
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Tolerance ({tolerance})
                          </label>
                          <input
                            type="range"
                            min={5}
                            max={120}
                            value={tolerance}
                            onChange={(e) => setTolerance(Number(e.target.value))}
                            style={{ width: '100%' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Edge Smoothness ({softness})
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={60}
                            value={softness}
                            onChange={(e) => setSoftness(Number(e.target.value))}
                            style={{ width: '100%' }}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Trim Fringe / Edge Choke ({edgeChoke}px)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={1}
                          value={edgeChoke}
                          onChange={(e) => setEdgeChoke(Number(e.target.value))}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                        <input
                          type="checkbox"
                          checked={defringe}
                          onChange={(e) => setDefringe(e.target.checked)}
                        />
                        Defringe edges (remove black/color halo)
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                        <input
                          type="checkbox"
                          checked={removeInterior}
                          onChange={(e) => setRemoveInterior(e.target.checked)}
                        />
                        Remove inside letter holes &amp; enclosed gaps (O, A, R)
                      </label>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={useCustomKey}
                            onChange={(e) => setUseCustomKey(e.target.checked)}
                          />
                          Custom key color
                        </label>
                        {useCustomKey && (
                          <input
                            type="color"
                            value={customKeyColor}
                            onChange={(e) => setCustomKeyColor(e.target.value)}
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      Runs an in-browser <strong>ISNet AI neural network</strong> for studio-grade hair, portrait, and complex scene cutouts (first run downloads &amp; caches the model automatically).
                    </div>
                  )}

                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={trimTransparent}
                      onChange={(e) => setTrimTransparent(e.target.checked)}
                    />
                    Auto-trim empty transparent border
                  </label>
                </div>

                <div className="panel-section">
                  <div className="panel-title">3. New Background Fill</div>
                  <div className="pill-tabs" style={{ width: '100%' }}>
                    {(['transparent', 'solid', 'gradient'] as const).map((m) => (
                      <button
                        key={m}
                        className={`pill-tab${bgMode === m ? ' active' : ''}`}
                        style={{ flex: 1, fontSize: 11.5, textTransform: 'capitalize' }}
                        onClick={() => setBgMode(m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {bgMode === 'solid' && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                      <input className="input" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                    </div>
                  )}

                  {bgMode === 'gradient' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {[
                        ['Midnight', 'linear-gradient(135deg, #0f172a 0%, #312e81 100%)'],
                        ['Mint Glow', 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)'],
                        ['Warm Cream', 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)'],
                        ['Sunset', 'linear-gradient(135deg, #F59E0B 0%, #EC4899 100%)'],
                      ].map(([label, grad]) => (
                        <button
                          key={label}
                          onClick={() => setBgGradient(grad)}
                          style={{
                            padding: '8px 6px',
                            borderRadius: 7,
                            background: grad,
                            color: label === 'Midnight' || label === 'Sunset' ? '#FFFFFF' : '#090C11',
                            fontWeight: 700,
                            fontSize: 11.5,
                            border: bgGradient === grad ? '2px solid #FFFFFF' : '1px solid transparent',
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {target === 'person' && (
                  <div className="panel-section">
                    <div className="panel-title">Person Region &amp; Mode</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['face', 'hair', 'body'] as const).map((sub) => (
                        <button
                          key={sub}
                          className={subTarget === sub ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ flex: 1, textTransform: 'capitalize' }}
                          onClick={() => setSubTarget(sub)}
                        >
                          {sub}
                        </button>
                      ))}
                    </div>
                    <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
                      <option value="retouch">Retouch (preserve identity)</option>
                      <option value="expression">Expression &amp; makeup</option>
                      <option value="restyle">Restyle appearance</option>
                    </select>
                  </div>
                )}

                <div className="panel-section">
                  <div className="panel-title">Edit Instruction</div>
                  <textarea
                    className="input"
                    rows={3}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Strength ({strength}%)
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
                        Feather ({feather}px)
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
                  <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
                    <RefreshCw size={14} />
                    {loading ? 'Generating previews...' : 'Generate previews'}
                  </button>
                  {aiSummary && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{aiSummary}</div>
                  )}
                </div>
              </>
            )}

            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(141, 233, 184, 0.1)',
                border: '1px solid rgba(141, 233, 184, 0.28)',
                fontSize: 11.5,
                color: 'var(--success)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <ShieldCheck size={15} />
              Original image stays preserved and recoverable anytime.
            </div>

            {(layer.originalSrc || (layer.objectEdits?.length ?? 0) > 0) && (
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
            <Check size={14} /> Apply to canvas
          </button>
        </div>
      </div>
    </div>
  );
};
