import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Download, Share2, X } from 'lucide-react';
import type { PreflightIssue, StudioProject } from '../../types/studio';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../../types/editor';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { buildWavMixBuffer } from '../../utils/subtitleParser';

export type ExportFormat = 'png' | 'jpg' | 'pdf' | 'webm' | 'wav' | 'json';

interface ExportShareModalProps {
  mode: 'export' | 'share';
  project: StudioProject;
  activePageId: string;
  preflightIssues: PreflightIssue[];
  onClose: () => void;
  onExportCompleted?: (format: ExportFormat) => void;
}

export const ExportShareModal: React.FC<ExportShareModalProps> = ({
  mode,
  project,
  activePageId,
  preflightIssues,
  onClose,
  onExportCompleted,
}) => {
  const [format, setFormat] = useState<ExportFormat>(
    project.mode === 'audio' ? 'wav' : project.mode === 'video' ? 'webm' : 'png'
  );
  const [scale, setScale] = useState<1 | 2>(1);
  const [quality, setQuality] = useState(92);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedDone, setExportedDone] = useState(false);

  const [shareAccess, setShareAccess] = useState<'view' | 'edit'>('view');
  const [copiedLink, setCopiedLink] = useState(false);

  const activePage = project.pages.find((p) => p.id === activePageId) || project.pages[0];
  const blockingErrors = preflightIssues.filter((i) => i.severity === 'error');

  const handleExport = async () => {
    if (blockingErrors.length > 0) return;
    setExporting(true);
    setExportError(null);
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

    if (format === 'wav') {
      const state = project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE;
      const wavBytes = buildWavMixBuffer(state, 6);
      const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}-audio.wav`;
      a.click();
      URL.revokeObjectURL(url);
      setExporting(false);
      setExportedDone(true);
      onExportCompleted?.('wav');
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
      if (activePage.background !== 'transparent' || format === 'jpg') {
        const bgVal = activePage.background || '#ffffff';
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

      for (const layer of activePage.layers) {
        if (!layer.visible) continue;
        ctx.save();
        ctx.globalAlpha = layer.opacity ?? 1;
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
            if (layer.cornerRadius && layer.cornerRadius > 0) {
              ctx.beginPath();
              ctx.roundRect(
                layer.x,
                layer.y,
                layer.width,
                layer.height,
                Math.min(layer.cornerRadius, Math.min(layer.width, layer.height) / 2)
              );
              ctx.clip();
            }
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

      if (format === 'webm') {
        if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
          setExportError('WebM recording is not supported in this browser. Try PNG or WAV.');
          setExporting(false);
          return;
        }
        const fps = project.fps || 30;
        const stream = canvas.captureStream(fps);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream, { mimeType });
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        const recordedBlob = await new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
          recorder.start();
          // Draw active caption + progress shimmer over 2.5s real-time capture
          const edState = project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE;
          let frame = 0;
          const totalFrames = Math.round(fps * 2.5);
          const interval = window.setInterval(() => {
            frame += 1;
            if (edState.captionsEnabled && edState.captionText) {
              ctx.save();
              ctx.fillStyle = edState.captionBackground || 'rgba(0,0,0,0.65)';
              const capY =
                edState.captionPosition === 'top'
                  ? 32
                  : edState.captionPosition === 'center'
                    ? project.height / 2 - 24
                    : project.height - 84;
              ctx.fillRect(36, capY, project.width - 72, 48);
              ctx.fillStyle = edState.captionColor || '#ffffff';
              ctx.font = `700 ${Math.min(30, edState.captionFontSize || 24)}px sans-serif`;
              ctx.textAlign = 'center';
              ctx.fillText(edState.captionText, project.width / 2, capY + 32, project.width - 96);
              ctx.restore();
            }
            if (frame >= totalFrames) {
              window.clearInterval(interval);
              recorder.stop();
            }
          }, Math.round(1000 / fps));
        });

        const url = URL.createObjectURL(recordedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setExporting(false);
        setExportedDone(true);
        onExportCompleted?.('webm');
        return;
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
                    Renders a playable WebM video clip at {project.fps || 30} fps with active captions.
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
