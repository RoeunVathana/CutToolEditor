import type { DesignPage } from '../types/studio';
import { buildFilterCss } from './canvasHelpers';
import { applyCanvasMaskClip, mapBlendModeToCanvasOp } from './editorCutterHelpers';

/**
 * Render any DesignPage onto an offscreen HTML5 Canvas and return a crisp PNG Data URL.
 * Used both for "Send Canvas Design to Video Timeline" and high-res exports!
 */
export async function renderDesignPageToDataUrl(
  page: DesignPage,
  width: number,
  height: number,
  scale = 1
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);
  const bgVal = page.background || '#ffffff';
  if (bgVal !== 'transparent') {
    if (bgVal.startsWith('linear-gradient')) {
      const hexes = bgVal.match(/#[0-9a-fA-F]{3,6}/g) || ['#ffffff', '#eef2ff'];
      const grad = ctx.createLinearGradient(0, 0, width, height);
      hexes.forEach((hex, idx) => {
        grad.addColorStop(hexes.length === 1 ? 0 : idx / (hexes.length - 1), hex);
      });
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = bgVal;
    }
    ctx.fillRect(0, 0, width, height);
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
          layer.shapeKind === 'circle' || layer.shapeKind === 'pill'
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
      const lh = (layer.lineHeight || 1.35) * fs;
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
        layer.textTransform === 'uppercase' ? layer.text.toUpperCase() : layer.text;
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
      } catch {
        // Skip cross-origin image error
      }
    }
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
