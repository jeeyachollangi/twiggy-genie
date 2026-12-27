import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createEvalUserAndToken } from '../services/authService.js';

const router = Router();

const evalTokenSchema = z.object({
  diet: z.string().min(1),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default('Bengaluru'),
  budget: z.number().optional().default(500),
});

/**
 * MANDATORY EVALUATION ENDPOINT:
 * POST /api/eval/token
 * Accepts: { diet, allergens, city, budget }
 * Returns: { token }
 */
router.post('/token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = evalTokenSchema.parse(req.body);
    const result = await createEvalUserAndToken(parsed);
    res.status(200).json({ token: result.token });
  } catch (err) {
    next(err);
  }
});

export default router;
