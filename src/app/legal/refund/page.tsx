import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function RefundPolicyPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Refund Policy — mobile preview">
        <article className="px-4 py-8 prose prose-sm prose-ink">
        <h1>Refund Policy</h1>
        <p><em>Last updated: 2026-12-21.</em></p>

        <p>
          The specific refund window and eligibility criteria for each
          NEX package are still being finalised. Until those are
          confirmed, no non-refundable terms are implied: refund
          requests are reviewed on a case-by-case basis by support.
        </p>

        <h2>Requesting a refund</h2>
        <ol>
          <li>Open <Link href="/support">/support</Link>.</li>
          <li>Provide your NEX transaction reference (shown on
              the success screen and in the purchase history).</li>
          <li>Explain the reason for the refund request.</li>
        </ol>
        <p>
          We aim to respond within three business days.
        </p>

        <h2>If a refund is granted</h2>
        <ul>
          <li>For subscriptions, the refunded amount returns to the
              original payment method. The associated capability is
              revoked once Stripe confirms the refund.</li>
          <li>For one-time purchases, if any delivery has already
              been performed (for example Door Knocker doors already
              knocked), the refund is calculated on the undelivered
              portion of the purchase.</li>
        </ul>

        <h2>Statutory rights</h2>
        <p>
          Nothing in this policy limits your statutory consumer
          rights in your jurisdiction. If local law provides a longer
          refund window or stricter protection, that law applies.
        </p>
        </article>
      </PhoneFrame>
    </main>
  );
}
