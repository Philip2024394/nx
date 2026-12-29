/**
 * PATCH /api/shop/settings
 *
 * The seller's own Shop Basics endpoint — companion to the HQ-on-behalf
 * endpoint at /api/hq/shops/[shopUserId]/settings. Both routes import
 * the same validator + normaliser from @/lib/shop/shop-profile-schema,
 * so a ShopProfile body that validates against one validates against
 * the other. The two routes differ only in authorisation and audit.
 *
 * Auth model (owner-sealed 2026-12-29):
 *   • Caller must have a NEX session (same-origin + session cookie).
 *   • Guest callers are rejected with `registration_required`.
 *   • `state === 'deleted'` is implicitly rejected because updateProfile
 *     short-circuits on non-claimed rows.
 *
 * PATCH semantics are COMPLETE-PROFILE — the body must carry the full
 * ShopProfile shape. Partial bodies are rejected by the shared schema.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { updateProfile } from '@/lib/data/store';
import { parseShopProfileBody } from '@/lib/shop/shop-profile-schema';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  // CSRF: reject cross-origin writes.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'claimed') {
    return NextResponse.json(
      { error: 'registration_required' },
      { status: 403 },
    );
  }

  // Modest limit — Shop Basics is a low-frequency surface. A reasonable
  // owner edits it a handful of times while tuning setup; anything
  // higher is almost certainly a bug or an attack.
  if (!allow(`shop-settings:${visitor.id}`, 20, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const result = parseShopProfileBody(raw);
  if (!result.ok || !result.data) {
    return NextResponse.json(
      { error: 'validation', issues: result.errors ?? [] },
      { status: 400 },
    );
  }

  const profile = result.data;
  const updated = await updateProfile(visitor.id, { shopProfile: profile });
  if (!updated) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, shopProfile: profile });
}
