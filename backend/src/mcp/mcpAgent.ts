import { generateText, isGeminiConfigured } from '../services/geminiService';
import {
  MCP_TOOLS,
  handleMcpJsonRpc,
  type ProjectAuditInput,
} from './mcpServer';

export interface McpTraceStep {
  step: number;
  phase: 'initialize' | 'tools/list' | 'plan' | 'tools/call' | 'complete';
  label: string;
  method?: string;
  toolName?: string;
  durationMs: number;
  status: 'ok' | 'error';
  summary: string;
  payload?: unknown;
}

export interface McpAgentResult {
  reply: string;
  planSource: 'gemini' | 'smart-router';
  selectedTool: string;
  toolArguments: Record<string, unknown>;
  structuredResult: Record<string, unknown>;
  trace: McpTraceStep[];
  createdTemplate?: Record<string, unknown>;
  suggestedCanvasText?: string;
}

function smartRoutePromptToTool(
  prompt: string,
  projectId?: string
): { toolName: string; args: Record<string, unknown> } {
  const lower = prompt.toLowerCase();

  if (
    /(create|build|make|publish|add|generate).*(template|slide|deck|presentation|បទបង្ហាញ|ស្លាយ)/.test(lower) ||
    /(template|slide deck|presentation).*(create|new|make|about|for)/.test(lower)
  ) {
    const isKhmer = /khmer|ខ្មែរ|school|history|babylon|angkor|study|lecture|academic/.test(lower);
    const isPitch = /pitch|startup|investor|saas/.test(lower);
    const isMarketing = /marketing|campaign|promo|social|sale/.test(lower);
    const isProduct = /product|card|shop|sneaker|store/.test(lower);
    const cleanedTitle = prompt
      .replace(/^(please\s+)?(create|build|make|publish|add|generate)\s+(a\s+|an\s+|new\s+)?/i, '')
      .replace(/\b(slide\s*deck|presentation|template)\b/gi, '')
      .replace(/^\s*(about|for|of)\s+/i, '')
      .trim();
    const title = cleanedTitle.length >= 3 ? cleanedTitle.slice(0, 68) : 'AI MCP Studio Presentation';
    const slideMatch = prompt.match(/(\d+)\s*-?\s*slide/i);
    const slideCount = slideMatch ? Math.max(1, Math.min(4, Number(slideMatch[1]))) : 3;

    return {
      toolName: 'create_slide_deck_template',
      args: {
        name: title,
        headline: title,
        subtitle: isKhmer
          ? 'បទបង្ហាញទំនើប (Khmer + English) បង្កើតដោយ AI MCP'
          : `Professional studio template created via AI MCP`,
        bulletPoints: isKhmer
          ? '• រចនាសម្ព័ន្ធស្អាត និងងាយស្រួលកែសម្រួល\n• គាំទ្រពុម្ពអក្សរខ្មែរ OS និងភាសាអង់គ្លេស\n• អាចបញ្ចាំង Fullscreen Present និង Export PDF/PNG'
          : '• Clean studio hierarchy and modern typography\n• Fully editable layers, colors, and slide transitions\n• Ready for Fullscreen Presenter and instant export',
        category: isKhmer
          ? 'Academic & Khmer'
          : isPitch
            ? 'Pitch Deck'
            : isMarketing
              ? 'Marketing'
              : isProduct
                ? 'Product Card'
                : 'Business',
        kind: isProduct ? 'design' : 'slide-deck',
        slideCount,
      },
    };
  }

  if (/(audit|check|review|quality|inspect|error|issue|preflight)/.test(lower)) {
    return {
      toolName: 'audit_project_design',
      args: projectId ? { projectId } : {},
    };
  }

  if (/(song|music|audio|bgm|sound|sfx|track|ចម្រៀង|ភ្លេង)/.test(lower)) {
    const qMatch = lower.match(/(vlog|phonk|chill|romantic|cinematic|pop|holiday|sfx|whoosh|beat|upbeat)/);
    return {
      toolName: 'search_studio_songs',
      args: qMatch ? { query: qMatch[1], category: 'all' } : { query: '', category: 'all' },
    };
  }

  if (/(icon|asset|sticker|logo|badge|image library|រូបតំណាង)/.test(lower)) {
    const qMatch = lower.match(/(star|sale|badge|logo|arrow|heart|check|sparkle|icon|product)/);
    return {
      toolName: 'search_studio_assets',
      args: qMatch ? { query: qMatch[1], category: 'all' } : { query: '', category: 'all' },
    };
  }

  if (/(list|show|all|get|view).*(template|deck)/.test(lower)) {
    return {
      toolName: 'list_templates',
      args: { kind: 'all' },
    };
  }

  if (/(detail|inspect|page|layer).*(project)/.test(lower)) {
    return {
      toolName: 'get_project_details',
      args: projectId ? { projectId } : {},
    };
  }

  if (/(list|show|all|my|get).*(project)/.test(lower)) {
    return {
      toolName: 'list_projects',
      args: { limit: 15 },
    };
  }

  return {
    toolName: 'generate_creative_copy',
    args: { prompt },
  };
}

