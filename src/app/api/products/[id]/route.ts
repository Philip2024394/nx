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
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from '@/lib/products/catalogue/specs';
import type { DepartmentId } from '@/lib/products/catalogue/departments';
import type { StockStatus, VariantAttributeAxis } from '@/lib/types';

const DATA_IMAGE = z.string().max(600_000).regex(
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/,
);

const STOCK_STATUS = z.enum([
  'in_stock', 'low_stock', 'made_to_order', 'sold_out',
]);

const VARIANT_AXIS = z.enum([
  'size', 'colour', 'material', 'package', 'duration',
  'style', 'finish', 'fit', 'pack_size', 'other',
]);

const Variant = z.object({
  axis: VARIANT_AXIS,
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(120),
  priceMinorOverride: z.number().int().min(0).max(10_000_000).nullable().optional(),
  stockOverride: z.number().int().min(0).max(1_000_000).nullable().optional(),
  stockStatusOverride: STOCK_STATUS.nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

const Patch = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  priceMinor: z.number().int().min(0).max(10_000_000).optional(),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
  status: z.enum(['draft', 'published', 'paused']).optional(),
  images: z.array(DATA_IMAGE).max(6).optional(),
  // Taxonomy + spec (Stage-1 decisions D4, D5). Changing dept/cat
  // revalidates the spec against the destination schema.
  departmentId: z.string().min(1).max(80).optional(),
  categoryId: z.string().min(1).max(120).optional(),
  spec: z.record(z.unknown()).optional(),
  stockStatus: STOCK_STATUS.optional(),
  dispatchTime: z.string().max(80).optional(),
  sampleRequestTime: z.string().max(80).optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  variants: z.array(Variant).max(50).optional(),
  // Reversible-delete restore (Q5 · 2026-12-22). Pass `restore: true`
  // to clear a `softDeletedAt` marker during the Undo window. No other
  // field needs to change on restore; the previous state is intact.
  restore: z.literal(true).optional(),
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

  // ─── Reversible-delete restore (Q5) ─────────────────────────────────
  // A restore-only PATCH clears `softDeletedAt`. The record returns to
  // the state it was in before the soft-delete — which is always a
  // non-published state (soft-delete forces status='draft'), so no
  // allowance check fires here.
  if (parsed.data.restore === true) {
    if (existing.purgedAt) return bad('product_purged', 410);
    if (!existing.softDeletedAt) return bad('not_deleted', 409);
    const restored = await updateProduct(id, { softDeletedAt: null });
    if (!restored) return bad('update_failed');
    return NextResponse.json({ product: restored });
  }

  // ─── Category + spec validation (D4 / D5) ──────────────────────────
  // If the caller is changing dept/cat, both must be supplied together
  // and the spec payload must revalidate against the destination schema.
  let validatedSpec: Record<string, unknown> | null | undefined = undefined;
  const changingTaxonomy =
    parsed.data.departmentId !== undefined || parsed.data.categoryId !== undefined;
  if (changingTaxonomy) {
    if (!parsed.data.departmentId || !parsed.data.categoryId) {
      return bad('dept_cat_both_required', 422);
    }
    const dept = parsed.data.departmentId as DepartmentId;
    const cat = parsed.data.categoryId;
    if (!isCategorySpecRegistered(dept, cat)) {
      return bad('unknown_dept_cat', 422);
    }
    const categorySpec = resolveCategorySpec(dept, cat);
    if (categorySpec) {
      const specInput = parsed.data.spec ?? existing.spec ?? {};
      const specResult = categorySpec.schema.safeParse(specInput);
      if (!specResult.success) {
        return NextResponse.json({
          error: 'invalid_spec',
          issues: specResult.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        }, { status: 422 });
      }
      validatedSpec = specResult.data as Record<string, unknown>;
    }
  } else if (parsed.data.spec !== undefined && existing.departmentId && existing.categoryId) {
    const categorySpec = resolveCategorySpec(
      existing.departmentId as DepartmentId,
      existing.categoryId,
    );
    if (categorySpec) {
      const specResult = categorySpec.schema.safeParse(parsed.data.spec);
      if (!specResult.success) {
        return NextResponse.json({
          error: 'invalid_spec',
          issues: specResult.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        }, { status: 422 });
      }
      validatedSpec = specResult.data as Record<string, unknown>;
    }
  }

  // Build the patch, maintaining the status<->published invariant.
  // `restore` is a routing-only flag — strip it from the persisted patch.
  const { restore: _restore, variants: variantsPayload, ...patchData } = parsed.data;
  void _restore;
  const patch: Record<string, unknown> = { ...patchData };
  if (parsed.data.status !== undefined) {
    patch.published = parsed.data.status === 'published';
  }
  if (validatedSpec !== undefined) {
    patch.spec = validatedSpec;
  }
  if (variantsPayload !== undefined) {
    patch.variants = variantsPayload.map((v, idx) => ({
      id: `var_${Date.now().toString(36)}_${idx}`,
      label: v.label,
      attributes: [],
      axis: v.axis as VariantAttributeAxis,
      value: v.value,
      priceMinorOverride: v.priceMinorOverride ?? null,
      stockOverride: v.stockOverride ?? null,
      stockStatusOverride: (v.stockStatusOverride ?? null) as StockStatus | null,
      sortOrder: v.sortOrder ?? idx,
    }));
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

  // ─── Two-stage reversible delete (Stage-1 owner decision Q5) ─────
  // DELETE marks `softDeletedAt` and unpublishes the record. The row
  // remains in the store so PATCH { restore: true } can bring it back
  // during the Undo window. Permanent purge is handled by a separate
  // job that runs after the window expires.
  if (existing.softDeletedAt) {
    // Idempotent: already in the Undo window → return current state.
    return NextResponse.json({ product: existing });
  }
  const softDeleted = await updateProduct(id, {
    softDeletedAt: new Date().toISOString(),
    published: false,
    status: 'draft',
  });
  if (!softDeleted) return bad('delete_failed');
  // Return the soft-deleted record. The client uses `product.id` + a
  // PATCH { restore: true } call to undo during the Undo window.
  return NextResponse.json({ product: softDeleted });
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
