import { Request, Response, NextFunction } from 'express';
import { User } from '@prisma/client';
import { prisma } from '../db.js';
import { hashToken, verifyJwt } from '../utils/security.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
  authToken?: string;
}

export async function resolveUserFromToken(rawToken: string): Promise<User | null> {
  if (!rawToken || rawToken.trim().length === 0) return null;
  const token = rawToken.trim();

  // 1. Check DB-backed opaque bearer tokens (eval tokens / MCP API tokens)
  const tokenHash = hashToken(token);
  const apiToken = await prisma.apiToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (apiToken) {
    if (apiToken.revoked || apiToken.expiresAt.getTime() < Date.now()) {
      return null;
    }
    return apiToken.user;
  }

  // 2. Fallback to signed JWT access token
  const payload = verifyJwt(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
  });

  return user || null;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1].trim() || null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing or invalid Authorization Bearer token.',
      });
      return;
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Invalid, expired, or revoked bearer token.',
      });
      return;
    }

    req.user = user;
    req.authToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    diet: user.diet,
    allergens: user.allergens,
    city: user.city,
    budget: user.budget,
    defaultLat: user.defaultLat,
    defaultLng: user.defaultLng,
    isEvalUser: user.isEvalUser,
    createdAt: user.createdAt,
  };
}
