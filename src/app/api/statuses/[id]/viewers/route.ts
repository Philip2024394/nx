import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getStatus, listStatusViewers } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';

/**
 * GET /api/statuses/:id/viewers
 *
 * OWNER-ONLY — mirrors the pattern at
 * `src/app/api/conversations/[id]/status/route.ts`. A non-owner
 * (including a permitted viewer) receives 403, not 404 — leaking
 * "exists but not yours" is fine here because status visibility is
 * already a gated resource.
 *
 * Returns one row per viewer with the viewer's display identity and
 * accurate timestamps. Guest viewers (Section 10 D14, doctrine-aligned
 * with existing guest-first system) are included with their NG-XXXX
 * NEX ID and `viewerState='guest'` so the owner can tell them apart.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  if (!allow(`status-viewers:${visitor.id}`, 60, 60_000)) {
    return bad('rate_limited', 429);
  }
  const st = await getStatus(id);
  if (!st) return bad('not_found', 404);
  if (st.ownerUserId !== visitor.id) return bad('forbidden', 403);
  const rows = await listStatusViewers(id);
  const viewers = rows.map(({ view, user }) => ({
    userId: user.id,
    nexId: user.nexId,
    displayName: user.displayName,
    profileImage: user.profileImage,
    viewerState: view.viewerState,
    firstViewedAt: view.firstViewedAt,
    lastViewedAt: view.lastViewedAt,
  }));
  return NextResponse.json({ viewers, count: viewers.length });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
