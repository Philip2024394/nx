/**
 * Free→Paid upgrade history import.
 *
 * Owner-sealed two-tier architecture (2026-12-28):
 *   Free users hold canonical private-chat history on their device.
 *   When they upgrade, they may EXPLICITLY opt in to pushing that
 *   history into Supabase so it becomes cross-device.
 *
 * This endpoint is the server side of that opt-in. The client posts
 * their own historical conversations + messages; the server validates
 * tier (must be paid now) and inserts rows via the transactional path.
 *
 * Idempotency: client messages carry a `clientMessageId` which the
 * transactional insert path dedups on. Re-running import is safe.
 *
 * Safety:
 *   • The caller may only import conversations they participate in.
 *     `ownerUserId` or `visitorUserId` on each imported conversation
 *     MUST equal the authenticated visitor id.
 *   • The caller may only attribute messages to themselves. Messages
 *     whose `senderUserId` is not the caller are rejected.
 *   • Bodies are plaintext at import time because the device held them
 *     in cleartext for display; the upgrade is the client's affirmative
 *     act of accepting server storage.
 *   • Rate-cap: 500 conversations × 500 messages per request. Clients
 *     chunk larger histories.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { resolveTier } from '@/lib/tier/gate';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
} from '@/lib/chat/transactional';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface ImportMessage {
  clientMessageId: string;
  senderUserId: string;
  body: string;
  createdAtIso: string;
  replyToClientMessageId?: string;
}

interface ImportConversation {
  ownerUserId: string;
  visitorUserId: string;
  firstMessagePreview: string;
  messages: ImportMessage[];
}

interface ImportBody {
  conversations?: unknown;
}

const MAX_CONVERSATIONS = 500;
const MAX_MESSAGES_PER_CONVERSATION = 500;
const MAX_BODY_BYTES = 8_000;

function asConversation(v: unknown): ImportConversation | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const ownerUserId = typeof o.ownerUserId === 'string' ? o.ownerUserId : '';
  const visitorUserId = typeof o.visitorUserId === 'string' ? o.visitorUserId : '';
  const firstMessagePreview =
    typeof o.firstMessagePreview === 'string' ? o.firstMessagePreview : '';
  const messagesRaw = Array.isArray(o.messages) ? o.messages : [];
  if (!ownerUserId || !visitorUserId) return null;

  const messages: ImportMessage[] = [];
  for (const m of messagesRaw) {
    if (!m || typeof m !== 'object') continue;
    const mo = m as Record<string, unknown>;
    const clientMessageId =
      typeof mo.clientMessageId === 'string' ? mo.clientMessageId : '';
    const senderUserId =
      typeof mo.senderUserId === 'string' ? mo.senderUserId : '';
    const body = typeof mo.body === 'string' ? mo.body : '';
    const createdAtIso =
      typeof mo.createdAtIso === 'string' ? mo.createdAtIso : '';
    if (!clientMessageId || !senderUserId || !body || !createdAtIso) continue;
    if (body.length > MAX_BODY_BYTES) continue;
    messages.push({
      clientMessageId,
      senderUserId,
      body,
      createdAtIso,
      ...(typeof mo.replyToClientMessageId === 'string'
        ? { replyToClientMessageId: mo.replyToClientMessageId }
        : {}),
    });
  }

  return { ownerUserId, visitorUserId, firstMessagePreview, messages };
}

export async function POST(req: Request): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const tierCtx = await resolveTier(visitor.id);
  if (tierCtx.tier !== 'paid') {
    // Caller is still free — their upgrade hasn't flowed through yet,
    // or there is no active entitlement. Do not accept writes.
    return NextResponse.json(
      { error: 'not_paid', tierSource: tierCtx.source },
      { status: 403 },
    );
  }

  let body: ImportBody;
  try {
    body = (await req.json()) as ImportBody;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const rawConversations = Array.isArray(body.conversations)
    ? body.conversations
    : null;
  if (!rawConversations) {
    return NextResponse.json({ error: 'missing_conversations' }, { status: 400 });
  }
  if (rawConversations.length > MAX_CONVERSATIONS) {
    return NextResponse.json(
      { error: 'too_many_conversations', max: MAX_CONVERSATIONS },
      { status: 413 },
    );
  }

  const results: Array<{
    ownerUserId: string;
    visitorUserId: string;
    conversationId?: string;
    inserted?: number;
    error?: string;
  }> = [];

  for (const raw of rawConversations) {
    const conv = asConversation(raw);
    if (!conv) {
      results.push({ ownerUserId: '', visitorUserId: '', error: 'invalid_shape' });
      continue;
    }

    // Participant check — the caller must be one of the two sides.
    if (
      conv.ownerUserId !== visitor.id &&
      conv.visitorUserId !== visitor.id
    ) {
      results.push({
        ownerUserId: conv.ownerUserId,
        visitorUserId: conv.visitorUserId,
        error: 'not_a_participant',
      });
      continue;
    }

    if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
      results.push({
        ownerUserId: conv.ownerUserId,
        visitorUserId: conv.visitorUserId,
        error: 'too_many_messages',
      });
      continue;
    }

    try {
      const dbConv = await findOrCreateConversationTransactional(
        conv.ownerUserId,
        conv.visitorUserId,
        conv.firstMessagePreview,
      );
      let inserted = 0;
      for (const m of conv.messages) {
        // The caller may only attribute messages to themselves. If a
        // local message is marked as from the other party, skip it —
        // the other party will import it from their own device.
        if (m.senderUserId !== visitor.id) continue;

        await insertMessageTransactional(
          dbConv.id,
          m.senderUserId,
          m.body,
          null,
          m.clientMessageId,
        );
        inserted += 1;
      }
      results.push({
        ownerUserId: conv.ownerUserId,
        visitorUserId: conv.visitorUserId,
        conversationId: dbConv.id,
        inserted,
      });
    } catch (e) {
      results.push({
        ownerUserId: conv.ownerUserId,
        visitorUserId: conv.visitorUserId,
        error: e instanceof Error ? e.message : 'import_failed',
      });
    }
  }

  const ok = results.every((r) => !r.error);
  return NextResponse.json(
    { ok, results },
    { status: ok ? 200 : 207 },
  );
}
