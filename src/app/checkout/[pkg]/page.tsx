/**
 * /checkout/[pkg] — confirm screen.
 *
 * Shows the package name, exact display price, kind (recurring/one-time),
 * billing period, full pre-confirmation disclosures (renewal,
 * cancellation, refund terms), and the policy-acceptance control. On
 * accept the client POSTs to `/api/billing/checkout/session` which
 * records the policy acceptance and redirects to Stripe.
 *
 * This is a server component for the lookup + a client island for
 * the interactive confirm button.
 */
import { notFound } from 'next/navigation';
import PhoneFrame from '@/components/PhoneFrame';
import { packageByCode } from '@/lib/billing/catalog';
import { CAPABILITY_LABELS } from '@/lib/billing/capabilities';
import { CheckoutDisclosures } from '@/components/billing/CheckoutDisclosures';
import { ConfirmCheckoutButton } from '@/components/billing/ConfirmCheckoutButton';
import { resolveDisplayPrice } from '@/lib/server/billing-price';
import { SectionCard } from '@/components/ui/SectionCard';
import Link from 'next/link';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

function formatMinor(amountMinor: number, currency: string): string {
  const major = (amountMinor / 100).toFixed(2);
  const symbol =
    currency === 'GBP' ? '£' :
    currency === 'EUR' ? '€' :
    currency === 'USD' ? '$' : '';
  return `${symbol}${major}`;
}

export const dynamic = 'force-dynamic';

export default async function CheckoutPackagePage({
  params,
}: {
  params: Promise<{ pkg: string }>;
}) {
  const { pkg: pkgCode } = await params;
  const pkg = packageByCode(pkgCode);
  if (!pkg) notFound();

  // Resolve the display price server-side so the amount shown is the
  // authoritative Stripe amount, not the catalogue fallback (which
  // can be a sentinel 0 for packages whose price lives only in
  // Stripe, e.g. NEX Business).
  const price = await resolveDisplayPrice(pkg);
  const priceLabel =
    price.source === 'catalog' && price.amountMinor === 0
      ? 'Price unavailable — configuration pending'
      : formatMinor(price.amountMinor, price.currency);

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Checkout package — mobile preview">
        <div className="px-4 py-8">
        <Link href="/checkout" className="text-sm text-brand-600 hover:underline">
          ← All packages
        </Link>

        <h1 className="mt-3 text-2xl font-bold text-ink-900">{pkg.name}</h1>
        <p className="mt-1 text-sm text-ink-700">{pkg.disclosure.tagline}</p>

        <div className="mt-5">
          <SectionCard title="Package details">
            <div className="flex items-baseline justify-between px-1">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-400">
                  {pkg.kind === 'recurring' ? 'Recurring subscription' : 'One-time purchase'}
                </div>
                <div className="text-2xl font-bold">
                  {priceLabel}
                  {pkg.kind === 'recurring' && price.amountMinor > 0 && (
                    <span className="text-xs text-ink-400 font-normal">
                      {' '}
                      / {pkg.billingPeriod}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right text-[11px] text-ink-400">
                <div>{price.currency}</div>
                <div>{pkg.market.label}</div>
                <div className="mt-1 opacity-70">
                  {price.source === 'stripe' ? 'Live Stripe price' : 'Catalogue (pending Stripe)'}
                </div>
              </div>
            </div>

            <div className="mt-2 text-sm text-ink-700 px-1">
              <div className="text-[11px] uppercase tracking-wider text-ink-400">
                Includes
              </div>
              <ul className="mt-1 list-disc pl-5">
                {pkg.grants.map((g) => (
                  <li key={g}>{CAPABILITY_LABELS[g] ?? g}</li>
                ))}
              </ul>
            </div>
          </SectionCard>
        </div>

        <CheckoutDisclosures pkg={pkg} />

        {pkg.available ? (
          <ConfirmCheckoutButton pkg={pkg} />
        ) : (
          <div className="mt-6 rounded-md bg-ink-100 text-ink-400 py-3 text-center text-sm">
            This package is not available for purchase yet.
          </div>
        )}

        <p className="mt-4 text-[11px] text-ink-400 leading-relaxed">
          Secure payment handled by Stripe. NEX never sees your card
          number, expiry, or CVC. See the{' '}
          <Link href="/legal/payment-billing" className="underline">payment &amp; billing information</Link>,{' '}
          <Link href="/legal/subscription-terms" className="underline">subscription terms</Link>,{' '}
          <Link href="/legal/cancellation" className="underline">cancellation policy</Link>, and{' '}
          <Link href="/legal/refund" className="underline">refund policy</Link>.
        </p>
        </div>
      </PhoneFrame>
    </main>
  );
}
