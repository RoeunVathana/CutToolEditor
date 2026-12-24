import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { CanvasLayer, ObjectEditRecord } from '../../types/studio';
import { apiPost } from '../../services/apiClient';
import {
  composeCutoutWithEffects,
  DEFAULT_PORTRAIT_REFINE,
  refineCutoutDataUrl,
  removeImageBackground,
  removeImageBackgroundAI,
} from '../../utils/removeBackground';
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

const STUDIO_SCENE_BACKGROUNDS: Array<{ id: string; label: string; url: string }> = [
  {
    id: 'softbox',
    label: 'Studio Softbox',
    url:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><defs><radialGradient id="g" cx="50%" cy="38%" r="70%"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="55%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#64748B"/></radialGradient></defs><rect width="800" height="800" fill="url(#g)"/></svg>`
      ),
  },
  {
    id: 'office',
    label: 'Modern Office',
    url:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="50%" stop-color="#334155"/><stop offset="100%" stop-color="#0F172A"/></linearGradient></defs><rect width="800" height="800" fill="url(#bg)"/><circle cx="180" cy="200" r="110" fill="#38BDF8" fill-opacity="0.22"/><circle cx="620" cy="180" r="140" fill="#9AF2C1" fill-opacity="0.18"/><circle cx="460" cy="540" r="160" fill="#BCA6FF" fill-opacity="0.15"/><rect x="80" y="90" width="220" height="420" rx="18" fill="#FFFFFF" fill-opacity="0.06"/><rect x="500" y="130" width="220" height="390" rx="18" fill="#FFFFFF" fill-opacity="0.05"/></svg>`
      ),
  },
  {
    id: 'sunset',
    label: 'Golden Bokeh',
    url:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7C2D12"/><stop offset="50%" stop-color="#EA580C"/><stop offset="100%" stop-color="#FDE047"/></linearGradient></defs><rect width="800" height="800" fill="url(#bg)"/><circle cx="170" cy="210" r="95" fill="#FEF08A" fill-opacity="0.34"/><circle cx="610" cy="260" r="120" fill="#FDE68A" fill-opacity="0.28"/><circle cx="380" cy="580" r="140" fill="#FB923C" fill-opacity="0.35"/></svg>`
      ),
  },
  {
    id: 'aurora',
    label: 'Aurora Stage',
    url:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#060A14"/><stop offset="50%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1E1B4B"/></linearGradient></defs><rect width="800" height="800" fill="url(#bg)"/><ellipse cx="220" cy="240" rx="220" ry="140" fill="#9AF2C1" fill-opacity="0.26"/><ellipse cx="600" cy="520" rx="240" ry="160" fill="#BCA6FF" fill-opacity="0.24"/></svg>`
      ),
  },
];

