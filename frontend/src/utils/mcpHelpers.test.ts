import { describe, expect, it } from 'vitest';
import {
  MCP_QUICK_AGENT_PROMPTS,
  buildDefaultToolArgsJson,
  buildMcpClientConfigSnippet,
  parseToolArgumentsJson,
} from './mcpHelpers';

describe('mcpHelpers', () => {
  it('builds valid Streamable HTTP and stdio MCP client configuration JSON', () => {
    const httpCfg = JSON.parse(
      buildMcpClientConfigSnippet('http', 'http://localhost:5000/api/mcp')
    );
    expect(httpCfg.mcpServers['cuttool-studio'].url).toBe('http://localhost:5000/api/mcp');
    expect(httpCfg.mcpServers['cuttool-studio'].transport).toBe('streamable-http');

    const stdioCfg = JSON.parse(
      buildMcpClientConfigSnippet('stdio', 'http://localhost:5000/api/mcp', 'd:/CutToolApp/backend')
    );
    expect(stdioCfg.mcpServers['cuttool-studio'].command).toBe('npx');
    expect(stdioCfg.mcpServers['cuttool-studio'].args).toEqual(['tsx', 'src/mcp/stdioServer.ts']);
  });

  it('parses valid tool argument JSON objects and rejects arrays or malformed syntax', () => {
    expect(parseToolArgumentsJson('')).toEqual({ ok: true, value: {} });
    expect(parseToolArgumentsJson('{"limit": 5}')).toEqual({ ok: true, value: { limit: 5 } });

    const arrErr = parseToolArgumentsJson('[1, 2, 3]');
    expect(arrErr.ok).toBe(false);
    expect(arrErr.error).toMatch(/JSON object/i);

    const badErr = parseToolArgumentsJson('{broken');
    expect(badErr.ok).toBe(false);
    expect(badErr.error).toMatch(/Invalid JSON/i);
  });

  it('produces valid JSON starter args for create_slide_deck_template and includes quick prompts', () => {
    const sampleJson = buildDefaultToolArgsJson({
      name: 'create_slide_deck_template',
      description: 'test',
      category: 'templates',
      inputSchema: { type: 'object', properties: {} },
    });
    const parsed = JSON.parse(sampleJson);
    expect(parsed.kind).toBe('slide-deck');
    expect(parsed.slideCount).toBe(3);
    expect(MCP_QUICK_AGENT_PROMPTS.length).toBeGreaterThanOrEqual(5);
  });
});
