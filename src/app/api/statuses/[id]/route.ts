import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  deleteStatus,
  findContactInvitationBetween,
  getStatus,
  getUser,
} from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { statusAccess } from '@/lib/policy/status-access';

/**
 * GET /api/statuses/:id
 * Single-status read. Enforces audience check.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  if (!allow(`status-get:${visitor.id}`, 240, 60_000)) {
    return bad('rate_limited', 429);
  }
  const st = await getStatus(id);
  if (!st) return bad('not_found', 404);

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

  // Resolve owner lightweight for the viewer header.
  const owner = await getUser(st.ownerUserId);
  const ownerSummary = owner
    ? {
        id: owner.id,
        nexId: owner.nexId,
        displayName: owner.displayName,
        profileImage: owner.profileImage,
      }
    : null;

  return NextResponse.json({ status: st, owner: ownerSummary });
}

/**
 * DELETE /api/statuses/:id
 * Owner-only soft delete.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  if (!allow(`status-del:${visitor.id}`, 30, 60_000)) {
    return bad('rate_limited', 429);
  }
  const st = await getStatus(id);
  if (!st) return bad('not_found', 404);
  if (st.ownerUserId !== visitor.id) return bad('forbidden', 403);
  const ok = await deleteStatus(id);
  if (!ok) return bad('not_found', 404);
  return NextResponse.json({ deleted: true });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
