import crypto from 'node:crypto';
import { Diet } from '@prisma/client';
import { prisma } from '../db.js';
import { getCityCoords, normalizeAllergens, normalizeCity, normalizeDiet } from '../utils/normalize.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signJwt,
  verifyPassword,
} from '../utils/security.js';
import { sanitizeUser } from '../middleware/auth.js';

export class ServiceError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export async function registerUser(input: {
  email: string;
  name: string;
  password: string;
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
  addressLine?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ServiceError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const diet = (normalizeDiet(input.diet) || 'veg') as Diet;
  const city = normalizeCity(input.city) || 'Bengaluru';
  const coords = getCityCoords(city);
  const allergens = normalizeAllergens(input.allergens);
  const budget = Math.max(50, Math.min(100000, Number(input.budget) || 500));

  const user = await prisma.user.create({
    data: {
      email,
      name: input.name.trim(),
      passwordHash: hashPassword(input.password),
      diet,
      allergens,
      city,
      budget,
      defaultLat: coords.lat,
      defaultLng: coords.lng,
      addresses: {
        create: {
          label: 'Home',
          line1: input.addressLine?.trim() || coords.defaultArea,
          city,
          lat: coords.lat,
          lng: coords.lng,
          isDefault: true,
        },
      },
    },
    include: { addresses: true },
  });

  const token = signJwt(user.id, user.email);
  return { user: sanitizeUser(user), addresses: user.addresses, token };
}

export async function loginUser(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } },
  });

  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new ServiceError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const token = signJwt(user.id, user.email);
  return { user: sanitizeUser(user), addresses: user.addresses, token };
}

/**
 * Mandatory evaluation endpoint helper:
 * Creates a fresh isolated user with the supplied profile and returns an opaque
 * DB-backed bearer token that works for both REST Commerce API and MCP /mcp endpoint.
 */
export async function createEvalUserAndToken(input: {
  diet: string;
  allergens?: string[];
  city?: string;
  budget?: number;
}) {
  const diet = normalizeDiet(input.diet);
  if (!diet) {
    throw new ServiceError(
      400,
      'INVALID_DIET',
      'Supported diet values are: veg, jain, eggetarian, nonveg.'
    );
  }

  const city = normalizeCity(input.city || 'Bengaluru') || 'Bengaluru';
  const coords = getCityCoords(city);
  const allergens = normalizeAllergens(input.allergens);
  const budget =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget > 0
      ? Math.round(input.budget)
      : 500;

  const uniqueSuffix = crypto.randomBytes(6).toString('hex');
  const email = `eval-${uniqueSuffix}@twiggy.local`;

  const user = await prisma.user.create({
    data: {
      email,
      name: `Eval User (${diet}, ${city})`,
      passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
      diet: diet as Diet,
      allergens,
      city,
      budget,
      defaultLat: coords.lat,
      defaultLng: coords.lng,
      isEvalUser: true,
      addresses: {
        create: {
          label: 'Default',
          line1: coords.defaultArea,
          city,
          lat: coords.lat,
          lng: coords.lng,
          isDefault: true,
        },
      },
    },
  });

  const token = generateOpaqueToken('twg_eval');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  await prisma.apiToken.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      label: 'eval-token',
      expiresAt,
    },
  });

  return { token, user: sanitizeUser(user) };
}

export async function createMcpApiToken(userId: string, label = 'MCP Client Token') {
  const token = generateOpaqueToken('twg_mcp');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await prisma.apiToken.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      label,
      expiresAt,
    },
  });
  return { token, expiresAt, label };
}

export async function updateUserProfile(
  userId: string,
  input: {
    name?: string;
    diet?: string;
    allergens?: string[];
    city?: string;
    budget?: number;
  }
) {
  const data: Record<string, unknown> = {};

  if (typeof input.name === 'string' && input.name.trim().length > 0) {
    data.name = input.name.trim();
  }
  if (input.diet !== undefined) {
    const normalizedDiet = normalizeDiet(input.diet);
    if (!normalizedDiet) {
      throw new ServiceError(
        400,
        'INVALID_DIET',
        'Supported diet values are: veg, jain, eggetarian, nonveg.'
      );
    }
    data.diet = normalizedDiet as Diet;
  }
  if (input.allergens !== undefined) {
    data.allergens = normalizeAllergens(input.allergens);
  }
  if (input.city !== undefined) {
    const normalizedCity = normalizeCity(input.city);
    if (!normalizedCity) {
      throw new ServiceError(
        400,
        'INVALID_CITY',
        'Supported cities are: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune.'
      );
    }
    const coords = getCityCoords(normalizedCity);
    data.city = normalizedCity;
    data.defaultLat = coords.lat;
    data.defaultLng = coords.lng;
  }
  if (input.budget !== undefined) {
    const num = Number(input.budget);
    if (!Number.isFinite(num) || num < 50 || num > 100000) {
      throw new ServiceError(400, 'INVALID_BUDGET', 'Budget must be between ₹50 and ₹100,000.');
    }
    data.budget = Math.round(num);
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data,
  });

  return sanitizeUser(updated);
}

export async function getUserDefaultCoords(userId: string): Promise<{
  lat: number;
  lng: number;
  city: string;
  addressText: string;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } },
  });
  if (!user) {
    throw new ServiceError(404, 'USER_NOT_FOUND', 'User not found.');
  }
  const defaultAddr = user.addresses[0];
  if (defaultAddr) {
    return {
      lat: defaultAddr.lat,
      lng: defaultAddr.lng,
      city: defaultAddr.city,
      addressText: `${defaultAddr.line1}, ${defaultAddr.city}`,
    };
  }
  const coords = getCityCoords(user.city);
  return {
    lat: user.defaultLat || coords.lat,
    lng: user.defaultLng || coords.lng,
    city: user.city,
    addressText: coords.defaultArea,
  };
}
