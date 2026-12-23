import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Download, Share2, X } from 'lucide-react';
import type { PreflightIssue, StudioProject } from '../../types/studio';
import { buildFilterCss } from '../../utils/canvasHelpers';

interface ExportShareModalProps {
  mode: 'export' | 'share';
  project: StudioProject;
  activePageId: string;
  preflightIssues: PreflightIssue[];
  onClose: () => void;
  onExportCompleted?: (format: 'png' | 'jpg' | 'pdf' | 'json') => void;
}

export const ExportShareModal: React.FC<ExportShareModalProps> = ({
  mode,
  project,
  activePageId,
  preflightIssues,
  onClose,
  onExportCompleted,
}) => {
  const [format, setFormat] = useState<'png' | 'jpg' | 'pdf' | 'json'>('png');
  const [scale, setScale] = useState<1 | 2>(1);
  const [quality, setQuality] = useState(92);
  const [exporting, setExporting] = useState(false);
  const [exportedDone, setExportedDone] = useState(false);

  const [shareAccess, setShareAccess] = useState<'view' | 'edit'>('view');
  const [copiedLink, setCopiedLink] = useState(false);

  const activePage = project.pages.find((p) => p.id === activePageId) || project.pages[0];
  const blockingErrors = preflightIssues.filter((i) => i.severity === 'error');

  const handleExport = async () => {
    if (blockingErrors.length > 0) return;
    setExporting(true);
    setExportedDone(false);

    if (format === 'json') {
      const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}.cuttool.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExporting(false);
      setExportedDone(true);
      onExportCompleted?.('json');
      return;
    }

    if (format === 'pdf') {
      window.print();
      setExporting(false);
      setExportedDone(true);
      onExportCompleted?.('pdf');
      return;
    }

    // Render active page onto an offscreen HTML5 Canvas for real PNG/JPG download
    const canvas = document.createElement('canvas');
    canvas.width = project.width * scale;
    canvas.height = project.height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx && activePage) {
      ctx.scale(scale, scale);
      ctx.fillStyle = activePage.background || '#ffffff';
      ctx.fillRect(0, 0, project.width, project.height);

      for (const layer of activePage.layers) {
        if (!layer.visible) continue;
        ctx.save();
        ctx.globalAlpha = layer.opacity ?? 1;
        if (layer.rotation) {
          const cx = layer.x + layer.width / 2;
          const cy = layer.y + layer.height / 2;
          ctx.translate(cx, cy);
          ctx.rotate((layer.rotation * Math.PI) / 180);
          ctx.translate(-cx, -cy);
        }
        if (layer.type === 'shape') {
          ctx.fillStyle = layer.fill || '#9AF2C1';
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
            ctx.filter = buildFilterCss(layer.filters);
            ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
          } catch {
            // Skip tainted image if cross-origin
          }
        }
        ctx.restore();
      }

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const dataUrl = canvas.toDataURL(mime, quality / 100);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}.${format}`;
      a.click();
    }

    setExporting(false);
    setExportedDone(true);
    onExportCompleted?.(format);
  };

  const shareUrl = `${window.location.origin}/?project=${encodeURIComponent(project.id)}&access=${shareAccess}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 480, maxWidth: '95vw' }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
            {mode === 'export' ? <Download size={17} /> : <Share2 size={17} />}
            {mode === 'export' ? 'Export design' : 'Share project'}
          </div>
          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'export' ? (
            <>
              {preflightIssues.length > 0 && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    fontSize: 12,
                    color: '#fcd34d',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <AlertTriangle size={15} />
                  {preflightIssues.length} preflight notice(s) found. You can still export or fix them first.
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  File format
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  {(['png', 'jpg', 'pdf', 'json'] as const).map((fmt) => (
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
              </div>

              {(format === 'png' || format === 'jpg') && (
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
              )}

              {exportedDone && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    color: '#6ee7b7',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <CheckCircle2 size={15} />
                  Your design has been exported.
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
