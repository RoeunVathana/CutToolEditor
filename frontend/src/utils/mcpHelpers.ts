import type { McpToolSchema } from '../services/apiClient';

export type McpClientKind = 'http' | 'stdio';

export interface McpQuickPrompt {
  id: string;
  label: string;
  badge: string;
  prompt: string;
}

export const MCP_QUICK_AGENT_PROMPTS: McpQuickPrompt[] = [
  {
    id: 'khmer-deck',
    label: 'Create Khmer Slide Deck Template',
    badge: 'WRITE DB',
    prompt: 'Create a 3-slide Khmer school presentation template about Angkor Heritage',
  },
  {
    id: 'audit-project',
    label: 'Audit Current Project Design',
    badge: 'QUALITY',
    prompt: 'Audit and check my current project design for layout or text issues',
  },
  {
    id: 'search-songs',
    label: 'Find Upbeat Vlog Music',
    badge: 'AUDIO',
    prompt: 'Find vlog background music tracks in the studio library',
  },
  {
    id: 'search-assets',
    label: 'Find Icons & Badges',
    badge: 'ASSETS',
    prompt: 'Search icons and badges available in the studio asset library',
  },
  {
    id: 'list-projects',
    label: 'List PostgreSQL Projects',
    badge: 'PROJECTS',
    prompt: 'List all active CutTool Studio projects',
  },
  {
    id: 'creative-copy',
    label: 'Generate Khmer + EN Ad Headlines',
    badge: 'GEMINI AI',
    prompt: 'Write 3 punchy Khmer and English ad headlines for a modern coffee shop grand opening',
  },
];

export function buildMcpClientConfigSnippet(
  kind: McpClientKind,
  httpEndpoint = 'http://localhost:5000/api/mcp',
  backendDir = 'd:/CutToolApp/creative-studio-CutTool/backend'
): string {
  if (kind === 'http') {
    return JSON.stringify(
      {
        mcpServers: {
          'cuttool-studio': {
            url: httpEndpoint,
            transport: 'streamable-http',
          },
        },
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      mcpServers: {
        'cuttool-studio': {
          command: 'npx',
          args: ['tsx', 'src/mcp/stdioServer.ts'],
          cwd: backendDir,
        },
      },
    },
    null,
    2
  );
}

export function buildDefaultToolArgsJson(tool: McpToolSchema): string {
  switch (tool.name) {
    case 'list_projects':
      return JSON.stringify({ limit: 10 }, null, 2);
    case 'get_project_details':
      return JSON.stringify({ name: '' }, null, 2);
    case 'create_slide_deck_template':
      return JSON.stringify(
        {
          name: 'AI MCP Khmer Presentation',
          headline: 'បទបង្ហាញប្រវត្តិសាស្ត្រខ្មែរ',
          subtitle: 'Modern 16:9 study & pitch slides',
          category: 'Academic & Khmer',
          kind: 'slide-deck',
          slideCount: 3,
        },
        null,
        2
      );
    case 'list_templates':
      return JSON.stringify({ kind: 'all' }, null, 2);
    case 'search_studio_assets':
      return JSON.stringify({ query: '', category: 'all' }, null, 2);
    case 'search_studio_songs':
      return JSON.stringify({ query: '', category: 'all' }, null, 2);
    case 'audit_project_design':
      return JSON.stringify({}, null, 2);
    case 'generate_creative_copy':
      return JSON.stringify(
        {
          prompt: 'Write 3 short Khmer + English headlines for a school promotion video',
          tone: 'modern',
        },
        null,
        2
      );
    default:
      return '{}';
  }
}

export function parseToolArgumentsJson(raw: string): {
  ok: boolean;
  value?: Record<string, unknown>;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: {} };
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Arguments must be a JSON object (e.g. { "limit": 10 }).' };
    }
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON arguments.',
    };
  }
}
