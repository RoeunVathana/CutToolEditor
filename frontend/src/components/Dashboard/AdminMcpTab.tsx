import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Database,
  FileCode2,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  fetchMcpInfo,
  runMcpAgent,
  sendMcpJsonRpc,
  type McpAgentResponse,
  type McpServerInfoResponse,
  type McpToolSchema,
} from '../../services/apiClient';
import {
  MCP_QUICK_AGENT_PROMPTS,
  buildDefaultToolArgsJson,
  buildMcpClientConfigSnippet,
  parseToolArgumentsJson,
  type McpClientKind,
} from '../../utils/mcpHelpers';

interface AdminMcpTabProps {
  onTemplatePublished?: () => void;
  onToast: (msg: string) => void;
}

export const AdminMcpTab: React.FC<AdminMcpTabProps> = ({
  onTemplatePublished,
  onToast,
}) => {
  const [info, setInfo] = useState<McpServerInfoResponse | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [infoError, setInfoError] = useState('');

  // AI MCP Agent state
  const [agentPrompt, setAgentPrompt] = useState(MCP_QUICK_AGENT_PROMPTS[0].prompt);
  const [agentRunning, setAgentRunning] = useState(false);
  const [agentResult, setAgentResult] = useState<McpAgentResponse | null>(null);
  const [agentError, setAgentError] = useState('');

  // Raw MCP JSON-RPC Playground state
  const [selectedToolName, setSelectedToolName] = useState('list_projects');
  const [toolArgsRaw, setToolArgsRaw] = useState('{\n  "limit": 10\n}');
  const [rpcRunning, setRpcRunning] = useState(false);
  const [rpcOutput, setRpcOutput] = useState('');
  const [rpcError, setRpcError] = useState('');

  // External MCP client snippet state
  const [clientKind, setClientKind] = useState<McpClientKind>('http');
  const [copiedConfig, setCopiedConfig] = useState(false);

  const loadInfo = useCallback(async () => {
    setLoadingInfo(true);
    setInfoError('');
    try {
      const data = await fetchMcpInfo();
      setInfo(data);
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : 'Unable to reach /api/mcp/info');
    } finally {
      setLoadingInfo(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchMcpInfo()
      .then((data) => {
        if (active) {
          setInfo(data);
          setLoadingInfo(false);
        }
      })
      .catch((err) => {
        if (active) {
          setInfoError(err instanceof Error ? err.message : 'Unable to reach /api/mcp/info');
          setLoadingInfo(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedTool: McpToolSchema | null =
    info?.tools.find((t) => t.name === selectedToolName) || info?.tools[0] || null;

  const handleSelectTool = (tool: McpToolSchema) => {
    setSelectedToolName(tool.name);
    setToolArgsRaw(buildDefaultToolArgsJson(tool));
    setRpcError('');
  };

  const handleRunAgent = async (overridePrompt?: string) => {
    const promptToRun = (overridePrompt ?? agentPrompt).trim();
    if (!promptToRun) return;
    setAgentRunning(true);
    setAgentError('');
    try {
      const res = await runMcpAgent({ prompt: promptToRun });
      setAgentResult(res);
      if (res.createdTemplate) {
        onTemplatePublished?.();
        onToast(`AI MCP published "${res.createdTemplate.name}" to PostgreSQL studio_templates!`);
      } else {
        onToast(`AI MCP executed "${res.selectedTool}" successfully.`);
      }
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'AI MCP Agent request failed.');
    } finally {
      setAgentRunning(false);
    }
  };

  const handleExecuteTool = async () => {
    if (!selectedTool) return;
    const parsed = parseToolArgumentsJson(toolArgsRaw);
    if (!parsed.ok) {
      setRpcError(parsed.error || 'Invalid JSON');
      return;
    }
    setRpcRunning(true);
    setRpcError('');
    try {
      const res = await sendMcpJsonRpc('tools/call', {
        name: selectedTool.name,
        arguments: parsed.value || {},
      });
      setRpcOutput(JSON.stringify(res, null, 2));
      if (selectedTool.name === 'create_slide_deck_template' && !res.error) {
        onTemplatePublished?.();
        onToast('MCP tools/call published a new template into PostgreSQL!');
      } else {
        onToast(`MCP tools/call "${selectedTool.name}" completed.`);
      }
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : 'JSON-RPC call failed');
    } finally {
      setRpcRunning(false);
    }
  };

  const handleReadResource = async (uri: string) => {
    setRpcRunning(true);
    setRpcError('');
    try {
      const res = await sendMcpJsonRpc('resources/read', { uri });
      setRpcOutput(JSON.stringify(res, null, 2));
      onToast(`Read MCP resource ${uri}`);
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : 'Unable to read resource');
    } finally {
      setRpcRunning(false);
    }
  };

  const configSnippet = buildMcpClientConfigSnippet(
    clientKind,
    info?.transports.httpEndpoint || 'http://localhost:5000/api/mcp'
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top MCP Status Header */}
      <div
        className="panel-section"
        style={{
          padding: 18,
          borderRadius: 18,
          background:
            'linear-gradient(135deg, rgba(154, 242, 193, 0.08) 0%, rgba(188, 166, 255, 0.08) 55%, rgba(13, 18, 29, 0.94) 100%)',
          border: '1px solid rgba(154, 242, 193, 0.22)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 13,
              background: 'linear-gradient(135deg, rgba(154,242,193,0.22), rgba(188,166,255,0.25))',
              border: '1px solid rgba(154,242,193,0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#9AF2C1',
            }}
          >
            <Cpu size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: '#F8FAFC' }}>
                CutTool AI MCP Server
              </span>
              <span className="badge" style={{ color: '#9AF2C1', fontFamily: 'var(--mono)', fontSize: 10 }}>
                MCP {info?.protocolVersion || '2024-11-05'} · JSON-RPC 2.0
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Standard Model Context Protocol server exposing CutTool projects, templates, media, design audit &amp; Gemini AI to both our in-app AI Agent and external AI clients.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="glass-pill" style={{ fontSize: 11, color: '#9AF2C1' }}>
            <Wrench size={11} /> {info?.capabilities.tools ?? 8} Tools
          </span>
          <span className="glass-pill" style={{ fontSize: 11, color: '#BCA6FF' }}>
            <Database size={11} /> {info?.capabilities.resources ?? 4} Resources
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void loadInfo()}
            disabled={loadingInfo}
          >
            <RefreshCw size={12} style={loadingInfo ? { animation: 'spin 1s linear infinite' } : undefined} />
            Refresh
          </button>
        </div>
      </div>

      {infoError && (
        <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(248,113,113,0.14)', color: '#FCA5A5', fontSize: 12 }}>
          {infoError}
        </div>
      )}

      {/* Row 1: AI MCP Agent Orchestrator */}
      <div className="panel-section" style={{ padding: 18, borderRadius: 18, gap: 14 }}>
        <div className="panel-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Bot size={15} color="var(--accent)" /> AI MCP Agent Process (Auto Discover → Plan → Execute Tool)
          </span>
          <span className="badge" style={{ fontSize: 10, color: 'var(--accent-secondary)' }}>
            POST /api/mcp/agent
          </span>
        </div>

        {/* Quick Prompt Chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MCP_QUICK_AGENT_PROMPTS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11, borderRadius: 999, padding: '5px 10px' }}
              onClick={() => {
                setAgentPrompt(item.prompt);
                void handleRunAgent(item.prompt);
              }}
              disabled={agentRunning}
            >
              <span style={{ fontSize: 9, fontFamily: 'var(--mono)', color: 'var(--accent)', fontWeight: 800 }}>
                {item.badge}
              </span>
              {item.label}
            </button>
          ))}
        </div>

        {/* Prompt Bar */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: '1 1 340px' }}
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleRunAgent();
              }
            }}
            placeholder="Ask AI MCP to create a Khmer slide deck template, audit a project, search songs/icons, or generate copy…"
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={agentRunning || !agentPrompt.trim()}
            onClick={() => void handleRunAgent()}
          >
            {agentRunning ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={14} />}
            {agentRunning ? 'Running MCP…' : 'Run AI MCP Process'}
          </button>
        </div>

        {agentError && (
          <div style={{ color: '#FCA5A5', fontSize: 12 }}>{agentError}</div>
        )}

        {/* Live MCP Execution Trace + Output */}
        {agentResult && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(260px, 360px) minmax(0, 1fr)',
              gap: 14,
              alignItems: 'start',
            }}
          >
            {/* Trace Pipeline */}
            <div
              style={{
                padding: 12,
                borderRadius: 14,
                background: 'rgba(7, 10, 18, 0.85)',
                border: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Live MCP Trace ({agentResult.planSource})
              </div>
              {agentResult.trace.map((step) => (
                <div
                  key={step.step}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.03)',
                    border: `1px solid ${step.status === 'ok' ? 'rgba(154,242,193,0.2)' : 'rgba(248,113,113,0.3)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#F8FAFC', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <CheckCircle2 size={12} color={step.status === 'ok' ? '#9AF2C1' : '#F87171'} />
                      {step.step}. {step.label}
                    </span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--accent)' }}>
                      {step.durationMs}ms
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{step.summary}</div>
                </div>
              ))}
            </div>

            {/* Agent Response */}
            <div
              style={{
                padding: 14,
                borderRadius: 14,
                background: 'rgba(7, 10, 18, 0.85)',
                border: '1px solid rgba(154,242,193,0.2)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={13} /> Tool Executed: <code style={{ fontFamily: 'var(--mono)' }}>{agentResult.selectedTool}</code>
                </span>
                {agentResult.createdTemplate && (
                  <span className="slide-tpl-inline-admin-pill">PUBLISHED TO POSTGRESQL</span>
                )}
              </div>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.6, color: '#F1F5F9' }}>
                {agentResult.reply}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Row 2: Tools & Resources JSON-RPC Playground + Connect External AI Clients */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 0.9fr)',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Left: MCP Tools & Resources Playground */}
        <div className="panel-section" style={{ padding: 18, borderRadius: 18, gap: 14 }}>
          <div className="panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Terminal size={15} color="var(--accent)" /> MCP JSON-RPC 2.0 Tools Playground
            </span>
            <span className="badge" style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>
              POST /api/mcp
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(info?.tools || []).map((tool) => (
              <button
                key={tool.name}
                type="button"
                className={selectedTool?.name === tool.name ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                style={{ fontFamily: 'var(--mono)', fontSize: 11 }}
                onClick={() => handleSelectTool(tool)}
              >
                {tool.name}
              </button>
            ))}
          </div>

          {selectedTool && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {selectedTool.description}
              </div>
              <label className="field-label">Tool Arguments (JSON)</label>
              <textarea
                className="input"
                rows={4}
                value={toolArgsRaw}
                onChange={(e) => setToolArgsRaw(e.target.value)}
                style={{ fontFamily: 'var(--mono)', fontSize: 11.5 }}
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={rpcRunning}
                  onClick={() => void handleExecuteTool()}
                >
                  {rpcRunning ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Play size={13} />}
                  Execute tools/call
                </button>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>or read MCP Resource:</span>
                {(info?.resources || []).map((r) => (
                  <button
                    key={r.uri}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontFamily: 'var(--mono)', fontSize: 10.5, padding: '3px 7px' }}
                    onClick={() => void handleReadResource(r.uri)}
                    disabled={rpcRunning}
                  >
                    {r.uri}
                  </button>
                ))}
              </div>
            </div>
          )}

          {rpcError && <div style={{ color: '#FCA5A5', fontSize: 12 }}>{rpcError}</div>}

          {rpcOutput && (
            <pre
              style={{
                margin: 0,
                maxHeight: 260,
                overflow: 'auto',
                padding: 12,
                borderRadius: 12,
                background: 'rgba(6, 9, 15, 0.94)',
                border: '1px solid rgba(154,242,193,0.18)',
                fontFamily: 'var(--mono)',
                fontSize: 11,
                lineHeight: 1.55,
                color: '#9AF2C1',
              }}
            >
              {rpcOutput}
            </pre>
          )}
        </div>

        {/* Right: Connect Antigravity / Cursor / Claude Desktop */}
        <div className="panel-section" style={{ padding: 18, borderRadius: 18, gap: 12 }}>
          <div className="panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Code2 size={15} color="var(--accent-secondary)" /> Connect External AI Clients
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Connect <strong>Antigravity</strong>, <strong>Cursor</strong>, <strong>Claude Desktop</strong>, or <strong>Gemini CLI</strong> directly to Creative Studio CutTool via MCP.
          </div>

          <div className="pill-tabs" style={{ width: '100%' }}>
            <button
              type="button"
              className={`pill-tab${clientKind === 'http' ? ' active' : ''}`}
              style={{ flex: 1, fontSize: 11.5 }}
              onClick={() => setClientKind('http')}
            >
              Streamable HTTP
            </button>
            <button
              type="button"
              className={`pill-tab${clientKind === 'stdio' ? ' active' : ''}`}
              style={{ flex: 1, fontSize: 11.5 }}
              onClick={() => setClientKind('stdio')}
            >
              Local stdio (npm run mcp)
            </button>
          </div>

          <pre
            style={{
              margin: 0,
              padding: 13,
              borderRadius: 12,
              background: 'rgba(6, 9, 15, 0.92)',
              border: '1px solid rgba(188, 166, 255, 0.22)',
              fontFamily: 'var(--mono)',
              fontSize: 11,
              lineHeight: 1.6,
              color: '#DDD6FE',
              overflowX: 'auto',
            }}
          >
            {configSnippet}
          </pre>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              void navigator.clipboard?.writeText(configSnippet);
              setCopiedConfig(true);
              onToast('Copied MCP server configuration JSON!');
              setTimeout(() => setCopiedConfig(false), 1800);
            }}
          >
            {copiedConfig ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
            {copiedConfig ? 'Copied MCP Config' : 'Copy MCP Config JSON'}
          </button>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: 6 }}>
              <FileCode2 size={12} color="var(--accent)" /> Available MCP Prompts ({info?.prompts.length ?? 3})
            </div>
            {(info?.prompts || []).map((p) => (
              <div
                key={p.name}
                style={{
                  padding: '7px 9px',
                  borderRadius: 9,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: '#9AF2C1', fontWeight: 700 }}>
                  /{p.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {p.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
