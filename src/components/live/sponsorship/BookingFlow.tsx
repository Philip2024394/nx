'use client';

/**
 * NEX Live Sponsorship — advertiser booking flow (client).
 *
 * Collects: which advertiser identity is acting + DEMO confirmation for
 * the day-based duration the advertiser selected on the pitch
 * dashboard. Calls the Batch B API contract verbatim, with the
 * day-based `durationDays` field threaded through from the URL:
 *
 *   POST /api/live/sponsorship/book
 *     { kind: 'early_bird_creator', durationDays: N, ... }
 *   POST /api/live/sponsorship/transition { action: 'payment_settled' }
 *   POST /api/live/sponsorship/transition { action: 'moderation_approved' }
 *   POST /api/live/sponsorship/transition { action: 'confirm' }
 *
 * Owner-sealed 2026-12-24: the server state-machine is authoritative
 * for duration — if `durationDays` is omitted, it falls back to the
 * configured default. Threading the selected duration from the
 * `?days=N` deep link all the way into the POST body is what prevents
 * a "pitch shows 7 days, record stores 30 days" silent-fallback bug.
 *
 * Capacity-exhaustion handling (owner-mandated for Batch C):
 *   - If any transition responds 409 with CapacityExhaustedError, we
 *     surface a "position just taken" notice, re-fetch availability
 *     and PREVENT the "booking confirmed" screen from showing.
 *   - We NEVER display a confirmation unless the server's confirm
 *     response contained a `confirmedAt` field (the compound gate).
 */

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { DemoAdvertiser } from '@/lib/live/sponsorship/demo/catalog';
import type { CreatorAvailability } from '@/lib/live/sponsorship/demo/availability';
import { SPONSORSHIP_COPY } from '@/lib/live/sponsorship/config';
import { DemoBadge } from './DemoShell';

interface BookingFlowProps {
  readonly creatorId: string;
  readonly initialAvailability: CreatorAvailability;
  readonly advertisers: readonly DemoAdvertiser[];
  /** Day-based duration carried from the pitch dashboard via `?days=N`.
   *  Server state-machine is authoritative — this value is forwarded to
   *  `/api/live/sponsorship/book` so the confirmed record stores the
   *  exact duration the advertiser selected. */
  readonly durationDays: number;
  /** Advertiser id carried from the sponsor composer via
   *  `?advertiserId=X`. When set AND present in `advertisers`, the
   *  booking flow preselects + LOCKS this choice so the product the
   *  sponsor picked in the composer is the exact product submitted on
   *  book. When null, the existing `<select>` is shown. */
  readonly preselectedAdvertiserId?: string | null;
}

type Phase =
  | { kind: 'review' }
  | { kind: 'submitting' }
  | {
      kind: 'conflict';
      refreshed: CreatorAvailability | null;
      message: string;
    }
  | { kind: 'error'; message: string }
  | {
      kind: 'confirmed';
      campaignId: string;
      confirmedAt: string;
      expiresAt: string;
      lockedMonthlyRate: number;
      lockExpiresAt: string;
      advertiserId: string;
      /** Day-based duration actually persisted by the server. Rendered
       *  verbatim — the UI never recomputes it from lockedAt/lockExpiresAt. */
      durationDays: number;
      /** Rate-card version actually frozen onto the record. */
      lockedRateCardVersion: string;
    };

interface ConfirmedCampaignResponse {
  readonly ok: true;
  readonly campaign: {
    readonly id: string;
    readonly status: string;
    readonly confirmedAt?: string;
    readonly expiresAt?: string;
    readonly lock?: {
      readonly lockedMonthlyRate: number;
      readonly lockExpiresAt: string;
    };
    readonly durationDays?: number;
    readonly lockedRateCardVersion?: string;
  };
}

interface ErrorResponse {
  readonly error: string;
  readonly detail?: string;
  readonly scope?: string;
  readonly from?: string;
  readonly to?: string;
}

