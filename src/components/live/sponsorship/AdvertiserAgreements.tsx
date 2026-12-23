'use client';

/**
 * NEX Live Sponsorship — advertiser-side agreement management (client).
 *
 * Shows the advertiser's confirmed / expired Early Bird agreements with
 * both the LOCKED rate (price actually paid) and the CURRENT rate the
 * market is now at. Exposes the two renewal actions:
 *
 *   1. "Preview renewal rate" — calls POST /api/live/sponsorship/renew.
 *      Creates a server-side RenewalOffer at the creator's current band.
 *      Offer record is `accepted:false` by rule (f); no auto-charge.
 *
 *   2. "Confirm renewal — new agreement at this rate" — books a NEW
 *      Early Bird campaign at the offered rate (book → settle → approve
 *      → confirm). This is the owner's "explicit confirmation required"
 *      path. The old offer record is never flipped — a new agreement is
 *      written instead. Capacity still applies: a 409 surfaces a clear
 *      "position just taken" notice, never a false confirmation.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { PerformanceMetrics, RenewalOffer } from '@/lib/live/sponsorship/types';
import type {
  AdvertiserAgreementRow,
  AdvertiserSponsorshipView,
} from '@/lib/live/sponsorship/demo/agreements';
import { DemoBadge } from './DemoShell';

interface Props {
  readonly view: AdvertiserSponsorshipView;
  readonly creatorMetricsById: Readonly<Record<string, PerformanceMetrics>>;
}

type RowState =
  | { kind: 'idle' }
  | { kind: 'previewing' }
  | { kind: 'offered'; offer: RenewalOffer }
  | { kind: 'confirming' }
  | { kind: 'conflict'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'confirmed'; newCampaignId: string };

async function postJson(
  url: string,
  body: Record<string, unknown>,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, json };
}

export function AdvertiserAgreements({
  view,
  creatorMetricsById,
}: Props) {
  if (view.agreements.length === 0) {
    return (
      <div className="rounded-xl2 bg-white/90 p-4 text-sm text-ink-700 shadow-soft">
        <p className="font-medium">No active sponsorship agreements.</p>
        <p className="mt-1 text-xs text-ink-400">
          Visit the discovery page to book a creator sponsorship.
        </p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {view.agreements.map((row) => (
        <li key={row.campaignId}>
          <AgreementCard
            row={row}
            advertiserId={view.advertiser.id}
            currentMetrics={creatorMetricsById[row.creatorId]}
          />
        </li>
      ))}
    </ul>
  );
}

function AgreementCard({
  row,
  advertiserId,
  currentMetrics,
}: {
  readonly row: AdvertiserAgreementRow;
  readonly advertiserId: string;
  readonly currentMetrics: PerformanceMetrics | undefined;
}) {
  const [state, setState] = useState<RowState>(
    row.renewalOffered
      ? { kind: 'offered', offer: row.renewalOffered }
      : { kind: 'idle' },
  );
  const [, startTransition] = useTransition();
  const router = useRouter();

  const lockedVsCurrentDelta =
    row.currentMonthlyRate - row.lockedMonthlyRate;

  async function requestOffer(): Promise<void> {
    if (!currentMetrics) {
      setState({
        kind: 'error',
        message: 'Current metrics unavailable for this creator.',
      });
      return;
    }
    setState({ kind: 'previewing' });
    const res = await postJson('/api/live/sponsorship/renew', {
      campaignId: row.campaignId,
      currentMetrics,
    });
    if (res.status !== 200 || typeof res.json.offer !== 'object' || res.json.offer === null) {
      setState({
        kind: 'error',
        message:
          typeof res.json.detail === 'string'
            ? res.json.detail
            : `Could not create renewal preview (HTTP ${res.status}).`,
      });
      return;
    }
    setState({ kind: 'offered', offer: res.json.offer as RenewalOffer });
  }

  async function confirmRenewal(offer: RenewalOffer): Promise<void> {
    setState({ kind: 'confirming' });
    if (!currentMetrics) {
      setState({
        kind: 'error',
        message: 'Current metrics unavailable for this creator.',
      });
      return;
    }
    // Book a new Early Bird at the new rate. The old offer record stays
    // accepted:false — no server endpoint flips it. The new campaign is
    // the renewal, as it would be in production.
    const bookRes = await postJson('/api/live/sponsorship/book', {
      kind: 'early_bird_creator',
      advertiserId,
      shopAccountId: `${advertiserId}_shop`,
      featuredProductId: `${advertiserId}_renewal_product`,
      creatorId: row.creatorId,
      creatorMetrics: currentMetrics,
    });
    if (bookRes.status !== 200 || typeof bookRes.json.campaign !== 'object') {
      setState({
        kind: 'error',
        message:
          typeof bookRes.json.detail === 'string'
            ? bookRes.json.detail
            : `Could not book renewal (HTTP ${bookRes.status}).`,
      });
      return;
    }
    const newId = (bookRes.json.campaign as { id: string }).id;

    // Settle → approve → confirm. 409 on confirm means another renewal
    // beat us to the last slot.
    for (const action of [
      'payment_settled',
      'moderation_approved',
      'confirm',
    ] as const) {
      const r = await postJson('/api/live/sponsorship/transition', {
        id: newId,
        action,
      });
      if (r.status === 409) {
        setState({
          kind: 'conflict',
          message:
            'An Early Bird position became unavailable before your renewal could be confirmed. Your existing locked agreement is unaffected.',
        });
        return;
      }
      if (r.status !== 200) {
        setState({
          kind: 'error',
          message:
            typeof r.json.detail === 'string'
              ? r.json.detail
              : `Transition ${action} failed (HTTP ${r.status}).`,
        });
        return;
      }
    }
    setState({ kind: 'confirmed', newCampaignId: newId });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <article
      data-testid="advertiser-agreement"
      data-campaign-id={row.campaignId}
      className="rounded-xl2 bg-white/90 p-3 shadow-soft"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink-900">
            {row.creatorDisplayName}
          </h3>
          <p
            className="text-[11px] uppercase tracking-wide text-ink-400"
            data-testid="agreement-status"
          >
            {row.status}
          </p>
        </div>
        <DemoBadge />
      </header>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-surface-mist px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-ink-400">
            Your locked rate
          </dt>
          <dd
            data-testid="locked-rate"
            className="text-base font-semibold text-ink-900"
          >
            {row.lockedMonthlyRate.toLocaleString('en-US')}
          </dd>
          <p
            className="mt-0.5 text-[10px] text-ink-400"
            data-testid="locked-band-label"
          >
            at {row.lockedBandLabel}
          </p>
        </div>
        <div className="rounded-lg bg-surface-mist px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-ink-400">
            Current market rate
          </dt>
          <dd
            data-testid="current-rate"
            className="text-base font-semibold text-ink-900"
          >
            {row.currentMonthlyRate.toLocaleString('en-US')}
          </dd>
          <p
            className="mt-0.5 text-[10px] text-ink-400"
            data-testid="current-band-label"
          >
            at {row.currentBandLabel}
          </p>
        </div>
        <div className="rounded-lg bg-surface-mist px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-ink-400">
            Lock expires
          </dt>
          <dd className="font-medium text-ink-900">{row.lockExpiresAt}</dd>
        </div>
        <div className="rounded-lg bg-surface-mist px-2 py-1.5">
          <dt className="text-[10px] uppercase tracking-wide text-ink-400">
            Agreement expires
          </dt>
          <dd className="font-medium text-ink-900">
            {row.expiresAt ?? '—'}
          </dd>
        </div>
      </dl>

      <p
        className="mt-2 text-[11px] leading-snug text-ink-700"
        data-testid="locked-vs-current-note"
      >
        {lockedVsCurrentDelta > 0
          ? `Your price is ${lockedVsCurrentDelta.toLocaleString('en-US')} lower than the current market rate. This protection applies until the lock expires. Any renewal will be at the current rate.`
          : lockedVsCurrentDelta < 0
            ? 'The current market rate is lower than your locked rate. Your lock will run until it expires; you can review options at renewal.'
            : 'Your locked rate matches the current market rate.'}
      </p>

      <div className="mt-3 border-t border-ink-100 pt-3">
        {state.kind === 'idle' ? (
          <button
            type="button"
            onClick={() => void requestOffer()}
            data-testid="request-renewal-preview"
            className="h-9 rounded-full bg-brand-500 px-4 text-xs font-medium text-white hover:bg-brand-600"
          >
            Preview renewal rate
          </button>
        ) : null}

        {state.kind === 'previewing' ? (
          <p className="text-xs text-ink-700">Loading renewal preview…</p>
        ) : null}

        {state.kind === 'offered' ? (
          <div
            data-testid="renewal-offer-panel"
            className="rounded-lg border border-brand-500/30 bg-brand-500/5 px-3 py-2 text-xs text-ink-900"
          >
            <p className="font-medium">
              Renewal would be at the CURRENT market rate.
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                  Offered band
                </dt>
                <dd
                  data-testid="renewal-band"
                  className="font-semibold text-ink-900"
                >
                  {state.offer.offeredBand}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                  Offered rate
                </dt>
                <dd
                  data-testid="renewal-rate"
                  className="font-semibold text-ink-900"
                >
                  {state.offer.offeredMonthlyRate.toLocaleString('en-US')}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                  Offer accepted?
                </dt>
                <dd
                  data-testid="renewal-accepted"
                  className="font-semibold text-ink-900"
                >
                  {String(state.offer.accepted)} — explicit confirmation
                  required
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] leading-snug text-ink-700">
              No automatic charge, no automatic renewal. Clicking Confirm
              books a NEW 3-month agreement at the offered rate. Your
              existing locked agreement is not affected.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void confirmRenewal(state.offer)}
                data-testid="confirm-renewal"
                className="h-9 rounded-full bg-brand-500 px-4 text-xs font-medium text-white hover:bg-brand-600"
              >
                Confirm renewal — new agreement at this rate (DEMO)
              </button>
              <button
                type="button"
                onClick={() => setState({ kind: 'idle' })}
                className="h-9 rounded-full border border-ink-200 px-4 text-xs font-medium text-ink-700 hover:bg-ink-50"
              >
                Not now
              </button>
            </div>
          </div>
        ) : null}

        {state.kind === 'confirming' ? (
          <p className="text-xs text-ink-700">Booking renewal agreement…</p>
        ) : null}

        {state.kind === 'confirmed' ? (
          <div
            role="status"
            data-testid="renewal-confirmed"
            className="rounded-lg border border-ok/30 bg-ok/10 px-3 py-2 text-xs text-ink-900"
          >
            <p className="font-medium">New renewal agreement confirmed.</p>
            <p
              className="mt-0.5 font-mono text-[11px] text-ink-700"
              data-testid="renewal-new-campaign-id"
            >
              {state.newCampaignId}
            </p>
          </div>
        ) : null}

        {state.kind === 'conflict' ? (
          <div
            role="alert"
            data-testid="renewal-conflict"
            className="rounded-lg border border-off/40 bg-white/95 px-3 py-2 text-xs text-ink-900"
          >
            <p className="font-semibold text-off">Position no longer available</p>
            <p className="mt-0.5 text-ink-700">{state.message}</p>
          </div>
        ) : null}

        {state.kind === 'error' ? (
          <div
            role="alert"
            data-testid="renewal-error"
            className="rounded-lg border border-off/40 bg-white/95 px-3 py-2 text-xs text-ink-900"
          >
            <p className="font-semibold text-off">Could not complete</p>
            <p className="mt-0.5 text-ink-700">{state.message}</p>
          </div>
        ) : null}
      </div>
    </article>
  );
}
