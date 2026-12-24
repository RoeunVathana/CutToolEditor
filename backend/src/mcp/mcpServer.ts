import { isDbConnected, pool } from '../db/postgres';
import { STARTER_STUDIO_ASSETS } from '../data/starterAssets';
import { STARTER_STUDIO_SONGS } from '../data/starterSongs';
import { generateText, isGeminiConfigured } from '../services/geminiService';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_INFO = {
  name: 'cuttool-studio-mcp',
  version: '1.0.0',
  title: 'Creative Studio CutTool MCP Server',
};

export interface McpToolDefinition {
  name: string;
  description: string;
  category: 'projects' | 'templates' | 'media' | 'ai' | 'quality';
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required?: boolean }>;
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'list_projects',
    description: 'List Creative Studio CutTool projects stored in PostgreSQL (mode, status, format, updated time).',
    category: 'projects',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: 'Optional status filter (e.g. draft, editing, approved, completed, deleted).',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of projects to return (default 20).',
        },
      },
    },
  },
  {
    name: 'get_project_details',
    description: 'Inspect a specific project by ID or name, including dimensions, pages/slides, and layer counts.',
    category: 'projects',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Exact project ID' },
        name: { type: 'string', description: 'Partial project name to search if projectId is omitted' },
      },
    },
  },
  {
    name: 'create_slide_deck_template',
    description:
      'Create and publish a ready-to-edit Slide Deck or Design Template into PostgreSQL studio_templates (instantly available in the Editor Slides drawer & Template Gallery).',
    category: 'templates',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Display name of the template (e.g. Khmer School Presentation)' },
        headline: { type: 'string', description: 'Main cover headline (supports Khmer & English)' },
        subtitle: { type: 'string', description: 'Subtitle shown below the headline' },
        bulletPoints: {
          type: 'string',
          description: 'Optional newline-separated bullet points for the body/second slide',
        },
        category: {
          type: 'string',
          description: 'Template category',
          enum: ['Academic & Khmer', 'Pitch Deck', 'Marketing', 'Business', 'Portfolio', 'Product Card', 'Social Post'],
        },
        kind: {
          type: 'string',
          description: 'Template type',
          enum: ['slide-deck', 'design'],
        },
        background: {
          type: 'string',
          description: 'Hex background color (e.g. #7CA0BE, #0B101B, #F8F5EE)',
        },
        accentColor: {
          type: 'string',
          description: 'Hex accent color (e.g. #F6EDB4, #9AF2C1, #BCA6FF)',
        },
        slideCount: {
          type: 'number',
          description: 'Number of slides to generate (1 to 4, default 2)',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'list_templates',
    description: 'List all Admin & MCP published studio templates from PostgreSQL studio_templates.',
    category: 'templates',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'Filter by kind: all, slide-deck, or design' },
        query: { type: 'string', description: 'Optional search keyword' },
      },
    },
  },
  {
    name: 'search_studio_assets',
    description: 'Search Studio icons, badges, logos, and images available in PostgreSQL media_assets.',
    category: 'media',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword (e.g. star, sale, arrow, badge)' },
        category: { type: 'string', description: 'Filter category: all, icon, badge, image, logo, background' },
      },
    },
  },
  {
    name: 'search_studio_songs',
    description: 'Search background music & sound effects (SFX) available in PostgreSQL studio_songs.',
    category: 'media',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword (e.g. vlog, chill, cinematic, whoosh)' },
        category: { type: 'string', description: 'Filter category: all, vlog, phonk, chill, cinematic, pop, sfx' },
      },
    },
  },
  {
    name: 'audit_project_design',
    description:
      'Run the CutTool Design Checker on a project (from PostgreSQL or provided projectContext) to detect empty slides, missing headlines, tiny text, or layers outside safe bounds.',
    category: 'quality',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Project ID in PostgreSQL to audit (optional if projectContext is supplied)' },
      },
    },
  },
  {
    name: 'generate_creative_copy',
    description:
      'Use CutTool backend Gemini AI to generate Khmer or English headlines, ad captions, slide bullet points, or video scripts.',
    category: 'ai',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Creative brief or instruction for Gemini AI' },
        tone: { type: 'string', description: 'Desired tone (e.g. modern, academic, luxury, playful)' },
      },
      required: ['prompt'],
    },
  },
];

