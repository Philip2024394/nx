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
/**
 * Layout policy (owner directive, sealed): on desktop this page
 * renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
 * chassis is dropped.
 */
import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';
import OffersBackLink from './OffersBackLink';
import { formatPrice } from '@/lib/plans';
import { loadOffers } from '@/lib/promo/offers-loader';

export const dynamic = 'force-dynamic';

export default async function OffersPage() {
  const offers = await loadOffers();

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Offers — mobile preview">
        <div className="px-4 py-6">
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
        </div>
      </PhoneFrame>
    </main>
  );
}
