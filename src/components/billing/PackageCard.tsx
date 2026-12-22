/**
 * PackageCard — catalogue-driven package tile. Clicking the primary
 * action routes to `/checkout/<packageCode>` where the user sees the
 * disclosures, accepts the policy version, and is forwarded to
 * Stripe.
 */
import Link from 'next/link';
import type { Package } from '@/lib/billing/catalog';
import { formatPackagePrice } from '@/lib/billing/catalog';

export function PackageCard({ pkg }: { pkg: Package }) {
  const disabled = !pkg.available;
  return (
    <div className="rounded-xl border border-ink-100 p-4 bg-white">
      <div className="flex items-baseline justify-between gap-2">
        {/* h2 — this card sits directly under a page-level h1 on
            /checkout (index). Was previously h3, which tripped the
            heading-order rule by skipping h2. */}
        <h2 className="font-semibold text-ink-900">{pkg.name}</h2>
        <div className="text-right">
          <div className="text-xl font-bold">{formatPackagePrice(pkg)}</div>
          <div className="text-[11px] text-ink-400">
            {pkg.kind === 'recurring' ? `per ${pkg.billingPeriod}` : 'one-time'}
          </div>
        </div>
      </div>
      <p className="mt-1 text-sm text-ink-700">{pkg.disclosure.tagline}</p>
      <p className="mt-1 text-[11px] text-ink-400">
        {pkg.market.label}
      </p>
      {disabled ? (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-ink-100 text-ink-400 py-2 text-sm font-medium cursor-not-allowed"
        >
          Not available yet
        </button>
      ) : (
        <Link
          href={`/checkout/${encodeURIComponent(pkg.code)}`}
          className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-brand-500 text-white py-2 text-sm font-medium hover:bg-brand-600"
        >
          Review &amp; continue
        </Link>
      )}
    </div>
  );
}
