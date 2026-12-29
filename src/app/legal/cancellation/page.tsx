import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function CancellationPolicyPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Cancellation Policy — mobile preview">
        <article className="px-4 py-8 prose prose-sm prose-ink">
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
        </article>
      </PhoneFrame>
    </main>
  );
}
