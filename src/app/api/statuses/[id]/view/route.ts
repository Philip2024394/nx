import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  findContactInvitationBetween,
  getStatus,
  getUser,
  recordStatusView,
} from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { statusAccess } from '@/lib/policy/status-access';

/**
 * POST /api/statuses/:id/view
 * Record the current viewer has seen the status. Returns the view row
 * so the client can update unread indicators optimistically. Enforces
 * audience — a user who can't view the status cannot register a view.
 *
 * Rate-limit: 20/min per viewer-per-status via the composite key —
 * covers legitimate re-opens, bounds abuse.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  const { id } = await params;
  const visitor = await getOrCreateVisitor();

  if (!allow(`status-view:${visitor.id}:${id}`, 20, 60_000)) {
    return bad('rate_limited', 429);
  }

  const st = await getStatus(id);
  if (!st) return bad('not_found', 404);

  // Owner viewing own status: silently succeed, don't record.
  if (st.ownerUserId === visitor.id) {
    return NextResponse.json({ view: null, self: true });
  }

  const inv = await findContactInvitationBetween(visitor.id, st.ownerUserId);
  const actorIsContactOfOwner = inv?.status === 'accepted';
  const d = statusAccess({
    actorUserId: visitor.id,
    actorIsContactOfOwner,
    status: st,
  });
  if (!d.allow) {
    return NextResponse.json({ error: 'forbidden', code: d.code }, { status: 403 });
  }

  const me = await getUser(visitor.id);
  if (!me) return bad('user_not_found', 404);
  const row = await recordStatusView({
    statusId: id,
    viewerUserId: visitor.id,
    viewerState: me.state,
  });
  return NextResponse.json({ view: row });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