export const MCP_RESOURCES: McpResourceDefinition[] = [
  {
    uri: 'cuttool://projects',
    name: 'Studio Projects',
    description: 'Live JSON listing of all CutTool projects in PostgreSQL.',
    mimeType: 'application/json',
  },
  {
    uri: 'cuttool://templates',
    name: 'Published Templates',
    description: 'Live JSON listing of Admin & MCP published slide decks and design templates.',
    mimeType: 'application/json',
  },
  {
    uri: 'cuttool://assets',
    name: 'Studio Icons & Assets',
    description: 'Catalog of icons, badges, and brand images in media_assets.',
    mimeType: 'application/json',
  },
  {
    uri: 'cuttool://songs',
    name: 'Studio Audio & SFX Library',
    description: 'Catalog of background music tracks and sound effects in studio_songs.',
    mimeType: 'application/json',
  },
];

export const MCP_PROMPTS: McpPromptDefinition[] = [
  {
    name: 'khmer_presentation_builder',
    description: 'Generate and publish a bilingual Khmer + English 16:9 presentation slide deck template.',
    arguments: [
      { name: 'topic', description: 'Presentation topic (e.g. History of Angkor, Digital Marketing)', required: true },
      { name: 'slides', description: 'Number of slides (default 3)', required: false },
    ],
  },
  {
    name: 'product_ad_copywriter',
    description: 'Create high-converting social media headlines, product descriptions, and video captions.',
    arguments: [
      { name: 'product', description: 'Product name and key selling points', required: true },
    ],
  },
  {
    name: 'studio_design_audit',
    description: 'Audit a CutTool project for layout errors, contrast issues, and missing elements.',
    arguments: [
      { name: 'projectId', description: 'Target project ID to review', required: false },
    ],
  },
];

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return true;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.52;
}

