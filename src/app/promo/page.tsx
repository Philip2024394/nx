/**
 * /promo — NEX Promotions landing surface (owner directive 2026-12-25).
 *
 * Proper NEX destination for current promotions and offers. Reuses the
 * same eligibility pipeline that powers `/offers` (via
 * `@/lib/promo/offers-loader`) so there is a single source of truth for
 * which shop products qualify as a promo.
 *
 * Honesty rules — enforced by the shared loader:
 *   · nothing invented: eligible offers come from paid shops that
 *     opted into public discovery and set a real discount window.
 *   · empty state must be visibly empty and admit no promos are live.
 *
 * This surface exposes NO redemption, no checkout, no discount-code
 * invention. Each card links to the shop's canonical NEX page with the
 * promotional product selected, which is the same journey customers
 * reach from the in-chat discovery strip and `/offers`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';
import { formatPrice } from '@/lib/plans';
import { loadOffers } from '@/lib/promo/offers-loader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Promo · NEX',
  description: 'Current promotions from NEX shops.',
};

const MAX_CARDS = 12;

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default async function PromoLandingPage() {
  const offers = await loadOffers();
  const featured = offers.slice(0, MAX_CARDS);
  const hasMore = offers.length > featured.length;

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Promo — mobile preview">
      <section
        className="relative overflow-hidden border-b border-ink-100 bg-gradient-to-br from-white via-white to-brand-500/5"
        aria-label="Promo landing hero"
      >
        <div className="px-5 py-10 sm:py-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/40 bg-brand-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-700">
            NEX Promo
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-ink-900 sm:text-4xl">
            Promotions from NEX shops
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-600 sm:text-base">
            Live discount windows set by paid NEX shops. We never invent
            promotions — a card appears here only while its shop&apos;s
            promo window is active.
          </p>

          <div className="mt-5 flex flex-wrap gap-2 text-[12px] font-medium">
            <Link
              href="/offers"
              className="rounded-full border border-ink-200 bg-white px-4 py-2 text-ink-700 hover:border-brand-500/60 hover:text-brand-700 transition"
            >
              View full offers grid →
            </Link>
            <Link
              href="/"
              className="rounded-full px-4 py-2 text-ink-500 hover:text-ink-700 transition"
            >
              ← Back to NEX
            </Link>
          </div>
        </div>
      </section>

      <section className="px-5 py-8" aria-label="Current promotions">
        {featured.length === 0 ? (
          <div
            className="rounded-2xl border border-ink-100 bg-white p-8 text-center"
            data-testid="promo-empty-state"
          >
            <h2 className="text-lg font-semibold text-ink-900">
              No promotions are running right now
            </h2>
            <p className="mt-2 text-sm text-ink-500">
              Paid NEX shops can place promotional products here. Check back
              soon — or browse NEX shops directly.
            </p>
            <Link
              href="/alex"
              className="mt-4 inline-block rounded-lg bg-ink-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-ink-800 transition"
            >
              Explore a NEX
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-end justify-between">
              <h2 className="text-lg font-semibold text-ink-900">
                Live now
                <span className="ml-2 text-xs font-normal text-ink-500">
                  {offers.length} promo{offers.length === 1 ? '' : 's'}
                </span>
              </h2>
              {hasMore && (
                <Link
                  href="/offers"
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  See all →
                </Link>
              )}
            </div>
            <ul
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
              aria-label="Promotional products"
              data-testid="promo-grid"
            >
              {featured.map((o) => (
                <li key={o.productId}>
                  <Link
                    href={`/${encodeURIComponent(o.shopUserId)}?product=${encodeURIComponent(o.productId)}`}
                    className="group block overflow-hidden rounded-xl border border-ink-100 bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    aria-label={`${o.name} — ${o.discountPct}% off`}
                  >
                    <div className="relative aspect-square bg-ink-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={o.image}
                        alt={o.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
                      />
                      <span className="absolute bottom-2 left-2 rounded-full bg-[#d4a84a] px-1.5 py-0.5 text-[10px] font-bold leading-none text-ink-900 shadow-sm">
                        -{o.discountPct}%
                      </span>
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[10px] uppercase tracking-wide text-ink-400">
                        {o.category}
                      </div>
                      <div className="line-clamp-1 text-sm font-medium text-ink-700">
                        {o.name}
                      </div>
                      <div className="flex items-baseline gap-1.5 text-xs">
                        <span className="font-semibold text-ink-700">
                          {formatPrice(o.promoPriceMinor, o.currency)}
                        </span>
                        <span className="text-ink-400 line-through">
                          {formatPrice(o.originalPriceMinor, o.currency)}
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-ink-400">
                        {o.shopName}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-8 text-center text-[11px] text-ink-400">
          Promotions are set by individual NEX shops. NEX does not issue
          discount codes.
        </p>
      </section>
      </PhoneFrame>
    </main>
  );
}
