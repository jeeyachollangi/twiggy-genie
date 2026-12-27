import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import {
  addToCart,
  clearCart,
  removeFromCart,
  updateCartItemQuantity,
  viewCart,
} from '../services/cartService.js';

const router = Router();

const addItemSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
  replace_cart: z.boolean().optional(),
});

const updateQtySchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cart = await viewCart(req.user!);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

router.post('/items', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = addItemSchema.parse({
      dish_id: req.body?.dish_id || req.body?.dishId,
      quantity: req.body?.quantity ?? 1,
      replace_cart: req.body?.replace_cart ?? req.body?.replaceCart,
    });
    const result = await addToCart(req.user!, body.dish_id, body.quantity, {
      replaceCartIfDifferentRestaurant: body.replace_cart,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/items/:dishId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = updateQtySchema.parse(req.body);
    const cart = await updateCartItemQuantity(req.user!, String(req.params.dishId), parsed.quantity);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

router.delete('/items/:dishId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cart = await removeFromCart(req.user!, String(req.params.dishId));
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cart = await clearCart(req.user!);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

export default router;
