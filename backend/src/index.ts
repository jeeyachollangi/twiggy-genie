import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { config } from './config.js';
import { prisma } from './db.js';
import { ServiceError } from './services/authService.js';
import authRoutes from './routes/authRoutes.js';
import evalRoutes from './routes/evalRoutes.js';
import restaurantRoutes from './routes/restaurantRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import { startOrderSimulator, stopOrderSimulator } from './simulator/orderSimulator.js';
import { createMcpExpressRouter } from '../../mcp-server/src/server.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'Accept'],
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );

  // Mount Streamable HTTP MCP Server BEFORE global express.json so MCP router handles its own body
  app.use('/mcp', createMcpExpressRouter(() => config.apiBaseUrl));

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      const [restaurants, dishes] = await Promise.all([
        prisma.restaurant.count(),
        prisma.dish.count(),
      ]);
      res.json({
        status: 'ok',
        service: 'twiggy-genie-api',
        database: 'connected',
        restaurants,
        dishes,
        mcp_endpoint: '/mcp',
        gemini_configured: Boolean(config.geminiApiKey && config.geminiApiKey.trim().length > 10),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // Public & Authenticated Commerce API Routes
  app.use('/api/eval', evalRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/restaurants', restaurantRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/chat', chatRoutes);

  // Serve built React frontend when available (single-service production deploy on Render)
  const frontendDist = path.resolve(process.cwd(), 'frontend', 'dist');
  if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/mcp') || req.path === '/health') {
        next();
        return;
      }
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: `Route ${req.method} ${req.path} not found.`,
    });
  });

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
        issues: err.issues,
      });
      return;
    }

    console.error('[api] Unhandled error:', err);
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: err instanceof Error ? err.message : 'An unexpected error occurred.',
    });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] Twiggy Genie Commerce API running on http://localhost:${config.port}`);
    console.log(`[mcp] Twiggy MCP Server (Streamable HTTP) mounted at http://localhost:${config.port}/mcp`);
    console.log(
      `[agent] Engine mode: ${config.geminiApiKey ? `Gemini (${config.geminiModel})` : 'Rule-based NLU over real MCP tools (set GEMINI_API_KEY to enable Gemini)'}`
    );
    startOrderSimulator();
  });

  const shutdown = async () => {
    stopOrderSimulator();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
