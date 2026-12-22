/**
 * GET /api/link-page/stats — stats for the caller's own Link Page.
 *
 * Owner-only. The endpoint does NOT accept an `ownerUserId` parameter —
 * it always resolves stats for the authenticated caller. Returns
 * honest zeros when no events are present rather than fake numbers.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { computeLinkPageStats, ensureLoaded } from '@/lib/link-page/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  const stats = computeLinkPageStats(me.id);
  if (!stats) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, stats });
}
