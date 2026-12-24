import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  Loader2,
  Plus,
  Presentation,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { DesignPage } from '../../types/studio';
import {
  apiPost,
  runMcpAgent,
  type McpAgentResponse,
} from '../../services/apiClient';
import { MCP_QUICK_AGENT_PROMPTS } from '../../utils/mcpHelpers';

interface AIToolsModalProps {
  projectId?: string;
  projectName: string;
  projectWidth?: number;
  projectHeight?: number;
  projectPages?: DesignPage[];
  onClose: () => void;
  onInsertTextLayer: (text: string) => void;
  onOpenSlideGenerator?: () => void;
}

const AI_PRESETS = [
  { id: 'captions', label: 'Social Media Captions', tag: 'SOCIAL', prompt: 'Generate three short social media captions for' },
  { id: 'headline', label: 'Bold Ad Headlines', tag: 'ADS', prompt: 'Write 3 bold ad headlines (max 6 words each) for' },
  { id: 'rewrite', label: 'Polish & Rewrite Copy', tag: 'EDIT', prompt: 'Rewrite this product headline to sound punchier and more modern for' },
  { id: 'desc', label: 'Product Description', tag: 'SHOP', prompt: 'Write a concise 2-sentence e-commerce product description for' },
  { id: 'script', label: '20s Video Script', tag: 'VIDEO', prompt: 'Write a 20-second promotional video script with 3 scenes for' },
  { id: 'palette', label: 'Color Palette Ideas', tag: 'COLOR', prompt: 'Suggest 4 hex colors (background, primary, accent, text) for' },
  { id: 'fonts', label: 'Font Pairing Guide', tag: 'TYPE', prompt: 'Recommend a heading + body font pairing with rationale for' },
  { id: 'timing', label: 'Caption Cue Timing', tag: 'SUBS', prompt: 'Create timestamped 0s-20s caption cues for' },
];

