/**
 * /api/products/[id]
 *
 * PATCH  — edit a listing the caller owns. Supports partial updates to
 *          name/description/price/currency/images and lifecycle status.
 *          Re-publishing an existing listing re-checks the 5-free cap.
 * DELETE — remove a listing the caller owns.
 *
 * Ownership rule: the resolved visitor must equal `product.shopUserId`.
 * There is no admin bypass — the owner is the only principal who can
 * change or delete their own listings.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  deleteProduct,
  ensureFreeSubscription,
  getProduct,
  listProductsByShop,
  updateProduct,
} from '@/lib/data/store';
import { DISCOUNT_OPTIONS } from '@/lib/promo/pricing';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { resolveEntitlementSnapshot, toShopView, hasWriteAccess } from '@/lib/server/entitlement-resolver';
import { captureRouteError } from '@/lib/server/error-logger';

const DATA_IMAGE = z.string().max(600_000).regex(
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/,
);

const Patch = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  priceMinor: z.number().int().min(0).max(10_000_000).optional(),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
  status: z.enum(['draft', 'published', 'paused']).optional(),
  images: z.array(DATA_IMAGE).max(6).optional(),
  // Promotional edit: send 0 (or null) to CLEAR the discount; any
  // whitelisted non-zero value to set/replace it. Expiry is an
  // independent optional field — sending it without a non-zero
  // percentage is a no-op.
  discountPct: z.union([
    z.number().refine(
      (n) => (DISCOUNT_OPTIONS as readonly number[]).includes(n),
      { message: 'discountPct must be one of the whitelisted percentages' },
    ),
    z.null(),
  ]).optional(),
  discountEndsAt: z.union([z.string().datetime(), z.null()]).optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
  // CSRF: reject cross-origin product-edit.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await ctx.params;
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  // Rate limit before fetching the product: shared budget with
  // product-create (same caller, same editing session) at 60/min. Covers
  // "save every keystroke" edge cases without allowing a hostile loop.
  if (!allow(`product-mutate:${visitor.id}`, 60, 60_000)) {
    return bad('rate_limited', 429);
  }

  const existing = await getProduct(id);
  if (!existing) return bad('not_found', 404);
  if (existing.shopUserId !== visitor.id) return bad('forbidden', 403);

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Patch.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  // Build the patch, maintaining the status<->published invariant.
  const patch: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status !== undefined) {
    patch.published = parsed.data.status === 'published';
  }

  // Gate: moving from non-published → published re-checks allowance.
  const willBePublished = patch.published === true;
  const wasPublished = existing.published === true;

  // S3 (launch-readiness blocker, data integrity): the merged post-patch
  // state must not be `published` with zero images. Three cases covered:
  //   1. draft → published with patch.images missing or empty   → reject
  //   2. already-published, patch sets images: []               → reject
  //   3. already-published, patch omits images (unchanged)       → OK
  // The per-item regex + 6-item cap are already enforced by the Zod
  // Patch schema above.
  const willBePublishedAfter =
    patch.published !== undefined ? willBePublished : wasPublished;
  if (willBePublishedAfter) {
    const finalImages =
      parsed.data.images !== undefined ? parsed.data.images : existing.images;
    if (!finalImages || finalImages.length === 0) {
      return bad('image_required_for_publish', 422);
    }
  }
  // CC-W3-1: ensure a subscription row exists (session-state side
  // effect only — NOT the authority for publish allowance).
  await ensureFreeSubscription(visitor.id);

  // Authoritative allowance comes from the single resolver reading
  // webhook-written `entitlement_grants`. CC-W3-1 is preserved: the
  // resolver cannot be promoted to paid by any client-reachable write.
  const snap = await resolveEntitlementSnapshot(visitor.id);
  const shopView = toShopView(snap);
  const allowance = shopView.productAllowance;

  if (willBePublished && !wasPublished) {
    // Grace: existing published listings stay visible but no new
    // publishes are allowed. Pure-free users cap at 5.
    if (shopView.inGrace || !hasWriteAccess(snap, 'shop')) {
      const current = await listProductsByShop(visitor.id, { onlyPublished: true });
      if (current.length >= (shopView.hasPaidShop ? allowance : 5)) {
        return NextResponse.json({
          error: shopView.inGrace ? 'shop_in_grace' : 'allowance_exceeded',
          allowance,
          upgrade: {
            message: shopView.inGrace
              ? 'Your Shop subscription is in the read-only grace period. Reactivate billing to publish new listings.'
              : 'Your free shop includes 5 published products. Upgrade to the Shop Plan to publish more.',
          },
        }, { status: 402 });
      }
    } else {
      // paid + active: cap at the paid allowance.
      const current = await listProductsByShop(visitor.id, { onlyPublished: true });
      if (current.length >= allowance) {
        return NextResponse.json({
          error: 'allowance_exceeded',
          allowance,
          upgrade: { message: 'You have reached your Shop publishing allowance.' },
        }, { status: 402 });
      }
    }
  }

  // ─── Promotional entitlement gate ─────────────────────────────────────
  // Setting a non-zero discount percentage requires an active paid
  // shop capability (not grace — grace is read-only). Clearing it
  // (null or 0) is always allowed so a downgraded owner can tidy up.
  const rawPct = parsed.data.discountPct;
  const settingPromo = typeof rawPct === 'number' && rawPct > 0;
  if (settingPromo) {
    if (!hasWriteAccess(snap, 'shop')) {
      return NextResponse.json({
        error: 'promotion_requires_paid_plan',
        detail: 'Promotional carousel placements require an active NEX Shop Plan. Your ordinary listing is unaffected.',
      }, { status: 402 });
    }
  }
  // Normalize: clearing the percent ALSO clears expiry so we never
  // persist an orphan end-date without a promo.
  if (rawPct === null || rawPct === 0) {
    patch.discountPct = 0;
    patch.discountEndsAt = null;
  }

  const next = await updateProduct(id, patch);
  if (!next) return bad('update_failed');
  return NextResponse.json({ product: next });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/products/[id]',
      httpMethod: 'PATCH',
      httpStatus: 500,
      errorCode: 'product_update_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
  // CSRF: reject cross-origin product-delete.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await ctx.params;
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  // Share the mutate budget with PATCH; 60/min is generous for a
  // seller cleaning up a catalogue but caps a hostile loop.
  if (!allow(`product-mutate:${visitor.id}`, 60, 60_000)) {
    return bad('rate_limited', 429);
  }

  const existing = await getProduct(id);
  if (!existing) return bad('not_found', 404);
  if (existing.shopUserId !== visitor.id) return bad('forbidden', 403);

  const ok = await deleteProduct(id);
  if (!ok) return bad('delete_failed');
  // Return the deleted record so the client can POST it back on Undo.
  return NextResponse.json({ deleted: existing });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/products/[id]',
      httpMethod: 'DELETE',
      httpStatus: 500,
      errorCode: 'product_delete_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
