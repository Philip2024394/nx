/**
 * Sample 2 — Find It customer-requests inbox.
 *
 * Sealed 2027-01-01. Read-only dashboard over the Find It store for
 * the hard-coded Sample 2 business ref (`'sample-2'`) — matches the
 * businessRef the product adapter stamps on every candidate.
 *
 * Grouping:
 *   • New      — match exists but we haven't sent an offer yet.
 *   • Sent     — at least one offer in 'sent' state.
 *   • Accepted — at least one offer accepted.
 *   • Declined — at least one offer declined (and none sent/accepted).
 *   • Expired  — request status is 'expired'.
 *   • Closed   — request status 'closed' / 'cancelled'.
 *
 * Honesty posture:
 *   • We derive group from real persisted state; no fabricated "opened"
 *     ticks.
 *   • Empty groups render "0 — none" rather than being hidden, so the
 *     operator sees the full funnel even when quiet.
 */
'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  getFindItRequest,
  listMatchesForBusiness,
  listOffersForBusiness,
  subscribeFindItChanges,
} from '@/lib/find-it/store';
import {
  FIND_IT_KIND_LABELS,
  type FindItOffer,
  type FindItRequest,
} from '@/lib/find-it/types';

const BUSINESS_REF = 'sample-2';

type Group = 'new' | 'sent' | 'accepted' | 'declined' | 'expired' | 'closed';
const GROUP_ORDER: Group[] = ['new', 'sent', 'accepted', 'declined', 'expired', 'closed'];
const GROUP_LABEL: Record<Group, string> = {
  new: 'New',
  sent: 'Sent',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  closed: 'Closed',
};

interface Row {
  request: FindItRequest;
  offers: FindItOffer[];
  group: Group;
}

function classify(request: FindItRequest, offers: FindItOffer[]): Group {
  if (request.status === 'expired') return 'expired';
  if (request.status === 'closed' || request.status === 'cancelled') return 'closed';
  const ours = offers.filter((o) => o.requestId === request.id);
  if (ours.some((o) => o.status === 'accepted')) return 'accepted';
  if (ours.some((o) => o.status === 'sent')) return 'sent';
  if (ours.length > 0 && ours.every((o) => o.status === 'declined' || o.status === 'withdrawn')) {
    return 'declined';
  }
  return 'new';
}

export default function Sample2OwnerRequestsPage() {
  const [rows, setRows] = useState<Row[]>([]);

  const rebuild = useCallback(() => {
    const matches = listMatchesForBusiness(BUSINESS_REF);
    const seen = new Set<string>();
    const myOffers = listOffersForBusiness(BUSINESS_REF);
    const list: Row[] = [];
    for (const m of matches) {
      if (seen.has(m.requestId)) continue;
      seen.add(m.requestId);
      const r = getFindItRequest(m.requestId);
      if (!r) continue;
      const requestOffers = myOffers.filter((o) => o.requestId === r.id);
      list.push({ request: r, offers: requestOffers, group: classify(r, requestOffers) });
    }
    list.sort((a, b) => b.request.createdAt.localeCompare(a.request.createdAt));
    setRows(list);
  }, []);

  useEffect(() => {
    rebuild();
    const unsub = subscribeFindItChanges(rebuild);
    return unsub;
  }, [rebuild]);

  const grouped = useMemo(() => {
    const out: Record<Group, Row[]> = {
      new: [],
      sent: [],
      accepted: [],
      declined: [],
      expired: [],
      closed: [],
    };
    for (const r of rows) out[r.group].push(r);
    return out;
  }, [rows]);

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-10 pt-5">
        <Sample2OwnerHeader
          eyebrow="Find It"
          title="Customer requests"
          showBack
          rightAction="home"
        />

        <p className="rounded-xl bg-orange-500/10 p-3 text-[11px] leading-snug text-orange-100 ring-1 ring-inset ring-orange-400/30">
          These are Find It requests NEX matched to Sample 2. Open one to
          send a catalogue-pull offer or a quotation.
        </p>

        {rows.length === 0 && (
          <div className="rounded-2xl bg-black/50 p-4 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
            No matching customer requests yet.
          </div>
        )}

        {GROUP_ORDER.map((g) => {
          const items = grouped[g];
          if (items.length === 0 && rows.length === 0) return null;
          return (
            <section key={g}>
              <h2 className="mb-1 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                <span>{GROUP_LABEL[g]}</span>
                <span className="text-white/40">{items.length}</span>
              </h2>
              {items.length === 0 ? (
                <div className="rounded-xl bg-black/30 px-3 py-2 text-[11px] text-white/40 ring-1 ring-inset ring-white/5">
                  none
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {items.map((r) => (
                    <li key={r.request.id}>
                      <Link
                        href={`/link-page/sample-2/owner/requests/${r.request.id}`}
                        className="flex items-start gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30 transition hover:ring-orange-300/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold text-white">
                            {r.request.title || '(untitled)'}
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-white/60">
                            {FIND_IT_KIND_LABELS[r.request.detail.kind]} ·{' '}
                            {new Date(r.request.createdAt).toLocaleDateString()}
                          </div>
                          {r.offers.length > 0 && (
                            <div className="mt-1 text-[10px] text-white/55">
                              {r.offers.length} offer{r.offers.length === 1 ? '' : 's'} sent ·
                              last {r.offers[0]?.status ?? '—'}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 text-white/40">›</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Sample2BackgroundLayer>
  );
}
