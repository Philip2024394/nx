/**
 * POST  /api/link-page/links           — append a link.
 * PATCH /api/link-page/links/[linkId]  — patch a link (child route).
 * DELETE /api/link-page/links/[linkId] — delete a link (child route).
 * POST  /api/link-page/links/reorder   — reorder links (child route).
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  appendLink,
  ensureLoaded,
  getLinkPageByOwner,
  getOrCreateLinkPage,
} from '@/lib/link-page/store';
import {
  LINK_PAGE_LIMITS,
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
} from '@/lib/link-page/validation';
import { linkPageTierForOwner, maxLinksForTier } from '@/lib/link-page/entitlement';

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
  if (!allow(`link_page_link_add:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  const title = validateLinkTitle(body.title);
  if (!title.ok) return NextResponse.json({ error: title.reason }, { status: 400 });
  const url = validateLinkUrl(body.url);
  if (!url.ok) return NextResponse.json({ error: url.reason }, { status: 400 });
  const category = validateLinkCategory(body.category);
  if (!category.ok) return NextResponse.json({ error: category.reason }, { status: 400 });
  const style = validateLinkStyle(body.style);
  if (!style.ok) return NextResponse.json({ error: style.reason }, { status: 400 });

  // Ensure the owner's page exists before enforcing the cap.
  getOrCreateLinkPage({ ownerUserId: me.id, displayName: me.displayName ?? 'Your NEX page' });
  const page = getLinkPageByOwner(me.id);

  // Per-tier soft cap (free=5, creator=25, business/pro=50) + hard ceiling.
  const tier = linkPageTierForOwner(me.id);
  const tierCap = Math.min(maxLinksForTier(tier), LINK_PAGE_LIMITS.MAX_LINKS_PER_PAGE);
  if (page && page.links.length >= tierCap) {
    return NextResponse.json(
      { error: 'link_cap_reached', max: tierCap, tier },
      { status: 409 },
    );
  }

  const entry = appendLink(me.id, {
    title: title.value,
    url: url.value,
    category: category.value,
    style: style.value,
  });
  if (!entry) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, link: entry });
}
