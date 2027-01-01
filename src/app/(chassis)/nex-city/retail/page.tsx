/**
 * NEX City — Shop Retail destination.
 *
 * Purpose: discover individual-purchase products across NEX shops.
 * Owner-sealed 2027-01-01 (Master Commercial Discovery Build).
 *
 * Data source today: the shared Sample 2 effective catalogue (owner
 * products first, static scaffolder fallback when empty). When other
 * shops graduate off the static catalogue this page reads them all
 * through the same eligibility filter.
 *
 * Honesty posture:
 *   • Static fallback is labelled "Sample preview" so the visitor
 *     knows these are the sample scaffolder tool-belts until a real
 *     NEX shop uploads products.
 *   • Products with `retail.enabled = false` are hidden — no silent
 *     inclusion of trade-only lines.
 */
import Link from 'next/link';
import DestinationHeader from '@/components/commerce/DestinationHeader';
import ProductCard from '@/components/commerce/ProductCard';
import { filterByDestination } from '@/lib/commerce/eligibility';
import { SAMPLE_2_PRODUCTS } from '@/lib/sample-2/catalogue';
import type { Sample2Product } from '@/lib/sample-2/catalogue';

export const dynamic = 'force-dynamic';

export default async function ShopRetailPage() {
  // Sample 2 owner products live in localStorage (browser only), so
  // the server render uses the static catalogue as a baseline. The
  // page is client-rehydratable; owner-authored products are merged
  // in on the client (future slice — Phase 2).
  const catalogue: Sample2Product[] = [...SAMPLE_2_PRODUCTS];
  const retailPass = filterByDestination('retail');
  const products = catalogue.filter(retailPass);

  return (
    <div className="relative flex h-full w-full flex-col bg-gradient-to-b from-neutral-950 via-neutral-900 to-black text-white">
      <DestinationHeader
        title="Shop Retail"
        subtitle="Individual products from NEX shops"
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
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        }
      />

      <main className="flex-1 overflow-y-auto px-4 pb-6">
        {/* Honest source banner */}
        <div className="mb-3 rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-white/70 ring-1 ring-inset ring-white/10">
          Sample preview — Sample 2 scaffolder tool-belts. When NEX shops
          upload retail-enabled products, they appear here automatically.
        </div>

        {products.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {products.map((p) => (
              <ProductCard
                key={p.slug}
                product={p}
                destination="retail"
              />
            ))}
          </ul>
        )}

        <div className="mt-6 flex items-center justify-between rounded-2xl bg-white/5 px-3 py-3 ring-1 ring-inset ring-white/10">
          <div className="text-[11px] leading-snug text-white/70">
            Looking for a specific shop?
          </div>
          <Link
            href="/nex-directory"
            className="rounded-full bg-orange-500 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 hover:brightness-110"
          >
            Open Directory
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
        No retail products yet
      </div>
      <p className="mt-1 text-[12px] leading-snug text-white/65">
        When a NEX shop opens and publishes retail-enabled products, they
        land here automatically.
      </p>
    </div>
  );
}
