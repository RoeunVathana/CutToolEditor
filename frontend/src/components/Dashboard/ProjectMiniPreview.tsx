import React from 'react';
import type { CanvasLayer, DesignPage } from '../../types/studio';

interface ProjectMiniPreviewProps {
  width: number;
  height: number;
  page?: DesignPage;
  maxWidth?: number;
  maxHeight?: number;
}

/**
 * Renders a crisp, scaled live miniature preview of any CutTool document,
 * flyer, presentation, business card, or social design inside a Dashboard or Slide Filmstrip card.
 */
export const ProjectMiniPreview: React.FC<ProjectMiniPreviewProps> = ({
  width,
  height,
  page,
  maxWidth = 168,
  maxHeight = 122,
}) => {
  const safeW = Math.max(100, width || 800);
  const safeH = Math.max(100, height || 800);
  const scale = Math.min(maxWidth / safeW, maxHeight / safeH);
  const renderW = Math.max(48, Math.round(safeW * scale));
  const renderH = Math.max(40, Math.round(safeH * scale));
  const layers = (page?.layers || []).filter((l) => l.visible !== false);

  const renderMiniLayer = (layer: CanvasLayer) => {
    const baseStyle: React.CSSProperties = {
      position: 'absolute',
      left: layer.x,
      top: layer.y,
      width: layer.width,
      height: layer.height,
      opacity: layer.opacity ?? 1,
      transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
      pointerEvents: 'none',
    };

    if (layer.type === 'image' && layer.src) {
      return (
        <img
          key={layer.id}
          src={layer.src}
          alt=""
          style={{
            ...baseStyle,
            objectFit: layer.fit || 'cover',
            borderRadius: layer.maskShape === 'circle' ? '999px' : layer.cornerRadius || 0,
          }}
        />
      );
    }

    if (layer.type === 'shape') {
      const isCircle = layer.shapeKind === 'circle';
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            background: layer.fill || '#E2E8F0',
            borderRadius: isCircle ? '999px' : layer.cornerRadius || 0,
            border: layer.stroke
              ? `${layer.strokeWidth || 1}px solid ${layer.stroke}`
              : undefined,
          }}
        />
      );
    }

    if (layer.type === 'text') {
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            color: layer.color || '#0F172A',
            fontFamily: layer.fontFamily || 'sans-serif',
            fontSize: layer.fontSize || 24,
            fontWeight: layer.fontWeight || 600,
            textAlign: layer.textAlign || 'left',
            lineHeight: layer.lineHeight || 1.3,
            whiteSpace: 'pre-wrap',
            overflow: 'hidden',
          }}
        >
          {layer.text}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      style={{
        width: renderW,
        height: renderH,
        borderRadius: 8,
        overflow: 'hidden',
        background: page?.background || '#FFFFFF',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06)',
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: safeW,
          height: safeH,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'relative',
        }}
      >
        {layers.map(renderMiniLayer)}
      </div>
    </div>
  );
};
