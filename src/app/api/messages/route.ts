import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { addMessage, findOrCreateConversation, getConversation, getUser } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';

const Body = z.object({
  ownerUserId: z.string().min(1),
  body: z.string().min(1).max(4000),
});

/**
 * POST /api/messages
 * - Creates a conversation request on first message, or appends to an accepted one.
 * - Guest users are created automatically if the visitor has no session.
 * - Owner-side authorisation is enforced here, not in the client.
 */
export async function POST(req: Request) {
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { ownerUserId, body } = parsed.data;

  const visitor = await getOrCreateVisitor();
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  if (owner.id === visitor.id) return bad('cannot_message_self');

  // Per-visitor rate limit — 30 messages per minute is comfortable for humans.
  if (!allow(`msg:${visitor.id}`, 30, 60_000)) return bad('rate_limited', 429);
  // First-message rate limit per visitor+owner pair to curb spam.
  if (!allow(`first:${visitor.id}:${owner.id}`, 20, 60_000)) return bad('rate_limited', 429);

  const conversation = await findOrCreateConversation(owner.id, visitor.id, body);
  if (conversation.status === 'blocked' || conversation.status === 'declined') {
    return bad('conversation_closed', 403);
  }
  const message = await addMessage(conversation.id, visitor.id, body);
  return NextResponse.json({ conversation, message });
}

/**
 * GET /api/messages?conversationId=...
 * Returns the message history for a conversation the caller participates in.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const conversationId = url.searchParams.get('conversationId');
  if (!conversationId) return bad('missing_conversationId');
  const visitor = await getOrCreateVisitor();
  const c = await getConversation(conversationId);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) return bad('forbidden', 403);
  const { listMessages } = await import('@/lib/data/store');
  const messages = await listMessages(conversationId);
  return NextResponse.json({ conversation: c, messages });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
