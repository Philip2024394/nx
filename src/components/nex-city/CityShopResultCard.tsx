/**
 * NEX City — shared Experience-A product-grid card.
 *
 * Sealed 2027-01-02 (owner directive: "the customer should never feel
 * they have entered a different marketplace when switching
 * experiences"). The same card renders on:
 *
 *   • `/nex-city/search` (Experience A — results for a query)
 *   • `/nex-city/retail`, `/wholesale`, `/source` (Experience A —
 *     channel homepage feed)
 *
 * Contract:
 *   • Hero = first matching product's image, else storefront asset,
 *     else gradient fallback. Never fabricated.
 *   • Open / closed / unknown badge — top-left. Never lies.
 *   • Availability chip bottom-left — channel-appropriate (stock for
 *     retail, MOQ for wholesale, dispatch destination for source).
 *   • Product name (top product) is the primary text. Business name
 *     is the second line.
 *   • Price is channel-appropriate: retail price, wholesale tier
 *     unit price, or reseller price. Never invented — "Price on
 *     request" when seller didn't declare.
 *   • Distance chip (km) on the right, only when placement has real
 *     coordinates AND the visitor has granted geolocation.
 *   • Clicking routes to the business entrance (external shop link or
 *     `/:slug`).
 */
import Link from 'next/link';
import DistanceLabel from './DistanceLabel';
import type { CityHitRow } from '@/lib/nex-city/hit-row';
import type { CommercialDestination } from '@/lib/commerce/eligibility';
import {
  displayAvailabilityForChannel,
  displayPriceForChannel,
} from '@/lib/nex-city/channel-display';

export interface CityShopResultCardProps {
  row: CityHitRow;
  /** Active channel — controls price + availability copy. Null = unfiltered. */
  channel: CommercialDestination | null;
}

export default function CityShopResultCard({
  row,
  channel,
}: CityShopResultCardProps) {
  const { hit, shopFrontUrl, openStatus, entranceHref } = row;
  const displayName = hit.business?.displayName ?? 'NEX merchant';
  const topProduct = hit.matchingProducts[0] ?? null;
  const priceCopy = topProduct
    ? displayPriceForChannel(topProduct, channel ?? undefined)
    : null;
  const availabilityCopy = topProduct
    ? displayAvailabilityForChannel(topProduct, channel ?? undefined)
    : null;
  const heroUrl = topProduct?.imageUrl ?? shopFrontUrl;

  return (
    <Link
      href={entranceHref}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-black/55 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        {heroUrl ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04]"
            style={{
              backgroundImage: `url(${heroUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/25 via-rose-500/10 to-transparent" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent"
        />
        <div className="absolute left-2 top-2">
          <OpenBadge status={openStatus} />
        </div>
        {hit.isDemoOnly && (
          <div className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/80 ring-1 ring-inset ring-white/20">
            Demo
          </div>
        )}
        {availabilityCopy && (
          <div className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/90 ring-1 ring-inset ring-white/20">
            {availabilityCopy}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 px-3 py-2">
        {topProduct && (
          <p className="line-clamp-2 min-h-[2.2em] text-[12px] font-bold leading-tight text-white">
            {topProduct.name}
          </p>
        )}
        <p className="truncate text-[10.5px] text-white/65">
          {displayName}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-orange-300">
            {priceCopy ?? '—'}
          </span>
          <DistanceLabel
            lat={hit.placement.realLatitude}
            lon={hit.placement.realLongitude}
          />
        </div>
      </div>
    </Link>
  );
}

function OpenBadge({
  status,
}: {
  status: 'open' | 'closed' | 'unknown';
}) {
  if (status === 'open') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-white/25">
        <Dot /> Open
      </span>
    );
  }
  if (status === 'closed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-white/25">
        <Dot /> Closed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/75 ring-1 ring-inset ring-white/20">
      Hours unknown
    </span>
  );
}

function Dot() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-1.5 w-1.5 rounded-full bg-white"
    />
  );
}
