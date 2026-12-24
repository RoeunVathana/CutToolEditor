import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  Loader2,
  Plus,
  Send,
  Sparkles,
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
}

const AI_PRESETS = [
  { id: 'captions', label: 'Generate caption ideas', prompt: 'Generate three short social media captions for' },
  { id: 'rewrite', label: 'Rewrite text', prompt: 'Rewrite this product headline to sound punchier and more modern for' },
  { id: 'desc', label: 'Generate product description', prompt: 'Write a concise 2-sentence e-commerce product description for' },
  { id: 'script', label: 'Generate video script', prompt: 'Write a 20-second promotional video script with 3 scenes for' },
  { id: 'palette', label: 'Suggest color palette', prompt: 'Suggest 4 hex colors (background, primary, accent, text) for' },
  { id: 'fonts', label: 'Suggest font pairing', prompt: 'Recommend a heading + body font pairing with rationale for' },
  { id: 'headline', label: 'Generate social media headline', prompt: 'Write 3 bold ad headlines (max 6 words each) for' },
  { id: 'timing', label: 'Create caption timing suggestions', prompt: 'Create timestamped 0s-20s caption cues for' },
  { id: 'bg', label: 'Remove background guidance', prompt: 'Suggest a clean studio background replacement concept for' },
  { id: 'variations', label: 'Generate design variations', prompt: 'Suggest 3 layout/copy variations for a campaign featuring' },
];

export const AIToolsModal: React.FC<AIToolsModalProps> = ({
  projectId,
  projectName,
  projectWidth,
  projectHeight,
  projectPages,
  onClose,
  onInsertTextLayer,
}) => {
  const [activeMode, setActiveMode] = useState<'mcp' | 'copy'>('mcp');

  // Classic Gemini Copywriter state
  const [selectedId, setSelectedId] = useState(AI_PRESETS[0].id);
  const [customPrompt, setCustomPrompt] = useState(
    `${AI_PRESETS[0].prompt} "${projectName}".`
  );
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // AI MCP Agent state
  const [mcpPrompt, setMcpPrompt] = useState(
    `Audit and check my current project "${projectName}" for layout or text issues`
  );
  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpResult, setMcpResult] = useState<McpAgentResponse | null>(null);
  const [mcpError, setMcpError] = useState('');

  const handleSelectPreset = (preset: (typeof AI_PRESETS)[number]) => {
    setSelectedId(preset.id);
    setCustomPrompt(`${preset.prompt} "${projectName}".`);
  };

  const handleRun = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiPost<{ text?: string }>('/api/ai/generate', { prompt: customPrompt });
      setResult(data.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend AI endpoint.');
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
      setMcpError(err instanceof Error ? err.message : 'Unable to reach backend MCP endpoint.');
    } finally {
      setMcpRunning(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 840, maxWidth: '95vw', maxHeight: '88vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '13px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 15 }}>
              <Sparkles size={17} color="var(--accent)" />
              CutTool AI &amp; MCP Studio
            </div>
            <div className="pill-tabs" style={{ padding: 3 }}>
              <button
                type="button"
                className={`pill-tab${activeMode === 'mcp' ? ' active' : ''}`}
                style={{ fontSize: 11.5, padding: '4px 10px' }}
                onClick={() => setActiveMode('mcp')}
              >
                <Cpu size={12} /> AI MCP Agent
              </button>
              <button
                type="button"
                className={`pill-tab${activeMode === 'copy' ? ' active' : ''}`}
                style={{ fontSize: 11.5, padding: '4px 10px' }}
                onClick={() => setActiveMode('copy')}
              >
                <Sparkles size={12} /> Gemini Copywriter
              </button>
            </div>
          </div>
          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {activeMode === 'mcp' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', overflow: 'hidden', flex: 1 }}>
            {/* Quick MCP Actions Rail */}
            <div
              style={{
                borderRight: '1px solid var(--border)',
                padding: 12,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
                MCP Agent Actions
              </div>
              {MCP_QUICK_AGENT_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMcpPrompt(item.prompt);
                    void handleRunMcp(item.prompt);
                  }}
                  disabled={mcpRunning}
                  style={{
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: 9,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.075)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <span style={{ fontSize: 9, fontFamily: 'var(--mono)', fontWeight: 800, color: 'var(--accent)' }}>
                    {item.badge}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#F1F5F9' }}>{item.label}</span>
                </button>
              ))}
            </div>

            {/* MCP Interactive Console */}
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
              <div>
                <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  <span>Natural-language command for CutTool AI MCP Agent</span>
                  <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent)' }}>MCP 2024-11-05</span>
                </label>
                <textarea
                  className="input"
                  rows={2}
                  value={mcpPrompt}
                  onChange={(e) => setMcpPrompt(e.target.value)}
                  placeholder="e.g. Create a 3-slide Khmer presentation template, audit this design, or find vlog music…"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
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
                  {mcpRunning ? 'Executing MCP Tools…' : 'Run AI MCP Agent'}
                </button>
              </div>

              {mcpError && <div style={{ color: 'var(--danger)', fontSize: 12 }}>{mcpError}</div>}

              {mcpResult && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Compact Horizontal MCP Step Trace */}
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
                        <CheckCircle2 size={11} /> {st.step}. {st.label} ({st.durationMs}ms)
                      </span>
                    ))}
                  </div>

                  {/* Output Card */}
                  <div
                    style={{
                      padding: 13,
                      borderRadius: 12,
                      background: 'var(--bg-surface)',
                      border: '1px solid rgba(154,242,193,0.24)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Bot size={13} /> MCP Tool: <code style={{ fontFamily: 'var(--mono)' }}>{mcpResult.selectedTool}</code>
                      </span>
                      {mcpResult.createdTemplate && (
                        <span className="slide-tpl-inline-admin-pill">ADDED TO SLIDES DRAWER</span>
                      )}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                      {mcpResult.reply}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void navigator.clipboard?.writeText(mcpResult.reply)}
                      >
                        <Copy size={12} /> Copy Output
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          onInsertTextLayer((mcpResult.suggestedCanvasText || mcpResult.reply).slice(0, 180));
                          onClose();
                        }}
                      >
                        <Plus size={12} /> Insert to Canvas as Text
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', overflow: 'hidden', flex: 1 }}>
            <div
              style={{
                borderRight: '1px solid var(--border)',
                padding: 10,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {AI_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleSelectPreset(preset)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: 7,
                    fontSize: 12,
                    fontWeight: selectedId === preset.id ? 600 : 500,
                    background: selectedId === preset.id ? 'var(--accent-soft)' : 'transparent',
                    color: selectedId === preset.id ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Prompt (sent securely to backend /api/ai/generate)
                </label>
                <textarea
                  className="input"
                  rows={3}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
                  <Sparkles size={14} />
                  {loading ? 'Generating...' : 'Run Gemini AI'}
                </button>
              </div>

              {error && (
                <div style={{ color: 'var(--danger)', fontSize: 12 }}>{error}</div>
              )}

              {result && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: 'var(--text-primary)' }}>
                    {result}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: 11, padding: '5px 8px' }}
                      onClick={() => navigator.clipboard?.writeText(result)}
                    >
                      <Copy size={12} /> Copy
                    </button>
                    <button
                      className="btn btn-primary"
                      style={{ fontSize: 11, padding: '5px 8px' }}
                      onClick={() => {
                        onInsertTextLayer(result.slice(0, 140));
                        onClose();
                      }}
                    >
                      <Plus size={12} /> Add to canvas as text
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
