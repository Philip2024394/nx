/**
 * NEX City — Source & Dropship destination.
 *
 * Purpose: help entrepreneurs, online retailers and resellers find
 * suppliers they can commercially work with. Owner-sealed 2027-01-01.
 *
 * Eligibility: product must either
 *   • have `dropship.enabled` + `dispatchesDirect` + ≥1 destination, OR
 *   • have `privateLabel.enabled` + `customBrandingAvailable`.
 * See {@link isEligibleForDropship} + {@link isEligibleForPrivateLabel}.
 *
 * Honesty posture (§4 of the master prompt):
 *   • Does NOT claim NEX provides automated dropshipping fulfilment.
 *   • Does NOT pretend a wholesale seller supports dropshipping.
 *   • Missing fields show "Contact supplier" (not fabricated defaults).
 */
import Link from 'next/link';
import DestinationHeader from '@/components/commerce/DestinationHeader';
import ProductCard from '@/components/commerce/ProductCard';
import {
  isEligibleForDropship,
  isEligibleForPrivateLabel,
} from '@/lib/commerce/eligibility';
import { SAMPLE_2_PRODUCTS } from '@/lib/sample-2/catalogue';
import type { Sample2Product } from '@/lib/sample-2/catalogue';

export const dynamic = 'force-dynamic';

export default async function SourceDropshipPage() {
  const catalogue: Sample2Product[] = [...SAMPLE_2_PRODUCTS];
  const products = catalogue.filter(
    (p) => isEligibleForDropship(p) || isEligibleForPrivateLabel(p),
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-gradient-to-b from-neutral-950 via-neutral-900 to-black text-white">
      <DestinationHeader
        title="Source & Dropship"
        subtitle="Suppliers for resellers & entrepreneurs"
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
            <path d="M3 21V9l9-5 9 5v12" />
            <path d="M7 21v-7h10v7" />
          </svg>
        }
      />

      <main className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="mb-3 space-y-2 rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-white/70 ring-1 ring-inset ring-white/10">
          <p>
            Suppliers who genuinely offer dropshipping, reseller
            arrangements, or private-label manufacturing. Each listing
            shows exactly what the supplier supports — NEX does not infer.
          </p>
          <p className="text-white/55">
            NEX does not operate automated dropship fulfilment. Orders
            and arrangements are between you and the supplier.
          </p>
        </div>

        {products.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {products.map((p) => (
              <ProductCard
                key={p.slug}
                product={p}
                destination="source"
              />
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-col gap-2 rounded-2xl bg-white/5 px-3 py-3 ring-1 ring-inset ring-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-200">
            Getting started
          </div>
          <div className="text-[11px] leading-snug text-white/70">
            Message a supplier through NEX Chat to discuss terms —
            destinations, dispatch, reseller pricing, branding.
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
        No dropship or private-label suppliers yet
      </div>
      <p className="mt-1 text-[12px] leading-snug text-white/65">
        Sellers must explicitly configure dropshipping (direct dispatch
        + destinations) or private label (custom branding available) on
        a product for it to appear here.
      </p>
    </div>
  );
}