function buildMcpSlidePages(opts: {
  name: string;
  headline: string;
  subtitle: string;
  bulletPoints: string;
  background: string;
  accentColor: string;
  width: number;
  height: number;
  slideCount: number;
  isRibbon: boolean;
}) {
  const ts = Date.now();
  const dark = isDarkHex(opts.background);
  const primaryTxt = dark ? '#F8FAFC' : '#0F172A';
  const secondaryTxt = dark ? '#CBD5E1' : '#334155';
  const accentText = isDarkHex(opts.accentColor) ? '#FFFFFF' : '#0F172A';
  const w = opts.width;
  const h = opts.height;

  const page1 = {
    id: `mcp-s1-${ts}`,
    name: '1. Cover',
    background: opts.background,
    transition: 'fade',
    notes: 'Generated via CutTool AI MCP Server.',
    layers: [
      opts.isRibbon
        ? {
            id: `mcp-rib-${ts}`,
            name: 'Title Ribbon Banner',
            type: 'shape',
            shapeKind: 'rect',
            x: Math.round(w * 0.14),
            y: Math.round(h * 0.14),
            width: Math.round(w * 0.72),
            height: Math.round(Math.min(110, h * 0.16)),
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fill: opts.accentColor,
            cornerRadius: 12,
          }
        : {
            id: `mcp-pill-${ts}`,
            name: 'AI MCP Badge',
            type: 'shape',
            shapeKind: 'pill',
            x: Math.round(w * 0.08),
            y: Math.round(h * 0.13),
            width: 210,
            height: 36,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fill: opts.accentColor,
            cornerRadius: 999,
          },
      {
        id: `mcp-h1-${ts}`,
        name: 'Cover Title',
        type: 'text',
        x: opts.isRibbon ? Math.round(w * 0.16) : Math.round(w * 0.08),
        y: opts.isRibbon ? Math.round(h * 0.165) : Math.round(h * 0.25),
        width: opts.isRibbon ? Math.round(w * 0.68) : Math.round(w * 0.84),
        height: 110,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        isTemplateField: true,
        fieldKey: 'productName',
        text: opts.headline,
        fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
        fontSize: Math.round(Math.min(58, w * 0.045)),
        fontWeight: 800,
        textAlign: opts.isRibbon ? 'center' : 'left',
        lineHeight: 1.15,
        color: opts.isRibbon ? accentText : primaryTxt,
      },
      {
        id: `mcp-sub-${ts}`,
        name: 'Subtitle',
        type: 'text',
        x: Math.round(w * 0.08),
        y: Math.round(h * 0.44),
        width: Math.round(w * 0.84),
        height: 100,
        rotation: 0,
        opacity: 0.94,
        visible: true,
        locked: false,
        isTemplateField: true,
        fieldKey: 'description',
        text: opts.subtitle,
        fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
        fontSize: Math.round(Math.min(28, w * 0.023)),
        fontWeight: 600,
        textAlign: opts.isRibbon ? 'center' : 'left',
        lineHeight: 1.4,
        color: primaryTxt,
      },
      {
        id: `mcp-body-${ts}`,
        name: 'Key Points',
        type: 'text',
        x: Math.round(w * 0.08),
        y: Math.round(h * 0.62),
        width: Math.round(w * 0.84),
        height: 160,
        rotation: 0,
        opacity: 0.9,
        visible: true,
        locked: false,
        text: opts.bulletPoints,
        fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
        fontSize: Math.round(Math.min(20, w * 0.017)),
        fontWeight: 400,
        textAlign: 'left',
        lineHeight: 1.55,
        color: secondaryTxt,
      },
    ],
  };

  const pages = [page1];
  const total = Math.max(1, Math.min(4, Math.round(opts.slideCount || 2)));
  const cardBg = dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)';

  for (let i = 2; i <= total; i += 1) {
    const isClosing = i === total && total >= 3;
    pages.push({
      id: `mcp-s${i}-${ts}`,
      name: isClosing ? `${i}. Summary & Q&A` : `${i}. Key Insights`,
      background: opts.background,
      transition: i % 2 === 0 ? 'slide' : 'dissolve',
      notes: `Slide ${i} created by CutTool AI MCP.`,
      layers: [
        {
          id: `mcp-p${i}-h-${ts}`,
          name: 'Slide Heading',
          type: 'text',
          x: Math.round(w * 0.08),
          y: Math.round(h * 0.1),
          width: Math.round(w * 0.84),
          height: 76,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          isTemplateField: true,
          fieldKey: 'productName',
          text: isClosing ? `Thank You · ${opts.name}` : `Section 0${i - 1} · ${opts.headline}`,
          fontFamily: "'Space Grotesk', 'Khmer OS Muol Light', sans-serif",
          fontSize: Math.round(Math.min(44, w * 0.034)),
          fontWeight: 800,
          textAlign: isClosing ? 'center' : 'left',
          lineHeight: 1.2,
          color: primaryTxt,
        },
        {
          id: `mcp-p${i}-card-${ts}`,
          name: 'Content Card',
          type: 'shape',
          shapeKind: 'rect',
          x: Math.round(w * 0.08),
          y: Math.round(h * 0.28),
          width: Math.round(w * 0.84),
          height: Math.round(h * 0.54),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: cardBg,
          cornerRadius: 18,
        },
        {
          id: `mcp-p${i}-txt-${ts}`,
          name: 'Slide Content',
          type: 'text',
          x: Math.round(w * 0.11),
          y: Math.round(h * 0.34),
          width: Math.round(w * 0.78),
          height: Math.round(h * 0.42),
          rotation: 0,
          opacity: 0.95,
          visible: true,
          locked: false,
          isTemplateField: true,
          fieldKey: 'description',
          text: isClosing
            ? 'Questions & Discussion\n\nCustomize contact details, QR codes, or brand links right in CutTool Studio.'
            : opts.bulletPoints || '• Main takeaway one\n• Supporting evidence and visual metrics\n• Actionable next step',
          fontFamily: "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
          fontSize: Math.round(Math.min(24, w * 0.019)),
          fontWeight: 500,
          textAlign: isClosing ? 'center' : 'left',
          lineHeight: 1.55,
          color: primaryTxt,
        },
      ],
    });
  }

  return pages;
}

