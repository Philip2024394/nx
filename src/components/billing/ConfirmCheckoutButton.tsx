'use client';

/**
 * ConfirmCheckoutButton — client island that:
 *   1. Requires the user to tick the policy-acceptance checkbox.
 *   2. Submits `{ packageCode, policyAccepted, policyVersion }` to
 *      `/api/billing/checkout/session`.
 *   3. Redirects to the Stripe-hosted URL in the response.
 *
 * On error, surfaces a short reason and leaves the user on the
 * confirm screen. `no_session` (401) routes to `/claim`.
 */
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Package } from '@/lib/billing/catalog';

export function ConfirmCheckoutButton({ pkg }: { pkg: Package }) {
  const router = useRouter();
  const search = useSearchParams();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onConfirm = async () => {
    if (!accepted || busy) return;
    setBusy(true);
    setError(null);

    const returnPath = search.get('return') ?? '/billing';
    const res = await fetch('/api/billing/checkout/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        packageCode: pkg.code,
        policyAccepted: true,
        policyVersion: pkg.disclosure.policyVersion,
        returnPath,
      }),
    });

    if (res.status === 401) {
      router.push(`/claim?return=/checkout/${encodeURIComponent(pkg.code)}`);
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      setError(body?.error ?? 'checkout_failed');
      return;
    }
    if (typeof body.url === 'string') {
      window.location.href = body.url;
      return;
    }
    setBusy(false);
    setError('missing_redirect_url');
  };

  return (
    <div className="mt-5 space-y-3">
      <label className="flex items-start gap-2 text-sm text-ink-700 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          I have read the terms shown above and accept them for this
          purchase. I understand that{' '}
          {pkg.kind === 'recurring'
            ? 'the subscription renews automatically until I cancel it.'
            : 'this is a one-time purchase and does not renew.'}
        </span>
      </label>
      <button
        type="button"
        disabled={!accepted || busy}
        onClick={onConfirm}
        className="w-full inline-flex items-center justify-center rounded-md bg-brand-500 text-white py-3 text-sm font-semibold hover:bg-brand-600 disabled:bg-ink-200 disabled:text-ink-400 disabled:cursor-not-allowed"
      >
        {busy ? 'Redirecting to Stripe…' : 'Continue to secure payment'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error === 'policy_not_accepted'
            ? 'Please accept the terms to continue.'
            : error === 'package_unavailable'
            ? 'This package is not available for purchase yet.'
            : error === 'rate_limited'
            ? 'Too many attempts — please wait a minute and try again.'
            : `Could not start checkout (${error}).`}
        </p>
      )}
    </div>
  );
}
