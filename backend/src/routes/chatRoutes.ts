import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import {
  deleteUserSession,
  getOrCreateSession,
  getSessionMessages,
  listUserSessions,
  saveMessage,
} from '../../../agent/src/memory/conversationStore.js';
import { HistoryTurn, runGenieAgent } from '../../../agent/src/genie.js';
import { getUserPreferenceMemory } from '../services/memoryService.js';
import { config } from '../config.js';
import { ServiceError } from '../services/authService.js';

const router = Router();
router.use(requireAuth);

const chatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  session_id: z.string().optional(),
});

router.get('/sessions', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const sessions = await listUserSessions(req.user!.id);
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

router.get('/sessions/:sessionId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const session = await getSessionMessages(req.user!.id, String(req.params.sessionId));
    if (!session) {
      throw new ServiceError(404, 'SESSION_NOT_FOUND', 'Chat session not found.');
    }
    res.json({ session });
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:sessionId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const deleted = await deleteUserSession(req.user!.id, String(req.params.sessionId));
    if (!deleted) {
      throw new ServiceError(404, 'SESSION_NOT_FOUND', 'Chat session not found.');
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post('/stream', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = chatRequestSchema.parse(req.body);
    const user = req.user!;
    const bearerToken = req.authToken!;

    const session = await getOrCreateSession(user.id, parsed.session_id, parsed.message);
    const existingSession = await getSessionMessages(user.id, session.id);
    const history: HistoryTurn[] = (existingSession?.messages || []).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
      metadata: (m.metadata as Record<string, unknown> | null) || null,
    }));

    await saveMessage(session.id, 'user', parsed.message);
    const memory = await getUserPreferenceMemory(user.id);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    sendEvent({ type: 'session', session_id: session.id });

    const output = await runGenieAgent({
      userMessage: parsed.message,
      history,
      profile: {
        id: user.id,
        name: user.name,
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
      },
      bearerToken,
      mcpUrl: config.mcpServerUrl,
      memory,
      onEvent: (evt) => sendEvent(evt as unknown as Record<string, unknown>),
    });

    await saveMessage(session.id, 'assistant', output.reply, output.toolCalls, {
      engine: output.engine,
      pending_confirmation: output.pendingConfirmation,
      preview: output.preview,
      placed_order: output.placedOrder,
      estimated_cost_usd: output.estimatedCostUsd,
    });

    sendEvent({
      type: 'done',
      session_id: session.id,
      reply: output.reply,
      engine: output.engine,
      tool_calls: output.toolCalls,
      estimated_cost_usd: output.estimatedCostUsd,
      pending_confirmation: output.pendingConfirmation,
      preview: output.preview,
      order: output.placedOrder,
    });

    res.end();
  } catch (err) {
    if (res.headersSent) {
      const msg = err instanceof Error ? err.message : 'Unexpected chat error';
      res.write(`data: ${JSON.stringify({ type: 'error', message: msg })}\n\n`);
      res.end();
    } else {
      next(err);
    }
  }
});

router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = chatRequestSchema.parse(req.body);
    const user = req.user!;
    const bearerToken = req.authToken!;

    const session = await getOrCreateSession(user.id, parsed.session_id, parsed.message);
    const existingSession = await getSessionMessages(user.id, session.id);
    const history: HistoryTurn[] = (existingSession?.messages || []).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
      metadata: (m.metadata as Record<string, unknown> | null) || null,
    }));

    await saveMessage(session.id, 'user', parsed.message);
    const memory = await getUserPreferenceMemory(user.id);

    const output = await runGenieAgent({
      userMessage: parsed.message,
      history,
      profile: {
        id: user.id,
        name: user.name,
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
      },
      bearerToken,
      mcpUrl: config.mcpServerUrl,
      memory,
    });

    await saveMessage(session.id, 'assistant', output.reply, output.toolCalls, {
      engine: output.engine,
      pending_confirmation: output.pendingConfirmation,
      preview: output.preview,
      placed_order: output.placedOrder,
      estimated_cost_usd: output.estimatedCostUsd,
    });

    res.json({
      session_id: session.id,
      reply: output.reply,
      engine: output.engine,
      tool_calls: output.toolCalls,
      pending_confirmation: output.pendingConfirmation,
      preview: output.preview,
      order: output.placedOrder,
      estimated_cost_usd: output.estimatedCostUsd,
      asked_clarifying_question: output.askedClarifyingQuestion,
      refused_for_safety: output.refusedForSafety,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
