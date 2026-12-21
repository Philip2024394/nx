/**
 * /checkout/cancel — Stripe return URL on cancelled payment.
 *
 * No billing state changed. The policy-acceptance record remains in
 * place (it's a user intent, not a payment commitment).
 */
import Link from 'next/link';
import { packageByCode } from '@/lib/billing/catalog';

export const dynamic = 'force-dynamic';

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
    <main className="min-h-screen bg-ink-50 py-12 px-4">
      <div className="mx-auto max-w-lg rounded-xl border border-ink-100 bg-white p-6 text-center">
        <h1 className="text-2xl font-bold text-ink-900">Checkout cancelled</h1>
        <p className="mt-2 text-sm text-ink-700">
          No payment was taken{pkg ? ` for ${pkg.name}` : ''}. You can
          try again whenever you&apos;re ready.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {pkg && (
            <Link
              href={`/checkout/${encodeURIComponent(pkg.code)}`}
              className="inline-flex w-full items-center justify-center rounded-md bg-brand-500 text-white py-2 text-sm font-medium hover:bg-brand-600"
            >
              Review package again
            </Link>
          )}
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
