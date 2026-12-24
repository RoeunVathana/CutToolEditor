import React, { useState } from 'react';
import { ArrowLeftRight, FilePlus2, FolderOpen, Layers, Megaphone, Upload, X } from 'lucide-react';
import type { FormatPreset, ProjectMode, TemplateItem, Unit } from '../../types/studio';
import { FORMAT_PRESETS, TEMPLATE_GALLERY } from '../../data/presets';

interface CreateNewModalProps {
  initialTab?: 'template' | 'blank' | 'import' | 'campaign';
  onClose: () => void;
  onCreateBlank: (opts: {
    name: string;
    width: number;
    height: number;
    unit: Unit;
    mode: ProjectMode;
    formatLabel: string;
    background?: string;
    fps?: number;
    targetDurationSec?: number;
  }) => void;
  onUseTemplate: (template: TemplateItem, customName?: string) => void;
  onImportJson: (jsonText: string) => void;
}

export const CreateNewModal: React.FC<CreateNewModalProps> = ({
  initialTab = 'template',
  onClose,
  onCreateBlank,
  onUseTemplate,
  onImportJson,
}) => {
  const [tab, setTab] = useState<'template' | 'blank' | 'import' | 'campaign'>(initialTab);
  const [docName, setDocName] = useState('Untitled design');
  const [selectedPreset, setSelectedPreset] = useState<FormatPreset>(FORMAT_PRESETS[0]);
  const [width, setWidth] = useState(FORMAT_PRESETS[0].width);
  const [height, setHeight] = useState(FORMAT_PRESETS[0].height);
  const [unit, setUnit] = useState<Unit>('px');
  const [mode, setMode] = useState<ProjectMode>('design');
  const [background, setBackground] = useState('#ffffff');
  const [fps, setFps] = useState(30);
  const [durationMin, setDurationMin] = useState(1);
  const [durationSec, setDurationSec] = useState(0);
  const [importError, setImportError] = useState('');

  const handleSelectPreset = (preset: FormatPreset) => {
    setSelectedPreset(preset);
    setWidth(preset.width);
    setHeight(preset.height);
    setUnit(preset.unit);
    setMode(preset.mode);
    setBackground(preset.mode === 'video' || preset.mode === 'audio' ? '#111827' : '#ffffff');
  };

  const handleSwapOrientation = () => {
    setWidth(height);
    setHeight(width);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(String(reader.result || ''));
      } catch {
        setImportError('Invalid project JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 760, maxWidth: '96vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 16 }}>Create new</div>
          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          style={{
            padding: '12px 20px',
            borderBottom: '1px solid var(--border)',
            background: 'rgba(16, 21, 30, 0.7)',
          }}
        >
          <div className="pill-tabs">
            {[
              { id: 'template' as const, label: 'Use a template', icon: <Layers size={14} /> },
              { id: 'blank' as const, label: 'Start blank', icon: <FilePlus2 size={14} /> },
              { id: 'import' as const, label: 'Import design', icon: <FolderOpen size={14} /> },
              { id: 'campaign' as const, label: 'Campaign', icon: <Megaphone size={14} /> },
            ].map((item) => (
              <button
                key={item.id}
                className={`pill-tab${tab === item.id ? ' active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
          {tab === 'template' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ color: 'var(--text-secondary)' }}>
                Pick a reusable template to customize in the editor:
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                }}
              >
                {TEMPLATE_GALLERY.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => onUseTemplate(tpl)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        height: 96,
                        borderRadius: 6,
                        background: tpl.pages[0]?.background || '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 8,
                      }}
                    >
                      {tpl.pages[0]?.layers.find((l) => l.type === 'image')?.src && (
                        <img
                          src={tpl.pages[0].layers.find((l) => l.type === 'image')?.src}
                          alt={tpl.name}
                          style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      )}
                    </div>
                    <div style={{ fontWeight: 600 }}>{tpl.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {tpl.category} • {tpl.formatLabel}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(tab === 'blank' || tab === 'campaign') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  {tab === 'campaign' ? 'Campaign name' : 'Project name'}
                </label>
                <input
                  className="input"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="Untitled design"
                />
              </div>

              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Format presets
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
                    gap: 8,
                  }}
                >
                  {FORMAT_PRESETS.map((preset) => {
                    const active = selectedPreset.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => handleSelectPreset(preset)}
                        style={{
                          textAlign: 'left',
                          padding: 10,
                          borderRadius: 8,
                          background: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>{preset.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {preset.width} × {preset.height} {preset.unit} • {preset.mode}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr auto 100px 120px',
                  gap: 10,
                  alignItems: 'end',
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Width
                  </label>
                  <input
                    className="input"
                    type="number"
                    min={100}
                    max={4000}
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value) || 800)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Height
                  </label>
                  <input
                    className="input"
                    type="number"
                    min={100}
                    max={4000}
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value) || 800)}
                  />
                </div>
                <button
                  className="btn btn-secondary"
                  onClick={handleSwapOrientation}
                  title="Swap orientation"
                >
                  <ArrowLeftRight size={14} />
                </button>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Unit
                  </label>
                  <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                    <option value="px">px</option>
                    <option value="in">in</option>
                    <option value="mm">mm</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Workspace
                  </label>
                  <select
                    className="input"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ProjectMode)}
                  >
                    <option value="design">Design</option>
                    <option value="video">Video</option>
                    <option value="audio">Audio &amp; Captions</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Canvas background
                  </label>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      type="color"
                      value={background}
                      onChange={(e) => setBackground(e.target.value)}
                      style={{ width: 34, height: 32, border: 'none', background: 'transparent', cursor: 'pointer' }}
                    />
                    {['#ffffff', '#0F172A', '#11151B', '#FEF3C7'].map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setBackground(swatch)}
                        title={swatch}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          background: swatch,
                          border: background === swatch ? '2px solid var(--accent)' : '1px solid var(--border-strong)',
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Frame rate (Video)
                  </label>
                  <select
                    className="input"
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                  >
                    <option value={24}>24 fps (Cinematic)</option>
                    <option value={30}>30 fps (Standard)</option>
                    <option value={60}>60 fps (Smooth)</option>
                  </select>
                </div>
              </div>

              {(mode === 'video' || mode === 'audio') && (
                <div className="panel-section" style={{ padding: 12, gap: 8 }}>
                  <div className="panel-title">
                    <span>Custom Video Length (Min : Sec)</span>
                    <span className="badge" style={{ fontFamily: 'var(--mono)' }}>
                      {durationMin}:{String(durationSec).padStart(2, '0')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                      { label: '30s', m: 0, s: 30 },
                      { label: '1 min', m: 1, s: 0 },
                      { label: '2 min', m: 2, s: 0 },
                      { label: '3 min', m: 3, s: 0 },
                      { label: '5 min', m: 5, s: 0 },
                      { label: '10 min', m: 10, s: 0 },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className={
                          durationMin === p.m && durationSec === p.s
                            ? 'btn btn-primary btn-sm'
                            : 'btn btn-secondary btn-sm'
                        }
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => {
                          setDurationMin(p.m);
                          setDurationSec(p.s);
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                        Minutes (0–60)
                      </label>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={60}
                        value={durationMin}
                        onChange={(e) => setDurationMin(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                        Seconds (0–59)
                      </label>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={59}
                        value={durationSec}
                        onChange={(e) => setDurationSec(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'import' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', padding: '24px 0' }}>
              <Upload size={32} color="var(--accent-hover)" />
              <div style={{ fontWeight: 600 }}>Import a saved CutTool project (.json)</div>
              <p style={{ color: 'var(--text-secondary)', margin: 0, textAlign: 'center', maxWidth: 420 }}>
                All layers, masks, template fields, and timeline clips will be restored non-destructively.
              </p>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                Choose JSON file
                <input type="file" accept=".json,application/json" hidden onChange={handleFileUpload} />
              </label>
              {importError && <div style={{ color: '#fca5a5', fontSize: 12 }}>{importError}</div>}
            </div>
          )}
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
          {(tab === 'blank' || tab === 'campaign') && (
            <button
              className="btn btn-primary"
              onClick={() =>
                onCreateBlank({
                  name: docName,
                  width,
                  height,
                  unit,
                  mode,
                  formatLabel: `${width} × ${height} ${unit}`,
                  background,
                  fps,
                  targetDurationSec:
                    mode === 'video' || mode === 'audio'
                      ? Math.max(5, durationMin * 60 + durationSec)
                      : undefined,
                })
              }
            >
              Create canvas
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
