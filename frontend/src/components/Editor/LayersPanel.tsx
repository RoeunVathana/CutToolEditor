import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Lock,
  Plus,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { CanvasLayer, DesignPage } from '../../types/studio';

interface LayersPanelProps {
  pages: DesignPage[];
  activePageId: string;
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onDeletePage: (pageId: string) => void;
  onReorderPages?: (sourcePageId: string, targetPageId: string) => void;
  onSelectLayer: (layerId: string, shiftKey?: boolean) => void;
  onToggleVisible: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onReorderLayerDrag?: (sourceLayerId: string, targetLayerId: string) => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  pages,
  activePageId,
  selectedLayerId,
  selectedLayerIds = [],
  onSelectPage,
  onAddPage,
  onDeletePage,
  onReorderPages,
  onSelectLayer,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayer,
  onReorderLayerDrag,
}) => {
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dropLayerId, setDropLayerId] = useState<string | null>(null);
  const [dragPageId, setDragPageId] = useState<string | null>(null);
  const [dropPageId, setDropPageId] = useState<string | null>(null);
  const activePage = pages.find((p) => p.id === activePageId) || pages[0];
  const reversedLayers = [...(activePage?.layers || [])].reverse();

  const iconBadge = (layer: CanvasLayer) => {
    if (layer.type === 'image' && layer.src) {
      return (
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: 7,
            background:
              'repeating-conic-gradient(#1f2735 0% 25%, #131924 0% 50%) 50% / 8px 8px',
            border: '1px solid rgba(255,255,255,0.14)',
            overflow: 'hidden',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <img
            src={layer.src}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </span>
      );
    }

    const bg =
      layer.type === 'text'
        ? 'rgba(96, 165, 250, 0.16)'
        : layer.type === 'image'
          ? 'rgba(154, 242, 193, 0.16)'
          : 'rgba(188, 166, 255, 0.16)';
    const border =
      layer.type === 'text'
        ? 'rgba(96, 165, 250, 0.3)'
        : layer.type === 'image'
          ? 'rgba(154, 242, 193, 0.3)'
          : 'rgba(188, 166, 255, 0.3)';
    const icon =
      layer.type === 'text' ? (
        <Type size={13} color="#60A5FA" />
      ) : layer.type === 'image' ? (
        <ImageIcon size={13} color="#9AF2C1" />
      ) : (
        <Square size={13} color="#BCA6FF" />
      );

    return (
      <span
        style={{
          width: 28,
          height: 28,
          borderRadius: 7,
          background: bg,
          border: `1px solid ${border}`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      {/* Pages Strip */}
      <div style={{ padding: '12px 12px 10px', borderBottom: '1px solid var(--border)' }}>
        <div className="panel-title" style={{ marginBottom: 8 }}>
          <span>Pages ({pages.length})</span>
          <button
            className="btn btn-ghost btn-sm"
            style={{ padding: '2px 6px', fontSize: 11, color: 'var(--accent)' }}
            onClick={onAddPage}
          >
            <Plus size={12} /> New
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {pages.map((p, idx) => {
            const isActive = p.id === activePageId;
            const isDropTarget = dropPageId === p.id && dragPageId && dragPageId !== p.id;
            return (
              <div
                key={p.id}
                draggable={Boolean(onReorderPages && pages.length > 1)}
                onDragStart={() => setDragPageId(p.id)}
                onDragOver={(e) => {
                  if (!dragPageId || dragPageId === p.id) return;
                  e.preventDefault();
                  setDropPageId(p.id);
                }}
                onDragLeave={() => setDropPageId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragPageId && dragPageId !== p.id) {
                    onReorderPages?.(dragPageId, p.id);
                  }
                  setDragPageId(null);
                  setDropPageId(null);
                }}
                onDragEnd={() => {
                  setDragPageId(null);
                  setDropPageId(null);
                }}
                onClick={() => onSelectPage(p.id)}
                title={pages.length > 1 ? 'Click to view • Drag to reorder pages' : undefined}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 9px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  background: isActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1px solid ${
                    isDropTarget
                      ? '#BCA6FF'
                      : isActive
                        ? 'rgba(154,242,193,0.4)'
                        : 'var(--border)'
                  }`,
                }}
              >
                <span>
                  {idx + 1}. {p.name}
                </span>
                {pages.length > 1 && (
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 2 }}
                    title="Delete page"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePage(p.id);
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Layers Header */}
      <div style={{ padding: '12px 12px 6px' }}>
        <div className="panel-title">
          <span>Layers ({activePage?.layers.length || 0})</span>
          <span style={{ fontSize: 10, fontWeight: 500, textTransform: 'none' }}>Drag to reorder</span>
        </div>
      </div>

      {/* Layer Stack */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 8px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        {reversedLayers.length === 0 ? (
          <div
            style={{
              margin: '8px 4px',
              padding: '20px 14px',
              borderRadius: 10,
              border: '1px dashed var(--border-strong)',
              fontSize: 12,
              color: 'var(--text-muted)',
              textAlign: 'center',
              lineHeight: 1.5,
            }}
          >
            No layers yet. Click <strong>Text</strong>, <strong>Image</strong>, or <strong>Shape</strong> on the left toolbar.
          </div>
        ) : (
          reversedLayers.map((layer) => {
            const active = layer.id === selectedLayerId || selectedLayerIds.includes(layer.id);
            const isDropTarget = dropLayerId === layer.id && dragLayerId && dragLayerId !== layer.id;
            return (
              <div
                key={layer.id}
                draggable
                onDragStart={() => setDragLayerId(layer.id)}
                onDragOver={(e) => {
                  if (!dragLayerId || dragLayerId === layer.id) return;
                  e.preventDefault();
                  setDropLayerId(layer.id);
                }}
                onDragLeave={() => setDropLayerId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragLayerId && dragLayerId !== layer.id) {
                    onReorderLayerDrag?.(dragLayerId, layer.id);
                  }
                  setDragLayerId(null);
                  setDropLayerId(null);
                }}
                onDragEnd={() => {
                  setDragLayerId(null);
                  setDropLayerId(null);
                }}
                onClick={(e) => onSelectLayer(layer.id, e.shiftKey)}
                className={`layer-row${active ? ' selected' : ''}`}
                style={{
                  opacity: dragLayerId === layer.id ? 0.5 : layer.visible ? 1 : 0.45,
                  borderTop: isDropTarget ? '2px solid var(--accent)' : undefined,
                }}
              >
                <GripVertical
                  size={12}
                  style={{ color: 'var(--text-muted)', cursor: 'grab', flexShrink: 0, opacity: 0.65 }}
                />
                {iconBadge(layer)}

                <div style={{ flex: 1, minWidth: 0, paddingRight: 4 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: active ? 700 : 600,
                      color: active ? '#FFFFFF' : 'var(--text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {layer.name}
                  </div>
                  {(layer.isTemplateField || (layer.objectEdits && layer.objectEdits.length > 0)) && (
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--accent)',
                        marginTop: 1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {layer.isTemplateField ? `Field · ${layer.fieldKey || 'editable'}` : ''}
                      {layer.objectEdits && layer.objectEdits.length > 0
                        ? ` · ${layer.objectEdits.length} AI edit`
                        : ''}
                    </div>
                  )}
                </div>

                {/* Compact subtle status badges when idle (visible/locked) */}
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {!layer.visible && (
                    <button
                      className="btn btn-ghost"
                      style={{ padding: 3 }}
                      title="Show layer"
                      onClick={() => onToggleVisible(layer.id)}
                    >
                      <EyeOff size={12} color="var(--text-muted)" />
                    </button>
                  )}
                  {layer.locked && (
                    <button
                      className="btn btn-ghost"
                      style={{ padding: 3 }}
                      title="Unlock layer"
                      onClick={() => onToggleLock(layer.id)}
                    >
                      <Lock size={12} color="var(--warning)" />
                    </button>
                  )}
                </div>

                {/* Floating Glass Hover Action Dock — never crushes the layer title! */}
                <div
                  className="layer-hover-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4 }}
                    title="Bring forward"
                    onClick={() => onMoveLayer(layer.id, 'up')}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4 }}
                    title="Send backward"
                    onClick={() => onMoveLayer(layer.id, 'down')}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4 }}
                    title="Duplicate"
                    onClick={() => onDuplicateLayer(layer.id)}
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4 }}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    onClick={() => onToggleVisible(layer.id)}
                  >
                    {layer.visible ? <Eye size={12} /> : <EyeOff size={12} color="var(--text-muted)" />}
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4 }}
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                    onClick={() => onToggleLock(layer.id)}
                  >
                    {layer.locked ? <Lock size={12} color="var(--warning)" /> : <Unlock size={12} />}
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4, color: 'var(--danger)' }}
                    title="Delete"
                    onClick={() => onDeleteLayer(layer.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
