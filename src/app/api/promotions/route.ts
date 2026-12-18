/**
 * GET /api/promotions
 *
 * Returns the eligible promotional products for the carousel and the
 * /offers "view all" page. Eligibility rules (owner directive):
 *
 *   1. Product is published.
 *   2. Product has a non-zero whitelisted discount percentage.
 *   3. The promotion has not expired (no `discountEndsAt` is
 *      treated as open-ended).
 *   4. Product has at least one image.
 *   5. The shop owner has an active paid Shop Plan — verified
 *      server-side via `classifyAccount`, not via any client claim.
 *
 * Shop-domination rule: no single shop may fill the carousel. We
 * take the first product per shop (highest discount %, then newest),
 * then interleave by shop in a round-robin so adjacent slots belong
 * to different shops. This is a soft rule — if only one shop is
 * eligible, it still gets listed; the rule just prevents a shop
 * from sweeping consecutive positions.
 *
 * Price derivation is done here (not on write) so changing the
 * original price recalculates the promo cleanly. The response
 * carries `originalPriceMinor`, `discountPct`, `promoPriceMinor`
 * and `savedMinor` — all ready to render.
 *
 * Optional query params:
 *   - `limit`   — cap on the response size (default 24, max 100).
 *   - `country` — reserved for future shop-country filtering; not
 *                 enforced today because the User model is the
 *                 source of country and shop-owner country is not
 *                 denormalised onto products. Documented as
 *                 REMAINING so the client can send it without the
 *                 endpoint becoming a lie.
 */
import { NextResponse } from 'next/server';
import { getSubscription, getUser, listPublishedPromotionalProducts } from '@/lib/data/store';
import { classifyAccount } from '@/lib/policy/account-class';
import { calculatePromoPrice, isPromoActive, isDiscountPct } from '@/lib/promo/pricing';
import { interleaveByShop, softCategory } from '@/lib/promo/carousel-ordering';
import type { Product } from '@/lib/types';

export interface PromoListEntry {
  productId: string;
  shopUserId: string;
  shopName: string;
  name: string;
  image: string;
  currency: Product['currency'];
  originalPriceMinor: number;
  discountPct: number;
  promoPriceMinor: number;
  savedMinor: number;
  discountEndsAt: string | null;
  // One-word category hint for the thumbnail caption. Today we
  // derive from the product's sku-less, free-form fields — see
  // below for the heuristic. REMAINING: structured category field.
  category: string;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limitParam = Number.parseInt(url.searchParams.get('limit') ?? '24', 10);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(limitParam, 1), 100)
    : 24;

  const now = new Date();
  const candidates = await listPublishedPromotionalProducts();

  // Cache per-shop paid-status so a shop with many products only
  // triggers one subscription lookup.
  const paidByShop = new Map<string, boolean>();
  async function isPaidShop(shopUserId: string): Promise<boolean> {
    const cached = paidByShop.get(shopUserId);
    if (cached !== undefined) return cached;
    const sub = await getSubscription(shopUserId);
    const paid = classifyAccount(sub) === 'paid_shop';
    paidByShop.set(shopUserId, paid);
    return paid;
  }

  // Shop name cache — similarly, one lookup per shop.
  const shopNames = new Map<string, string>();
  async function shopNameOf(shopUserId: string): Promise<string> {
    const cached = shopNames.get(shopUserId);
    if (cached !== undefined) return cached;
    const u = await getUser(shopUserId);
    const name = u?.displayName ?? u?.slug ?? 'Shop';
    shopNames.set(shopUserId, name);
    return name;
  }

  const eligible: PromoListEntry[] = [];
  for (const p of candidates) {
    // Guard: image present.
    const image = p.images?.[0];
    if (!image) continue;
    // Guard: discount whitelist (defence in depth — the write path
    // already validates, but the read path must not trust stored
    // values either).
    if (!isDiscountPct(p.discountPct ?? 0) || (p.discountPct ?? 0) === 0) continue;
    // Guard: not expired.
    if (!isPromoActive(p, now)) continue;
    // Guard: owner currently on a paid plan.
    if (!(await isPaidShop(p.shopUserId))) continue;

    const breakdown = calculatePromoPrice(p.priceMinor, p.discountPct!);
    eligible.push({
      productId: p.id,
      shopUserId: p.shopUserId,
      shopName: await shopNameOf(p.shopUserId),
      name: p.name,
      image,
      currency: p.currency,
      originalPriceMinor: breakdown.originalMinor,
      discountPct: breakdown.discountPct,
      promoPriceMinor: breakdown.promoMinor,
      savedMinor: breakdown.savedMinor,
      discountEndsAt: p.discountEndsAt ?? null,
      category: softCategory(p),
    });
  }

  // Order: within each shop, highest discount first, newest tiebreak.
  // Then round-robin across shops.
  eligible.sort((a, b) => b.discountPct - a.discountPct);
  const interleaved = interleaveByShop(eligible, limit);

  return NextResponse.json({ offers: interleaved, generatedAt: now.toISOString() });
}
