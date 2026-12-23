import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import type { CanvasLayer, CommentPin, ToolId } from '../../types/studio';
import { buildFilterCss } from '../../utils/canvasHelpers';

interface StudioCanvasProps {
  width: number;
  height: number;
  background: string;
  layers: CanvasLayer[];
  comments: CommentPin[];
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  zoom: number;
  showGrid: boolean;
  previewMode: boolean;
  activeTool: ToolId;
  onSelectLayer: (id: string | null, shiftKey?: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commitHistory?: boolean) => void;
  onCanvasToolClick: (x: number, y: number) => void;
  onLayerContextAction?: (
    layerId: string,
    action: 'duplicate' | 'lock' | 'hide' | 'forward' | 'backward' | 'delete'
  ) => void;
  onLockedNotice?: (layerName: string) => void;
  onQuickAdd?: (kind: 'text' | 'image' | 'shape') => void;
  onAltDuplicateDrop?: (layerId: string, nextX: number, nextY: number) => void;
}

interface SnapGuide {
  orientation: 'v' | 'h';
  pos: number;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  width,
  height,
  background,
  layers,
  comments,
  selectedLayerId,
  selectedLayerIds = [],
  zoom,
  showGrid,
  previewMode,
  activeTool,
  onSelectLayer,
  onUpdateLayer,
  onCanvasToolClick,
  onLayerContextAction,
  onLockedNotice,
  onQuickAdd,
  onAltDuplicateDrop,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const updateLayerRef = useRef(onUpdateLayer);
  const altDupRef = useRef(onAltDuplicateDrop);
  const [spacePressed, setSpacePressed] = useState(false);

  useEffect(() => {
    updateLayerRef.current = onUpdateLayer;
    altDupRef.current = onAltDuplicateDrop;
  }, [onUpdateLayer, onAltDuplicateDrop]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const startPan = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!spacePressed && e.button !== 1) return;
    const el = viewportRef.current;
    if (!el) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origLeft = el.scrollLeft;
    const origTop = el.scrollTop;
    const onMove = (ev: MouseEvent) => {
      el.scrollLeft = origLeft - (ev.clientX - startX);
      el.scrollTop = origTop - (ev.clientY - startY);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; layerId: string } | null>(null);
  const [liveTransform, setLiveTransform] = useState<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const startDrag = (e: React.MouseEvent, layer: CanvasLayer) => {
    if (previewMode || editingTextId === layer.id) return;
    if (layer.locked) {
      e.stopPropagation();
      onSelectLayer(layer.id, false);
      onLockedNotice?.(layer.name);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onSelectLayer(layer.id, false);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = layer.x;
    const origY = layer.y;
    const isAltDuplicate = e.altKey;
    let latestPos = { x: origX, y: origY };
    let didMove = false;

    const handleMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) didMove = true;

      let nextX = Math.round(origX + dx);
      let nextY = Math.round(origY + dy);

      const newGuides: SnapGuide[] = [];
      const canvasCenterX = width / 2;
      const canvasCenterY = height / 2;
      const layerCenterX = nextX + layer.width / 2;
      const layerCenterY = nextY + layer.height / 2;

      if (Math.abs(layerCenterX - canvasCenterX) < 8) {
        nextX = Math.round(canvasCenterX - layer.width / 2);
        newGuides.push({ orientation: 'v', pos: canvasCenterX });
      }
      if (Math.abs(layerCenterY - canvasCenterY) < 8) {
        nextY = Math.round(canvasCenterY - layer.height / 2);
        newGuides.push({ orientation: 'h', pos: canvasCenterY });
      }

      latestPos = { x: nextX, y: nextY };
      setGuides(newGuides);
      setLiveTransform({
        id: layer.id,
        x: nextX,
        y: nextY,
        width: layer.width,
        height: layer.height,
      });
    };