const ID_SOLID_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'White', hex: '#FFFFFF' },
  { label: 'ID Blue', hex: '#0095D9' },
  { label: 'ID Royal', hex: '#1D4ED8' },
  { label: 'ID Red', hex: '#C8102E' },
  { label: 'Cream', hex: '#F5EFE6' },
  { label: 'Gray', hex: '#CBD5E1' },
  { label: 'Dark', hex: '#0F172A' },
];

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
  const [bgMode, setBgMode] = useState<'transparent' | 'solid' | 'gradient' | 'photo'>('transparent');
  const [bgColor, setBgColor] = useState('#0095D9');
  const [bgGradient, setBgGradient] = useState('linear-gradient(135deg, #0f172a 0%, #312e81 100%)');
  const [bgPhotoUrl, setBgPhotoUrl] = useState(STUDIO_SCENE_BACKGROUNDS[0].url);
  const [bgBlurPx, setBgBlurPx] = useState(4);
  const [proofBg, setProofBg] = useState<'checker' | 'white' | 'dark' | 'blue' | 'red'>('checker');

  // Photoshop-Grade Select & Mask Refinement Sliders (works LIVE on AI Neural & Studio Matte!)
  const [decontaminate, setDecontaminate] = useState(DEFAULT_PORTRAIT_REFINE.decontaminate);
  const [spillSuppression, setSpillSuppression] = useState(DEFAULT_PORTRAIT_REFINE.spillSuppression);
  const [shiftEdgePx, setShiftEdgePx] = useState(DEFAULT_PORTRAIT_REFINE.shiftEdgePx);
  const [edgeFeatherPx, setEdgeFeatherPx] = useState(DEFAULT_PORTRAIT_REFINE.featherPx);
  const [outlinePx, setOutlinePx] = useState(0);
  const [outlineColor, setOutlineColor] = useState('#FFFFFF');
  const [cutoutShadow, setCutoutShadow] = useState(false);

  // Raw un-refined AI cutout & sampled original border color for instant slider refinement
  const [rawAiCutoutUrl, setRawAiCutoutUrl] = useState<string | null>(null);
  const [detectedBackdropRgb, setDetectedBackdropRgb] = useState<[number, number, number] | undefined>(undefined);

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
  const [applyingComposite, setApplyingComposite] = useState(false);
  const [bgError, setBgError] = useState('');

  // Instant ~20ms live Photoshop Edge Refine whenever sliders move after an AI Neural HD Cutout!
  useEffect(() => {
    if (target !== 'background' || cutoutEngine !== 'ai-neural' || !rawAiCutoutUrl) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void refineCutoutDataUrl(rawAiCutoutUrl, {
        decontaminate,
        spillSuppression,
        shiftEdgePx,
        featherPx: edgeFeatherPx,
        backdropRgb: detectedBackdropRgb,
        trimTransparent,
      })
        .then((refined) => {
          if (cancelled) return;
          setCutoutUrl(refined);
          setBgStats(
            `AI Portrait HD • Halo Kill ${decontaminate}% • Spill ${spillSuppression}% • Edge ${shiftEdgePx > 0 ? `+${shiftEdgePx}` : shiftEdgePx}px`
          );
        })
        .catch(() => {});
    }, 90);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    target,
    cutoutEngine,
    rawAiCutoutUrl,
    detectedBackdropRgb,
    decontaminate,
    spillSuppression,
    shiftEdgePx,
    edgeFeatherPx,
    trimTransparent,
  ]);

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
          trimTransparent,
          {
            decontaminate,
            spillSuppression,
            shiftEdgePx,
            featherPx: edgeFeatherPx,
          }
        );
        setRawAiCutoutUrl(res.rawCutoutDataUrl || res.dataUrl);
        setDetectedBackdropRgb(res.backdropRgb);
        setCutoutUrl(res.dataUrl);
        setShowMask(false);
        setSplitPct(0);
        setBgStats(
          `AI Portrait HD (ISNet) • Decontaminated ${decontaminate}% • Spill Kill ${spillSuppression}%`
        );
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

  const proofBackdropCss =
    proofBg === 'white'
      ? '#FFFFFF'
      : proofBg === 'dark'
        ? '#090D16'
        : proofBg === 'blue'
          ? '#0095D9'
          : proofBg === 'red'
            ? '#C8102E'
            : CHECKERBOARD_BG;

  const stageBackdrop =
    target === 'background'
      ? bgMode === 'transparent'
        ? proofBackdropCss
        : bgMode === 'solid'
          ? bgColor
          : bgMode === 'gradient'
            ? bgGradient
            : '#0D1320'
      : '#131822';

  const buildFinalCutoutUrl = async (): Promise<string | undefined> => {
    if (!cutoutUrl) return undefined;
    const needsComposite =
      outlinePx > 0 || cutoutShadow || bgMode === 'solid' || bgMode === 'gradient' || bgMode === 'photo';
    if (!needsComposite) return cutoutUrl;
    return composeCutoutWithEffects({
      cutoutDataUrl: cutoutUrl,
      bgMode,
      bgColor,
      bgGradient,
      bgPhotoUrl,
      bgBlurPx,
      outlinePx,
      outlineColor,
      dropShadow: cutoutShadow,
      trimTransparent,
    });
  };

  const handleDownloadCutoutPng = async () => {
    const finalUrl = (await buildFinalCutoutUrl()) || cutoutUrl;
    if (!finalUrl) return;
    const a = document.createElement('a');
    a.href = finalUrl;
    a.download = `${layer.name.replace(/\s+/g, '-').toLowerCase()}-cutout.png`;
    a.click();
  };

  const handleApply = async () => {
    setApplyingComposite(true);
    try {
      const bakedCutoutUrl = await buildFinalCutoutUrl();
      const resolvedBgOverride =
        target === 'background'
          ? bgMode === 'transparent'
            ? 'transparent'
            : bgMode === 'solid'
              ? bgColor
              : bgMode === 'gradient'
                ? bgGradient
                : 'transparent'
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
        mode: target === 'background' ? (bakedCutoutUrl ? 'remove-bg' : 'replace-bg') : mode,
        instruction,
        strength,
        appliedFilterCss: previewFilter === 'none' ? undefined : previewFilter,
        backgroundOverride: resolvedBgOverride,
        aiNote: bgStats || aiSummary || activeVar?.note,
        enabled: true,
      };

      onApplyEdit(layer.id, edit, bakedCutoutUrl || undefined);
      onClose();
    } finally {
      setApplyingComposite(false);
    }
  };

  useEffect(() => {
    const onModalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleApply();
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
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background:
              'linear-gradient(95deg, rgba(154,242,193,0.1) 0%, rgba(188,166,255,0.11) 55%, rgba(10,14,24,0.92) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
                color: '#06120B',
                display: 'grid',
                placeItems: 'center',
                boxShadow: '0 6px 18px rgba(154,242,193,0.28)',
              }}
            >
              <Sparkles size={17} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#FFFFFF' }}>
                {target === 'background'
                  ? `Background & Cutout Studio — ${layer.name}`
                  : `Smart Photo Retouch — ${layer.name}`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 1 }}>
                Safe non-destructive editing · Your original photo is always kept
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge">
                    {cutoutUrl ? 'Cutout Ready • Inspect Hair & Edges' : `Before / After (${splitPct}%)`}
                  </span>
                  {target === 'background' && bgMode === 'transparent' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginRight: 2 }}>
                        Proof BG:
                      </span>
                      {(
                        [
                          ['checker', 'Grid'],
                          ['white', 'White'],
                          ['dark', 'Dark'],
                          ['blue', 'ID Blue'],
                          ['red', 'ID Red'],
                        ] as const
                      ).map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          className={proofBg === id ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          style={{ padding: '2px 7px', fontSize: 10 }}
                          onClick={() => setProofBg(id)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={showMask}
                        onChange={(e) => setShowMask(e.target.checked)}
                      />
                      Show mask guide
                    </label>
                  )}
                </div>

                <div
                  style={{
                    position: 'relative',
                    height: 360,
                    borderRadius: 12,
                    overflow: 'hidden',
                    background: stageBackdrop,
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {/* Custom / Scene Photo Backdrop with Live DSLR Bokeh Blur */}
                  {target === 'background' && bgMode === 'photo' && bgPhotoUrl && (
                    <img
                      src={bgPhotoUrl}
                      alt="Replacement background"
                      style={{
                        position: 'absolute',
                        inset: -16,
                        width: 'calc(100% + 32px)',
                        height: 'calc(100% + 32px)',
                        objectFit: 'cover',
                        filter: bgBlurPx > 0 ? `blur(${bgBlurPx}px)` : undefined,
                        pointerEvents: 'none',
                      }}
                    />
                  )}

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
                        filter: [
                          previewFilter !== 'none' ? previewFilter : '',
                          outlinePx > 0
                            ? `drop-shadow(${outlinePx}px 0 0 ${outlineColor}) drop-shadow(-${outlinePx}px 0 0 ${outlineColor}) drop-shadow(0 ${outlinePx}px 0 ${outlineColor}) drop-shadow(0 -${outlinePx}px 0 ${outlineColor})`
                            : '',
                          cutoutShadow ? 'drop-shadow(0 14px 24px rgba(0,0,0,0.52))' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined,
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

            {bgStats && !(target === 'background' && cutoutEngine === 'manual-draw') && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'rgba(154, 242, 193, 0.1)',
                  border: '1px solid rgba(154, 242, 193, 0.28)',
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
                        gap: 9,
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.5,
                      }}
                    >
                      <div
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.075)',
                          color: '#CBD5E1',
                        }}
                      >
                        Paint directly on the photo to <strong style={{ color: '#FCA5A5' }}>Erase</strong> or{' '}
                        <strong style={{ color: '#9AF2C1' }}>Restore</strong>, trace with{' '}
                        <strong style={{ color: '#F8FAFC' }}>Cut / Keep Area</strong>, or click holes with{' '}
                        <strong style={{ color: '#BCA6FF' }}>Magic</strong>.
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setCutoutEngine('ai-neural');
                            void handleRemoveBackground('ai-neural');
                          }}
                        >
                          <Sparkles size={11} /> AI Auto First
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => setDrawSeedSrc(sourceImage)}
                        >
                          Reset to Original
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {/* 1-Click Smart Studio Cutout Presets */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ai btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setDecontaminate(92);
                            setSpillSuppression(96);
                            setShiftEdgePx(-1);
                            setEdgeFeatherPx(1);
                            setOutlinePx(0);
                            setCutoutShadow(false);
                            if (!rawAiCutoutUrl) void handleRemoveBackground('ai-neural');
                          }}
                        >
                          <Wand2 size={11} color="var(--accent)" /> ID / Portrait HD
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11 }}
                          onClick={() => {
                            setDecontaminate(85);
                            setSpillSuppression(80);
                            setShiftEdgePx(-1);
                            setEdgeFeatherPx(1);
                            setOutlinePx(10);
                            setOutlineColor('#FFFFFF');
                            setCutoutShadow(true);
                            if (!rawAiCutoutUrl) void handleRemoveBackground('ai-neural');
                          }}
                        >
                          <Sparkles size={11} color="var(--accent-secondary)" /> Sticker Cutout
                        </button>
                      </div>

                      {/* Real-Time Photoshop "Select & Mask" Edge Refine Sliders */}
                      <div
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: 'rgba(154, 242, 193, 0.05)',
                          border: '1px solid rgba(154, 242, 193, 0.2)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>Edge &amp; Hair Halo Killer (Live)</span>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Instant</span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <div>
                            <label style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                              Decontaminate ({decontaminate}%)
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={decontaminate}
                              onChange={(e) => setDecontaminate(Number(e.target.value))}
                              style={{ width: '100%' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                              Cyan/Green Spill ({spillSuppression}%)
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={spillSuppression}
                              onChange={(e) => setSpillSuppression(Number(e.target.value))}
                              style={{ width: '100%' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                              Shift Edge ({shiftEdgePx > 0 ? `+${shiftEdgePx}` : shiftEdgePx}px)
                            </label>
                            <input
                              type="range"
                              min={-4}
                              max={2}
                              step={1}
                              value={shiftEdgePx}
                              onChange={(e) => setShiftEdgePx(Number(e.target.value))}
                              style={{ width: '100%' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                              Hair Feather ({edgeFeatherPx}px)
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={4}
                              step={1}
                              value={edgeFeatherPx}
                              onChange={(e) => setEdgeFeatherPx(Number(e.target.value))}
                              style={{ width: '100%' }}
                            />
                          </div>
                        </div>
                      </div>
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
                  <div className="panel-title">3. New Background &amp; Sticker FX</div>
                  <div className="pill-tabs" style={{ width: '100%' }}>
                    {(
                      [
                        ['transparent', 'None'],
                        ['solid', 'ID Solid'],
                        ['gradient', 'Gradient'],
                        ['photo', 'Scene / Photo'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        className={`pill-tab${bgMode === m ? ' active' : ''}`}
                        style={{ flex: 1, fontSize: 10.5, padding: '5px 3px' }}
                        onClick={() => setBgMode(m)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {bgMode === 'solid' && (
                    <>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {ID_SOLID_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '4px 7px',
                              fontSize: 10.5,
                              borderColor: bgColor.toLowerCase() === p.hex.toLowerCase() ? 'var(--accent)' : undefined,
                            }}
                            onClick={() => setBgColor(p.hex)}
                          >
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: 999,
                                background: p.hex,
                                border: '1px solid rgba(255,255,255,0.4)',
                                display: 'inline-block',
                              }}
                            />
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                        <input className="input" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                      </div>
                    </>
                  )}

                  {bgMode === 'gradient' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {[
                        ['Midnight', 'linear-gradient(135deg, #0f172a 0%, #312e81 100%)'],
                        ['Mint Glow', 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)'],
                        ['Warm Cream', 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)'],
                        ['Sunset', 'linear-gradient(135deg, #F59E0B 0%, #EC4899 100%)'],
                        ['Royal Studio', 'linear-gradient(135deg, #1E3A8A 0%, #0EA5E9 100%)'],
                        ['Velvet Rose', 'linear-gradient(135deg, #4C0519 0%, #BE185D 100%)'],
                      ].map(([label, grad]) => (
                        <button
                          key={label}
                          onClick={() => setBgGradient(grad)}
                          style={{
                            padding: '8px 6px',
                            borderRadius: 7,
                            background: grad,
                            color: label === 'Warm Cream' || label === 'Mint Glow' ? '#090C11' : '#FFFFFF',
                            fontWeight: 700,
                            fontSize: 11,
                            border: bgGradient === grad ? '2px solid #FFFFFF' : '1px solid transparent',
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  {bgMode === 'photo' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        {STUDIO_SCENE_BACKGROUNDS.map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => setBgPhotoUrl(sc.url)}
                            style={{
                              padding: '7px 6px',
                              borderRadius: 8,
                              background: `url(${sc.url}) center/cover`,
                              color: sc.id === 'softbox' ? '#090C11' : '#FFFFFF',
                              fontWeight: 700,
                              fontSize: 11,
                              textShadow: sc.id === 'softbox' ? 'none' : '0 1px 6px rgba(0,0,0,0.85)',
                              border: bgPhotoUrl === sc.url ? '2px solid var(--accent)' : '1px solid var(--border)',
                            }}
                          >
                            {sc.label}
                          </button>
                        ))}
                      </div>
                      <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', width: '100%', fontSize: 11 }}>
                        <Upload size={12} /> <ImageIcon size={12} /> Upload Custom Background Photo
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            const reader = new FileReader();
                            reader.onload = () => setBgPhotoUrl(String(reader.result || ''));
                            reader.readAsDataURL(f);
                          }}
                        />
                      </label>
                      <div>
                        <label style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          DSLR Background Blur ({bgBlurPx}px)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          value={bgBlurPx}
                          onChange={(e) => setBgBlurPx(Number(e.target.value))}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Pro Sticker Outline + Studio Shadow Controls */}
                  <div
                    style={{
                      borderTop: '1px solid var(--border)',
                      paddingTop: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        Sticker Outline ({outlinePx}px)
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        {['#FFFFFF', '#9AF2C1', '#FACC15', '#090D16'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            className="swatch-dot"
                            style={{
                              width: 16,
                              height: 16,
                              background: hex,
                              border: outlineColor === hex ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.3)',
                            }}
                            onClick={() => {
                              setOutlineColor(hex);
                              if (outlinePx === 0) setOutlinePx(8);
                            }}
                          />
                        ))}
                        <input
                          type="color"
                          value={outlineColor}
                          onChange={(e) => setOutlineColor(e.target.value)}
                          style={{ width: 22, height: 22, padding: 0, border: 'none' }}
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      value={outlinePx}
                      onChange={(e) => setOutlinePx(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={cutoutShadow}
                        onChange={(e) => setCutoutShadow(e.target.checked)}
                      />
                      Add realistic Studio Drop Shadow
                    </label>
                  </div>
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
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <div>
            {target === 'background' && cutoutUrl && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleDownloadCutoutPng()}
              >
                <Download size={14} /> Download Cutout PNG
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={applyingComposite}
              onClick={() => void handleApply()}
            >
              <Layers size={14} />
              <Check size={14} /> {applyingComposite ? 'Baking PNG…' : 'Apply to canvas'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
