/**
 * /legal/cancellation — plain-language cancellation policy.
 *
 * Chrome owner directive 2026-12-30: use LegalPageShell so the page
 * matches the Settings-hub theme (identity header + wallpaper +
 * orange-rimmed cream card).
 */
import Link from 'next/link';
import LegalPageShell from '@/components/legal/LegalPageShell';

export const dynamic = 'force-dynamic';

export default function CancellationPolicyPage() {
  return (
    <LegalPageShell
      title="Cancellation policy"
      subtitle="How to cancel your subscription."
      data-testid="cancellation-page"
    >
      <h1>Cancellation Policy</h1>
      <p><em>Last updated: 2026-12-21.</em></p>

      <h2>Recurring subscriptions</h2>
      <p>
        You can cancel any NEX subscription at any time from your
        Billing page, which opens the Stripe Customer Portal. The
        cancellation takes effect at the end of the current paid
        period. You retain full access until that date; you will
        not be billed again. There is no cancellation fee.
      </p>

      <h2>One-time purchases</h2>
      <p>
        One-time purchases (for example Door Knocker packages)
        cannot be &quot;cancelled&quot; after delivery has begun because the
        work is performed immediately. If you want to stop a
        campaign that has already started, contact support —
        refunds are considered under the Refund Policy on a
        case-by-case basis.
      </p>

      <h2>Grace after cancellation</h2>
      <p>
        When a subscription is cancelled or a renewal fails, the
        associated capability enters a 30-day read-only grace state.
        Previously stored content (for example Vault media) remains
        available to view and download during grace. Reactivating
        the subscription during grace restores full access with no
        data loss.
      </p>

      <h2>How to cancel</h2>
      <ol>
        <li>Open <Link href="/billing">your Billing page</Link>.</li>
        <li>Click <strong>Manage in Stripe</strong>.</li>
        <li>Select the subscription and choose <strong>Cancel</strong>.</li>
        <li>Keep the confirmation email — it is your cancellation record.</li>
      </ol>
    </LegalPageShell>
  );
}
