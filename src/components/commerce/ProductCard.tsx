/**
 * ProductCard — commercial-aware product card.
 *
 * Renders a Sample2Product tile with a destination-specific body:
 *   • retail    → retail price + stock state
 *   • wholesale → MOQ / first tier / "Request quote" fallback
 *   • source    → dropship destinations + "Contact supplier" fallback
 *
 * Owner-sealed 2027-01-01 honesty rules:
 *   • Never fabricates a wholesale tier, a dispatch time, or a reseller
 *     price when the seller has not provided one. Uses "Price on
 *     request" / "Contact for MOQ" instead.
 *   • Card always links to the real Sample 2 product detail page, so
 *     no destination can show a "phantom" product that doesn't actually
 *     exist in the shop.
 */
import Link from 'next/link';
import type { Sample2Product } from '@/lib/sample-2/catalogue';
import {
  formatSample2Price,
  panelBackground,
} from '@/lib/sample-2/catalogue';
import { resolveCommercialModes } from '@/lib/commerce/eligibility';
import type { CommercialDestination } from '@/lib/commerce/eligibility';

export interface ProductCardProps {
  product: Sample2Product;
  destination: CommercialDestination;
  /**
   * Shop slug used to build the detail link. Defaults to 'sample-2' as
   * the only shop wired to the shared catalogue today.
   */
  shopSlug?: string;
}

export default function ProductCard({
  product,
  destination,
  shopSlug = 'sample-2',
}: ProductCardProps) {
  const modes = resolveCommercialModes(product);
  const href = `/link-page/${shopSlug}/products/${product.slug}`;

  return (
    <li>
      <Link
        href={href}
        className="group block overflow-hidden rounded-2xl bg-black/55 ring-1 ring-orange-400/30 backdrop-blur-sm transition hover:ring-orange-300/60"
      >
        {/* Photo / gradient panel */}
        <div
          className="relative aspect-[4/3] w-full"
          style={{ background: panelBackground(product.gradient) }}
        >
          {product.imageDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageDataUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : null}
        </div>

        <div className="p-3">
          <div className="truncate text-[13px] font-semibold leading-tight text-white">
            {product.name}
          </div>
          <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/65">
            {product.tagline}
          </div>

          <div className="mt-2 text-[11px] leading-tight">
            {destination === 'retail' && (
              <RetailBody product={product} />
            )}
            {destination === 'wholesale' && (
              <WholesaleBody product={product} modes={modes} />
            )}
            {destination === 'source' && (
              <SourceBody product={product} modes={modes} />
            )}
            {destination === 'find-local' && (
              <RetailBody product={product} />
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

function RetailBody({ product }: { product: Sample2Product }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-[14px] font-bold text-orange-300">
        {formatSample2Price(product.priceMinor)}
      </span>
      <span className="text-[10px] uppercase tracking-wide text-white/55">
        {stockChip(product.stock)}
      </span>
    </div>
  );
}

function stockChip(stock: Sample2Product['stock']): string {
  switch (stock) {
    case 'in_stock':
      return 'In stock';
    case 'low_stock':
      return 'Low stock';
    case 'made_to_order':
      return 'Made to order';
  }
}

function WholesaleBody({
  product,
  modes,
}: {
  product: Sample2Product;
  modes: ReturnType<typeof resolveCommercialModes>;
}) {
  const w = modes.wholesale;
  if (!w || !w.enabled) {
    // Shouldn't happen — this body is only rendered when the eligibility
    // predicate returned true — but guard defensively.
    return (
      <span className="text-white/60">Retail · {formatSample2Price(product.priceMinor)}</span>
    );
  }
  const firstTier = w.tiers[0] ?? null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-orange-300">
          {firstTier
            ? `${formatSample2Price(firstTier.unitPriceMinor)}/unit`
            : 'Price on request'}
        </span>
        <span className="text-[10px] uppercase tracking-wide text-white/55">
          {w.moq ? `MOQ ${w.moq}` : 'MOQ on enquiry'}
        </span>
      </div>
      {w.packNote && (
        <div className="truncate text-white/55">{w.packNote}</div>
      )}
      {w.leadTime && (
        <div className="truncate text-white/55">Lead · {w.leadTime}</div>
      )}
    </div>
  );
}

function SourceBody({
  product: _product,
  modes,
}: {
  product: Sample2Product;
  modes: ReturnType<typeof resolveCommercialModes>;
}) {
  const d = modes.dropship;
  const pl = modes.privateLabel;
  const badges: string[] = [];
  if (d && d.enabled && d.dispatchesDirect && d.destinations.length > 0) {
    badges.push('Dropship');
  }
  if (pl && pl.enabled && pl.customBrandingAvailable) {
    badges.push('Private label');
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1">
        {badges.map((b) => (
          <span
            key={b}
            className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-200"
          >
            {b}
          </span>
        ))}
      </div>
      {d && d.dispatchesDirect && d.destinations.length > 0 && (
        <div className="truncate text-white/60">
          Ships to {d.destinations.slice(0, 3).join(', ')}
          {d.destinations.length > 3 ? ` +${d.destinations.length - 3}` : ''}
        </div>
      )}
      {d && d.resellerPriceMinor !== null && (
        <div className="text-white/60">
          Reseller · {formatSample2Price(d.resellerPriceMinor)}
        </div>
      )}
    </div>
  );
}
