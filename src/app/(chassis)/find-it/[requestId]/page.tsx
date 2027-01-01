/**
 * NEX Find It — customer request detail + offers.
 *
 * Sealed 2027-01-01. Reads the sealed store, never mutates directly —
 * except via the documented public mutators (`acceptOffer`,
 * `declineOffer`, `cancelFindItRequest`) which are the only allowed
 * customer-side state transitions.
 *
 * Honesty posture:
 *   • Progress strip is derived 1:1 from request.status — no fabricated
 *     "step complete" ticks ahead of reality.
 *   • Offer rows display exactly the fields the store persisted; absent
 *     fields show as "—", never a fabricated default.
 *   • "via catalogue pull" badge appears when listingRef is set;
 *     "Quotation" badge appears when isQuotation is true.
 */
'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  FIND_IT_KIND_LABELS,
  type FindItMatch,
  type FindItOffer,
  type FindItRequest,
} from '@/lib/find-it/types';
import {
  acceptOffer,
  cancelFindItRequest,
  declineOffer,
  getFindItRequest,
  listMatchesForRequest,
  listOffersForRequest,
  subscribeFindItChanges,
} from '@/lib/find-it/store';

type Step = 'submitted' | 'matched' | 'offers' | 'accepted' | 'closed';
const STEPS: { id: Step; label: string }[] = [
  { id: 'submitted', label: 'Submitted' },
  { id: 'matched', label: 'Finding sellers' },
  { id: 'offers', label: 'Offers received' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'closed', label: 'Closed' },
];

function currentStep(status: FindItRequest['status']): Step {
  switch (status) {
    case 'draft':
    case 'submitted':
      return 'submitted';
    case 'matched':
      return 'matched';
    case 'offers_received':
      return 'offers';
    case 'accepted':
      return 'accepted';
    case 'closed':
    case 'expired':
    case 'cancelled':
      return 'closed';
  }
}

