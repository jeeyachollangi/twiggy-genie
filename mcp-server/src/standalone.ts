import express from 'express';
import cors from 'cors';
import { config } from '../../backend/src/config.js';
import { createMcpExpressRouter } from './server.js';

const app = express();
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'twiggy-genie-mcp', endpoint: '/mcp', transport: 'streamable-http' });
});

app.use('/mcp', createMcpExpressRouter(config.apiBaseUrl));

app.listen(config.mcpPort, () => {
  console.log(`[mcp-standalone] Twiggy MCP Server listening on http://localhost:${config.mcpPort}/mcp`);
  console.log(`[mcp-standalone] Proxying Commerce API at ${config.apiBaseUrl}`);
});
