import { prisma } from '../../../backend/src/db.js';
import { ToolTraceEntry } from '../tools/mcpClient.js';

export interface StoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolTraceEntry[] | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
}

export async function getOrCreateSession(userId: string, sessionId?: string, firstMessage?: string) {
  if (sessionId) {
    const existing = await prisma.chatSession.findUnique({ where: { id: sessionId } });
    if (existing && existing.userId === userId) {
      return existing;
    }
  }
  const title = firstMessage
    ? firstMessage.trim().slice(0, 48) + (firstMessage.trim().length > 48 ? '…' : '')
    : 'New Genie Chat';
  return prisma.chatSession.create({
    data: { userId, title },
  });
}

export async function listUserSessions(userId: string) {
  return prisma.chatSession.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: 30,
    include: {
      _count: { select: { messages: true } },
    },
  });
}

export async function getSessionMessages(userId: string, sessionId: string) {
  const session = await prisma.chatSession.findUnique({
    where: { id: sessionId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!session || session.userId !== userId) {
    return null;
  }
  return session;
}

export async function deleteUserSession(userId: string, sessionId: string): Promise<boolean> {
  const session = await prisma.chatSession.findUnique({ where: { id: sessionId } });
  if (!session || session.userId !== userId) return false;
  await prisma.chatSession.delete({ where: { id: sessionId } });
  return true;
}

export async function saveMessage(
  sessionId: string,
  role: 'user' | 'assistant',
  content: string,
  toolCalls?: ToolTraceEntry[],
  metadata?: Record<string, unknown>
) {
  const msg = await prisma.chatMessage.create({
    data: {
      sessionId,
      role,
      content,
      toolCalls: toolCalls ? (toolCalls as unknown as object) : undefined,
      metadata: metadata ? (metadata as unknown as object) : undefined,
    },
  });
  await prisma.chatSession.update({
    where: { id: sessionId },
    data: { updatedAt: new Date() },
  });
  return msg;
}
