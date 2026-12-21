/**
 * /checkout — universal catalogue index.
 *
 * Lists every NEX package using the single-source-of-truth catalogue.
 * Items marked `available: false` render as disabled tiles. The actual
 * confirmation screen lives at `/checkout/[pkg]`.
 */
import { PACKAGES } from '@/lib/billing/catalog';
import { PackageCard } from '@/components/billing/PackageCard';

export const dynamic = 'force-dynamic';

export default function CheckoutIndexPage() {
  return (
    <main className="min-h-screen bg-ink-50 py-8 px-4">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold text-ink-900">NEX packages</h1>
        <p className="mt-1 text-sm text-ink-700">
          Choose a package to review the terms and continue to secure
          checkout. Every NEX subscription and one-time purchase goes
          through this one checkout.
        </p>

        <section className="mt-6 space-y-3">
          {PACKAGES.map((pkg) => (
            <PackageCard key={pkg.code} pkg={pkg} />
          ))}
        </section>

        <p className="mt-6 text-[11px] text-ink-400 leading-relaxed">
          Payments are processed by Stripe. Card details never touch
          NEX servers. By continuing you accept the terms shown on the
          next screen; your acceptance is recorded with the policy
          version and your NEX transaction reference.
        </p>
      </div>
    </main>
  );
}
