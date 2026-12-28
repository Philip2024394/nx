/**
 * Accept or reject a pending contact invitation.
 *
 *   PATCH /api/contacts/requests/[id]   body: { action: 'accept' | 'reject' }
 *
 * Only the recipient of a pending invitation may act on it. Accept flips
 * the row to 'accepted' and makes the pair mutual contacts; reject keeps
 * the row as a tombstone (status='rejected') so the sender can be shown
 * "your request was declined" and later re-send.
 *
 * On both outcomes we append a `[CONNECTION_STATUS]` message to the
 * recipient/requester conversation so the chat thread reflects the result
 * without adding a parallel notification system. The accept path also
 * promotes the conversation from 'pending' to 'accepted' (otherwise the
 * recipient's inbox would keep the request-approval banner forever).
 *
 * `decline` is accepted as a backward-compatible alias for `reject`.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  acceptContactRequest,
  rejectContactRequest,
} from '@/lib/data/store';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
  updateConversationStatusTransactional,
} from '@/lib/chat/transactional';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

const PatchBody = z.object({
  action: z.enum(['accept', 'reject', 'decline']),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // CSRF: reject cross-origin contact-request action.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await params;
  if (!id) return NextResponse.json({ error: 'missing_id' }, { status: 400 });
  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'invalid_content_type' }, { status: 400 });
  }
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = PatchBody.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 });

  const me = await getOrCreateVisitor();
  if (!allow(`contacts:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  if (parsed.data.action === 'accept') {
    const res = await acceptContactRequest(id, me.id);
    if (!res.ok) {
      const status =
        res.error === 'not_found' ? 404 :
        res.error === 'not_recipient' ? 403 :
        res.error === 'expired' ? 410 :
        res.error === 'not_pending' ? 409 :
        500;
      return NextResponse.json({ error: res.error }, { status });
    }

    // Reflect the decision in the chat thread the request was delivered to.
    // Owner = recipient (me), visitor = requester — matches the direction
    // POST /api/contacts uses when it seeds the CONNECTION_REQUEST bubble.
    try {
      const convo = await findOrCreateConversationTransactional(me.id, res.requester.id, 'Connection accepted');
      await updateConversationStatusTransactional(convo.id, me.id, 'accepted');
      await insertMessageTransactional(
        convo.id,
        me.id,
        `[CONNECTION_STATUS]${JSON.stringify({
          invitationId: res.invitation.id,
          state: 'accepted',
          at: res.invitation.acceptedAt ?? new Date().toISOString(),
        })}`
      );
    } catch { /* best effort — acceptance has already landed in the invitation store */ }

    return NextResponse.json({
      action: 'accept',
      invitation: {
        id: res.invitation.id,
        status: res.invitation.status,
        acceptedAt: res.invitation.acceptedAt ?? null,
      },
      contact: {
        userId: res.requester.id,
        nexId: res.requester.nexId,
        slug: res.requester.slug,
        displayName: res.requester.displayName,
        state: res.requester.state,
        profileImage: res.requester.profileImage,
      },
    });
  }

  // reject (or legacy 'decline')
  const res = await rejectContactRequest(id, me.id);
  if (!res.ok) {
    const status =
      res.error === 'not_found' ? 404 :
      res.error === 'not_recipient' ? 403 :
      res.error === 'not_pending' ? 409 :
      500;
    return NextResponse.json({ error: res.error }, { status });
  }

  try {
    const convo = await findOrCreateConversationTransactional(me.id, res.requester.id, 'Connection declined');
    await insertMessageTransactional(
      convo.id,
      me.id,
      `[CONNECTION_STATUS]${JSON.stringify({
        invitationId: res.invitation.id,
        state: 'rejected',
        at: res.invitation.rejectedAt ?? new Date().toISOString(),
      })}`
    );
  } catch { /* best effort */ }

  return NextResponse.json({
    action: 'reject',
    invitation: {
      id: res.invitation.id,
      status: res.invitation.status,
      rejectedAt: res.invitation.rejectedAt ?? null,
    },
  });
}
