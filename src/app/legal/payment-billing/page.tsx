import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function PaymentBillingPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Payment & Billing — mobile preview">
        <article className="px-4 py-8 prose prose-sm prose-ink">
        <h1>Payment &amp; Billing Information</h1>
        <p><em>Last updated: 2026-12-21.</em></p>

        <h2>Payment processor</h2>
        <p>
          NEX uses <strong>Stripe Payments Europe, Limited</strong>
          (Ireland) as its payment processor. Your card details are
          collected directly by Stripe&apos;s hosted checkout and
          never touch NEX servers. NEX sees only the last four digits
          of the card and the payment status.
        </p>

        <h2>Merchant</h2>
        <p>
          Charges appear on your card statement under the NEX
          merchant descriptor configured in our Stripe account
          (&quot;nexchat&quot;). The merchant of record is the owner
          sole-trader business operating NEX.
        </p>

        <h2>Currencies</h2>
        <p>
          NEX packages are priced in the currency shown on the
          catalogue entry (GBP, EUR, or USD). Your bank may apply a
          foreign-exchange fee if you pay in a different currency.
        </p>

        <h2>Tax</h2>
        <p>
          Tax treatment (including VAT in the UK/EU and local
          consumption taxes in Asia) is applied in accordance with
          Stripe&apos;s tax configuration for the sole-trader account.
          Any tax charged appears as a separate line on the Stripe
          receipt. The full approved tax configuration is an open
          owner decision and will be published here once confirmed.
        </p>

        <h2>Receipts</h2>
        <p>
          Stripe emails a receipt for every successful charge.
          Receipts are also available in the Billing page (Stripe
          Customer Portal link).
        </p>

        <h2>Chargebacks</h2>
        <p>
          If you do not recognise a NEX charge, please contact{' '}
          <Link href="/support">support</Link> before raising a chargeback.
          Chargebacks initiated without contacting support first may
          result in temporary suspension of the associated NEX
          capabilities while the dispute is resolved.
        </p>
        </article>
      </PhoneFrame>
    </main>
  );
}
