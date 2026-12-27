import { Request, Response, NextFunction } from 'express';
import { User } from '@prisma/client';
import { extractBearerToken, resolveUserFromToken } from '../../../backend/src/middleware/auth.js';

export interface McpAuthenticatedRequest extends Request {
  mcpUser?: User;
  mcpToken?: string;
}

export async function requireMcpAuth(
  req: McpAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized: Missing Authorization Bearer token for MCP endpoint.',
        },
        id: null,
      });
      return;
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized: Invalid, expired, or revoked MCP bearer token.',
        },
        id: null,
      });
      return;
    }

    req.mcpUser = user;
    req.mcpToken = token;
    next();
  } catch (err) {
    next(err);
  }
}