function formatPrice(minor: number | null, currency: string): string {
  if (minor === null || !Number.isFinite(minor)) return '—';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

export default function FindItRequestDetailPage() {
  const params = useParams<{ requestId: string }>();
  const requestId = params?.requestId ?? '';
  const router = useRouter();
  const [request, setRequest] = useState<FindItRequest | null>(null);
  const [matches, setMatches] = useState<FindItMatch[]>([]);
  const [offers, setOffers] = useState<FindItOffer[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const rebuild = useCallback(() => {
    if (!requestId) return;
    setRequest(getFindItRequest(requestId));
    setMatches(
      [...listMatchesForRequest(requestId)].sort((a, b) => b.score - a.score),
    );
    setOffers(
      [...listOffersForRequest(requestId)].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    );
  }, [requestId]);

  useEffect(() => {
    rebuild();
    const unsub = subscribeFindItChanges(rebuild);
    return unsub;
  }, [rebuild]);

  if (!request) {
    return (
      <div className="flex min-h-full w-full items-center justify-center bg-neutral-950 text-center text-white">
        <div className="space-y-2 px-6">
          <p className="text-[13px] text-white/70">
            Request not found on this device.
          </p>
          <Link
            href="/find-it"
            className="inline-block rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-2 text-[12px] font-semibold text-white"
          >
            Back to my requests
          </Link>
        </div>
      </div>
    );
  }

  const step = currentStep(request.status);
  const stepIdx = STEPS.findIndex((s) => s.id === step);
  const exactMatches = matches.filter((m) => m.kind === 'exact');
  const alternativeMatches = matches.filter((m) => m.kind === 'alternative');
  const awaitingDecision = offers.filter((o) => o.status === 'sent').length;
  const closed =
    request.status === 'closed' ||
    request.status === 'expired' ||
    request.status === 'cancelled';

  async function onAccept(id: string) {
    setBusy(id);
    acceptOffer(id);
    setBusy(null);
  }
  async function onDecline(id: string) {
    setBusy(id);
    declineOffer(id);
    setBusy(null);
  }
  async function onCancel() {
    if (!request) return;
    const ok = window.confirm('Cancel this request? Sellers will be notified.');
    if (!ok) return;
    setBusy('cancel');
    cancelFindItRequest(request.id);
    setBusy(null);
    router.push('/find-it');
  }

  return (
    <div className="flex min-h-full w-full flex-col bg-neutral-950 text-white">
      <header className="px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link
          href="/find-it"
          className="inline-flex items-center gap-1 text-[11px] text-white/60 hover:text-white"
        >
          <span aria-hidden="true">←</span> My requests
        </Link>
        <h1 className="mt-2 text-[18px] font-black leading-tight">
          {request.title || '(untitled request)'}
        </h1>
        <p className="mt-1 text-[11px] text-white/60">
          {FIND_IT_KIND_LABELS[request.detail.kind]} ·{' '}
          {new Date(request.createdAt).toLocaleString()}
        </p>
      </header>

      {/* Progress strip */}
      <section className="px-4 py-3">
        <ol className="flex items-center justify-between gap-1">
          {STEPS.map((s, idx) => {
            const done = idx <= stepIdx;
            const current = idx === stepIdx;
            return (
              <li key={s.id} className="flex flex-1 flex-col items-center">
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold ${
                    current
                      ? 'bg-orange-500 text-white ring-2 ring-orange-300'
                      : done
                        ? 'bg-emerald-500/80 text-white'
                        : 'bg-white/10 text-white/50'
                  }`}
                >
                  {idx + 1}
                </span>
                <span
                  className={`mt-1 text-center text-[9px] leading-tight ${
                    current ? 'text-orange-200' : done ? 'text-white/70' : 'text-white/40'
                  }`}
                >
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Counts */}
      <section className="px-4">
        <div className="rounded-2xl bg-neutral-900/80 p-3 ring-1 ring-inset ring-white/10">
          <p className="text-[11px] text-white/75">
            <strong className="text-white">{matches.length}</strong>{' '}
            business{matches.length === 1 ? '' : 'es'} notified ·{' '}
            <strong className="text-white">{offers.length}</strong> offer
            {offers.length === 1 ? '' : 's'} received ·{' '}
            <strong className="text-white">{awaitingDecision}</strong>{' '}
            awaiting decision
          </p>
        </div>
      </section>

      {/* Detail summary */}
      <section className="mt-3 px-4">
        <DetailSummary request={request} />
      </section>

      {/* Matches */}
      <section className="mt-3 space-y-2 px-4">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-white/60">
          Exact matches ({exactMatches.length})
        </h2>
        {exactMatches.length === 0 ? (
          <EmptySmall text="No exact matches yet." />
        ) : (
          exactMatches.map((m) => <MatchRow key={m.id} match={m} />)
        )}
        <h2 className="mt-3 text-[11px] font-bold uppercase tracking-wider text-white/60">
          Alternative matches ({alternativeMatches.length})
        </h2>
        {alternativeMatches.length === 0 ? (
          <EmptySmall text="No alternative matches." />
        ) : (
          alternativeMatches.map((m) => <MatchRow key={m.id} match={m} />)
        )}
      </section>

      {/* Offers */}
      <section className="mt-3 space-y-2 px-4">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-white/60">
          Offers ({offers.length})
        </h2>
        {offers.length === 0 ? (
          <EmptySmall text="No offers yet. Sellers have been notified." />
        ) : (
          offers.map((o) => (
            <OfferRow
              key={o.id}
              offer={o}
              busy={busy === o.id}
              disabled={closed}
              onAccept={() => onAccept(o.id)}
              onDecline={() => onDecline(o.id)}
            />
          ))
        )}
      </section>

      <div className="mt-6 px-4 pb-10">
        {!closed && (
          <button
            onClick={onCancel}
            disabled={busy === 'cancel'}
            className="w-full rounded-full bg-neutral-900 px-4 py-3 text-[12px] font-semibold text-rose-300 ring-1 ring-inset ring-rose-500/40 hover:bg-neutral-800 disabled:opacity-60"
          >
            {busy === 'cancel' ? 'Cancelling…' : 'Cancel request'}
          </button>
        )}
      </div>
    </div>
  );
}

function DetailSummary({ request }: { request: FindItRequest }) {
  const d = request.detail;
  const rows: Array<[string, string | number | undefined]> = [];
  if (d.kind === 'product') {
    rows.push(
      ['Product', d.item],
      ['Quantity', d.quantity],
      ['Brand', d.brand],
      ['Model', d.model],
      ['Size', d.size],
      ['Colour', d.colour],
      ['Material', d.material],
      ['Department', d.departmentId],
      ['Sub-category', d.categoryId],
      ['Budget', d.budgetMinor != null ? `${(d.budgetMinor / 100).toFixed(2)} ${request.currency}` : undefined],
      ['Delivery', d.deliveryLocation],
    );
  } else {
    rows.push(['Kind', d.kind]);
  }
  rows.push(
    ['Country', request.country],
    ['Accept broader', request.visibility.acceptBroaderMatches ? 'yes' : 'no'],
    ['Same country only', request.visibility.sameCountryOnly ? 'yes' : 'no'],
  );
  return (
    <div className="rounded-2xl bg-neutral-900/40 p-3 ring-1 ring-inset ring-white/5">
      {request.description && (
        <p className="mb-2 text-[12px] leading-snug text-white/80">
          {request.description}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {rows
          .filter(([, v]) => v !== undefined && v !== '' && v !== null)
          .map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 border-b border-white/5 py-0.5">
              <dt className="text-white/50">{k}</dt>
              <dd className="truncate text-white/85">{String(v)}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

function MatchRow({ match }: { match: FindItMatch }) {
  return (
    <div className="rounded-xl bg-neutral-900/60 p-3 ring-1 ring-inset ring-white/5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-[12px] font-semibold text-white">
          {match.businessRef}
        </div>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/60 ring-1 ring-inset ring-white/10">
          score {match.score.toFixed(2)}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-snug text-white/65">
        {match.reason || 'No reason recorded.'}
      </p>
    </div>
  );
}

function OfferRow({
  offer,
  busy,
  disabled,
  onAccept,
  onDecline,
}: {
  offer: FindItOffer;
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="rounded-2xl bg-neutral-900/80 p-3 ring-1 ring-inset ring-white/10">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-white">
            {offer.title}
          </div>
          <div className="mt-0.5 text-[10.5px] text-white/60">
            From <strong className="text-white/80">{offer.businessRef}</strong>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[13px] font-semibold text-emerald-300">
            {formatPrice(offer.priceMinor, offer.currency)}
          </div>
          <div className="mt-0.5 flex flex-wrap justify-end gap-1">
            <StatusBadge status={offer.status} />
            {offer.listingRef ? (
              <Badge tone="blue" text="catalogue pull" />
            ) : null}
            {offer.isQuotation ? (
              <Badge tone="amber" text="quotation" />
            ) : null}
          </div>
        </div>
      </div>

      {offer.note && (
        <p className="mt-2 text-[11.5px] leading-snug text-white/80">{offer.note}</p>
      )}

      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] text-white/60">
        <Row k="Lead time" v={offer.leadTime ?? '—'} />
        <Row k="Delivery" v={offer.deliveryTerms ?? '—'} />
        <Row k="Available" v={offer.quantityAvailable != null ? String(offer.quantityAvailable) : '—'} />
        <Row k="Valid until" v={offer.validUntil ? new Date(offer.validUntil).toLocaleDateString() : '—'} />
      </dl>

      {offer.status === 'sent' && !disabled && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={onAccept}
            disabled={busy}
            className="flex-1 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 px-3 py-2 text-[11.5px] font-semibold text-white ring-1 ring-emerald-300/40 hover:brightness-110 disabled:opacity-60"
          >
            {busy ? '…' : 'Accept'}
          </button>
          <button
            onClick={onDecline}
            disabled={busy}
            className="flex-1 rounded-full bg-neutral-900 px-3 py-2 text-[11.5px] font-semibold text-rose-300 ring-1 ring-inset ring-rose-500/40 hover:bg-neutral-800 disabled:opacity-60"
          >
            Decline
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2 border-b border-white/5 py-0.5">
      <dt>{k}</dt>
      <dd className="truncate text-white/80">{v}</dd>
    </div>
  );
}

function StatusBadge({ status }: { status: FindItOffer['status'] }) {
  const tone: 'green' | 'blue' | 'amber' | 'red' | 'grey' =
    status === 'accepted'
      ? 'green'
      : status === 'sent'
        ? 'blue'
        : status === 'declined' || status === 'withdrawn'
          ? 'red'
          : 'grey';
  const toneClass = {
    green: 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/40',
    blue: 'bg-sky-500/15 text-sky-200 ring-sky-400/40',
    amber: 'bg-amber-500/15 text-amber-200 ring-amber-400/40',
    red: 'bg-rose-500/15 text-rose-200 ring-rose-400/40',
    grey: 'bg-white/5 text-white/60 ring-white/10',
  }[tone];
  return (
    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ring-inset ${toneClass}`}>
      {status}
    </span>
  );
}

function Badge({ tone, text }: { tone: 'blue' | 'amber'; text: string }) {
  const cls =
    tone === 'blue'
      ? 'bg-sky-500/15 text-sky-200 ring-sky-400/40'
      : 'bg-amber-500/15 text-amber-200 ring-amber-400/40';
  return (
    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ring-inset ${cls}`}>
      {text}
    </span>
  );
}

function EmptySmall({ text }: { text: string }) {
  return (
    <div className="rounded-xl bg-neutral-900/30 px-3 py-2 text-[11px] text-white/50 ring-1 ring-inset ring-white/5">
      {text}
    </div>
  );
}
