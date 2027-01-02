/**
 * PATCH /api/shop/identity  (owner-sealed 2027-01-02)
 *
 * Self-service endpoint for the shop owner to set/update their
 * NEX-City business category and optional background override. This
 * lives separately from /api/shop/settings because ShopProfile uses
 * COMPLETE-PROFILE PATCH semantics (omitted field = validation error
 * that clears values on save); category/background is a different
 * concern that needs classic partial-PATCH semantics.
 *
 * Auth model:
 *   • Caller must hold a claimed NEX session (same-origin + session
 *     cookie).
 *   • Guests are rejected with `registration_required`.
 *   • `state !== 'claimed'` is implicitly rejected by updateProfile.
 *
 * Body (all fields optional; at least one must be present; explicit
 * `null` clears):
 *   {
 *     businessCategorySlug?: string | null,
 *     backgroundOverride?: { assetId: string, selectedAt: string }
 *                          | null
 *   }
 *
 * FK enforcement (performed here, not in the zod schema):
 *   • `businessCategorySlug` must match a published storefront
 *     template's `category` or `compatibleCategories`. Unknown slugs
 *     are rejected with `unknown_category`.
 *   • `backgroundOverride.assetId` must exist in `cityAssets`.
 *     Missing ids are rejected with `unknown_background_asset`.
 *
 * LIVE-DEFAULT RULE: this endpoint NEVER persists a URL. The
 * resolver reads HQ category defaults at render time. The owner
 * override stored here is an assetId (not a URL) so HQ can still
 * re-moderate / invalidate the asset globally.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { getUser, updateProfile } from '@/lib/data/store';
import { getAsset, listStorefrontTemplates } from '@/lib/nex-city/store';
import { shopIdentityPatchSchema } from '@/lib/shop/identity-schema';
import type { ShopIdentity } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(req: NextRequest): Promise<NextResponse> {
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

  if (!allow(`shop-identity:${visitor.id}`, 20, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }

  const parsed = shopIdentityPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const body = parsed.data;

  // At least one field must be present — otherwise the PATCH is a noop
  // and the client almost certainly has a bug.
  if (
    !('businessCategorySlug' in body) &&
    !('backgroundOverride' in body)
  ) {
    return NextResponse.json({ error: 'empty_patch' }, { status: 400 });
  }

  // FK: category must be a published-template category.
  if (
    'businessCategorySlug' in body &&
    typeof body.businessCategorySlug === 'string'
  ) {
    const templates = await listStorefrontTemplates({
      publishedOnly: true,
      category: body.businessCategorySlug,
    });
    if (templates.length === 0) {
      return NextResponse.json(
        { error: 'unknown_category', slug: body.businessCategorySlug },
        { status: 400 },
      );
    }
  }

  // FK: background override asset must exist.
  if (
    'backgroundOverride' in body &&
    body.backgroundOverride != null
  ) {
    const asset = await getAsset(body.backgroundOverride.assetId);
    if (!asset) {
      return NextResponse.json(
        {
          error: 'unknown_background_asset',
          assetId: body.backgroundOverride.assetId,
        },
        { status: 400 },
      );
    }
  }

  // Merge with existing identity — partial PATCH semantics. An unset
  // field in the body must never touch the other field on the record.
  const user = await getUser(visitor.id);
  if (!user) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const current: ShopIdentity = user.shopIdentity ?? {
    businessCategorySlug: null,
    backgroundOverride: null,
  };

  const merged: ShopIdentity = {
    businessCategorySlug:
      'businessCategorySlug' in body
        ? (body.businessCategorySlug ?? null)
        : current.businessCategorySlug,
    backgroundOverride:
      'backgroundOverride' in body
        ? (body.backgroundOverride ?? null)
        : (current.backgroundOverride ?? null),
  };

  const updated = await updateProfile(visitor.id, { shopIdentity: merged });
  if (!updated) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, shopIdentity: merged });
}
