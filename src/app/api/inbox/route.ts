/**
 * GET /api/inbox
 *
 * Bounded-polling inbox feed for the Phase C live-inbox behaviour
 * (owner-authorised 2026-12-28). Returns exactly the same row shape
 * that `src/app/inbox/page.tsx` produces on server hydration, so the
 * client can merge polled deltas into the already-rendered list
 * without any shape conversion.
 *
 * Why polling (not SSE / WebSocket): the owner's decision for the
 * limited free launch is "new messages must appear without manual
 * refresh" using a bounded-polling approach, not another realtime
 * infrastructure project. The existing transport abstraction is
 * untouched — this route is the JSON snapshot the inbox view polls.
 *
 * Authorisation: HMAC session; the caller only sees conversations
 * they participate in as the owner side (matches listInbox semantics).
 * No cross-user disclosure.
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getUser, listInbox, listMessages } from '@/lib/data/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const me = await getOrCreateVisitor();
  const conversations = await listInbox(me.id);
  const rows = await Promise.all(
    conversations.map(async (c) => {
      const visitor = await getUser(c.visitorUserId);
      const messages = await listMessages(c.id);
      return {
        conversation: {
          id: c.id,
          ownerUserId: c.ownerUserId,
          visitorUserId: c.visitorUserId,
          status: c.status,
          firstMessagePreview: c.firstMessagePreview,
          lastMessageAt: c.lastMessageAt,
        },
        visitor: visitor
          ? { nexId: visitor.nexId, displayName: visitor.displayName, state: visitor.state }
          : null,
        messages: messages.map((m) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          body: m.body,
          createdAt: m.createdAt,
          readAt: m.readAt ?? null,
        })),
      };
    }),
  );
  return NextResponse.json(
    { rows },
    {
      // Never let the browser or an intermediate cache the inbox snapshot —
      // staleness here is directly user-visible as "my message didn't arrive".
      headers: { 'cache-control': 'no-store, max-age=0' },
    },
  );
}
