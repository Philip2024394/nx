/**
 * POST /api/link-page/publish — publish the caller's page under their NexUser.slug.
 *
 * v5.2: Publish is the IDENTITY GATE. Guests cannot publish — they
 * must claim first. The editor flushes pending saves BEFORE routing
 * the user to /claim. The slug is read from the server-trusted
 * NexUser record; never from the request body.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  ensureLoaded,
  getOrCreateLinkPage,
  publishLinkPage,
  sweepExpiredLinkPageDrafts,
} from '@/lib/link-page/store';
import { emitLinkPageOperation, emitLinkPageRateLimit } from '@/lib/link-page/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'claim_required' }, { status: 401 });
  }
  if (!me.slug) {
    return NextResponse.json({ error: 'slug_required' }, { status: 409 });
  }
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');
  if (!allow(`link_page_publish:${me.id}`, 10, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'publish' });
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  getOrCreateLinkPage({ ownerUserId: me.id, displayName: me.displayName ?? 'Your NEX page' });
  const page = publishLinkPage(me.id, me.slug);
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({
    sid,
    ownerUserId: me.id,
    kind: 'publish',
    publishedSlug: me.slug,
  });
  return NextResponse.json({ ok: true, page });
}
