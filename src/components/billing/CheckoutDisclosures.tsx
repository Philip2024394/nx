/**
 * CheckoutDisclosures — pre-confirmation block.
 *
 * Renders the renewal / cancellation / refund copy for a package.
 * Displayed on the confirm screen BEFORE the policy-acceptance
 * checkbox. Copy comes from the catalogue entry so there's one place
 * to edit (and a policy version to bump) when terms change.
 */
import type { Package } from '@/lib/billing/catalog';

export function CheckoutDisclosures({ pkg }: { pkg: Package }) {
  const d = pkg.disclosure;
  return (
    <div className="mt-4 rounded-lg border border-ink-100 bg-white p-4 text-sm text-ink-700 space-y-3">
      <ul className="list-disc pl-5 space-y-1">
        {d.bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      {d.renewalCopy && (
        <p>
          <span className="font-semibold">Auto-renewal:</span> {d.renewalCopy}
        </p>
      )}
      <p>
        <span className="font-semibold">Cancellation:</span> {d.cancellationCopy}
      </p>
      <p>
        <span className="font-semibold">Refunds:</span> {d.refundCopy}
      </p>
      <p className="text-[11px] text-ink-400 leading-relaxed">
        Policy version <span className="font-mono">{d.policyVersion}</span>.
        Your acceptance is recorded with this version and your NEX
        transaction reference on confirmation.
      </p>
    </div>
  );
}