export interface ProjectAuditInput {
  id?: string;
  name?: string;
  width?: number;
  height?: number;
  pages?: Array<{
    id?: string;
    name?: string;
    layers?: Array<{
      id?: string;
      name?: string;
      type?: string;
      text?: string;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      fontSize?: number;
      visible?: boolean;
    }>;
  }>;
}

export function runDesignAuditOnProject(proj: ProjectAuditInput) {
  const issues: Array<{ severity: 'error' | 'warning'; page: string; message: string; fix: string }> = [];
  const pages = Array.isArray(proj.pages) ? proj.pages : [];
  const width = Number(proj.width || 1280);
  const height = Number(proj.height || 720);

  if (pages.length === 0) {
    issues.push({
      severity: 'error',
      page: 'Document',
      message: 'Project has zero slides/pages.',
      fix: 'Add at least one slide or load a template from the Slides drawer.',
    });
  }

  pages.forEach((pg, idx) => {
    const pageLabel = pg.name || `Slide ${idx + 1}`;
    const layers = (Array.isArray(pg.layers) ? pg.layers : []).filter((l) => l.visible !== false);

    if (layers.length === 0) {
      issues.push({
        severity: 'warning',
        page: pageLabel,
        message: 'Slide has no visible layers.',
        fix: 'Insert a Quick Slide Block or delete the blank slide.',
      });
      return;
    }

    const textLayers = layers.filter((l) => l.type === 'text');
    if (textLayers.length === 0) {
      issues.push({
        severity: 'warning',
        page: pageLabel,
        message: 'No text headline found on this slide.',
        fix: 'Add a clear heading layer so viewers understand the message immediately.',
      });
    }

    layers.forEach((layer) => {
      const lx = Number(layer.x ?? 0);
      const ly = Number(layer.y ?? 0);
      const lw = Number(layer.width ?? 0);
      const lh = Number(layer.height ?? 0);

      if (lx + lw < 0 || ly + lh < 0 || lx > width || ly > height) {
        issues.push({
          severity: 'error',
          page: pageLabel,
          message: `Layer "${layer.name || layer.id}" is completely outside the ${width}×${height} canvas.`,
          fix: 'Select the layer in the Layers panel and click Center / Fit inside canvas.',
        });
      }

      if (layer.type === 'text' && (!layer.text || !layer.text.trim())) {
        issues.push({
          severity: 'warning',
          page: pageLabel,
          message: `Text layer "${layer.name || layer.id}" is empty.`,
          fix: 'Fill in copy or remove the unused text box.',
        });
      }

      if (layer.type === 'text' && typeof layer.fontSize === 'number' && layer.fontSize < 12) {
        issues.push({
          severity: 'warning',
          page: pageLabel,
          message: `Text layer "${layer.name || layer.id}" has very small font size (${layer.fontSize}px).`,
          fix: 'Increase font size to at least 14px–18px for readability.',
        });
      }
    });
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const score = Math.max(20, 100 - errorCount * 22 - warningCount * 8);

  return {
    projectName: proj.name || 'Current Project',
    dimensions: `${width} × ${height} px`,
    pageCount: pages.length,
    score,
    passed: errorCount === 0,
    errorCount,
    warningCount,
    issues,
  };
}

export async function executeMcpTool(
  toolName: string,
  args: Record<string, unknown> = {},
  runtimeContext?: { projectContext?: ProjectAuditInput }
): Promise<{
  text: string;
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}> {
  switch (toolName) {
    case 'list_projects': {
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
      const status = typeof args.status === 'string' ? args.status.trim().toLowerCase() : '';
      if (!pool || !isDbConnected()) {
        return {
          text: 'PostgreSQL is offline; 0 remote projects found.',
          structuredContent: { projects: [], source: 'offline' },
        };
      }
      const params: unknown[] = [];
      let where = '';
      if (status && status !== 'all') {
        params.push(status);
        where = `WHERE LOWER(status) = $1`;
      }
      params.push(limit);
      const res = await pool.query(
        `SELECT id, name, mode, status, width, height, format_label AS "formatLabel", updated_at AS "updatedAt"
         FROM projects ${where}
         ORDER BY updated_at DESC
         LIMIT $${params.length}`,
        params
      );
      const summaryLines = res.rows.map(
        (p) => `• ${p.name} (${p.mode}, ${p.status}, ${p.formatLabel}) [${p.id}]`
      );
      return {
        text:
          res.rows.length > 0
            ? `Found ${res.rows.length} CutTool project(s) in PostgreSQL:\n${summaryLines.join('\n')}`
            : 'No matching projects found in PostgreSQL.',
        structuredContent: { count: res.rows.length, projects: res.rows, source: 'postgresql' },
      };
    }

    case 'get_project_details': {
      const projectId = typeof args.projectId === 'string' ? args.projectId.trim() : '';
      const nameQuery = typeof args.name === 'string' ? args.name.trim() : '';
      if (!pool || !isDbConnected()) {
        if (runtimeContext?.projectContext) {
          const ctx = runtimeContext.projectContext;
          return {
            text: `Inspecting active studio project "${ctx.name || 'Untitled'}" (${ctx.pages?.length || 0} pages).`,
            structuredContent: { project: ctx, source: 'runtime-context' },
          };
        }
        return {
          text: 'PostgreSQL is not connected and no active project context was provided.',
          structuredContent: { found: false },
          isError: true,
        };
      }

      const res = projectId
        ? await pool.query('SELECT id, name, mode, status, width, height, data_json AS data FROM projects WHERE id = $1 LIMIT 1', [projectId])
        : nameQuery
          ? await pool.query('SELECT id, name, mode, status, width, height, data_json AS data FROM projects WHERE LOWER(name) LIKE $1 ORDER BY updated_at DESC LIMIT 1', [`%${nameQuery.toLowerCase()}%`])
          : await pool.query('SELECT id, name, mode, status, width, height, data_json AS data FROM projects WHERE status != \'deleted\' ORDER BY updated_at DESC LIMIT 1');

      if (res.rows.length === 0) {
        return {
          text: 'No matching project found.',
          structuredContent: { found: false },
          isError: true,
        };
      }

      const row = res.rows[0];
      const data = (row.data || {}) as ProjectAuditInput;
      const pages = Array.isArray(data.pages) ? data.pages : [];
      const totalLayers = pages.reduce((sum, p) => sum + (Array.isArray(p.layers) ? p.layers.length : 0), 0);
      return {
        text: `Project "${row.name}" (${row.mode}, ${row.width}×${row.height}px) has ${pages.length} slide(s) and ${totalLayers} layer(s).`,
        structuredContent: {
          found: true,
          id: row.id,
          name: row.name,
          mode: row.mode,
          status: row.status,
          width: row.width,
          height: row.height,
          pageCount: pages.length,
          totalLayers,
          pageNames: pages.map((p, i) => p.name || `Slide ${i + 1}`),
        },
      };
    }

    case 'create_slide_deck_template': {
      const name = String(args.name || 'AI MCP Slide Deck').trim().slice(0, 120);
      const kind: 'slide-deck' | 'design' = args.kind === 'design' ? 'design' : 'slide-deck';
      const category = String(args.category || (kind === 'slide-deck' ? 'Academic & Khmer' : 'Product Card')).trim();
      const headline = String(args.headline || name).trim();
      const subtitle = String(
        args.subtitle || 'Editable template generated via CutTool AI MCP'
      ).trim();
      const bulletPoints = String(
        args.bulletPoints || '• Clean Khmer & English typography\n• Editable slide layers\n• Ready for Present & Export'
      ).trim();
      const background =
        typeof args.background === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.background.trim())
          ? args.background.trim()
          : category === 'Academic & Khmer'
            ? '#7CA0BE'
            : '#0B101B';
      const accentColor =
        typeof args.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.accentColor.trim())
          ? args.accentColor.trim()
          : category === 'Academic & Khmer'
            ? '#F6EDB4'
            : '#9AF2C1';
      const width = kind === 'slide-deck' ? 1280 : 1080;
      const height = kind === 'slide-deck' ? 720 : 1080;
      const slideCount = Math.max(1, Math.min(4, Number(args.slideCount) || (kind === 'slide-deck' ? 2 : 1)));
      const formatLabel = `${width} × ${height} px${kind === 'slide-deck' ? ' · Slides' : ''}`;
      const pages = buildMcpSlidePages({
        name,
        headline,
        subtitle,
        bulletPoints,
        background,
        accentColor,
        width,
        height,
        slideCount,
        isRibbon: category === 'Academic & Khmer',
      });

      const id = `tpl-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const description = `${pages.length} editable ${kind === 'slide-deck' ? 'slides' : 'pages'} · Generated by AI MCP`;

      let savedTemplate: Record<string, unknown> = {
        id,
        name,
        kind,
        category,
        style: 'Studio',
        description,
        badge: 'MCP AI',
        accentColor,
        width,
        height,
        formatLabel,
        pages,
        uploadedBy: 'ai-mcp',
        createdAt: new Date().toISOString(),
      };

      if (pool && isDbConnected()) {
        const res = await pool.query(
          `INSERT INTO studio_templates
            (id, name, kind, category, style, description, badge, accent_color, width, height, format_label, pages_json, uploaded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,'ai-mcp')
           RETURNING id, name, kind, category, style, description, badge,
                     accent_color AS "accentColor", width, height,
                     format_label AS "formatLabel", pages_json AS "pages",
                     uploaded_by AS "uploadedBy", created_at AS "createdAt"`,
          [
            id,
            name,
            kind,
            category,
            'Studio',
            description,
            'MCP AI',
            accentColor,
            width,
            height,
            formatLabel,
            JSON.stringify(pages),
          ]
        );
        savedTemplate = res.rows[0] as Record<string, unknown>;
      }

      return {
        text: `Published new ${pages.length}-slide template "${name}" (${category}, ${formatLabel}) into PostgreSQL studio_templates. It is now live in the Slides drawer and Template Gallery.`,
        structuredContent: {
          published: true,
          template: savedTemplate,
        },
      };
    }

    case 'list_templates': {
      const kind = typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : 'all';
      const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      if (!pool || !isDbConnected()) {
        return {
          text: 'PostgreSQL is offline; 0 remote templates available.',
          structuredContent: { templates: [], count: 0 },
        };
      }
      const params: string[] = [];
      const where: string[] = [];
      if (kind && kind !== 'all') {
        params.push(kind);
        where.push(`LOWER(kind) = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        where.push(`(LOWER(name) LIKE $${params.length} OR LOWER(category) LIKE $${params.length})`);
      }
      const res = await pool.query(
        `SELECT id, name, kind, category, badge, width, height, format_label AS "formatLabel",
                jsonb_array_length(pages_json) AS "slideCount", uploaded_by AS "uploadedBy", created_at AS "createdAt"
         FROM studio_templates
         ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY created_at DESC
         LIMIT 30`,
        params
      );
      const lines = res.rows.map(
        (t) => `• ${t.name} [${t.badge}] — ${t.category}, ${t.slideCount} slide(s) (${t.width}×${t.height})`
      );
      return {
        text:
          res.rows.length > 0
            ? `Found ${res.rows.length} published studio template(s):\n${lines.join('\n')}`
            : 'No published templates yet. Ask AI MCP to create one!',
        structuredContent: { count: res.rows.length, templates: res.rows },
      };
    }

    case 'search_studio_assets': {
      const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : 'all';
      if (!pool || !isDbConnected()) {
        const filtered = STARTER_STUDIO_ASSETS.filter((a) => {
          if (cat !== 'all' && a.category !== cat) return false;
          if (q && !a.name.toLowerCase().includes(q) && !a.tags.toLowerCase().includes(q)) return false;
          return true;
        });
        return {
          text: `Found ${filtered.length} starter asset(s): ${filtered.map((a) => a.name).join(', ')}`,
          structuredContent: { count: filtered.length, assets: filtered.map((a) => ({ id: a.id, name: a.name, category: a.category, tags: a.tags })) },
        };
      }
      const params: string[] = [];
      const where: string[] = [];
      if (cat && cat !== 'all') {
        params.push(cat);
        where.push(`LOWER(category) = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        where.push(`(LOWER(name) LIKE $${params.length} OR LOWER(tags) LIKE $${params.length})`);
      }
      const res = await pool.query(
        `SELECT id, name, category, tags, mime_type AS "mimeType", created_at AS "createdAt"
         FROM media_assets
         ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY created_at DESC
         LIMIT 25`,
        params
      );
      return {
        text:
          res.rows.length > 0
            ? `Found ${res.rows.length} studio asset(s): ${res.rows.map((a) => `${a.name} (${a.category})`).join(', ')}`
            : 'No matching studio assets found.',
        structuredContent: { count: res.rows.length, assets: res.rows },
      };
    }

    case 'search_studio_songs': {
      const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : 'all';
      if (!pool || !isDbConnected()) {
        const filtered = STARTER_STUDIO_SONGS.filter((s) => {
          if (cat !== 'all' && s.category !== cat) return false;
          if (q && !s.title.toLowerCase().includes(q) && !s.tags.toLowerCase().includes(q)) return false;
          return true;
        });
        return {
          text: `Found ${filtered.length} studio audio track(s): ${filtered.map((s) => `${s.title} (${s.durationSec}s)`).join(', ')}`,
          structuredContent: { count: filtered.length, songs: filtered },
        };
      }
      const params: string[] = [];
      const where: string[] = [];
      if (cat && cat !== 'all') {
        params.push(cat);
        where.push(`LOWER(category) = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        where.push(`(LOWER(title) LIKE $${params.length} OR LOWER(artist) LIKE $${params.length} OR LOWER(tags) LIKE $${params.length})`);
      }
      const res = await pool.query(
        `SELECT id, title, artist, category, tags, duration_sec AS "durationSec", is_sfx AS "isSfx", audio_url AS "audioUrl"
         FROM studio_songs
         ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY created_at DESC
         LIMIT 25`,
        params
      );
      return {
        text:
          res.rows.length > 0
            ? `Found ${res.rows.length} studio audio track(s):\n${res.rows.map((s) => `• ${s.title} — ${s.artist} [${s.category}, ${s.durationSec}s]`).join('\n')}`
            : 'No matching audio tracks found in studio_songs.',
        structuredContent: { count: res.rows.length, songs: res.rows },
      };
    }

    case 'audit_project_design': {
      let target: ProjectAuditInput | null = runtimeContext?.projectContext || null;
      const projectId = typeof args.projectId === 'string' ? args.projectId.trim() : '';

      if ((!target || projectId) && pool && isDbConnected()) {
        const res = projectId
          ? await pool.query('SELECT id, name, width, height, data_json AS data FROM projects WHERE id = $1 LIMIT 1', [projectId])
          : await pool.query('SELECT id, name, width, height, data_json AS data FROM projects WHERE status != \'deleted\' ORDER BY updated_at DESC LIMIT 1');
        if (res.rows[0]) {
          const row = res.rows[0];
          const data = (row.data || {}) as ProjectAuditInput;
          target = {
            id: row.id,
            name: row.name,
            width: row.width,
            height: row.height,
            pages: data.pages || [],
          };
        }
      }

      if (!target) {
        return {
          text: 'No project found to audit. Open a project in CutTool Studio or provide a valid projectId.',
          structuredContent: { audited: false },
          isError: true,
        };
      }

      const report = runDesignAuditOnProject(target);
      const issueLines =
        report.issues.length > 0
          ? report.issues.map((i) => `• [${i.severity.toUpperCase()}] ${i.page}: ${i.message} → ${i.fix}`).join('\n')
          : '✓ Zero errors or warnings! Your slides are clean and export-ready.';
      return {
        text: `Design Audit for "${report.projectName}" (${report.dimensions}, ${report.pageCount} slide(s)) — Quality Score: ${report.score}/100\n${issueLines}`,
        structuredContent: report,
      };
    }

    case 'generate_creative_copy': {
      const rawPrompt = String(args.prompt || '').trim();
      const tone = typeof args.tone === 'string' && args.tone.trim() ? ` Tone: ${args.tone.trim()}.` : '';
      if (!rawPrompt) {
        return {
          text: 'A prompt is required for generate_creative_copy.',
          structuredContent: { error: 'MISSING_PROMPT' },
          isError: true,
        };
      }
      const aiRes = await generateText(`${rawPrompt}${tone}`);
      return {
        text: aiRes.text,
        structuredContent: { text: aiRes.text, demo: aiRes.demo, geminiConfigured: isGeminiConfigured },
      };
    }

    default:
      return {
        text: `Unknown MCP tool "${toolName}". Call tools/list to inspect available CutTool Studio tools.`,
        structuredContent: { error: 'UNKNOWN_TOOL', toolName },
        isError: true,
      };
  }
}

