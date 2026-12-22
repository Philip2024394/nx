'use client';

/**
 * NEX Live — Connect-request inbox.
 *
 * Owner-sealed behaviour:
 *   - Server-side expiry sweep runs on every GET /api/live/connect.
 *   - Recipient can Accept / Decline / Block.
 *   - Sender can Withdraw (shown in outgoing tab).
 *   - Acceptance is the ONLY path that touches the contact graph.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { ConnectRequest } from '@/lib/live/types';
import { remainingLabel } from '@/lib/live/connect-expiry';

interface ResolvedRow {
  request: ConnectRequest;
  counterpart: {
    userId: string;
    displayName: string;
    slug: string | null;
    nexId: string;
    profileImage: string | null;
    tagline: string | null;
  } | null;
}

export function ConnectInbox() {
  const [tab, setTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [rows, setRows] = useState<ResolvedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date().toISOString());

  const load = useCallback(async (direction: 'incoming' | 'outgoing') => {
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/live/connect?direction=${direction}`);
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error ?? 'load_failed');
      setRows(j.requests);
    } catch (e) {
      setError(String((e as Error).message));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(tab); }, [tab, load]);

  // Tick "time remaining" labels once a minute.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), 60_000);
    return () => clearInterval(t);
  }, []);

  async function decide(id: string, action: 'accept' | 'decline' | 'withdraw' | 'block') {
    const r = await fetch(`/api/live/connect/${id}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const j = await r.json();
    if (r.ok && j.ok) {
      setRows((prev) => prev.map((row) => row.request.id === id ? { ...row, request: j.request } : row));
    } else {
      setError(j.error ?? 'action_failed');
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-4">
      <h1 className="text-xl font-semibold">Connect requests</h1>
      <p className="mt-1 text-xs text-gray-500">
        Requests expire after 72 hours. Accepting creates a NEX contact; everything else leaves your contacts untouched.
      </p>

      <div role="tablist" aria-label="Connect direction" className="mt-4 inline-flex rounded-full border border-gray-200 p-1 text-sm">
        {(['incoming', 'outgoing'] as const).map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={tab === d}
            onClick={() => setTab(d)}
            className={['rounded-full px-4 py-1.5 font-medium', tab === d ? 'bg-gray-900 text-white' : 'text-gray-700'].join(' ')}
          >
            {d === 'incoming' ? 'Incoming' : 'Outgoing'}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {!loading && rows.length === 0 && <p className="text-sm text-gray-500">No {tab} requests.</p>}
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <ul className="divide-y divide-gray-100">
          {rows.map((row) => {
            const r = row.request;
            const other = row.counterpart;
            const label = r.status === 'pending' ? remainingLabel(r.expiresAt, now) : r.status;
            return (
              <li key={r.id} className="flex items-start gap-3 py-4">
                {other?.profileImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={other.profileImage} alt="" className="h-10 w-10 flex-none rounded-full object-cover" />
                ) : (
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gray-200 text-xs font-semibold">
                    {(other?.displayName ?? '·').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {other?.slug ? (
                      <Link href={`/${other.slug}`} prefetch={false} className="font-medium hover:underline">{other.displayName}</Link>
                    ) : (
                      <span className="font-medium">{other?.displayName ?? 'Unknown user'}</span>
                    )}
                    <span className="text-xs text-gray-500">{other?.nexId}</span>
                  </div>
                  {other?.tagline && <p className="text-xs text-gray-500">{other.tagline}</p>}
                  {r.message && <p className="mt-1 text-sm text-gray-800">&ldquo;{r.message}&rdquo;</p>}
                  <p className="mt-1 text-xs text-gray-500">
                    {label} · requested {new Date(r.createdAt).toLocaleString()}
                  </p>
                  {r.status === 'pending' && tab === 'incoming' && (
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => decide(r.id, 'accept')} className="rounded-full bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white">Accept</button>
                      <button type="button" onClick={() => decide(r.id, 'decline')} className="rounded-full border border-gray-300 px-4 py-1.5 text-sm">Decline</button>
                      <button type="button" onClick={() => decide(r.id, 'block')} className="rounded-full border border-red-300 px-4 py-1.5 text-sm text-red-600">Block</button>
                    </div>
                  )}
                  {r.status === 'pending' && tab === 'outgoing' && (
                    <div className="mt-2">
                      <button type="button" onClick={() => decide(r.id, 'withdraw')} className="rounded-full border border-gray-300 px-4 py-1.5 text-sm">Withdraw</button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
