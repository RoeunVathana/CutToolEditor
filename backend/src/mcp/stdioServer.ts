import 'dotenv/config';
import readline from 'readline';
import { initDatabase, pool } from '../db/postgres';
import { handleMcpJsonRpc, type JsonRpcRequest } from './mcpServer';

/**
 * Standalone stdio Model Context Protocol (MCP) server for Creative Studio CutTool.
 * Connect from Antigravity, Cursor, Claude Desktop, or Gemini CLI via:
 *   command: "npx", args: ["tsx", "src/mcp/stdioServer.ts"], cwd: "<path-to-backend>"
 *
 * IMPORTANT: In MCP stdio mode, stdout MUST ONLY contain JSON-RPC 2.0 messages.
 * All logs are redirected to stderr.
 */
const originalLog = console.log;
console.log = (...args: unknown[]) => console.error(...args);

async function startStdioMcpServer() {
  await initDatabase();

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  let pending = 0;
  let closing = false;

  const maybeExit = () => {
    if (closing && pending === 0) {
      void Promise.resolve(pool?.end()).finally(() => process.exit(0));
    }
  };

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    pending += 1;

    void (async () => {
      try {
        const req = JSON.parse(trimmed) as JsonRpcRequest;
        const res = await handleMcpJsonRpc(req);
        if (req.id !== undefined) {
          originalLog(JSON.stringify(res));
        }
      } catch (err) {
        originalLog(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32700,
              message: err instanceof Error ? err.message : 'Parse error',
            },
          })
        );
      } finally {
        pending -= 1;
        maybeExit();
      }
    })();
  });

  rl.on('close', () => {
    closing = true;
    maybeExit();
  });
}

void startStdioMcpServer();
