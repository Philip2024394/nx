/**
 * /checkout/success — Stripe return URL on successful payment.
 *
 * Note: this screen does NOT grant entitlement. The webhook is the
 * only writer of billing state + entitlements. We show the recorded
 * NEX transaction reference and link the user to their Billing page
 * where the confirmed purchase will appear once the webhook lands.
 */
import Link from 'next/link';
import { packageByCode } from '@/lib/billing/catalog';

export const dynamic = 'force-dynamic';

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pkgCode = typeof sp.pkg === 'string' ? sp.pkg : '';
  const txn = typeof sp.txn === 'string' ? sp.txn : '';
  const pkg = packageByCode(pkgCode);
  const rawReturn = typeof sp.return === 'string' && sp.return.startsWith('/') ? sp.return : '/billing';
  // Append a marker so the destination surface can re-query its
  // entitlement without relying on the URL to grant access. The
  // marker itself grants nothing — it only triggers a server call.
  const markerSep = rawReturn.includes('?') ? '&' : '?';
  const returnPath = pkgCode
    ? `${rawReturn}${markerSep}checkout=${encodeURIComponent(pkgCode)}`
    : rawReturn;

  return (
    <main className="min-h-screen bg-ink-50 py-12 px-4">
      <div className="mx-auto max-w-lg rounded-xl border border-ink-100 bg-white p-6 text-center">
        <h1 className="text-2xl font-bold text-ink-900">Payment received</h1>
        {pkg && (
          <p className="mt-2 text-sm text-ink-700">
            Thank you for purchasing <strong>{pkg.name}</strong>.
          </p>
        )}
        {txn && (
          <p className="mt-2 text-xs text-ink-400">
            Transaction reference:{' '}
            <span className="font-mono text-ink-700">{txn}</span>
          </p>
        )}
        <p className="mt-4 text-sm text-ink-700">
          Your entitlement is being activated by NEX billing. It
          usually lands within a few seconds. If it does not appear on
          your Billing page within five minutes, contact support with
          the transaction reference above.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link
            href="/billing"
            className="inline-flex w-full items-center justify-center rounded-md bg-brand-500 text-white py-2 text-sm font-medium hover:bg-brand-600"
          >
            View my billing &amp; purchases
          </Link>
          <Link
            href={returnPath}
            className="inline-flex w-full items-center justify-center rounded-md border border-ink-200 text-ink-700 py-2 text-sm font-medium hover:bg-ink-50"
          >
            Back to NEX
          </Link>
        </div>
      </div>
    </main>
  );
}
