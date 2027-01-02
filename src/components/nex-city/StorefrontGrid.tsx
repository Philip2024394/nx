/**
 * StorefrontGrid — the Phase 7 discovery primitive.
 *
 * Owner-sealed shape (2027-01-01):
 *   • A fixed 8-slot grid is the shopping district's entrance. NOT a
 *     scrolling directory. The grid itself is the affordance.
 *   • Each slot is either (a) a REAL approved placement joined to a
 *     REAL NEX user, or (b) an honest "available storefront" empty
 *     slot. We NEVER invent a business to fill the grid.
 *   • Each real slot shows: storefront image (merchant's first product
 *     image or nothing — never a stock image), logo chip, display name,
 *     tagline, product count, and a walking-feet ENTER SHOP indicator.
 *   • ENTER SHOP routes to /nex-city/shop/[businessId] — the canonical
 *     Phase 5 adapter that itself links to the real Sample-2 shop.
 *   • Small companies look as professionally presented as large ones —
 *     the card chrome is uniform; merchants differentiate through
 *     products, service and real feedback (commercial doctrine).
 */
import Link from 'next/link';
import type { StreetStop } from './street-stop';
import EnterShopLink from './EnterShopLink';

export interface StorefrontGridProps {
  /** Real stops, in display order. May be 0..slotCount entries. Extra
   *  entries beyond `slotCount` are dropped (the grid is fixed). */
  stops: StreetStop[];
  /** Grid size. Defaults to 8. Must be a positive integer. */
  slotCount?: number;
  /** Street context — required so ENTER SHOP can write a return-to-
   *  street memory. When omitted, ENTER still works but the shop page
   *  won't show a "Back to street" affordance. */
  districtSlug?: string;
  streetSlug?: string;
}

const DEFAULT_SLOT_COUNT = 8;

export default function StorefrontGrid({
  stops,
  slotCount = DEFAULT_SLOT_COUNT,
  districtSlug,
  streetSlug,
}: StorefrontGridProps) {
  const size = Math.max(1, Math.floor(slotCount));
  const cells: Array<StreetStop | null> = new Array(size).fill(null);
  for (let i = 0; i < Math.min(stops.length, size); i += 1) {
    cells[i] = stops[i]!;
  }

  return (
    <div>
      <ul
        aria-label="Storefront grid"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {cells.map((stop, index) => (
          <li key={stop ? stop.placementId : `empty-${index}`} id={`slot-${index}`}>
            {stop ? (
              <StorefrontCard
                stop={stop}
                slotIndex={index}
                districtSlug={districtSlug}
                streetSlug={streetSlug}
              />
            ) : (
              <EmptyStorefront slotIndex={index} />
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-center text-[10px] uppercase tracking-[0.14em] text-white/55">
        {stops.length} of {size} storefronts filled
      </p>
    </div>
  );
}

function StorefrontCard({
  stop,
  slotIndex,
  districtSlug,
  streetSlug,
}: {
  stop: StreetStop;
  slotIndex: number;
  districtSlug?: string;
  streetSlug?: string;
}) {
  // v3 — entrance URL carries the placementId so a business that appears
  // on more than one street resolves to the EXACT placement, not just
  // "any placement for this business".
  const href = `/nex-city/shop/${stop.businessId}?placementId=${encodeURIComponent(stop.placementId)}`;
  const ariaLabel = `Enter ${stop.name}'s shop (slot ${slotIndex + 1})`;
  const className =
    'group flex h-full flex-col overflow-hidden rounded-2xl bg-black/45 ring-1 ring-white/15 shadow-xl transition hover:ring-orange-300/60';
  const body = <StorefrontCardBody stop={stop} slotIndex={slotIndex} />;

  // When street context is provided, use the client wrapper that writes
  // the return-to-street memory before navigation. Otherwise fall back
  // to a plain server-safe <Link> so the grid still works in non-
  // district surfaces.
  if (districtSlug && streetSlug) {
    return (
      <EnterShopLink
        href={href}
        businessId={stop.businessId}
        placementId={stop.placementId}
        slotIndex={slotIndex}
        districtSlug={districtSlug}
        streetSlug={streetSlug}
        className={className}
        aria-label={ariaLabel}
      >
        {body}
      </EnterShopLink>
    );
  }
  return (
    <Link href={href} className={className} aria-label={ariaLabel}>
      {body}
    </Link>
  );
}

function StorefrontCardBody({
  stop,
  slotIndex,
}: {
  stop: StreetStop;
  slotIndex: number;
}) {
  return (
    <>
      <div className="relative h-24 w-full bg-gradient-to-br from-white/5 to-black/40">
        {stop.storefrontThumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={stop.storefrontThumbUrl}
            alt=""
            className="h-full w-full object-cover opacity-95 transition group-hover:opacity-100"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[9px] uppercase tracking-[0.18em] text-white/55">
            Storefront
          </div>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white/85 ring-1 ring-white/15">
          {slotIndex + 1}
        </span>
      </div>
      <div className="flex items-start gap-2 p-2">
        <div className="h-7 w-7 flex-shrink-0 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
          {stop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={stop.logoUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold leading-tight text-white">
            {stop.name}
          </p>
          {stop.tagline ? (
            <p className="truncate text-[9px] leading-tight text-white/70">
              {stop.tagline}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-white/10 px-2 py-1.5">
        <span className="text-[9px] text-white/60">
          {stop.productCount === 0
            ? 'No products yet'
            : `${stop.productCount} product${stop.productCount === 1 ? '' : 's'}`}
        </span>
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-orange-200">
          <WalkingFeetIcon />
          Enter
        </span>
      </div>
    </>
  );
}

function EmptyStorefront({ slotIndex }: { slotIndex: number }) {
  return (
    <div
      className="flex h-full min-h-[10rem] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-white/15 bg-black/20 p-3 text-center"
      aria-label={`Slot ${slotIndex + 1} is available`}
    >
      <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white/80 ring-1 ring-white/15">
        {slotIndex + 1}
      </span>
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">
        Available
      </p>
      <p className="text-[9px] leading-tight text-white/50">
        NEX HQ is placing a business here
      </p>
    </div>
  );
}

function WalkingFeetIcon() {
  // Minimal walking-feet glyph — signals "step in" without needing a
  // heavyweight icon library.
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M9 4c1.5 0 2.5 1 2.5 2.5S10.5 9 9 9s-2.5-1-2.5-2.5S7.5 4 9 4z" />
      <path d="M8 10l-1 6 2 1 2-5" />
      <path d="M15 15c1 0 2 .5 2 1.5s-1 1.5-2 1.5-2-.5-2-1.5 1-1.5 2-1.5z" />
      <path d="M14 19l-1 2" />
    </svg>
  );
}
