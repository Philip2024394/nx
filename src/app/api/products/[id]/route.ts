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
  getProduct,
  getSubscription,
  listProductsByShop,
  setSubscription,
  updateProduct,
} from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';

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
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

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
  if (willBePublished && !wasPublished) {
    let sub = await getSubscription(visitor.id);
    if (!sub) {
      sub = await setSubscription({
        userId: visitor.id, planId: 'free', market: null, status: 'none', billingActive: false,
      });
    }
    const allowance = SHOP_PLANS[sub.planId].productAllowance;
    const current = await listProductsByShop(visitor.id, { onlyPublished: true });
    if (current.length >= allowance) {
      return NextResponse.json({
        error: 'allowance_exceeded',
        allowance,
        upgrade: {
          uk:   { priceMinor: 999, currency: 'GBP' },
          asia: { priceMinor: 499, currency: 'GBP' },
          message: 'Your free shop includes 5 published products. Upgrade to the Shop Plan to publish more.',
        },
      }, { status: 402 });
    }
  }

  const next = await updateProduct(id, patch);
  if (!next) return bad('update_failed');
  return NextResponse.json({ product: next });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  const existing = await getProduct(id);
  if (!existing) return bad('not_found', 404);
  if (existing.shopUserId !== visitor.id) return bad('forbidden', 403);

  const ok = await deleteProduct(id);
  if (!ok) return bad('delete_failed');
  // Return the deleted record so the client can POST it back on Undo.
  return NextResponse.json({ deleted: existing });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
