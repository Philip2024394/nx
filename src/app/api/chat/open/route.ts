/**
 * POST /api/chat/open  body: { userId }
 *   → { conversationId }
 *
 * Opens (or resolves) the DM thread between the caller and the given
 * userId. Used by the Contacts page (sealed 2027-01-02) so a tap on an
 * approved contact lands the user directly inside their conversation
 * without needing to know the conversationId in advance.
 *
 * Semantics:
 *   • Calls `findOrCreateConversationTransactional(me, other, …)`. For
 *     existing threads this is an ID resolver; for the rare contacts
 *     that have no conversation yet (edge cases from legacy data) it
 *     creates a fresh thread with no messages. No chat message is
 *     inserted here — the convo opens empty and the user types the
 *     first real message.
 *   • 403 if the caller is unauthenticated or tries to open a thread
 *     with themselves.
 *   • 404 if the target user no longer exists.
 *   • 403 if the pair are not accepted contacts — contact-gating is
 *     the privacy model for the Contacts surface; open-DM-to-anyone
 *     is deliberately not exposed here.
 *
 * NOT a replacement for POST /api/messages — that endpoint handles
 * first-contact requests and quota/policy/attachment logic. This one
 * is a pure thread-open for already-mutual contacts.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { areAcceptedContacts, getUser } from '@/lib/data/store';
import { findOrCreateConversationTransactional } from '@/lib/chat/transactional';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

const Body = z.object({
  userId: z.string().min(1),
});

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'invalid_content_type' }, { status: 400 });
  }
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const me = await getOrCreateVisitor();
  if (!allow(`chat-open:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  if (parsed.data.userId === me.id) {
    return NextResponse.json({ error: 'self' }, { status: 403 });
  }

  const other = await getUser(parsed.data.userId);
  if (!other) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const accepted = await areAcceptedContacts(me.id, other.id);
  if (!accepted) {
    return NextResponse.json({ error: 'not_contacts' }, { status: 403 });
  }

  // Pair direction matches the accept-flow convention: recipient is
  // conversation owner, requester is conversation visitor. We don't
  // know who originally invited whom here — findOrCreate handles both
  // asymmetric directions internally by reusing an existing thread if
  // either direction matches.
  const convo = await findOrCreateConversationTransactional(
    me.id,
    other.id,
    '',
  );

  return NextResponse.json({ conversationId: convo.id });
}
