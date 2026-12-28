/**
 * Mutual-consent contacts API.
 *
 *   GET    /api/contacts
 *     → { contacts: [...accepted], incoming: [...pending-to-me],
 *         outgoing: [...pending-from-me] }
 *
 *   POST   /api/contacts    body: { nexId }
 *     → { contact, outcome: 'invitation_sent' | 'auto_accepted' |
 *                           'already_pending' | 'already_contacts' }
 *     Semantics: adding a contact creates a PENDING invitation unless the
 *     recipient already invited us (auto-accept) or we already have an
 *     invitation on file. Never silently changes messaging permissions —
 *     this gates saved-contact visibility only.
 *
 *   DELETE /api/contacts?userId=...
 *     → removes any pending or accepted relationship between the caller
 *       and that user, in either direction.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  addContact,
  findUserByNexId,
  listContacts,
  listIncomingContactRequests,
  listOutgoingContactRequests,
  removeContact,
} from '@/lib/data/store';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
  updateConversationStatusTransactional,
} from '@/lib/chat/transactional';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

// Canonical NEX IDs: NX-###### (claimed) or NG-###### (guest).
const NEX_ID_RX = /^(NX|NG)-\d{6}$/;

export async function GET() {
  const me = await getOrCreateVisitor();
  const [accepted, incoming, outgoing] = await Promise.all([
    listContacts(me.id),
    listIncomingContactRequests(me.id),
    listOutgoingContactRequests(me.id),
  ]);
  return NextResponse.json({
    contacts: accepted.map(({ invitation, user }) => ({
      userId: user.id,
      nexId: user.nexId,
      slug: user.slug,
      displayName: user.displayName,
      state: user.state,
      profileImage: user.profileImage,
      acceptedAt: invitation.acceptedAt ?? invitation.createdAt,
    })),
    incoming: incoming.map(({ invitation, requester }) => ({
      invitationId: invitation.id,
      userId: requester.id,
      nexId: requester.nexId,
      slug: requester.slug,
      displayName: requester.displayName,
      state: requester.state,
      profileImage: requester.profileImage,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt ?? null,
    })),
    outgoing: outgoing.map(({ invitation, recipient }) => ({
      invitationId: invitation.id,
      userId: recipient.id,
      nexId: recipient.nexId,
      slug: recipient.slug,
      displayName: recipient.displayName,
      state: recipient.state,
      profileImage: recipient.profileImage,
      createdAt: invitation.createdAt,
      status: invitation.status, // 'pending' | 'rejected' | 'expired'
      expiresAt: invitation.expiresAt ?? null,
      rejectedAt: invitation.rejectedAt ?? null,
    })),
  });
}

const PostBody = z.object({
  nexId: z.string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(NEX_ID_RX, 'invalid_nex_id')),
});

export async function POST(req: Request) {
  // CSRF: reject cross-origin contact-add.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'invalid_content_type' }, { status: 400 });
  }
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = PostBody.safeParse(json);
  if (!parsed.success) {
    const badFormat = parsed.error.issues.some((i) => i.message === 'invalid_nex_id');
    return NextResponse.json(
      { error: badFormat ? 'invalid_nex_id' : 'invalid_body' },
      { status: 400 },
    );
  }

  const me = await getOrCreateVisitor();
  if (!allow(`contacts:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const target = await findUserByNexId(parsed.data.nexId);
  if (!target) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const res = await addContact(me.id, target.id);
  if (!res.ok) {
    const status =
      res.error === 'self' ? 400 :
      res.error === 'not_found' ? 404 :
      res.error === 'blocked' ? 403 :
      500;
    return NextResponse.json({ error: res.error }, { status });
  }

  // Deliver the request as a special chat bubble in the target's inbox so
  // the recipient sees Accept/Reject in context, and the sender's thread
  // retains history of what was sent. Direction: owner=recipient (target),
  // visitor=requester (me) — same shape as any other first-contact chat.
  // Skipped silently on 'already_pending' / 'already_contacts' — those
  // outcomes don't warrant a new bubble.
  let conversationId: string | null = null;
  if (res.outcome === 'invitation_sent' || res.outcome === 'auto_accepted') {
    try {
      const preview = 'Hey! Wants to connect with you on NEX';
      const convo = await findOrCreateConversationTransactional(target.id, me.id, preview);
      conversationId = convo.id;
      const requestPayload = {
        invitationId: res.invitation.id,
        requesterUserId: me.id,
        requesterNexId: me.nexId,
        requesterDisplayName: me.displayName,
        recipientUserId: target.id,
        createdAt: res.invitation.createdAt,
        expiresAt: res.invitation.expiresAt ?? null,
      };
      await insertMessageTransactional(
        convo.id,
        me.id,
        `[CONNECTION_REQUEST]${JSON.stringify(requestPayload)}\nHey! 👋 I'd like to connect with you on NEX. Accept to start chatting in your language.`
      );
      if (res.outcome === 'auto_accepted') {
        // Record the acceptance in-thread too so both parties see the state.
        await updateConversationStatusTransactional(convo.id, target.id, 'accepted');
        await insertMessageTransactional(
          convo.id,
          target.id,
          `[CONNECTION_STATUS]${JSON.stringify({
            invitationId: res.invitation.id,
            state: 'accepted',
            at: res.invitation.acceptedAt ?? new Date().toISOString(),
          })}`
        );
      }
    } catch { /* best effort — invitation is already stored */ }
  }

  return NextResponse.json({
    outcome: res.outcome,
    contact: {
      userId: res.user.id,
      nexId: res.user.nexId,
      slug: res.user.slug,
      displayName: res.user.displayName,
      state: res.user.state,
      profileImage: res.user.profileImage,
    },
    invitation: {
      id: res.invitation.id,
      status: res.invitation.status,
      createdAt: res.invitation.createdAt,
      acceptedAt: res.invitation.acceptedAt ?? null,
      expiresAt: res.invitation.expiresAt ?? null,
      conversationId,
    },
  });
}

export async function DELETE(req: Request) {
  // CSRF: reject cross-origin contact-remove.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getOrCreateVisitor();
  const url = new URL(req.url);
  const userId = url.searchParams.get('userId');
  if (!userId) return NextResponse.json({ error: 'missing_userId' }, { status: 400 });
  if (!allow(`contacts:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const ok = await removeContact(me.id, userId);
  return NextResponse.json({ removed: ok });
}