export async function readMcpResource(uri: string): Promise<{ uri: string; mimeType: string; text: string }> {
  switch (uri) {
    case 'cuttool://projects': {
      const res = await executeMcpTool('list_projects', { limit: 30 });
      return { uri, mimeType: 'application/json', text: JSON.stringify(res.structuredContent, null, 2) };
    }
    case 'cuttool://templates': {
      const res = await executeMcpTool('list_templates', {});
      return { uri, mimeType: 'application/json', text: JSON.stringify(res.structuredContent, null, 2) };
    }
    case 'cuttool://assets': {
      const res = await executeMcpTool('search_studio_assets', {});
      return { uri, mimeType: 'application/json', text: JSON.stringify(res.structuredContent, null, 2) };
    }
    case 'cuttool://songs': {
      const res = await executeMcpTool('search_studio_songs', {});
      return { uri, mimeType: 'application/json', text: JSON.stringify(res.structuredContent, null, 2) };
    }
    default:
      throw new Error(`Resource not found: ${uri}`);
  }
}

export async function handleMcpJsonRpc(
  reqBody: JsonRpcRequest,
  runtimeContext?: { projectContext?: ProjectAuditInput }
): Promise<JsonRpcResponse> {
  const id = reqBody.id ?? null;
  const method = reqBody.method || '';
  const params = (reqBody.params && typeof reqBody.params === 'object' ? reqBody.params : {}) as Record<
    string,
    unknown
  >;

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
              prompts: { listChanged: false },
            },
            serverInfo: MCP_SERVER_INFO,
            instructions:
              'Creative Studio CutTool MCP Server. Discover studio tools with tools/list to inspect PostgreSQL projects, publish editable slide templates, search icons/songs, audit designs, and generate Gemini copy.',
          },
        };

      case 'notifications/initialized':
      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tools: MCP_TOOLS.map((t) => ({
              name: t.name,
              description: t.description,
              inputSchema: t.inputSchema,
            })),
          },
        };

      case 'tools/call': {
        const name = String(params.name || '').trim();
        const toolArgs =
          params.arguments && typeof params.arguments === 'object'
            ? (params.arguments as Record<string, unknown>)
            : {};
        const outcome = await executeMcpTool(name, toolArgs, runtimeContext);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: outcome.text }],
            structuredContent: outcome.structuredContent,
            isError: Boolean(outcome.isError),
          },
        };
      }

      case 'resources/list':
        return {
          jsonrpc: '2.0',
          id,
          result: { resources: MCP_RESOURCES },
        };

      case 'resources/read': {
        const uri = String(params.uri || '').trim();
        const item = await readMcpResource(uri);
        return {
          jsonrpc: '2.0',
          id,
          result: { contents: [item] },
        };
      }

      case 'prompts/list':
        return {
          jsonrpc: '2.0',
          id,
          result: { prompts: MCP_PROMPTS },
        };

      case 'prompts/get': {
        const name = String(params.name || '').trim();
        const promptArgs =
          params.arguments && typeof params.arguments === 'object'
            ? (params.arguments as Record<string, unknown>)
            : {};
        const found = MCP_PROMPTS.find((p) => p.name === name);
        if (!found) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Prompt not found: ${name}` },
          };
        }
        const topic = String(promptArgs.topic || promptArgs.product || 'Creative Studio Project');
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: found.description,
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Use CutTool Studio MCP tools to complete "${found.name}" for: ${topic}.`,
                },
              },
            ],
          },
        };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32601,
            message: `Method not found: ${method}`,
          },
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32000,
        message: err instanceof Error ? err.message : 'MCP execution error',
      },
    };
  }
}
