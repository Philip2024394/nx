/**
 * /offers — "View all" destination for the in-chat shop discovery strip.
 *
 * The chat carousel is intentionally short (round-robin, limit ~24).
 * This page is the full list a shopper lands on when they tap
 * "View all" in the chat-shop discovery panel.
 *
 * Fetching: we call the same eligibility pipeline as /api/promotions
 * directly (not via HTTP) to avoid a redundant same-origin fetch.
 * Rendering: server component, so the grid is in the first HTML
 * payload — fast first paint on a mobile phone that may have just
 * come back from the chat screen.
 *
 * Empty state: if no shop currently qualifies, the page says so
 * clearly instead of rendering an empty grid. Owner directive:
 * "it must show even if we have no shops yet" — i.e. the entry
 * point from chat still has to work; this page is the honest
 * landing for that case.
 */
import Link from 'next/link';
import { listPublishedPromotionalProducts, getSubscription, getUser } from '@/lib/data/store';
import OffersBackLink from './OffersBackLink';
import { classifyAccount } from '@/lib/policy/account-class';
import { calculatePromoPrice, isDiscountPct, isPromoActive } from '@/lib/promo/pricing';
import { interleaveByShop, softCategory } from '@/lib/promo/carousel-ordering';
import { formatPrice } from '@/lib/plans';
import { isShopEnabled, profileVisibilityOf } from '@/lib/account/preferences';
import type { Product } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface OfferEntry {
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

async function loadOffers(): Promise<OfferEntry[]> {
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
  // Public-directory discoverability (owner-sealed 2026-12-22):
  //   Shop OFF           → not discoverable
  //   profileVisibility  → 'public' required (contacts/hidden hidden)
  // Offers is an anonymous directory surface, so "contacts-only"
  // profiles cannot appear here — we have no visitor identity to
  // check against.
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

export default async function OffersPage() {
  const offers = await loadOffers();

  return (
    <main className="min-h-screen max-w-2xl mx-auto bg-white/60 backdrop-blur-sm px-4 py-6">
      <div className="flex items-center gap-3 mb-4">
        <OffersBackLink />
        <div>
          <h1 className="text-xl font-bold tracking-tight">Offers from NEX shops</h1>
          <p className="text-xs text-ink-400">Current promotions from paid shops on NEX.</p>
        </div>
      </div>

      {offers.length === 0 ? (
        <div className="mt-10 text-center text-sm text-ink-400">
          <p>No offers are running right now.</p>
          <p className="mt-1 text-[11px]">Paid NEX shops can place discounted products here.</p>
        </div>
      ) : (
        <ul
          className="grid grid-cols-2 sm:grid-cols-3 gap-3"
          aria-label="Promotional products"
        >
          {offers.map((o) => (
            <li key={o.productId}>
              <Link
                href={`/${encodeURIComponent(o.shopUserId)}?product=${encodeURIComponent(o.productId)}`}
                className="group block rounded-xl overflow-hidden bg-white border border-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                aria-label={`${o.name} — ${o.discountPct}% off`}
              >
                <div className="relative aspect-square bg-ink-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={o.image}
                    alt={o.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200 motion-reduce:transition-none"
                  />
                  <span className="absolute bottom-2 left-2 text-[10px] font-bold text-ink-900 bg-[#d4a84a] rounded-full px-1.5 py-0.5 shadow-sm leading-none">
                    -{o.discountPct}%
                  </span>
                </div>
                <div className="p-2">
                  <div className="text-[10px] text-ink-400 uppercase tracking-wide truncate">{o.category}</div>
                  <div className="text-sm font-medium text-ink-700 line-clamp-1">{o.name}</div>
                  <div className="text-xs flex items-baseline gap-1.5">
                    <span className="text-ink-700 font-semibold">
                      {formatPrice(o.promoPriceMinor, o.currency)}
                    </span>
                    <span className="text-ink-400 line-through">
                      {formatPrice(o.originalPriceMinor, o.currency)}
                    </span>
                  </div>
                  <div className="text-[10px] text-ink-400 truncate">{o.shopName}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
