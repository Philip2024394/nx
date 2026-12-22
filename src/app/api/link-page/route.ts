/**
 * GET  /api/link-page        — fetch the caller's Link Page (create on demand).
 * PATCH /api/link-page       — patch header/profile/theme.
 * POST /api/link-page/publish  (see child route) — publish/unpublish.
 *
 * Identity is ALWAYS server-resolved from the session cookie. Never
 * accept `ownerUserId` in the request body — a hostile caller could
 * otherwise read or mutate a different owner's page.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  ensureLoaded,
  getOrCreateLinkPage,
  updateLinkPage,
} from '@/lib/link-page/store';
import {
  validateDescription,
  validateDisplayName,
  validateIntro,
  validateLocationLabel,
} from '@/lib/link-page/validation';
import { getThemeDefinition, isThemeAllowed } from '@/lib/link-page/themes';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';

export const dynamic = 'force-dynamic';

export async function GET() {
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  return NextResponse.json({ ok: true, page });
}

export async function PATCH(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`link_page_patch:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  // Each field is validated independently so a single bad input doesn't
  // reject an otherwise-valid patch.
  const patch: Parameters<typeof updateLinkPage>[1] = {};

  if ('displayName' in body) {
    const r = validateDisplayName(body.displayName);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.displayName = r.value;
  }
  if ('intro' in body) {
    const r = validateIntro(body.intro);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.intro = r.value;
  }
  if ('description' in body) {
    const r = validateDescription(body.description);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.description = r.value;
  }
  if ('locationLabel' in body) {
    const r = validateLocationLabel(body.locationLabel);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.locationLabel = r.value;
  }
  if ('themeId' in body) {
    if (typeof body.themeId !== 'string') {
      return NextResponse.json({ error: 'theme_invalid' }, { status: 400 });
    }
    // Resolve to a known theme id (unknown ids snap to default).
    const resolvedId = getThemeDefinition(body.themeId).id;
    // Reject premium themes the caller's tier doesn't entitle — data
    // integrity must match render-time fallback (isThemeAllowed() is
    // also what the public renderer trusts). Silently coercing to the
    // default would mask the UI bug that let the caller submit it.
    const tier = linkPageTierForOwner(me.id);
    if (!isThemeAllowed(resolvedId, tier)) {
      return NextResponse.json(
        { error: 'theme_locked', themeId: resolvedId, tier },
        { status: 403 },
      );
    }
    patch.themeId = resolvedId;
  }

  // Ensure the page exists before patching.
  getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  const updated = updateLinkPage(me.id, patch);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, page: updated });
}
