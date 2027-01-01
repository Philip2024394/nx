/**
 * NEX City — Wholesale & Bulk destination.
 *
 * Purpose: connect retailers / tradespeople / commercial buyers with
 * manufacturers / wholesalers / distributors. Owner-sealed 2027-01-01.
 *
 * Eligibility: product must have `wholesale.enabled` AND at least one
 * of (MOQ, tiers, acceptsRfq). Never shows a retail-only product.
 * See {@link isEligibleForWholesale}.
 *
 * Honesty posture:
 *   • Quantity tiers are shown verbatim — never interpolated.
 *   • Missing MOQ shows "MOQ on enquiry" (not a fabricated number).
 *   • Missing price shows "Price on request" (not a fabricated price).
 */
import Link from 'next/link';
import DestinationHeader from '@/components/commerce/DestinationHeader';
import ProductCard from '@/components/commerce/ProductCard';
import { filterByDestination } from '@/lib/commerce/eligibility';
import { SAMPLE_2_PRODUCTS } from '@/lib/sample-2/catalogue';
import type { Sample2Product } from '@/lib/sample-2/catalogue';

export const dynamic = 'force-dynamic';

export default async function WholesalePage() {
  const catalogue: Sample2Product[] = [...SAMPLE_2_PRODUCTS];
  const wholesalePass = filterByDestination('wholesale');
  const products = catalogue.filter(wholesalePass);

  return (
    <div className="relative flex h-full w-full flex-col bg-gradient-to-b from-neutral-950 via-neutral-900 to-black text-white">
      <DestinationHeader
        title="Wholesale & Bulk"
        subtitle="Trade pricing from suppliers & manufacturers"
        icon={
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M16 16l-4 2-4-2V8l4-2 4 2z" />
            <path d="M12 10v8" />
            <path d="M8 8l4 2 4-2" />
          </svg>
        }
      />

      <main className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="mb-3 rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-white/70 ring-1 ring-inset ring-white/10">
          Only products explicitly configured by the seller for
          wholesale / bulk sale appear here. Not every NEX shop offers
          wholesale — by design.
        </div>

        {products.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {products.map((p) => (
              <ProductCard
                key={p.slug}
                product={p}
                destination="wholesale"
              />
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-col gap-2 rounded-2xl bg-white/5 px-3 py-3 ring-1 ring-inset ring-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-200">
            Not finding what you need?
          </div>
          <div className="text-[11px] leading-snug text-white/70">
            Message a supplier directly through NEX Chat to request a
            quotation — no hidden fees, no middleman.
          </div>
          <Link
            href="/nex-directory"
            className="self-start rounded-full bg-orange-500 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 hover:brightness-110"
          >
            Browse suppliers
          </Link>
        </div>
      </main>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl bg-white/5 p-5 text-center ring-1 ring-inset ring-white/10">
      <div className="text-sm font-semibold text-white">
        No wholesale products yet
      </div>
      <p className="mt-1 text-[12px] leading-snug text-white/65">
        When a NEX manufacturer or distributor configures wholesale
        pricing on a product, it appears here. Sample preview shown
        without wholesale pricing — sellers have not opted in.
      </p>
    </div>
  );
}
