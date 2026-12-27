import crypto from 'node:crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(prefix = 'twg'): string {
  return `${prefix}_${crypto.randomBytes(32).toString('base64url')}`;
}

export function generateConfirmationId(): string {
  return `CNF-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

export function generateOrderNumber(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TWG-${stamp}-${rand}`;
}

export interface JwtPayload {
  sub: string;
  email: string;
  type: 'access';
}

export function signJwt(userId: string, email: string): string {
  const payload: JwtPayload = { sub: userId, email, type: 'access' };
  const options: SignOptions = { expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'] };
  return jwt.sign(payload, config.jwtSecret, options);
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
    if (!decoded || typeof decoded.sub !== 'string') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function computeCartHash(
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>
): string {
  const canonical = [...items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((item) => `${item.dishId}:${item.quantity}:${item.unitPrice}`)
    .join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}
