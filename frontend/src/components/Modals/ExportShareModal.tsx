import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Download, Share2, Sparkles, X } from 'lucide-react';
import type { DesignPage, PreflightIssue, StudioProject } from '../../types/studio';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../../types/editor';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { applyCanvasMaskClip, mapBlendModeToCanvasOp } from '../../utils/editorCutterHelpers';
import { buildWavMixBuffer } from '../../utils/subtitleParser';
import { exportCutTimelineToWebm } from '../../utils/exportCutVideo';

export type ExportFormat = 'png' | 'jpg' | 'pdf' | 'webm' | 'wav' | 'json';

interface ExportShareModalProps {
  mode: 'export' | 'share';
  project: StudioProject;
  activePageId: string;
  preflightIssues: PreflightIssue[];
  onClose: () => void;
  onAutoFixIssues?: () => void;
  onBeforeExportFlush?: () => Promise<boolean>;
  onExportCompleted?: (format: ExportFormat, pageCount?: number) => void;
}

export const ExportShareModal: React.FC<ExportShareModalProps> = ({
  mode,
  project,
  activePageId,
  preflightIssues,
  onClose,
  onAutoFixIssues,
  onBeforeExportFlush,
  onExportCompleted,
}) => {
  const [format, setFormat] = useState<ExportFormat>(
    project.mode === 'audio' ? 'wav' : project.mode === 'video' ? 'webm' : 'png'
  );
  const [pageScope, setPageScope] = useState<'current' | 'all'>('current');
  const [scale, setScale] = useState<1 | 2>(1);
  const [quality, setQuality] = useState(92);
  const [exporting, setExporting] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState<number | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedDone, setExportedDone] = useState(false);

  const [shareAccess, setShareAccess] = useState<'view' | 'edit'>('view');
  const [copiedLink, setCopiedLink] = useState(false);

  const activePage = project.pages.find((p) => p.id === activePageId) || project.pages[0];
  const blockingErrors = preflightIssues.filter((i) => i.severity === 'error');

  const renderPageToCanvas = async (
    page: DesignPage,
    targetFormat: ExportFormat
  ): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = project.width * scale;
    canvas.height = project.height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.scale(scale, scale);
    if (page.background !== 'transparent' || targetFormat === 'jpg') {
      const bgVal = page.background || '#ffffff';
      if (bgVal.startsWith('linear-gradient')) {
        const hexes = bgVal.match(/#[0-9a-fA-F]{3,6}/g) || ['#ffffff', '#eef2ff'];
        const grad = ctx.createLinearGradient(0, 0, project.width, project.height);
        hexes.forEach((hex, idx) => {
          grad.addColorStop(hexes.length === 1 ? 0 : idx / (hexes.length - 1), hex);
        });
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = bgVal !== 'transparent' ? bgVal : '#ffffff';
      }
      ctx.fillRect(0, 0, project.width, project.height);
    }

    for (const layer of page.layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity ?? 1;
      ctx.globalCompositeOperation = mapBlendModeToCanvasOp(layer.blendMode);
      if (layer.rotation || layer.flipX || layer.flipY) {
        const cx = layer.x + layer.width / 2;
        const cy = layer.y + layer.height / 2;
        ctx.translate(cx, cy);
        if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
        if (layer.flipX || layer.flipY) {
          ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
        }
        ctx.translate(-cx, -cy);
      }
      if (layer.shadow && layer.shadow !== 'none') {
        ctx.shadowColor =
          layer.shadow === 'glow' ? 'rgba(154, 242, 193, 0.55)' : 'rgba(0, 0, 0, 0.36)';
        ctx.shadowBlur = layer.shadow === 'elevated' ? 32 : 18;
        ctx.shadowOffsetY = layer.shadow === 'glow' ? 0 : 10;
      }
      if (layer.type === 'shape') {
        if (layer.blurPx && layer.blurPx > 0) ctx.filter = `blur(${layer.blurPx}px)`;
        if (layer.shapeKind === 'path' && layer.pathData) {
          ctx.save();
          ctx.translate(layer.x, layer.y);
          ctx.strokeStyle = layer.stroke || layer.fill || '#9AF2C1';
          ctx.lineWidth = layer.strokeWidth || 5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke(new Path2D(layer.pathData));
          ctx.restore();
        } else if (layer.shapeKind === 'triangle') {
          ctx.fillStyle = layer.fill || '#9AF2C1';
          ctx.beginPath();
          ctx.moveTo(layer.x + layer.width / 2, layer.y);
          ctx.lineTo(layer.x + layer.width, layer.y + layer.height);
          ctx.lineTo(layer.x, layer.y + layer.height);
          ctx.closePath();
          ctx.fill();
        } else if (layer.shapeKind === 'star') {
          ctx.fillStyle = layer.fill || '#F4C56B';
          const cx = layer.x + layer.width / 2;
          const cy = layer.y + layer.height / 2;
          const rx = layer.width * 0.48;
          const ry = layer.height * 0.48;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const angle = (i * Math.PI) / 5 - Math.PI / 2;
            const mult = i % 2 === 0 ? 1 : 0.44;
            const px = cx + Math.cos(angle) * rx * mult;
            const py = cy + Math.sin(angle) * ry * mult;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else if (layer.shapeKind === 'line') {
          const cy = layer.y + layer.height / 2;
          ctx.strokeStyle = layer.fill || '#9AF2C1';
          ctx.fillStyle = layer.fill || '#9AF2C1';
          ctx.lineWidth = Math.max(3, layer.strokeWidth || 5);
          ctx.beginPath();
          ctx.moveTo(layer.x, cy);
          ctx.lineTo(layer.x + layer.width - 14, cy);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(layer.x + layer.width, cy);
          ctx.lineTo(layer.x + layer.width - 16, cy - 8);
          ctx.lineTo(layer.x + layer.width - 16, cy + 8);
          ctx.closePath();
          ctx.fill();
        } else {
          if (layer.fillGradient) {
            const hexes = layer.fillGradient.match(/#[0-9a-fA-F]{3,6}/g) || ['#9AF2C1', '#BCA6FF'];
            const grad = ctx.createLinearGradient(
              layer.x,
              layer.y,
              layer.x + layer.width,
              layer.y + layer.height
            );
            hexes.forEach((hex, idx) => {
              grad.addColorStop(hexes.length === 1 ? 0 : idx / (hexes.length - 1), hex);
            });
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = layer.fill || '#9AF2C1';
          }
          ctx.beginPath();
          const r =
            layer.shapeKind === 'circle'
              ? Math.min(layer.width, layer.height) / 2
              : layer.shapeKind === 'pill'
                ? Math.min(layer.width, layer.height) / 2
                : layer.cornerRadius ?? 0;
          ctx.roundRect(layer.x, layer.y, layer.width, layer.height, r);
          ctx.fill();
          if (layer.strokeWidth && layer.strokeWidth > 0) {
            ctx.strokeStyle = layer.stroke || '#111827';
            ctx.lineWidth = layer.strokeWidth;
            ctx.stroke();
          }
        }
      } else if (layer.type === 'text' && layer.text) {
        const fs = layer.fontSize || 24;
        const lh = (layer.lineHeight || 1.25) * fs;
        const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
        if (effect === 'pill') {
          ctx.fillStyle = layer.textBgColor || '#111827';
          ctx.beginPath();
          ctx.roundRect(layer.x, layer.y, layer.width, layer.height, 999);
          ctx.fill();
        }
        if (effect === 'shadow' || effect === 'neon' || effect === 'retro') {
          ctx.shadowColor =
            effect === 'neon' ? layer.color || '#9AF2C1' : 'rgba(0,0,0,0.38)';
          ctx.shadowBlur = effect === 'neon' ? 22 : effect === 'retro' ? 0 : 14;
          ctx.shadowOffsetX = effect === 'retro' ? 4 : 0;
          ctx.shadowOffsetY = effect === 'retro' ? 4 : effect === 'shadow' ? 4 : 0;
        }
        ctx.fillStyle = layer.color || '#111827';
        ctx.font = `${layer.fontStyle === 'italic' ? 'italic ' : ''}${layer.fontWeight || 600} ${fs}px ${layer.fontFamily || 'sans-serif'}`;
        ctx.textAlign = layer.textAlign || 'left';
        const textX =
          layer.textAlign === 'center'
            ? layer.x + layer.width / 2
            : layer.textAlign === 'right'
              ? layer.x + layer.width
              : layer.x;
        const rawText =
          layer.textTransform === 'uppercase'
            ? layer.text.toUpperCase()
            : layer.text;
        rawText.split('\n').forEach((line, idx) => {
          const yPos = layer.y + fs + idx * lh;
          if (effect === 'outline') {
            ctx.strokeStyle = layer.textStrokeColor || '#0F172A';
            ctx.lineWidth = 3;
            ctx.strokeText(line, textX, yPos, layer.width);
          }
          ctx.fillText(line, textX, yPos, layer.width);
        });
      } else if (layer.type === 'image' && layer.src) {
        try {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = layer.src!;
          });
          const baseFilter = buildFilterCss(layer.filters);
          const blurPart = layer.blurPx && layer.blurPx > 0 ? ` blur(${layer.blurPx}px)` : '';
          ctx.filter = `${baseFilter === 'none' ? '' : baseFilter}${blurPart}`.trim() || 'none';
          applyCanvasMaskClip(
            ctx,
            layer.maskShape,
            layer.x,
            layer.y,
            layer.width,
            layer.height,
            layer.cornerRadius ?? 0
          );
          ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
          if (layer.borderWidth && layer.borderWidth > 0) {
            ctx.strokeStyle = layer.borderColor || '#ffffff';
            ctx.lineWidth = layer.borderWidth;
            ctx.strokeRect(layer.x, layer.y, layer.width, layer.height);
          }
        } catch {
          // Skip tainted image if cross-origin
        }
      }
      ctx.restore();
    }
    return canvas;
  };

  const handleExport = async () => {
    if (blockingErrors.length > 0) return;
    setExporting(true);
    setExportError(null);
    setExportedDone(false);
    setExportProgressPct(5);

    try {
      // Production process: ensure latest draft is flushed to PostgreSQL before export
      if (onBeforeExportFlush) {
        await onBeforeExportFlush();
      }

      if (format === 'json') {
        const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}.cuttool.json`;
        a.click();
        URL.revokeObjectURL(url);
        setExportProgressPct(100);
        setExporting(false);
        setExportedDone(true);
        onExportCompleted?.('json', 1);
        return;
      }

      if (format === 'wav') {
        const state = project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE;
        const wavBytes = buildWavMixBuffer(state, 8);
        const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}-audio.wav`;
        a.click();
        URL.revokeObjectURL(url);
        setExportProgressPct(100);
        setExporting(false);
        setExportedDone(true);
        onExportCompleted?.('wav', 1);
        return;
      }

      if (format === 'pdf') {
        window.print();
        setExportProgressPct(100);
        setExporting(false);
        setExportedDone(true);
        onExportCompleted?.('pdf', project.pages.length);
        return;
      }

      if (format === 'webm') {
        const ratio: '9:16' | '16:9' | '1:1' =
          project.width > project.height ? '16:9' : project.height > project.width ? '9:16' : '1:1';
        await exportCutTimelineToWebm({
          clips: project.videoClips,
          editorState: project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
          aspectRatio: ratio,
          filterCss: 'none',
          projectTitle: project.name,
          targetDurationSec: project.targetDurationSec,
          onProgress: (pct) => setExportProgressPct(pct),
        });
        setExporting(false);
        setExportedDone(true);
        onExportCompleted?.('webm', 1);
        return;
      }

      // PNG / JPG — single page or full multi-page batch export!
      const pagesToExport =
        pageScope === 'all' && project.pages.length > 1 ? project.pages : activePage ? [activePage] : [];
      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const slug = project.name.replace(/\s+/g, '-').toLowerCase();

      for (let i = 0; i < pagesToExport.length; i++) {
        const pg = pagesToExport[i];
        setExportProgressPct(Math.round(((i + 0.5) / pagesToExport.length) * 100));
        const canvas = await renderPageToCanvas(pg, format);
        const dataUrl = canvas.toDataURL(mime, quality / 100);
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download =
          pagesToExport.length > 1 ? `${slug}-page-${i + 1}.${format}` : `${slug}.${format}`;
        a.click();
        if (pagesToExport.length > 1) {
          await new Promise((r) => setTimeout(r, 180));
        }
      }

      setExportProgressPct(100);
      setExporting(false);
      setExportedDone(true);
      onExportCompleted?.(format, pagesToExport.length);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
      setExporting(false);
    }
  };

  const shareUrl = `${window.location.origin}/#/editor/${encodeURIComponent(project.id)}/${project.mode}/${encodeURIComponent(activePage?.id || 'page-1')}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-spring"
        style={{ width: 500, maxWidth: '95vw' }}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
            {mode === 'export' ? <Download size={17} color="var(--accent)" /> : <Share2 size={17} color="var(--accent)" />}
            <span className="display-title">
              {mode === 'export' ? 'Export Studio Deliverable' : 'Share Deep Link'}
            </span>
          </div>
          <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'export' ? (
            <>
              {preflightIssues.length > 0 && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 11,
                    background:
                      blockingErrors.length > 0
                        ? 'rgba(248, 113, 113, 0.14)'
                        : 'rgba(244, 197, 107, 0.14)',
                    border: `1px solid ${blockingErrors.length > 0 ? 'rgba(248, 113, 113, 0.42)' : 'rgba(244, 197, 107, 0.42)'}`,
                    fontSize: 12,
                    color: blockingErrors.length > 0 ? '#FCA5A5' : '#F4C56B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={15} />
                    {blockingErrors.length > 0
                      ? `${blockingErrors.length} blocking preflight error(s) found.`
                      : `${preflightIssues.length} preflight notice(s) found.`}
                  </span>
                  {onAutoFixIssues && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flexShrink: 0, padding: '4px 10px', fontSize: 11 }}
                      onClick={onAutoFixIssues}
                    >
                      <Sparkles size={11} /> 1-Click Auto-Fix
                    </button>
                  )}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  File format
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {(['png', 'jpg', 'pdf', 'webm', 'wav', 'json'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      className={format === fmt ? 'btn btn-primary' : 'btn btn-secondary'}
                      onClick={() => setFormat(fmt)}
                      style={{ textTransform: 'uppercase' }}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                {format === 'webm' && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                    Renders your real cut timeline (video clips, transitions, title overlays &amp; frosted subtitles) to a downloadable `.webm` file.
                  </div>
                )}
                {format === 'wav' && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                    Exports a 16-bit PCM WAV audio mix using current Voiceover &amp; BGM volume, mute, and fade settings.
                  </div>
                )}
              </div>

              {exportError && (
                <div style={{ padding: 10, borderRadius: 8, background: 'rgba(243,140,140,0.14)', color: 'var(--danger)', fontSize: 12 }}>
                  {exportError}
                </div>
              )}

              {(format === 'png' || format === 'jpg') && (
                <>
                  {project.pages.length > 1 && (
                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        Pages to export
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <button
                          className={pageScope === 'current' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          onClick={() => setPageScope('current')}
                        >
                          Current Page ({activePage?.name})
                        </button>
                        <button
                          className={pageScope === 'all' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                          onClick={() => setPageScope('all')}
                        >
                          All Pages ({project.pages.length} files)
                        </button>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        Resolution scale
                      </label>
                      <select
                        className="input"
                        value={scale}
                        onChange={(e) => setScale(Number(e.target.value) as 1 | 2)}
                      >
                        <option value={1}>1x ({project.width} × {project.height})</option>
                        <option value={2}>2x ({project.width * 2} × {project.height * 2})</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        Quality ({quality}%)
                      </label>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={quality}
                        onChange={(e) => setQuality(Number(e.target.value))}
                        style={{ width: '100%', marginTop: 8 }}
                      />
                    </div>
                  </div>
                </>
              )}

              {exporting && exportProgressPct !== null && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--accent)' }}>
                    <span>Rendering deliverable…</span>
                    <span style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{exportProgressPct}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${exportProgressPct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'linear-gradient(90deg, #9AF2C1, #BCA6FF)',
                        transition: 'width 0.16s ease',
                      }}
                    />
                  </div>
                </div>
              )}

              {exportedDone && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: 'rgba(154, 242, 193, 0.14)',
                    border: '1px solid rgba(154, 242, 193, 0.42)',
                    color: '#9AF2C1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <CheckCircle2 size={15} />
                  Export complete &amp; immutable snapshot recorded in Export History.
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Link permissions
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    className={shareAccess === 'view' ? 'btn btn-primary' : 'btn btn-secondary'}
                    onClick={() => setShareAccess('view')}
                  >
                    View-only link
                  </button>
                  <button
                    className={shareAccess === 'edit' ? 'btn btn-primary' : 'btn btn-secondary'}
                    onClick={() => setShareAccess('edit')}
                  >
                    Editable link
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Shareable link
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input" readOnly value={shareUrl} />
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl);
                      setCopiedLink(true);
                    }}
                  >
                    <Copy size={14} /> {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </>
          )}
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
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {mode === 'export' && (
            <button
              className="btn btn-primary"
              onClick={handleExport}
              disabled={exporting || blockingErrors.length > 0}
            >
              <Download size={14} />
              {blockingErrors.length > 0
                ? `Fix ${blockingErrors.length} error(s) first`
                : exporting
                  ? 'Exporting...'
                  : `Export ${format.toUpperCase()}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
