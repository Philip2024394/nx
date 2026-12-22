/**
 * POST /api/link-page/publish    — publish the caller's page under their NexUser.slug.
 * POST /api/link-page/unpublish  — see sibling route.
 *
 * The publish slug is NEVER taken from the request body. It is read
 * from the caller's NexUser record so that a hostile request can't
 * publish their page under someone else's slug.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  ensureLoaded,
  getOrCreateLinkPage,
  publishLinkPage,
} from '@/lib/link-page/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!me.slug) {
    return NextResponse.json({ error: 'slug_required' }, { status: 409 });
  }
  if (!allow(`link_page_publish:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  getOrCreateLinkPage({ ownerUserId: me.id, displayName: me.displayName ?? 'Your NEX page' });
  const page = publishLinkPage(me.id, me.slug);
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, page });
}
