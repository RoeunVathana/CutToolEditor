import { Router } from 'express';
import { getDbStatus } from '../db/postgres';
import { isGeminiConfigured } from '../services/geminiService';
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  handleMcpJsonRpc,
  type JsonRpcRequest,
  type ProjectAuditInput,
} from '../mcp/mcpServer';
import { runMcpAgentProcess } from '../mcp/mcpAgent';

const router = Router();

router.get('/info', (_req, res) => {
  const port = process.env.PORT || 5000;
  res.json({
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: MCP_SERVER_INFO,
    transports: {
      httpEndpoint: `http://localhost:${port}/api/mcp`,
      stdioCommand: 'npx tsx src/mcp/stdioServer.ts',
    },
    capabilities: {
      tools: MCP_TOOLS.length,
      resources: MCP_RESOURCES.length,
      prompts: MCP_PROMPTS.length,
    },
    geminiConfigured: isGeminiConfigured,
    database: getDbStatus(),
    tools: MCP_TOOLS,
    resources: MCP_RESOURCES,
    prompts: MCP_PROMPTS,
  });
});

router.post('/', async (req, res, next) => {
  try {
    const body = req.body as JsonRpcRequest;
    if (!body || typeof body !== 'object' || typeof body.method !== 'string') {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32600,
          message: 'Invalid JSON-RPC 2.0 request. Expected { jsonrpc: "2.0", id, method, params }.',
        },
      });
    }

    const rpcResponse = await handleMcpJsonRpc(body);
    return res.json(rpcResponse);
  } catch (err) {
    return next(err);
  }
});

router.post('/agent', async (req, res, next) => {
  try {
    const { prompt, projectId, projectContext } = (req.body ?? {}) as {
      prompt?: string;
      projectId?: string;
      projectContext?: ProjectAuditInput;
    };

    if (typeof prompt !== 'string' || !prompt.trim() || prompt.trim().length > 2000) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'A natural-language prompt (1 to 2000 chars) is required for the AI MCP Agent.',
        },
      });
    }

    const result = await runMcpAgentProcess({
      prompt: prompt.trim(),
      ...(typeof projectId === 'string' ? { projectId } : {}),
      ...(projectContext ? { projectContext } : {}),
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
