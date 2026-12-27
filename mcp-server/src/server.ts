import express, { Router, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpAuthenticatedRequest, requireMcpAuth } from './auth/mcpAuth.js';
import { CommerceApiClient } from './tools/toolClient.js';
import { registerTwiggyTools } from './tools/registerTools.js';

export function createTwiggyMcpServerInstance(apiBaseUrl: string, bearerToken: string): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  const apiClient = new CommerceApiClient(apiBaseUrl, bearerToken);
  registerTwiggyTools(server, apiClient);
  return server;
}

/**
 * Creates an Express Router implementing Streamable HTTP MCP transport at its root (mount at /mcp).
 * Stateless per-request transport guarantees strict per-user isolation and works seamlessly
 * with MCP Inspector, Claude Desktop, Cursor, and Genie AI Agent.
 */
export function createMcpExpressRouter(apiBaseUrlOrGetter: string | (() => string)): Router {
  const router = Router();
  router.use(express.json());

  router.post('/', requireMcpAuth, async (req: McpAuthenticatedRequest, res: Response) => {
    const token = req.mcpToken!;
    const resolvedBaseUrl =
      typeof apiBaseUrlOrGetter === 'function' ? apiBaseUrlOrGetter() : apiBaseUrlOrGetter;
    const mcpServer = createTwiggyMcpServerInstance(resolvedBaseUrl, token);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      transport.close().catch(() => {});
      mcpServer.close().catch(() => {});
    });

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[mcp] Error handling request:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal MCP server error',
          },
          id: null,
        });
      }
    }
  });

  router.get('/', requireMcpAuth, (_req, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use HTTP POST for stateless Streamable HTTP MCP requests.',
      },
      id: null,
    });
  });

  router.delete('/', requireMcpAuth, (_req, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed in stateless MCP mode.',
      },
      id: null,
    });
  });

  return router;
}
