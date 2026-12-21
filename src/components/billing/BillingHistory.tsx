'use client';

/**
 * BillingHistory — client island that loads
 * `/api/billing/history` and renders:
 *   - Active capabilities
 *   - Subscriptions (with "Manage" → Stripe Customer Portal)
 *   - Purchases ledger
 *
 * No local state mutation of billing records; this is a read-only
 * display + a single "Manage" call to `/api/billing/portal`.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Grant = {
  capabilityCode: string;
  capabilityLabel: string;
  source: string;
  sourceRef: string;
  state: 'active' | 'grace' | 'expired' | 'revoked';
  activeUntil: string | null;
  graceUntil: string | null;
  updatedAt: string;
};

type Subscription = {
  id: string;
  planCode: string;
  status: string;
  currentPeriodEnd: string | null;
  expiredAt: string | null;
  updatedAt: string;
};

type Purchase = {
  id: string;
  packageCode: string;
  name: string;
  amountMinor: number;
  currency: string;
  displayAmount: string;
  status: string;
  transactionReference: string | null;
  createdAt: string;
};

type HistoryResponse = {
  purchases: Purchase[];
  subscriptions: Subscription[];
  grants: Grant[];
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function BillingHistory() {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/billing/history', { credentials: 'same-origin' });
      if (cancelled) return;
      if (res.status === 401) {
        window.location.href = '/claim?return=/billing';
        return;
      }
      if (!res.ok) {
        setLoadError('load_failed');
        return;
      }
      const body = (await res.json()) as HistoryResponse;
      setData(body);
    })();
    return () => { cancelled = true; };
  }, []);

  const onManage = async () => {
    if (portalBusy) return;
    setPortalBusy(true);
    const res = await fetch('/api/billing/portal', { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    if (res.ok && typeof body.url === 'string') {
      window.location.href = body.url;
      return;
    }
    setPortalBusy(false);
  };

  if (loadError) {
    return <p className="text-sm text-red-600">Could not load billing history.</p>;
  }
  if (!data) {
    return <p className="text-sm text-ink-400">Loading…</p>;
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Active capabilities
        </h2>
        {data.grants.length === 0 ? (
          <p className="mt-2 text-sm text-ink-400">
            No active entitlements. Visit <Link className="underline" href="/checkout">/checkout</Link> to purchase a package.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.grants.map((g) => (
              <li key={`${g.capabilityCode}:${g.sourceRef}`} className="rounded-lg border border-ink-100 p-3 text-sm">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{g.capabilityLabel}</span>
                  <span className={
                    g.state === 'active' ? 'text-green-700' :
                    g.state === 'grace' ? 'text-amber-700' :
                    'text-ink-400'
                  }>
                    {g.state}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-ink-400">
                  Source: {g.source}
                  {g.activeUntil && ` · active until ${formatDate(g.activeUntil)}`}
                  {g.graceUntil && ` · grace until ${formatDate(g.graceUntil)}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
            Subscriptions
          </h2>
          {data.subscriptions.length > 0 && (
            <button
              type="button"
              disabled={portalBusy}
              onClick={onManage}
              className="text-xs text-brand-600 hover:underline disabled:text-ink-400"
            >
              {portalBusy ? 'Opening…' : 'Manage in Stripe →'}
            </button>
          )}
        </div>
        {data.subscriptions.length === 0 ? (
          <p className="mt-2 text-sm text-ink-400">No subscriptions on file.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.subscriptions.map((s) => (
              <li key={s.id} className="rounded-lg border border-ink-100 p-3 text-sm">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-xs text-ink-700">{s.id}</span>
                  <span>{s.status}</span>
                </div>
                <div className="mt-1 text-[11px] text-ink-400">
                  {s.currentPeriodEnd && `Renews ${formatDate(s.currentPeriodEnd)}`}
                  {s.expiredAt && ` · expired ${formatDate(s.expiredAt)}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Purchase history
        </h2>
        {data.purchases.length === 0 ? (
          <p className="mt-2 text-sm text-ink-400">No purchases yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.purchases.map((p) => (
              <li key={p.id} className="rounded-lg border border-ink-100 p-3 text-sm">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="font-semibold">{p.name}</div>
                    {p.transactionReference && (
                      <div className="text-[11px] text-ink-400 font-mono">{p.transactionReference}</div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{p.displayAmount}</div>
                    <div className="text-[11px] text-ink-400">{p.status}</div>
                  </div>
                </div>
                <div className="mt-1 text-[11px] text-ink-400">
                  {formatDate(p.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
