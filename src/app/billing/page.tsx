/**
 * /billing — owner's billing dashboard. Lists active capabilities,
 * subscriptions, and purchase history; links to Stripe Customer
 * Portal for payment-method / cancellation management.
 */
import Link from 'next/link';
import { BillingHistory } from '@/components/billing/BillingHistory';

export const dynamic = 'force-dynamic';

export default function BillingPage() {
  return (
    <main className="min-h-screen bg-ink-50 py-8 px-4">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl font-bold text-ink-900">Billing</h1>
          <Link href="/checkout" className="text-sm text-brand-700 hover:underline">
            Browse packages →
          </Link>
        </div>
        <p className="mt-1 text-sm text-ink-700">
          Your NEX subscriptions, one-time purchases, and current
          entitlements.
        </p>

        <div className="mt-6">
          <BillingHistory />
        </div>

        <p className="mt-8 text-[11px] text-ink-400 leading-relaxed">
          Payment processing by Stripe. See{' '}
          <Link className="underline" href="/legal/payment-billing">payment &amp; billing information</Link>,{' '}
          <Link className="underline" href="/legal/subscription-terms">subscription terms</Link>,{' '}
          <Link className="underline" href="/legal/cancellation">cancellation policy</Link>,{' '}
          <Link className="underline" href="/legal/refund">refund policy</Link>, or{' '}
          <Link className="underline" href="/support">contact support</Link>.
        </p>
      </div>
    </main>
  );
}
