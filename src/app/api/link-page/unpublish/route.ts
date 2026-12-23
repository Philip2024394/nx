import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { ensureLoaded, unpublishLinkPage } from '@/lib/link-page/store';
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
  if (!allow(`link_page_unpublish:${me.id}`, 10, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'unpublish' });
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const page = unpublishLinkPage(me.id);
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'unpublish' });
  return NextResponse.json({ ok: true, page });
}
