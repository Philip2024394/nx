/**
 * POST /api/shop/quotes/[id]/viewed
 *
 * Marks an incoming quote request as viewed by the shop owner. This
 * is the transition that moves the quote out of the "unread Shop
 * Messages" count in /api/notifications/summary — exactly analogous
 * to POST /api/conversations/:id/read for chat messages.
 *
 * Authorisation: HMAC session. The caller MUST be the
 * `ownerUserId` of the quote. Any other caller gets 403 — we never
 * disclose quote existence or flip status for buyer, third-party,
 * or impersonation callers.
 *
 * Idempotency: transitioning a quote already in 'viewed', 'responded'
 * or 'closed' is a no-op 200. The Centre may fire this repeatedly on
 * re-render and that must stay safe.
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getQuoteRequest, setQuoteRequestStatus } from '@/lib/data/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const me = await getOrCreateVisitor();
  const q = await getQuoteRequest(id);
  if (!q) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (q.ownerUserId !== me.id) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  // Only flip 'submitted' → 'viewed'. Any further state is untouched
  // so we don't clobber a buyer-visible 'responded' or 'closed'.
  if (q.status === 'submitted') {
    await setQuoteRequestStatus(id, 'viewed');
  }
  return NextResponse.json({ ok: true }, {
    headers: { 'cache-control': 'no-store, max-age=0' },
  });
}