    const handleUp = () => {
      setGuides([]);
      setLiveTransform(null);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      if (didMove) {
        if (isAltDuplicate && altDupRef.current) {
          altDupRef.current(layer.id, latestPos.x, latestPos.y);
        } else {
          updateLayerRef.current(layer.id, latestPos, true);
        }
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const startResize = (e: React.MouseEvent, layer: CanvasLayer, corner: 'se' | 'ne' | 'sw' | 'nw') => {
    if (previewMode || layer.locked) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: layer.x, y: layer.y, w: layer.width, h: layer.height };
    let latestBox = { x: orig.x, y: orig.y, width: orig.w, height: orig.h };
    let didResize = false;

    const handleMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) didResize = true;

      let x = orig.x;
      let y = orig.y;
      let w = orig.w;
      let h = orig.h;

      if (corner.includes('e')) w = Math.max(24, Math.round(orig.w + dx));
      if (corner.includes('s')) h = Math.max(24, Math.round(orig.h + dy));
      if (corner.includes('w')) {
        w = Math.max(24, Math.round(orig.w - dx));
        x = Math.round(orig.x + (orig.w - w));
      }
      if (corner.includes('n')) {
        h = Math.max(24, Math.round(orig.h - dy));
        y = Math.round(orig.y + (orig.h - h));
      }

      latestBox = { x, y, width: w, height: h };
      setLiveTransform({ id: layer.id, ...latestBox });
    };