export const AIToolsModal: React.FC<AIToolsModalProps> = ({
  projectId,
  projectName,
  projectWidth,
  projectHeight,
  projectPages,
  onClose,
  onInsertTextLayer,
  onOpenSlideGenerator,
}) => {
  const [activeMode, setActiveMode] = useState<'mcp' | 'copy'>('mcp');
  const [selectedQuickId, setSelectedQuickId] = useState<string>('audit-project');
  const [copiedText, setCopiedText] = useState(false);

  // Classic Gemini Copywriter state
  const [selectedId, setSelectedId] = useState(AI_PRESETS[0].id);
  const [customPrompt, setCustomPrompt] = useState(
    `${AI_PRESETS[0].prompt} "${projectName}".`
  );
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // AI MCP Assistant state
  const [mcpPrompt, setMcpPrompt] = useState(
    `Check my current design "${projectName}" for layout or text issues`
  );
  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpResult, setMcpResult] = useState<McpAgentResponse | null>(null);
  const [mcpError, setMcpError] = useState('');

  const handleSelectPreset = (preset: (typeof AI_PRESETS)[number]) => {
    setSelectedId(preset.id);
    setCustomPrompt(`${preset.prompt} "${projectName}".`);
  };

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 1600);
  };

  const handleRun = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiPost<{ text?: string }>('/api/ai/generate', { prompt: customPrompt });
      setResult(data.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunMcp = async (overridePrompt?: string) => {
    const promptToRun = (overridePrompt ?? mcpPrompt).trim();
    if (!promptToRun) return;
    setMcpRunning(true);
    setMcpError('');
    try {
      const res = await runMcpAgent({
        prompt: promptToRun,
        projectId,
        projectContext: {
          id: projectId,
          name: projectName,
          width: projectWidth,
          height: projectHeight,
          pages: projectPages,
        },
      });
      setMcpResult(res);
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setMcpRunning(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-spring"
        style={{
          width: 880,
          maxWidth: '95vw',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Radiant Obsidian-Aurora Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background:
              'linear-gradient(95deg, rgba(154,242,193,0.1) 0%, rgba(188,166,255,0.12) 55%, rgba(10,14,24,0.92) 100%)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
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
                <div style={{ fontWeight: 800, fontSize: 15, color: '#FFFFFF', lineHeight: 1.15 }}>
                  CutTool AI Assistant
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 1 }}>
                  Ask in Khmer or English · Powered by AI MCP &amp; Gemini
                </div>
              </div>
            </div>

            <div className="pill-tabs" style={{ padding: 3 }}>
              <button
                type="button"
                className={`pill-tab${activeMode === 'mcp' ? ' active' : ''}`}
                style={{ fontSize: 11.5, padding: '5px 11px' }}
                onClick={() => setActiveMode('mcp')}
              >
                <Cpu size={12} /> Smart AI Agent
              </button>
              <button
                type="button"
                className={`pill-tab${activeMode === 'copy' ? ' active' : ''}`}
                style={{ fontSize: 11.5, padding: '5px 11px' }}
                onClick={() => setActiveMode('copy')}
              >
                <Wand2 size={12} /> Copywriter
              </button>
            </div>
          </div>

          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {activeMode === 'mcp' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '258px 1fr', overflow: 'hidden', flex: 1, minHeight: 430 }}>
            {/* Left: Friendly Quick Actions Rail */}
            <div
              style={{
                borderRight: '1px solid var(--border)',
                padding: 13,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
                background: 'rgba(9, 13, 22, 0.72)',
              }}
            >
              <div className="panel-title" style={{ padding: '0 2px 2px' }}>
                <span>Quick AI Actions</span>
                <span style={{ fontSize: 9.5, color: '#9AF2C1' }}>1-Click</span>
              </div>

              {onOpenSlideGenerator && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    fontSize: 11.5,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #9AF2C1 0%, #7BE7D1 52%, #BCA6FF 100%)',
                    color: '#06120B',
                    marginBottom: 2,
                  }}
                  onClick={() => {
                    onClose();
                    onOpenSlideGenerator();
                  }}
                >
                  <Presentation size={13} /> Auto-Create Slide Deck
                </button>
              )}

              {MCP_QUICK_AGENT_PROMPTS.map((item) => {
                const isSelected = selectedQuickId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedQuickId(item.id);
                      setMcpPrompt(item.prompt);
                      void handleRunMcp(item.prompt);
                    }}
                    disabled={mcpRunning}
                    style={{
                      textAlign: 'left',
                      padding: '9px 11px',
                      borderRadius: 11,
                      background: isSelected
                        ? 'linear-gradient(135deg, rgba(154,242,193,0.14), rgba(188,166,255,0.08))'
                        : 'rgba(255,255,255,0.03)',
                      border: isSelected
                        ? '1px solid rgba(154,242,193,0.48)'
                        : '1px solid rgba(255,255,255,0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      transition: 'border-color 0.14s ease, background 0.14s ease, transform 0.14s ease',
                    }}
                  >
                    <span style={{ fontSize: 9, fontFamily: 'var(--mono)', fontWeight: 800, color: '#9AF2C1', letterSpacing: '0.06em' }}>
                      {item.badge}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC' }}>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: Prompt Composer + Rich Empty Welcome or Result */}
            <div
              style={{
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                overflowY: 'auto',
                background: 'radial-gradient(circle at 80% 0%, rgba(188,166,255,0.06), transparent 60%)',
              }}
            >
              <div>
                <label className="prop-field-label">
                  <span>Tell CutTool AI what you want to do</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Ctrl + Enter to run</span>
                </label>
                <textarea
                  className="input"
                  rows={3}
                  value={mcpPrompt}
                  onChange={(e) => setMcpPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleRunMcp();
                    }
                  }}
                  placeholder="e.g. Create a 3-slide Khmer school deck, check my design quality, or find upbeat vlog music..."
                  style={{ fontSize: 13, lineHeight: 1.5 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Active project: <strong style={{ color: '#E2E8F0' }}>{projectName}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleRunMcp()}
                  disabled={mcpRunning || !mcpPrompt.trim()}
                >
                  {mcpRunning ? (
                    <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <Send size={14} />
                  )}
                  {mcpRunning ? 'Working on it…' : 'Ask AI Assistant'}
                </button>
              </div>

              {mcpError && (
                <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(248,113,113,0.14)', color: '#FCA5A5', fontSize: 12 }}>
                  {mcpError}
                </div>
              )}

              {!mcpResult ? (
                <div
                  style={{
                    flex: 1,
                    minHeight: 200,
                    padding: 18,
                    borderRadius: 15,
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px dashed rgba(255,255,255,0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 14,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        background: 'rgba(154,242,193,0.14)',
                        border: '1px solid rgba(154,242,193,0.32)',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#9AF2C1',
                        flexShrink: 0,
                      }}
                    >
                      <Bot size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#F8FAFC' }}>
                        Your Studio AI Assistant is Ready
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        Click any quick action on the left or write your own request above.
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                    {[
                      { step: '01', title: 'Ask Naturally', desc: 'Type in English or Khmer — no technical commands needed.' },
                      { step: '02', title: 'Auto-Runs Tools', desc: 'Checks designs, finds music/icons, or creates templates.' },
                      { step: '03', title: 'Apply in 1 Click', desc: 'Insert copy onto your slide or load new decks instantly.' },
                    ].map((card) => (
                      <div
                        key={card.step}
                        style={{
                          padding: '10px 11px',
                          borderRadius: 11,
                          background: 'rgba(11,15,25,0.75)',
                          border: '1px solid rgba(255,255,255,0.075)',
                        }}
                      >
                        <div style={{ fontFamily: 'var(--mono)', fontSize: 10, fontWeight: 800, color: '#9AF2C1' }}>
                          STEP {card.step}
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#F8FAFC', marginTop: 3 }}>
                          {card.title}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
                          {card.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {mcpResult.trace.map((st) => (
                      <span
                        key={st.step}
                        className="badge"
                        style={{
                          fontSize: 10.5,
                          color: st.status === 'ok' ? '#9AF2C1' : '#FCA5A5',
                          background: 'rgba(154,242,193,0.08)',
                          borderColor: 'rgba(154,242,193,0.22)',
                        }}
                      >
                        <CheckCircle2 size={11} /> {st.label} ({st.durationMs}ms)
                      </span>
                    ))}
                  </div>

                  <div
                    style={{
                      padding: 14,
                      borderRadius: 13,
                      background: 'rgba(13, 18, 30, 0.92)',
                      border: '1px solid rgba(154,242,193,0.28)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 11,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Bot size={13} /> Result
                      </span>
                      {mcpResult.createdTemplate && (
                        <span className="slide-tpl-inline-admin-pill">ADDED TO SLIDES DRAWER</span>
                      )}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, color: '#F1F5F9' }}>
                      {mcpResult.reply}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleCopy(mcpResult.reply)}
                      >
                        <Copy size={12} /> {copiedText ? 'Copied!' : 'Copy Text'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          onInsertTextLayer((mcpResult.suggestedCanvasText || mcpResult.reply).slice(0, 180));
                          onClose();
                        }}
                      >
                        <Plus size={12} /> Add to Slide as Text
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '248px 1fr', overflow: 'hidden', flex: 1, minHeight: 430 }}>
            <div
              style={{
                borderRight: '1px solid var(--border)',
                padding: 12,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                background: 'rgba(9, 13, 22, 0.72)',
              }}
            >
              <div className="panel-title" style={{ padding: '0 2px 4px' }}>Writing Presets</div>
              {AI_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleSelectPreset(preset)}
                  style={{
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 12,
                    fontWeight: selectedId === preset.id ? 700 : 500,
                    background:
                      selectedId === preset.id
                        ? 'rgba(154,242,193,0.14)'
                        : 'rgba(255,255,255,0.025)',
                    border:
                      selectedId === preset.id
                        ? '1px solid rgba(154,242,193,0.45)'
                        : '1px solid rgba(255,255,255,0.06)',
                    color: selectedId === preset.id ? '#9AF2C1' : '#CBD5E1',
                  }}
                >
                  <span>{preset.label}</span>
                  <span style={{ fontSize: 9, fontFamily: 'var(--mono)', opacity: 0.75 }}>{preset.tag}</span>
                </button>
              ))}
            </div>

            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 13, overflowY: 'auto' }}>
              <div>
                <label className="prop-field-label">What would you like AI to write?</label>
                <textarea
                  className="input"
                  rows={3}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  style={{ fontSize: 13, lineHeight: 1.5 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
                  {loading ? (
                    <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  {loading ? 'Writing…' : 'Generate Copy'}
                </button>
              </div>

              {error && (
                <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(248,113,113,0.14)', color: '#FCA5A5', fontSize: 12 }}>
                  {error}
                </div>
              )}

              {result ? (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 13,
                    background: 'rgba(13, 18, 30, 0.92)',
                    border: '1px solid rgba(154,242,193,0.24)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, color: '#F1F5F9' }}>
                    {result}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopy(result)}
                    >
                      <Copy size={12} /> {copiedText ? 'Copied!' : 'Copy'}
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onInsertTextLayer(result.slice(0, 140));
                        onClose();
                      }}
                    >
                      <Plus size={12} /> Add to Slide as Text
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    border: '1px dashed rgba(255,255,255,0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                    fontSize: 12.5,
                    textAlign: 'center',
                    padding: 20,
                  }}
                >
                  Pick a writing preset on the left and click Generate Copy to insert text directly onto your canvas.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
