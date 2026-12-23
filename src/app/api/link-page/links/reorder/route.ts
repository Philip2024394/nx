/**
 * POST /api/link-page/links/reorder — reorder links.
 *
 * v5.2: guest-accessible; CAS + audit + daily write-bucket.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  consumeClientSeq,
  ensureLoaded,
  getLinkPageByOwner,
  reorderLinks,
  sweepExpiredLinkPageDrafts,
} from '@/lib/link-page/store';
import { getSession } from '@/lib/data/store';
import { tryConsumeWriteOp } from '@/lib/session/write-bucket';
import {
  emitLinkPageOperation,
  emitLinkPageRateLimit,
  emitLinkPageStaleWrite,
} from '@/lib/link-page/audit';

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
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_reorder:${me.id}`, 30, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'reorder_links' });
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const session = await getSession(sid);
  if (session) {
    const bucket = tryConsumeWriteOp(session);
    if (!bucket.accepted) {
      void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'daily_write_cap' });
      return NextResponse.json({ error: 'daily_cap_reached', cap: bucket.cap }, { status: 429 });
    }
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;
  const raw = body.order;
  if (!Array.isArray(raw) || raw.some((x) => typeof x !== 'string')) {
    return NextResponse.json({ error: 'order_invalid' }, { status: 400 });
  }
  const clientSeqRaw = body.clientSeq;
  const clientSeq = typeof clientSeqRaw === 'number' ? clientSeqRaw : undefined;

  const seqResult = consumeClientSeq(me.id, clientSeq);
  if (!seqResult.accepted) {
    const echo = getLinkPageByOwner(me.id);
    void emitLinkPageStaleWrite({
      sid,
      ownerUserId: me.id,
      incomingSeq: clientSeq ?? -1,
      currentSeq: seqResult.current,
    });
    return NextResponse.json(
      { error: 'stale_write', currentSeq: seqResult.current, page: echo },
      { status: 409 },
    );
  }

  const ordered = reorderLinks(me.id, raw as string[]);
  if (!ordered) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'reorder_links' });
  return NextResponse.json({ ok: true, links: ordered });
}
