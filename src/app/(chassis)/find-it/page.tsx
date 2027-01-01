/**
 * NEX Find It — customer "My Find It Requests" dashboard.
 *
 * Sealed 2027-01-01. Reads only — never mutates. Subscribes to the
 * find-it change event so offers/matches/status transitions reflect
 * in-place without a manual refresh.
 *
 * Honesty posture:
 *   • Counts are derived straight from the store; zero remains zero.
 *   • "X matched · Y offers" never invents numbers.
 *   • Empty state CTA points at the real category picker (`/find-it/new`)
 *     which itself honestly labels unwired kinds as "Coming soon".
 */
'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FIND_IT_KIND_LABELS,
  type FindItRequest,
} from '@/lib/find-it/types';
import {
  listRequestsForCustomer,
} from '@/lib/find-it/customer-view';
import {
  listMatchesForRequest,
  listOffersForRequest,
  subscribeFindItChanges,
} from '@/lib/find-it/store';

const CUSTOMER_REF_KEY = 'nex-find-it-customer-ref';

function readOrCreateCustomerRef(): string {
  if (typeof localStorage === 'undefined') return 'anon';
  const existing = localStorage.getItem(CUSTOMER_REF_KEY);
  if (existing) return existing;
  const fresh = `cust_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  localStorage.setItem(CUSTOMER_REF_KEY, fresh);
  return fresh;
}

function relative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.round(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}

function statusBadgeClasses(status: FindItRequest['status']): string {
  switch (status) {
    case 'submitted':
    case 'matched':
      return 'bg-sky-500/15 text-sky-200 ring-sky-400/40';
    case 'offers_received':
      return 'bg-amber-500/15 text-amber-200 ring-amber-400/40';
    case 'accepted':
      return 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/40';
    case 'closed':
      return 'bg-neutral-500/15 text-neutral-300 ring-neutral-400/40';
    case 'expired':
    case 'cancelled':
      return 'bg-rose-500/15 text-rose-200 ring-rose-400/40';
    default:
      return 'bg-neutral-500/15 text-neutral-300 ring-neutral-400/40';
  }
}

function statusLabel(status: FindItRequest['status']): string {
  switch (status) {
    case 'submitted':
      return 'Finding sellers';
    case 'matched':
      return 'Sellers notified';
    case 'offers_received':
      return 'Offers received';
    case 'accepted':
      return 'Accepted';
    case 'closed':
      return 'Closed';
    case 'expired':
      return 'Expired';
    case 'cancelled':
      return 'Cancelled';
    case 'draft':
      return 'Draft';
  }
}

interface Row {
  request: FindItRequest;
  matchCount: number;
  offerCount: number;
}

export default function FindItDashboardPage() {
  const [customerRef, setCustomerRef] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);

  const rebuild = useCallback((ref: string) => {
    const list = listRequestsForCustomer(ref).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    setRows(
      list.map((r) => ({
        request: r,
        matchCount: listMatchesForRequest(r.id).length,
        offerCount: listOffersForRequest(r.id).length,
      })),
    );
  }, []);

  useEffect(() => {
    const ref = readOrCreateCustomerRef();
    setCustomerRef(ref);
    rebuild(ref);
    const unsub = subscribeFindItChanges(() => rebuild(ref));
    return unsub;
  }, [rebuild]);

  const activeCount = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.request.status !== 'closed' &&
          r.request.status !== 'cancelled' &&
          r.request.status !== 'expired',
      ).length,
    [rows],
  );

  return (
    <div className="flex min-h-full w-full flex-col bg-neutral-950 text-white">
      <header className="px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-black leading-tight tracking-tight">
              My Find It Requests
            </h1>
            <p className="text-[11px] text-white/60">
              {customerRef
                ? `${activeCount} active · ${rows.length} total`
                : 'Loading…'}
            </p>
          </div>
          <Link
            href="/find-it/new"
            className="rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-2 text-[12px] font-semibold text-white shadow-lg ring-1 ring-orange-300/40 hover:brightness-110"
          >
            + Start a Find It
          </Link>
        </div>
      </header>

      <div className="flex-1 space-y-2 px-4 pb-10">
        {rows.length === 0 ? (
          <EmptyState />
        ) : (
          rows.map(({ request, matchCount, offerCount }) => (
            <Link
              key={request.id}
              href={`/find-it/${request.id}`}
              className="block rounded-2xl bg-neutral-900/80 p-4 ring-1 ring-inset ring-white/10 transition hover:ring-orange-400/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold text-white">
                    {request.title || '(untitled)'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-white/60">
                    {FIND_IT_KIND_LABELS[request.detail.kind]} ·{' '}
                    {relative(request.createdAt)}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${statusBadgeClasses(
                    request.status,
                  )}`}
                >
                  {statusLabel(request.status)}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-4 text-[11px] text-white/70">
                <span>
                  <strong className="text-white">{matchCount}</strong>{' '}
                  matched
                </span>
                <span>
                  <strong className="text-white">{offerCount}</strong>{' '}
                  offer{offerCount === 1 ? '' : 's'}
                </span>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl bg-neutral-900/60 p-6 text-center ring-1 ring-inset ring-white/10">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/40">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-6 w-6"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
      </div>
      <div>
        <div className="text-[14px] font-semibold text-white">
          No Find It requests yet
        </div>
        <p className="mx-auto mt-1 max-w-[18rem] text-[11px] leading-snug text-white/65">
          Tell NEX what you&apos;re looking for. We&apos;ll only notify
          sellers that can honestly match it — no spam.
        </p>
      </div>
      <Link
        href="/find-it/new"
        className="rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-5 py-2 text-[12px] font-semibold text-white shadow-lg ring-1 ring-orange-300/40 hover:brightness-110"
      >
        Start a Find It
      </Link>
    </div>
  );
}
