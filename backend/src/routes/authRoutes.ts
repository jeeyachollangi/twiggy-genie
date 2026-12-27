import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AuthenticatedRequest, requireAuth, sanitizeUser } from '../middleware/auth.js';
import {
  createMcpApiToken,
  loginUser,
  registerUser,
  ServiceError,
  updateUserProfile,
} from '../services/authService.js';
import { getUserPreferenceMemory } from '../services/memoryService.js';
import { getCityCoords, normalizeCity } from '../utils/normalize.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(100),
  password: z.string().min(6).max(128),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  budget: z.number().optional(),
  addressLine: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  budget: z.number().optional(),
});

const addressSchema = z.object({
  label: z.string().min(1).max(40),
  line1: z.string().min(3).max(200),
  city: z.string().min(2).max(50),
  lat: z.number().optional(),
  lng: z.number().optional(),
  isDefault: z.boolean().optional(),
});

router.post('/register', async (req, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await registerUser(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed.email, parsed.password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const addresses = await prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    const memory = await getUserPreferenceMemory(user.id);
    res.json({ user: sanitizeUser(user), addresses, preference_memory: memory });
  } catch (err) {
    next(err);
  }
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = profileSchema.parse(req.body);
    const updated = await updateUserProfile(req.user!.id, parsed);
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/addresses', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    res.json({ addresses });
  } catch (err) {
    next(err);
  }
});

router.post('/addresses', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = addressSchema.parse(req.body);
    const city = normalizeCity(parsed.city) || req.user!.city;
    const coords = getCityCoords(city);

    if (parsed.isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user!.id },
        data: { isDefault: false },
      });
    }

    const address = await prisma.address.create({
      data: {
        userId: req.user!.id,
        label: parsed.label.trim(),
        line1: parsed.line1.trim(),
        city,
        lat: parsed.lat ?? coords.lat,
        lng: parsed.lng ?? coords.lng,
        isDefault: parsed.isDefault ?? false,
      },
    });

    if (address.isDefault) {
      await prisma.user.update({
        where: { id: req.user!.id },
        data: { city, defaultLat: address.lat, defaultLng: address.lng },
      });
    }

    res.status(201).json({ address });
  } catch (err) {
    next(err);
  }
});

router.delete('/addresses/:id', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.address.findUnique({ where: { id } });
    if (!existing) throw new ServiceError(404, 'ADDRESS_NOT_FOUND', 'Address not found.');
    if (existing.userId !== req.user!.id) {
      throw new ServiceError(403, 'FORBIDDEN', 'Cannot delete another user\'s address.');
    }
    await prisma.address.delete({ where: { id } });
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

router.post('/mcp-token', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label.slice(0, 60) : 'MCP Client Token';
    const result = await createMcpApiToken(req.user!.id, label);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
