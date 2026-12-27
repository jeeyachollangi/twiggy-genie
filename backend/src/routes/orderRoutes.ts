import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, resolveUserFromToken } from '../middleware/auth.js';
import {
  cancelOrder,
  listUserOrders,
  orderEvents,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../services/orderService.js';

const router = Router();

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  high_value_confirmed: z.boolean().optional(),
});

/**
 * SSE Live Order Tracking endpoint
 * Accepts Bearer header OR ?token= query param (for EventSource in browsers)
 */
router.get('/:orderId/stream', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    const headerToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : null;
    const token = headerToken || queryToken;

    if (!token) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing bearer token.' });
      return;
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid bearer token.' });
      return;
    }

    const orderId = String(req.params.orderId);
    const current = await trackOrder(user, orderId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify(current)}\n\n`);

    const key1 = `order:${current.order_number}`;
    const key2 = `order:${current.id}`;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(keepAlive);
      orderEvents.off(key1, onUpdate);
      orderEvents.off(key2, onUpdate);
    };

    const onUpdate = (updated: Record<string, unknown>) => {
      if (closed || res.writableEnded || res.destroyed) {
        cleanup();
        return;
      }
      res.write(`data: ${JSON.stringify(updated)}\n\n`);
      if (updated.status === 'DELIVERED' || updated.status === 'CANCELLED') {
        cleanup();
        res.end();
      }
    };

    const keepAlive = setInterval(() => {
      if (closed || res.writableEnded || res.destroyed) {
        cleanup();
        return;
      }
      res.write(': ping\n\n');
    }, 15000);

    orderEvents.on(key1, onUpdate);
    orderEvents.on(key2, onUpdate);

    req.on('close', cleanup);
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

router.post('/preview', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const preview = await previewOrder(req.user!);
    res.json(preview);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = placeOrderSchema.parse({
      confirmation_id: req.body?.confirmation_id || req.body?.confirmationId,
      high_value_confirmed: req.body?.high_value_confirmed ?? req.body?.highValueConfirmed,
    });
    const order = await placeOrder(req.user!, body.confirmation_id, {
      highValueConfirmed: body.high_value_confirmed,
    });
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const orders = await listUserOrders(req.user!);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/:orderId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const order = await trackOrder(req.user!, String(req.params.orderId));
    res.json(order);
  } catch (err) {
    next(err);
  }
});

router.post('/:orderId/cancel', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const order = await cancelOrder(req.user!, String(req.params.orderId), reason);
    res.json(order);
  } catch (err) {
    next(err);
  }
});

export default router;
