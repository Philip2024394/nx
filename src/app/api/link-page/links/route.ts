/**
 * POST  /api/link-page/links           — append a link.
 *
 * v5.2: Guests may append links to their draft (Create-First doctrine).
 * CAS + audit + daily write-bucket as per sibling routes.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  appendLink,
  consumeClientSeq,
  ensureLoaded,
  getLinkPageByOwner,
  getOrCreateLinkPage,
  sweepExpiredLinkPageDrafts,
} from '@/lib/link-page/store';
import {
  LINK_PAGE_LIMITS,
  validateButtonColor,
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
} from '@/lib/link-page/validation';
import type { LinkPageButtonColor } from '@/lib/link-page/button-palette';
import { linkPageTierForOwner, maxLinksForTier } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';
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
  // Hydrate the per-owner entitlement tier so the downstream synchronous
  // `linkPageTierForOwner` + `maxLinksForTier` sees the owner's real tier,
  // not the fail-closed default.
  await loadLinkPageTierForOwner(me.id);
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_link_add:${me.id}`, 30, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'add_link' });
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

  const clientSeqRaw = body.clientSeq;
  const clientSeq = typeof clientSeqRaw === 'number' ? clientSeqRaw : undefined;

  const title = validateLinkTitle(body.title);
  if (!title.ok) return NextResponse.json({ error: title.reason }, { status: 400 });
  const url = validateLinkUrl(body.url);
  if (!url.ok) return NextResponse.json({ error: url.reason }, { status: 400 });
  const category = validateLinkCategory(body.category);
  if (!category.ok) return NextResponse.json({ error: category.reason }, { status: 400 });
  const style = validateLinkStyle(body.style);
  if (!style.ok) return NextResponse.json({ error: style.reason }, { status: 400 });
  // Per-link solid colour (Option A, owner directive 2026-12-26). Reuses
  // the same sealed catalogue as the page-level `buttonColor`. No tier
  // gate — every colour is free. Only accept the field when the body
  // carries it so a POST without `color` leaves the entry's colour
  // absent (renderer then inherits page/theme).
  let colorValue: LinkPageButtonColor | null | undefined;
  if ('color' in body) {
    const r = validateButtonColor(body.color);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    colorValue = r.value;
  }

  getOrCreateLinkPage({ ownerUserId: me.id, displayName: me.displayName ?? 'Your NEX page' });
  const page = getLinkPageByOwner(me.id);

  const tier = linkPageTierForOwner(me.id);
  const tierCap = Math.min(maxLinksForTier(tier), LINK_PAGE_LIMITS.MAX_LINKS_PER_PAGE);
  if (page && page.links.length >= tierCap) {
    return NextResponse.json(
      { error: 'link_cap_reached', max: tierCap, tier },
      { status: 409 },
    );
  }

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

  const entry = appendLink(me.id, {
    title: title.value,
    url: url.value,
    category: category.value,
    style: style.value,
    ...(colorValue !== undefined ? { color: colorValue } : {}),
  });
  if (!entry) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({
    sid,
    ownerUserId: me.id,
    kind: 'add_link',
    linkId: entry.id,
    patch: { title: entry.title, url: entry.url, category: entry.category },
  });
  return NextResponse.json({ ok: true, link: entry });
}
