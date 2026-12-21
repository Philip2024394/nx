/**
 * /support — customer support landing. Links to the live-chat or
 * email channel; surfaces the NEX transaction reference the user
 * should include when raising a billing issue.
 */
import Link from 'next/link';

export const dynamic = 'force-static';

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-white py-8 px-4">
      <article className="mx-auto max-w-2xl prose prose-sm prose-ink">
        <h1>Customer Support</h1>
        <p>
          We&apos;re here for billing, account, and product questions.
          Response time is up to three business days.
        </p>

        <h2>For billing or refund questions</h2>
        <p>
          Please include your <strong>NEX transaction reference</strong>
          (format <code>NX-YYYYMMDD-XXXXXX</code>) from the
          success screen or your Billing page. It lets us find the
          exact purchase without needing your card details.
        </p>

        <h2>Contact</h2>
        <ul>
          <li>Email: <code>support@nex.example</code> (address pending final owner-confirmed support channel)</li>
          <li>From the app: tap the NEX chat and type <code>/support</code></li>
        </ul>

        <h2>What to include</h2>
        <ul>
          <li>Your NEX ID</li>
          <li>The NEX transaction reference (if the issue is about a purchase)</li>
          <li>A short description of what happened and what you expected</li>
        </ul>

        <p>
          Shortcuts:{' '}
          <Link className="underline" href="/billing">Billing</Link> ·{' '}
          <Link className="underline" href="/legal/subscription-terms">Subscription Terms</Link> ·{' '}
          <Link className="underline" href="/legal/cancellation">Cancellation</Link> ·{' '}
          <Link className="underline" href="/legal/refund">Refunds</Link> ·{' '}
          <Link className="underline" href="/legal/payment-billing">Payment Info</Link>
        </p>
      </article>
    </main>
  );
}