async function planWithGeminiIfAvailable(
  prompt: string,
  projectId?: string
): Promise<{ toolName: string; args: Record<string, unknown>; planSource: 'gemini' | 'smart-router' }> {
  const fallback = smartRoutePromptToTool(prompt, projectId);
  if (!isGeminiConfigured) {
    return { ...fallback, planSource: 'smart-router' };
  }

  try {
    const toolSummary = MCP_TOOLS.map(
      (t) => `- ${t.name}: ${t.description} | params: ${Object.keys(t.inputSchema.properties).join(', ')}`
    ).join('\n');

    const plannerPrompt = `You are the CutTool Studio MCP Tool Router.
Available MCP tools:
${toolSummary}

User request: "${prompt}"
Active projectId: "${projectId || ''}"

Return ONLY a compact JSON object (no markdown fences) with keys "toolName" (one of the tool names above) and "args" (an object of valid arguments).`;

    const res = await generateText(plannerPrompt);
    const cleaned = res.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as { toolName?: string; args?: Record<string, unknown> };
    const validTool = MCP_TOOLS.some((t) => t.name === parsed.toolName);
    if (validTool && parsed.toolName) {
      return {
        toolName: parsed.toolName,
        args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {},
        planSource: 'gemini',
      };
    }
  } catch {
    // Fall back deterministically if model output isn't strict JSON
  }

  return { ...fallback, planSource: 'smart-router' };
}

export async function runMcpAgentProcess(input: {
  prompt: string;
  projectId?: string | undefined;
  projectContext?: ProjectAuditInput | undefined;
}): Promise<McpAgentResult> {
  const trace: McpTraceStep[] = [];
  const prompt = input.prompt.trim();

  // Step 1: MCP Initialize handshake
  const t0 = Date.now();
  const initRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  trace.push({
    step: 1,
    phase: 'initialize',
    label: 'MCP Handshake',
    method: 'initialize',
    durationMs: Date.now() - t0,
    status: initRes.error ? 'error' : 'ok',
    summary: 'Connected to cuttool-studio-mcp (protocol 2024-11-05)',
  });

  // Step 2: MCP Discover tools
  const t1 = Date.now();
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const toolsCount =
    ((listRes.result as { tools?: unknown[] } | undefined)?.tools || []).length;
  trace.push({
    step: 2,
    phase: 'tools/list',
    label: 'Discover MCP Tools',
    method: 'tools/list',
    durationMs: Date.now() - t1,
    status: listRes.error ? 'error' : 'ok',
    summary: `Discovered ${toolsCount} executable CutTool Studio MCP tools`,
  });

  // Step 3: AI Tool Planning
  const t2 = Date.now();
  const plan = await planWithGeminiIfAvailable(prompt, input.projectId);
  trace.push({
    step: 3,
    phase: 'plan',
    label: plan.planSource === 'gemini' ? 'Gemini Tool Planner' : 'Smart MCP Router',
    toolName: plan.toolName,
    durationMs: Date.now() - t2,
    status: 'ok',
    summary: `Selected MCP tool "${plan.toolName}"`,
    payload: plan.args,
  });

  // Step 4: Execute MCP tools/call
  const t3 = Date.now();
  const callRes = await handleMcpJsonRpc(
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: plan.toolName, arguments: plan.args },
    },
    input.projectContext ? { projectContext: input.projectContext } : undefined
  );

  const callPayload = (callRes.result || {}) as {
    content?: Array<{ type: string; text: string }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  const replyText =
    callPayload.content?.[0]?.text ||
    callRes.error?.message ||
    'MCP tool executed.';
  const structuredResult = callPayload.structuredContent || {};

  trace.push({
    step: 4,
    phase: 'tools/call',
    label: `Execute ${plan.toolName}`,
    method: 'tools/call',
    toolName: plan.toolName,
    durationMs: Date.now() - t3,
    status: callRes.error || callPayload.isError ? 'error' : 'ok',
    summary: (replyText.split('\n')[0] || replyText).slice(0, 140),
    payload: structuredResult,
  });

  const createdTemplate =
    plan.toolName === 'create_slide_deck_template' && structuredResult.template
      ? (structuredResult.template as Record<string, unknown>)
      : undefined;

  const suggestedCanvasText =
    plan.toolName === 'generate_creative_copy' && typeof structuredResult.text === 'string'
      ? structuredResult.text
      : undefined;

  const result: McpAgentResult = {
    reply: replyText,
    planSource: plan.planSource,
    selectedTool: plan.toolName,
    toolArguments: plan.args,
    structuredResult,
    trace,
  };
  if (createdTemplate) result.createdTemplate = createdTemplate;
  if (suggestedCanvasText) result.suggestedCanvasText = suggestedCanvasText;
  return result;
}
