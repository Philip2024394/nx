/**
 * /legal/refund — plain-language refund policy.
 *
 * Chrome owner directive 2026-12-30: use LegalPageShell so the page
 * matches the Settings-hub theme (identity header + wallpaper +
 * orange-rimmed cream card).
 */
import Link from 'next/link';
import LegalPageShell from '@/components/legal/LegalPageShell';

export const dynamic = 'force-dynamic';

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Refund policy"
      subtitle="Read our refund policy."
      data-testid="refund-page"
    >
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
    </LegalPageShell>
  );
}
