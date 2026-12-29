/**
 * /legal/subscription-terms — plain-language subscription terms.
 *
 * Content is intentionally conservative: anything that depends on an
 * owner commercial-policy decision (grace length, refund window,
 * proration) says the policy is set at the point of purchase and
 * recorded with the transaction reference. Do not promise a window
 * here that the catalogue cannot keep.
 */
import PhoneFrame from '@/components/PhoneFrame';

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function SubscriptionTermsPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Subscription Terms — mobile preview">
        <article className="px-4 py-8 prose prose-sm prose-ink">
        <h1>Subscription Terms</h1>
        <p><em>Last updated: 2026-12-21.</em></p>

        <h2>1. What a NEX subscription is</h2>
        <p>
          A NEX subscription is a recurring paid licence to use a
          specific NEX capability (for example NEX Business + Vault, or
          Auto-translate). The exact capabilities, price, currency, and
          billing frequency are shown on the confirmation screen before
          you pay.
        </p>

        <h2>2. Billing</h2>
        <p>
          Billing is handled by Stripe. We do not receive or store your
          card number. Each renewal is charged automatically using the
          payment method on file. The amount, date, and currency match
          what you accepted on the confirmation screen; price changes
          are notified at least 7 days in advance.
        </p>

        <h2>3. Auto-renewal</h2>
        <p>
          Subscriptions renew automatically at the end of each billing
          period until you cancel. You can cancel at any time from the
          Billing page (which opens the Stripe Customer Portal). You
          will continue to have access until the end of the current
          paid period.
        </p>

        <h2>4. Capability activation</h2>
        <p>
          Capabilities activate only after Stripe confirms the payment.
          A successful payment event triggers the webhook that grants
          the capability on your NEX account. Normal activation time
          is a few seconds; delays beyond five minutes should be
          reported to support with the transaction reference.
        </p>

        <h2>5. Grace &amp; lapsed payment</h2>
        <p>
          If a renewal payment fails, the capability enters a read-only
          grace state for 30 days. During grace you can still view
          previously saved content but cannot add new content (for
          example, no new Vault uploads). Reactivating the subscription
          within the grace period restores full access.
        </p>

        <h2>6. Policy acceptance record</h2>
        <p>
          Every purchase records the policy version shown on screen,
          the NEX transaction reference, and the time of acceptance.
          You can review your acceptances by contacting support with
          the transaction reference.
        </p>

        <h2>7. Changes</h2>
        <p>
          Material changes to these terms will be notified by email and
          require explicit re-acceptance on the next checkout. Existing
          subscriptions continue under the terms they were purchased
          under until renewal.
        </p>
        </article>
      </PhoneFrame>
    </main>
  );
}
