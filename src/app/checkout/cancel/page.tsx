/**
 * /checkout/cancel — Stripe return URL on cancelled payment.
 *
 * No billing state changed. The policy-acceptance record remains in
 * place (it's a user intent, not a payment commitment).
 */
import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';
import { packageByCode } from '@/lib/billing/catalog';
import { CTAPillLink } from '@/components/ui/CTAPill';

export const dynamic = 'force-dynamic';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default async function CheckoutCancelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pkgCode = typeof sp.pkg === 'string' ? sp.pkg : '';
  const pkg = packageByCode(pkgCode);
  const returnPath = typeof sp.return === 'string' && sp.return.startsWith('/') ? sp.return : '/checkout';

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Checkout cancelled — mobile preview">
        <div className="px-4 py-12">
          <div className="rounded-xl border border-ink-100 bg-white p-6 text-center">
            <h1 className="text-2xl font-bold text-ink-900">Checkout cancelled</h1>
            <p className="mt-2 text-sm text-ink-700">
              No payment was taken{pkg ? ` for ${pkg.name}` : ''}. You can
              try again whenever you&apos;re ready.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              {pkg && (
                <CTAPillLink
                  href={`/checkout/${encodeURIComponent(pkg.code)}`}
                  className="w-full"
                  compact
                >
                  Review package again
                </CTAPillLink>
              )}
              <Link
                href={returnPath}
                className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-brand-600 font-semibold bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 w-full"
              >
                Back to NEX
              </Link>
            </div>
          </div>
        </div>
      </PhoneFrame>
    </main>
  );
}