    const handleUp = () => {
      setLiveTransform(null);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      if (didResize) {
        updateLayerRef.current(layer.id, latestBox, true);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const handleBoardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (previewMode) return;
    setContextMenu(null);

    // If a placement tool (e.g., comment/text/shape) is active, clicking ANYWHERE on the artboard works!
    if (activeTool !== 'select' && boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const x = Math.round((e.clientX - rect.left) / zoom);
      const y = Math.round((e.clientY - rect.top) / zoom);
      onCanvasToolClick(x, y);
      return;
    }

    if (e.target === boardRef.current) {
      onSelectLayer(null);
    }
  };

  return (
    <div
      ref={viewportRef}
      onMouseDown={startPan}
      style={{
        flex: 1,
        overflow: 'auto',
        backgroundColor: '#090C11',
        backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 48,
        position: 'relative',
        cursor: spacePressed ? 'grab' : 'default',
      }}
      onClick={() => {
        setContextMenu(null);
        if (activeTool === 'select') onSelectLayer(null);
      }}
    >
      <div
        style={{
          width: width * zoom,
          height: height * zoom,
          position: 'relative',
          flexShrink: 0,
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.08)',
          borderRadius: 6,
        }}
      >
        <div
          ref={boardRef}
          onClick={handleBoardClick}
          style={{
            width,
            height,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            background,
            position: 'relative',
            overflow: 'hidden',
            cursor: activeTool === 'select' ? 'default' : 'crosshair',
          }}
        >
          {/* Optional Grid & Safe Area */}
          {showGrid && !previewMode && (
            <>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundImage:
                    'linear-gradient(to right, rgba(99,102,241,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.12) 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 24,
                  border: '1px dashed rgba(99, 102, 241, 0.4)',
                  pointerEvents: 'none',
                }}
              />
            </>
          )}

          {/* Empty State with Real 1-Click Quick-Add Buttons */}
          {layers.length === 0 && !previewMode && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 16,
                padding: 32,
                textAlign: 'center',
              }}
            >
              <div style={{ color: '#475569', fontSize: 20, fontWeight: 700 }}>
                Start designing on your blank canvas
              </div>
              <div style={{ color: '#64748b', fontSize: 14 }}>
                Click any option below or use the left toolbar to add elements:
              </div>
              {onQuickAdd && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    className="btn btn-primary"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('text');
                    }}
                  >
                    + Add Text
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ background: '#1e293b', color: '#f8fafc' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('image');
                    }}
                  >
                    + Add Image
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ background: '#1e293b', color: '#f8fafc' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd('shape');
                    }}
                  >
                    + Add Shape
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Layers */}
          {layers.map((layer) => {
            if (!layer.visible) return null;
            const isSelected =
              !previewMode &&
              (layer.id === selectedLayerId || selectedLayerIds.includes(layer.id));
            const activeObjectEdits = (layer.objectEdits || []).filter((oe) => oe.enabled);
            const extraFilter = activeObjectEdits.map((oe) => oe.appliedFilterCss).filter(Boolean).join(' ');
            const bgOverride = activeObjectEdits.find((oe) => oe.backgroundOverride)?.backgroundOverride;
            const filterCss = buildFilterCss(layer.filters, extraFilter);

            return (
              <div
                key={layer.id}
                onMouseDown={(e) => {
                  if (activeTool !== 'select') return;
                  if (e.button === 0 && !e.shiftKey) startDrag(e, layer);
                }}
                onClick={(e) => {
                  if (activeTool !== 'select') {
                    // Let the click bubble to handleBoardClick so placement/comment tools work over any layer!
                    return;
                  }
                  e.stopPropagation();
                  setContextMenu(null);
                  if (!previewMode) onSelectLayer(layer.id, e.shiftKey);
                }}
                onContextMenu={(e) => {
                  if (previewMode) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectLayer(layer.id, false);
                  setContextMenu({ x: e.clientX, y: e.clientY, layerId: layer.id });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (!previewMode && !layer.locked && layer.type === 'text') {
                    setEditingTextId(layer.id);
                  }
                }}
                style={{
                  position: 'absolute',
                  left: liveTransform?.id === layer.id ? liveTransform.x : layer.x,
                  top: liveTransform?.id === layer.id ? liveTransform.y : layer.y,
                  width: liveTransform?.id === layer.id ? liveTransform.width : layer.width,
                  height: liveTransform?.id === layer.id ? liveTransform.height : layer.height,
                  transform: `rotate(${layer.rotation || 0}deg)`,
                  opacity: layer.opacity ?? 1,
                  cursor: previewMode ? 'default' : layer.locked ? 'not-allowed' : 'move',
                  outline: isSelected ? '2px solid #9AF2C1' : 'none',
                  outlineOffset: 1,
                  userSelect: editingTextId === layer.id ? 'text' : 'none',
                }}
              >
                {layer.type === 'shape' && (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: layer.fill || '#6366f1',
                      border:
                        layer.strokeWidth && layer.strokeWidth > 0
                          ? `${layer.strokeWidth}px solid ${layer.stroke || '#111827'}`
                          : 'none',
                      borderRadius:
                        layer.shapeKind === 'circle'
                          ? '50%'
                          : layer.shapeKind === 'pill'
                            ? 999
                            : layer.cornerRadius ?? 8,
                    }}
                  />
                )}

                {layer.type === 'image' && (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: layer.cornerRadius ?? 0,
                      overflow: 'hidden',
                      background: bgOverride || 'transparent',
                    }}
                  >
                    {layer.src ? (
                      <img
                        src={layer.src}
                        alt={layer.name}
                        draggable={false}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: layer.fit || 'cover',
                          filter: filterCss,
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          background: '#e2e8f0',
                          color: '#475569',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 13,
                        }}
                      >
                        Missing image
                      </div>
                    )}
                  </div>
                )}

                {layer.type === 'text' &&
                  (editingTextId === layer.id ? (
                    <textarea
                      autoFocus
                      value={layer.text || ''}
                      onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value }, false)}
                      onBlur={() => {
                        setEditingTextId(null);
                        onUpdateLayer(layer.id, {}, true);
                      }}
                      style={{
                        width: '100%',
                        height: '100%',
                        background: 'rgba(255,255,255,0.12)',
                        border: '1px dashed #6366f1',
                        resize: 'none',
                        padding: 0,
                        margin: 0,
                        fontFamily: layer.fontFamily || 'Inter, sans-serif',
                        fontSize: layer.fontSize || 24,
                        fontWeight: layer.fontWeight || 600,
                        textAlign: layer.textAlign || 'left',
                        lineHeight: layer.lineHeight || 1.25,
                        color: layer.color || '#111827',
                      }}
                    />
                  ) : (
                    (() => {
                      const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
                      const baseColor = layer.color || '#111827';
                      const effectStyle: React.CSSProperties = {};

                      if (effect === 'shadow') {
                        effectStyle.textShadow = '0 6px 20px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.22)';
                      } else if (effect === 'neon') {
                        effectStyle.textShadow = `0 0 8px ${baseColor}, 0 0 22px ${baseColor}, 0 0 42px ${baseColor}`;
                      } else if (effect === 'retro') {
                        effectStyle.textShadow = `3px 3px 0px ${layer.textStrokeColor || '#0F172A'}, 6px 6px 0px rgba(99,102,241,0.45)`;
                      } else if (effect === 'outline') {
                        effectStyle.WebkitTextStroke = `2px ${layer.textStrokeColor || '#0F172A'}`;
                        effectStyle.paintOrder = 'stroke fill';
                      } else if (effect === 'gradient') {
                        effectStyle.backgroundImage =
                          layer.textGradient || 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)';
                        effectStyle.WebkitBackgroundClip = 'text';
                        effectStyle.backgroundClip = 'text';
                        effectStyle.WebkitTextFillColor = 'transparent';
                      } else if (effect === 'pill') {
                        effectStyle.background = layer.textBgColor || '#111827';
                        effectStyle.padding = '8px 18px';
                        effectStyle.borderRadius = 999;
                        effectStyle.boxShadow = '0 8px 24px rgba(0,0,0,0.28)';
                        effectStyle.display = 'flex';
                        effectStyle.alignItems = 'center';
                        effectStyle.justifyContent =
                          layer.textAlign === 'center'
                            ? 'center'
                            : layer.textAlign === 'right'
                              ? 'flex-end'
                              : 'flex-start';
                      }

                      return (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            fontFamily: layer.fontFamily || 'Plus Jakarta Sans, Inter, sans-serif',
                            fontSize: layer.fontSize || 24,
                            fontWeight: layer.fontWeight || 600,
                            fontStyle: layer.fontStyle || 'normal',
                            textAlign: layer.textAlign || 'left',
                            lineHeight: layer.lineHeight || 1.25,
                            letterSpacing: layer.letterSpacing ? `${layer.letterSpacing}px` : undefined,
                            textTransform: layer.textTransform || 'none',
                            color: baseColor,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            ...effectStyle,
                          }}
                        >
                          {layer.text}
                        </div>
                      );
                    })()
                  ))}

                {/* Resize Handles */}
                {isSelected && !layer.locked && (
                  <>
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                      <div
                        key={corner}
                        onMouseDown={(e) => startResize(e, layer, corner)}
                        style={{
                          position: 'absolute',
                          width: 10,
                          height: 10,
                          background: '#ffffff',
                          border: '2px solid #6366f1',
                          borderRadius: 2,
                          top: corner.includes('n') ? -5 : undefined,
                          bottom: corner.includes('s') ? -5 : undefined,
                          left: corner.includes('w') ? -5 : undefined,
                          right: corner.includes('e') ? -5 : undefined,
                          cursor: `${corner}-resize`,
                        }}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {/* Alignment Snapping Guides */}
          {guides.map((g, idx) =>
            g.orientation === 'v' ? (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  left: g.pos,
                  top: 0,
                  bottom: 0,
                  width: 1,
                  background: '#ec4899',
                  pointerEvents: 'none',
                }}
              />
            ) : (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  top: g.pos,
                  left: 0,
                  right: 0,
                  height: 1,
                  background: '#ec4899',
                  pointerEvents: 'none',
                }}
              />
            )
          )}

          {/* Comment Pins */}
          {!previewMode &&
            comments.map((c) => (
              <div
                key={c.id}
                title={`${c.author}: ${c.text}`}
                style={{
                  position: 'absolute',
                  left: c.x - 12,
                  top: c.y - 12,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: c.resolved ? '#10b981' : '#f59e0b',
                  color: '#111827',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
                }}
              >
                <MessageSquare size={12} />
              </div>
            ))}
        </div>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && onLayerContextAction && (
        <div
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            width: 176,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 4,
            boxShadow: '0 16px 36px rgba(0,0,0,0.6)',
            zIndex: 90,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {(
            [
              ['duplicate', 'Duplicate (Ctrl+D)'],
              ['forward', 'Bring Forward'],
              ['backward', 'Send Backward'],
              ['lock', 'Lock / Unlock'],
              ['hide', 'Hide Layer'],
              ['delete', 'Delete Layer'],
            ] as const
          ).map(([action, label]) => (
            <button
              key={action}
              className="btn btn-ghost"
              style={{
                width: '100%',
                justifyContent: 'flex-start',
                fontSize: 12,
                color: action === 'delete' ? 'var(--danger)' : 'var(--text-primary)',
              }}
              onClick={() => {
                onLayerContextAction(contextMenu.layerId, action);
                setContextMenu(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
