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
import { haversineKm } from '@/lib/nex-city/distance';
import { FOOD_AND_DRINK_DEPARTMENT_IDS } from '@/lib/promo/food-and-drink';
import type { Product } from '@/lib/types';

/**
 * Nearby Offers bounds (owner authorisation 2027-01-02, decision A).
 * A 5 km hard cap. Shops with no stored coordinates, or whose coords
 * fall outside this radius from the supplied user lat/lng, are excluded
 * from the geo-scoped response. No lat/lng / device id is ever echoed
 * back in the response — only the derived `distanceKm`.
 */
const NEARBY_OFFERS_MAX_KM = 5;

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
  /**
   * Great-circle distance from the user's device coordinates to the
   * shop's stored city-centre coords, in kilometres. Present only when
   * the client supplied `lat` and `lng` query params AND the shop had
   * coordinates on file. Never includes the raw user lat/lng — the
   * client must hold those locally; the derived distance is all the
   * server emits (owner decision A: "never leak coordinates to
   * businesses").
   */
  distanceKm?: number;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limitParam = Number.parseInt(url.searchParams.get('limit') ?? '24', 10);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(limitParam, 1), 100)
    : 24;

  // Geo (optional). When both lat and lng are present AND finite, the
  // response is filtered to the 5 km radius AND each entry carries a
  // `distanceKm`. Missing/invalid coords disable the geo pipeline
  // cleanly without erroring — the caller still gets the full list.
  const latRaw = url.searchParams.get('lat');
  const lngRaw = url.searchParams.get('lng');
  const lat = latRaw !== null ? Number.parseFloat(latRaw) : Number.NaN;
  const lng = lngRaw !== null ? Number.parseFloat(lngRaw) : Number.NaN;
  const useGeo =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;

  // Categories (optional). The only recognised token today is
  // `food-and-drink`, which expands to the two canonical food/drink
  // departments in the NEX catalogue (owner decision B, 2027-01-02).
  // Unknown tokens are ignored so new tokens can be added without a
  // breaking change.
  const categoriesToken = url.searchParams.get('categories') ?? '';
  const useFoodAndDrinkFilter = categoriesToken
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .includes('food-and-drink');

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

  // Shop name + coords cache — similarly, one lookup per shop.
  const shopNames = new Map<string, string>();
  const shopCoords = new Map<string, { lat: number; lng: number } | null>();
  async function shopNameOf(shopUserId: string): Promise<string> {
    const cached = shopNames.get(shopUserId);
    if (cached !== undefined) return cached;
    const u = await getUser(shopUserId);
    const name = u?.displayName ?? u?.slug ?? 'Shop';
    shopNames.set(shopUserId, name);
    if (!shopCoords.has(shopUserId)) {
      shopCoords.set(
        shopUserId,
        u?.location?.enabled ? (u.location.coords ?? null) : null,
      );
    }
    return name;
  }
  async function shopCoordsOf(
    shopUserId: string,
  ): Promise<{ lat: number; lng: number } | null> {
    const cached = shopCoords.get(shopUserId);
    if (cached !== undefined) return cached;
    const u = await getUser(shopUserId);
    const coords = u?.location?.enabled ? (u.location.coords ?? null) : null;
    shopCoords.set(shopUserId, coords);
    return coords;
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

    // Availability filter (owner decision C, 2027-01-02):
    //   active + within dates (already via isPromoActive above)
    //   + published (listPublishedPromotionalProducts already enforces)
    //   + available for purchase (not paused, not soft-deleted/purged)
    //   + quantity not exhausted (stockStatus !== 'sold_out')
    // Explicitly NOT "currently-open" — owner decision C rules out a
    // live open/closed hours gate.
    if (p.status === 'paused') continue;
    if (p.softDeletedAt || p.purgedAt) continue;
    if (p.stockStatus === 'sold_out') continue;

    // Food & drink whitelist (owner decision B, 2027-01-02): only
    // applied when the client asks for it via `categories=food-and-drink`.
    if (useFoodAndDrinkFilter) {
      const dept = p.departmentId ?? null;
      if (!dept) continue;
      if (!FOOD_AND_DRINK_DEPARTMENT_IDS.includes(dept)) continue;
    }

    // Distance filter + distance calc when geo is in play. Shops
    // without stored coords cannot be proven to be within 5 km and
    // therefore do not qualify for the nearby carousel.
    let distanceKm: number | undefined;
    if (useGeo) {
      const coords = await shopCoordsOf(p.shopUserId);
      if (!coords) continue;
      const km = haversineKm(
        { lat, lon: lng },
        { lat: coords.lat, lon: coords.lng },
      );
      if (!Number.isFinite(km) || km > NEARBY_OFFERS_MAX_KM) continue;
      distanceKm = km;
    }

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
      ...(distanceKm !== undefined ? { distanceKm } : {}),
    });
  }

  // Order: within each shop, highest discount first, newest tiebreak.
  // Then round-robin across shops.
  eligible.sort((a, b) => b.discountPct - a.discountPct);
  const interleaved = interleaveByShop(eligible, limit);

  return NextResponse.json({ offers: interleaved, generatedAt: now.toISOString() });
}
