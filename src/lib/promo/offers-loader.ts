/**
 * Shared loader for the NEX promotions landing surfaces.
 *
 * Previously inlined in `src/app/offers/page.tsx`. Extracted so the new
 * `/promo` landing route can present the same eligibility pipeline
 * without duplicating filter logic (owner directive 2026-12-25).
 *
 * Nothing in this module invents offers. It reads
 * `listPublishedPromotionalProducts` and gates on:
 *   · discount % valid and > 0
 *   · promo window active now
 *   · shop classified as paid_shop
 *   · shop profile visibility public + shop enabled
 */
import {
  listPublishedPromotionalProducts,
  getSubscription,
  getUser,
} from '@/lib/data/store';
import { classifyAccount } from '@/lib/policy/account-class';
import {
  calculatePromoPrice,
  isDiscountPct,
  isPromoActive,
} from '@/lib/promo/pricing';
import {
  interleaveByShop,
  softCategory,
} from '@/lib/promo/carousel-ordering';
import {
  isShopEnabled,
  profileVisibilityOf,
} from '@/lib/account/preferences';
import type { Product } from '@/lib/types';

export interface OfferEntry {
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
  category: string;
}

export async function loadOffers(): Promise<OfferEntry[]> {
  const now = new Date();
  const candidates = await listPublishedPromotionalProducts();

  const paidByShop = new Map<string, boolean>();
  const shopNames = new Map<string, string>();
  const discoverableByShop = new Map<string, boolean>();

  async function isPaidShop(shopUserId: string): Promise<boolean> {
    const cached = paidByShop.get(shopUserId);
    if (cached !== undefined) return cached;
    const sub = await getSubscription(shopUserId);
    const paid = classifyAccount(sub) === 'paid_shop';
    paidByShop.set(shopUserId, paid);
    return paid;
  }
  async function shopNameOf(shopUserId: string): Promise<string> {
    const cached = shopNames.get(shopUserId);
    if (cached !== undefined) return cached;
    const u = await getUser(shopUserId);
    const name = u?.displayName ?? u?.slug ?? 'Shop';
    shopNames.set(shopUserId, name);
    return name;
  }
  async function isDiscoverable(shopUserId: string): Promise<boolean> {
    const cached = discoverableByShop.get(shopUserId);
    if (cached !== undefined) return cached;
    const u = await getUser(shopUserId);
    const ok = !!u && isShopEnabled(u) && profileVisibilityOf(u) === 'public';
    discoverableByShop.set(shopUserId, ok);
    return ok;
  }

  const eligible: OfferEntry[] = [];
  for (const p of candidates) {
    const image = p.images?.[0];
    if (!image) continue;
    const pct = p.discountPct ?? 0;
    if (!isDiscountPct(pct) || pct === 0) continue;
    if (!isPromoActive(p, now)) continue;
    if (!(await isPaidShop(p.shopUserId))) continue;
    if (!(await isDiscoverable(p.shopUserId))) continue;

    const breakdown = calculatePromoPrice(p.priceMinor, pct);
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
      category: softCategory(p),
    });
  }

  eligible.sort((a, b) => b.discountPct - a.discountPct);
  return interleaveByShop(eligible, 200);
}
