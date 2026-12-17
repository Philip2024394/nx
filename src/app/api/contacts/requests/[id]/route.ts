/**
 * Accept or decline a pending contact invitation.
 *
 *   PATCH /api/contacts/requests/[id]   body: { action: 'accept' | 'decline' }
 *
 * Only the recipient of a pending invitation may act on it. Decline
 * deletes the record (no tombstone) so the inviter can try again later.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { acceptContactRequest, declineContactRequest } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';

const PatchBody = z.object({
  action: z.enum(['accept', 'decline']),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
        res.error === 'not_pending' ? 409 :
        500;
      return NextResponse.json({ error: res.error }, { status });
    }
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

  const res = await declineContactRequest(id, me.id);
  if (!res.ok) {
    const status =
      res.error === 'not_found' ? 404 :
      res.error === 'not_recipient' ? 403 :
      res.error === 'not_pending' ? 409 :
      500;
    return NextResponse.json({ error: res.error }, { status });
  }
  return NextResponse.json({ action: 'decline', removed: true });
}