async function postJson(
  url: string,
  body: Record<string, unknown>,
): Promise<{ status: number; json: ConfirmedCampaignResponse | ErrorResponse }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as
    | ConfirmedCampaignResponse
    | ErrorResponse;
  return { status: res.status, json };
}

async function refetchAvailability(
  creatorId: string,
): Promise<CreatorAvailability | null> {
  try {
    const res = await fetch(
      `/api/live/sponsorship/demo/availability?creatorId=${encodeURIComponent(creatorId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ok: true;
      availability: CreatorAvailability;
    };
    return json.availability;
  } catch {
    return null;
  }
}

export function BookingFlow(props: BookingFlowProps) {
  const router = useRouter();
  const preselected =
    props.preselectedAdvertiserId &&
    props.advertisers.some((a) => a.id === props.preselectedAdvertiserId)
      ? props.preselectedAdvertiserId
      : null;
  const [advertiserId, setAdvertiserId] = useState<string>(
    preselected ?? props.advertisers[0]?.id ?? '',
  );
  const [agreed, setAgreed] = useState<boolean>(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'review' });
  const [availability, setAvailability] = useState<CreatorAvailability>(
    props.initialAvailability,
  );
  const [isPending, startTransition] = useTransition();

  // Duplicate-submit guard — defends against double-taps that could race
  // the phase transition. The state-machine button `disabled` already
  // blocks re-entry on the second render, but the ref closes the gap
  // between the click handler firing twice and React committing the
  // `submitting` phase.
  const inFlightRef = useRef(false);

  const selectedAdvertiser =
    props.advertisers.find((a) => a.id === advertiserId) ?? null;

  const canSubmit =
    availability.remainingSlots > 0 &&
    selectedAdvertiser !== null &&
    agreed &&
    phase.kind === 'review' &&
    !isPending;

  async function onConfirm(): Promise<void> {
    if (!selectedAdvertiser) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setPhase({ kind: 'submitting' });

    // Step 1: book draft — thread the selected duration into the
    // request body. Server state-machine clamps + resolves, so this is
    // defensive clamping only; the authoritative value lives server-side.
    const bookRes = await postJson('/api/live/sponsorship/book', {
      kind: 'early_bird_creator',
      advertiserId: selectedAdvertiser.id,
      shopAccountId: selectedAdvertiser.shopAccountId,
      featuredProductId: selectedAdvertiser.featuredProductId,
      creatorId: props.creatorId,
      creatorMetrics: availability.creator.metrics,
      durationDays: props.durationDays,
    });
    if (bookRes.status !== 200 || !('campaign' in bookRes.json)) {
      inFlightRef.current = false;
      await handleFailure(bookRes);
      return;
    }
    const campaignId = bookRes.json.campaign.id;

    // Step 2: settle payment (demo — no money moves)
    const settleRes = await postJson('/api/live/sponsorship/transition', {
      id: campaignId,
      action: 'payment_settled',
    });
    if (settleRes.status !== 200) {
      inFlightRef.current = false;
      await handleFailure(settleRes);
      return;
    }

    // Step 3: moderation approval (demo — auto-approve)
    const modRes = await postJson('/api/live/sponsorship/transition', {
      id: campaignId,
      action: 'moderation_approved',
    });
    if (modRes.status !== 200) {
      inFlightRef.current = false;
      await handleFailure(modRes);
      return;
    }

    // Step 4: CONFIRM — this is where capacity is enforced server-side.
    // If two advertisers both reach this step for the last slot, exactly
    // one gets confirmed; the other receives 409 CapacityExhaustedError.
    const confRes = await postJson('/api/live/sponsorship/transition', {
      id: campaignId,
      action: 'confirm',
    });
    if (confRes.status === 409) {
      inFlightRef.current = false;
      const refreshed = await refetchAvailability(props.creatorId);
      if (refreshed) setAvailability(refreshed);
      setPhase({
        kind: 'conflict',
        refreshed,
        message:
          'This Early Bird position was taken while you were reviewing the terms. Availability has been refreshed. No booking was created for your advertiser.',
      });
      return;
    }
    if (confRes.status !== 200 || !('campaign' in confRes.json)) {
      inFlightRef.current = false;
      await handleFailure(confRes);
      return;
    }
    const campaign = confRes.json.campaign;
    if (
      !campaign.confirmedAt ||
      !campaign.expiresAt ||
      !campaign.lock ||
      campaign.status !== 'confirmed' ||
      typeof campaign.durationDays !== 'number' ||
      typeof campaign.lockedRateCardVersion !== 'string'
    ) {
      // Server returned 200 but the response does not satisfy the
      // compound-confirmed gate. Treat as a failure — do NOT show
      // confirmation. This defends the owner's "never display a false
      // confirmation" rule AND the owner-sealed 2026-12-24 rule that the
      // confirmed record MUST carry the day-based duration + rate-card
      // version. If the server dropped them silently, we refuse to claim
      // success.
      inFlightRef.current = false;
      setPhase({
        kind: 'error',
        message:
          'Booking response did not include confirmed campaign details. Please retry.',
      });
      return;
    }
    // Keep inFlightRef true on success — the button is now hidden
    // (confirmed view replaces the form) so re-entry is impossible.
    setPhase({
      kind: 'confirmed',
      campaignId,
      confirmedAt: campaign.confirmedAt,
      expiresAt: campaign.expiresAt,
      lockedMonthlyRate: campaign.lock.lockedMonthlyRate,
      lockExpiresAt: campaign.lock.lockExpiresAt,
      advertiserId: selectedAdvertiser.id,
      durationDays: campaign.durationDays,
      lockedRateCardVersion: campaign.lockedRateCardVersion,
    });
  }

  async function handleFailure(res: {
    status: number;
    json: ConfirmedCampaignResponse | ErrorResponse;
  }): Promise<void> {
    const msg =
      'error' in res.json && typeof res.json.error === 'string'
        ? (res.json.detail ?? res.json.error)
        : `Unexpected error (HTTP ${res.status}).`;
    if (res.status === 409) {
      const refreshed = await refetchAvailability(props.creatorId);
      if (refreshed) setAvailability(refreshed);
      setPhase({
        kind: 'conflict',
        refreshed,
        message:
          'This Early Bird position was taken while you were reviewing the terms. Availability has been refreshed. No booking was created for your advertiser.',
      });
      return;
    }
    setPhase({ kind: 'error', message: msg });
  }

  if (phase.kind === 'confirmed') {
    // Return-to-feed URL — only built once the compound-confirmed gate
    // has passed, so the banner can never fire for an unconfirmed
    // booking. The URL carries the campaign id, the selected product
    // title and advertiser id (so the banner can render the honest
    // DEMO PREVIEW copy without re-fetching from the server) and the
    // persisted durationDays (verbatim from the server response — the
    // UI never recomputes it). Nothing in the URL is a metric or
    // impression count.
    const returnProductTitle =
      props.advertisers.find((a) => a.id === phase.advertiserId)
        ?.featuredProductTitle ?? '';
    const returnHref =
      `/live?sponsorConfirmed=${encodeURIComponent(phase.campaignId)}` +
      `&product=${encodeURIComponent(returnProductTitle)}` +
      `&advertiser=${encodeURIComponent(phase.advertiserId)}` +
      `&days=${phase.durationDays}`;
    return (
      <div
        data-testid="booking-confirmed"
        data-campaign-id={phase.campaignId}
        className="rounded-xl2 bg-white/90 p-4 shadow-soft"
      >
        <div className="flex items-center gap-2">
          <DemoBadge />
          <h2 className="text-sm font-semibold text-ink-900">
            DEMO booking confirmed
          </h2>
        </div>
        <dl className="mt-3 space-y-2 text-xs text-ink-700">
          <Row label="Agreement id" value={phase.campaignId} testid="agreement-id" />
          <Row
            label="Acting advertiser"
            value={phase.advertiserId}
            testid="agreement-advertiser"
          />
          <Row
            label="Locked monthly rate"
            value={phase.lockedMonthlyRate.toLocaleString('en-US')}
            testid="agreement-locked-rate"
          />
          <Row
            label="Booked duration"
            value={`${phase.durationDays} days`}
            testid="agreement-duration-days"
          />
          <Row
            label="Rate card version"
            value={phase.lockedRateCardVersion}
            testid="agreement-rate-card-version"
          />
          <Row
            label="Agreement confirmed at"
            value={phase.confirmedAt}
            testid="agreement-confirmed-at"
          />
          <Row
            label="Lock expires"
            value={phase.lockExpiresAt}
            testid="agreement-lock-expires"
          />
        </dl>
        <p className="mt-3 text-[11px] leading-snug text-ink-400">
          {SPONSORSHIP_COPY.bookingContainer.demoReceiptLine}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              startTransition(() => {
                router.replace(returnHref);
              })
            }
            data-testid="return-to-feed"
            className="h-9 rounded-full bg-ink-900 px-4 text-xs font-medium text-white hover:bg-ink-800"
          >
            Return to feed
          </button>
          <button
            type="button"
            onClick={() => {
              startTransition(() => {
                router.push(
                  `/me/sponsorship/advertiser/${phase.advertiserId}`,
                );
              });
            }}
            className="h-9 rounded-full bg-brand-500 px-4 text-xs font-medium text-white hover:bg-brand-600"
            data-testid="view-agreement-link"
          >
            View in my sponsorship
          </button>
          <button
            type="button"
            onClick={() =>
              startTransition(() => {
                router.push('/live/sponsorship');
              })
            }
            className="h-9 rounded-full border border-ink-200 px-4 text-xs font-medium text-ink-700 hover:bg-ink-50"
          >
            Back to discovery
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {phase.kind === 'conflict' ? (
        <div
          role="alert"
          data-testid="booking-conflict"
          className="rounded-xl2 border border-off/40 bg-white/95 p-3 text-sm text-ink-900"
        >
          <p className="font-semibold text-off">Position just taken</p>
          <p className="mt-1 text-xs text-ink-700">{phase.message}</p>
          <p
            data-testid="refreshed-remaining"
            className="mt-2 text-[11px] text-ink-400"
          >
            Remaining Early Bird positions now: {availability.remainingSlots} of{' '}
            {availability.maxLocks}.
          </p>
        </div>
      ) : null}

      {phase.kind === 'error' ? (
        <div
          role="alert"
          data-testid="booking-error"
          className="rounded-xl2 border border-off/40 bg-white/95 p-3 text-sm text-ink-900"
        >
          <p className="font-semibold text-off">Could not confirm</p>
          <p className="mt-1 text-xs text-ink-700">{phase.message}</p>
        </div>
      ) : null}

      <section
        aria-label="Review placement"
        data-testid="booking-review"
        className="rounded-xl2 bg-white/90 p-3 shadow-soft"
      >
        <h2 className="text-sm font-semibold text-ink-900">
          {SPONSORSHIP_COPY.bookingContainer.heading}
        </h2>
        <p className="mt-0.5 text-xs text-ink-400">
          {SPONSORSHIP_COPY.bookingContainer.subheading}
        </p>

        {preselected !== null && selectedAdvertiser !== null ? (
          <div
            className="mt-3 flex items-center gap-2 rounded-lg border border-ink-200 bg-surface-mist p-2"
            data-testid="advertiser-locked"
            data-advertiser-id={selectedAdvertiser.id}
          >
            <div
              aria-hidden
              className="h-10 w-14 shrink-0 rounded-md"
              style={{ backgroundColor: selectedAdvertiser.accentColor }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-wide text-ink-400">
                Selected product
              </p>
              <p
                data-testid="review-product-title"
                className="truncate text-sm font-semibold text-ink-900"
              >
                {selectedAdvertiser.featuredProductTitle}
              </p>
              <p className="truncate text-[11px] text-ink-700">
                {selectedAdvertiser.displayName}
              </p>
            </div>
          </div>
        ) : (
          <label className="mt-3 block">
            <span className="text-[10px] uppercase tracking-wide text-ink-400">
              Book as advertiser
            </span>
            <select
              value={advertiserId}
              onChange={(e) => setAdvertiserId(e.target.value)}
              data-testid="advertiser-select"
              className="mt-1 h-9 w-full rounded-lg border border-ink-200 bg-white px-2 text-sm text-ink-900"
            >
              {props.advertisers.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>
          </label>
        )}

        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-surface-mist px-2 py-1.5">
            <dt className="text-[10px] uppercase tracking-wide text-ink-400">
              Agreed monthly rate
            </dt>
            <dd
              data-testid="review-rate"
              className="text-base font-semibold text-ink-900"
            >
              {availability.currentMonthlyRate.toLocaleString('en-US')}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-mist px-2 py-1.5">
            <dt className="text-[10px] uppercase tracking-wide text-ink-400">
              Commitment length
            </dt>
            <dd
              data-testid="review-duration-days"
              className="text-base font-semibold text-ink-900"
            >
              {props.durationDays} days
            </dd>
          </div>
          <div className="rounded-lg bg-surface-mist px-2 py-1.5">
            <dt className="text-[10px] uppercase tracking-wide text-ink-400">
              Positions remaining
            </dt>
            <dd
              data-testid="review-remaining"
              className="text-base font-semibold text-ink-900"
            >
              {availability.remainingSlots} of {availability.maxLocks}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-mist px-2 py-1.5">
            <dt className="text-[10px] uppercase tracking-wide text-ink-400">
              Current band
            </dt>
            <dd className="text-base font-semibold text-ink-900">
              {availability.currentBandLabel}
            </dd>
          </div>
        </dl>

        <div
          data-testid="review-product-charge"
          className="mt-3 rounded-lg border border-ink-200 bg-white p-2 text-[11px] leading-snug text-ink-700"
        >
          <p className="font-semibold text-ink-900">
            Product charge: not applicable
          </p>
          <p className="mt-0.5">
            Sponsorship on NEX Live is a promotional placement, not a
            purchase of the product. No product price is combined into
            the total — the sponsor pays the sponsorship cost only.
          </p>
        </div>

        <ul className="mt-3 space-y-1.5 text-[11px] leading-snug text-ink-700">
          <li>{SPONSORSHIP_COPY.bookingContainer.lockExplanation}</li>
          <li>{SPONSORSHIP_COPY.bookingContainer.noAutoRenewal}</li>
          <li>{SPONSORSHIP_COPY.bookingContainer.noImpressionPromise}</li>
          <li>{SPONSORSHIP_COPY.bookingContainer.pricingNote}</li>
        </ul>

        <label className="mt-3 flex items-start gap-2 text-[11px] text-ink-700">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            data-testid="agree-terms"
            className="mt-0.5 h-4 w-4 accent-brand-500"
          />
          <span>
            I understand this is a DEMO. No payment, no reservation, and no
            commercial campaign is created.
          </span>
        </label>

        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-[11px] text-ink-400">
            Remaining positions update on confirm. If the last position has
            already been taken, we will show a clear notice.
          </p>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={!canSubmit}
            data-testid="confirm-demo-booking"
            className="h-9 shrink-0 rounded-full bg-brand-500 px-4 text-xs font-medium text-white enabled:hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-ink-200 disabled:text-ink-400"
          >
            {phase.kind === 'submitting'
              ? 'Confirming…'
              : SPONSORSHIP_COPY.bookingContainer.demoCta}
          </button>
        </div>
      </section>
    </div>
  );
}

function Row({
  label,
  value,
  testid,
}: {
  readonly label: string;
  readonly value: string;
  readonly testid: string;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <dt className="text-[10px] uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd data-testid={testid} className="font-mono text-[11px] text-ink-900">
        {value}
      </dd>
    </div>
  );
}
