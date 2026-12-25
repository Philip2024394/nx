'use client';

/**
 * NEX Live — Sponsor composer (owner-sealed 2026-12-24, simplified UX).
 *
 * Single compact container. The sponsor picks (a) the campaign duration
 * via the day-based stepper, (b) a product to promote via the landscape
 * picker, then presses Continue to proceed through the existing booking
 * route. No long sponsorship form, no duplicated rate-card panel.
 *
 * Internal view-swap:
 *   - 'composer' → duration stepper + estimate + product summary/CTA
 *   - 'picker'   → landscape cards of available advertiser-products
 *
 * Preserved invariants:
 *   - `durationDays` is threaded into the Continue URL (`?days=N`).
 *   - `advertiserId` is threaded into the Continue URL (`?advertiserId=…`)
 *     so the booking route knows which product was picked — the server
 *     state-machine remains authoritative for duration + product id.
 *   - Honest unique-viewer projection — never labelled "interactions".
 *   - Zero-history creators render "Estimate unavailable" (no fabricated
 *     average).
 *   - +VAT per billing country is disclosed.
 *   - `Claim your NEX ID` disabled-state preserved for unclaimed creators.
 */

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DailyViewPoint } from '@/lib/live/sponsorship/aggregator/daily-views';
import type { DemoAdvertiser } from '@/lib/live/sponsorship/demo/catalog';
import {
  SPONSOR_DURATION_DEFAULT_DAYS,
  SPONSOR_DURATION_MAX_DAYS,
  SPONSOR_DURATION_MIN_DAYS,
  type SponsorshipBandId,
} from '@/lib/live/sponsorship/config';
import {
  averageDailyUniqueViewers,
  projectCampaignCost,
} from '@/lib/live/sponsorship/pricing';
import { DurationStepper } from './DurationStepper';
import { ProductPickerPanel } from './ProductPickerPanel';

export interface PitchDashboardProps {
  readonly creatorUserId: string;
  readonly creatorDisplayName: string;
  readonly creatorAvatarUrl: string | null;
  readonly initialFollowing: boolean;
  readonly isClaimed: boolean;
  readonly open: boolean;
  readonly onClose: () => void;
  /** Optional initial duration — typically from a `?days=` deep link. */
  readonly initialDurationDays?: number;
}

interface MetricsResponse {
  ok: true;
  creatorUserId: string;
  windowDays: number;
  dailyViews: DailyViewPoint[];
  band: SponsorshipBandId;
  bandRate: number;
}

interface AdvertisersResponse {
  ok: true;
  advertisers: readonly DemoAdvertiser[];
}

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; data: MetricsResponse }
  | { kind: 'error'; message: string };

type AdvertisersState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; advertisers: readonly DemoAdvertiser[] }
  | { kind: 'error'; message: string };

type View = 'composer' | 'picker';

function clampDays(n: number): number {
  const i = Math.floor(n);
  if (!Number.isFinite(i)) return SPONSOR_DURATION_DEFAULT_DAYS;
  if (i < SPONSOR_DURATION_MIN_DAYS) return SPONSOR_DURATION_MIN_DAYS;
  if (i > SPONSOR_DURATION_MAX_DAYS) return SPONSOR_DURATION_MAX_DAYS;
  return i;
}

export function PitchDashboard({
  creatorUserId,
  creatorDisplayName,
  creatorAvatarUrl: _creatorAvatarUrl,
  initialFollowing: _initialFollowing,
  isClaimed,
  open,
  onClose,
  initialDurationDays,
}: PitchDashboardProps) {
  const [load, setLoad] = useState<LoadState>({ kind: 'idle' });
  const [advs, setAdvs] = useState<AdvertisersState>({ kind: 'idle' });
  const [view, setView] = useState<View>('composer');
  const [durationDays, setDurationDays] = useState<number>(() =>
    initialDurationDays !== undefined
      ? clampDays(initialDurationDays)
      : SPONSOR_DURATION_DEFAULT_DAYS,
  );
  const [selectedAdvertiserId, setSelectedAdvertiserId] = useState<
    string | null
  >(null);

  const fetchMetrics = useCallback(async () => {
    setLoad({ kind: 'loading' });
    try {
      const r = await fetch(
        `/api/live/sponsorship/creator-metrics/${encodeURIComponent(creatorUserId)}?days=30`,
        { cache: 'no-store' },
      );
      const j = (await r.json()) as MetricsResponse | { ok: false; error: string };
      if (!r.ok || !('ok' in j) || !j.ok) {
        const msg = 'error' in j ? j.error : 'metrics_failed';
        setLoad({ kind: 'error', message: msg });
        return;
      }
      setLoad({ kind: 'ready', data: j });
    } catch (e) {
      setLoad({ kind: 'error', message: (e as Error).message });
    }
  }, [creatorUserId]);

  const fetchAdvertisers = useCallback(async () => {
    setAdvs({ kind: 'loading' });
    try {
      const r = await fetch(`/api/live/sponsorship/demo/advertisers`, {
        cache: 'no-store',
      });
      const j = (await r.json()) as
        | AdvertisersResponse
        | { ok: false; error: string };
      if (!r.ok || !('ok' in j) || !j.ok) {
        const msg = 'error' in j ? j.error : 'advertisers_failed';
        setAdvs({ kind: 'error', message: msg });
        return;
      }
      setAdvs({ kind: 'ready', advertisers: j.advertisers });
    } catch (e) {
      setAdvs({ kind: 'error', message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (load.kind === 'idle') void fetchMetrics();
    if (advs.kind === 'idle') void fetchAdvertisers();
  }, [open, load.kind, advs.kind, fetchMetrics, fetchAdvertisers]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const avgDaily = useMemo(() => {
    if (load.kind !== 'ready') return null;
    return averageDailyUniqueViewers(load.data.dailyViews);
  }, [load]);

  const projection = useMemo(() => {
    if (load.kind !== 'ready') return null;
    return projectCampaignCost({
      averageDailyUniqueViewers: avgDaily,
      days: durationDays,
    });
  }, [avgDaily, durationDays, load]);

  const selectedAdvertiser = useMemo(() => {
    if (advs.kind !== 'ready') return null;
    if (selectedAdvertiserId === null) return null;
    return advs.advertisers.find((a) => a.id === selectedAdvertiserId) ?? null;
  }, [advs, selectedAdvertiserId]);

  if (!open) return null;

  const continueDisabled = !isClaimed || selectedAdvertiser === null;
  const continueHref =
    selectedAdvertiser !== null
      ? `/live/sponsorship/book/${encodeURIComponent(creatorUserId)}?days=${durationDays}&advertiserId=${encodeURIComponent(selectedAdvertiser.id)}`
      : `/live/sponsorship/book/${encodeURIComponent(creatorUserId)}?days=${durationDays}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pitch-dashboard-title"
      data-testid="pitch-dashboard"
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
    >
      <button
        type="button"
        aria-label="Close sponsor pitch"
        onClick={onClose}
        data-testid="pitch-dashboard-scrim"
        className="absolute inset-0 bg-black/60"
      />
      <div className="relative z-10 flex max-h-[calc(100dvh-3rem)] w-full max-w-md flex-col overflow-y-auto rounded-2xl bg-white p-4 text-gray-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              Sponsor this creator
            </p>
            <h2 id="pitch-dashboard-title" className="truncate text-base font-semibold">
              {creatorDisplayName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-testid="pitch-dashboard-close"
            className="rounded-full p-1 text-gray-500 hover:bg-gray-100"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
              <path
                fill="currentColor"
                d="M6.4 4.98 12 10.59l5.59-5.6L19 6.4 13.4 12l5.6 5.59L17.59 19 12 13.4 6.41 19 5 17.59 10.59 12 5 6.41z"
              />
            </svg>
          </button>
        </div>

        {/* Body — composer (default) or picker (after Add product) */}
        {load.kind === 'loading' && (
          <div
            data-testid="pitch-dashboard-loading"
            className="mt-3 rounded-xl border border-dashed border-gray-200 p-4 text-center text-sm text-gray-500"
          >
            Loading real metrics…
          </div>
        )}

        {load.kind === 'error' && (
          <div
            data-testid="pitch-dashboard-error"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            <p className="font-semibold">Could not load metrics</p>
            <p className="mt-1 text-xs">{load.message}</p>
            <button
              type="button"
              onClick={() => void fetchMetrics()}
              className="mt-2 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        )}

        {load.kind === 'ready' && view === 'composer' && (
          <div className="mt-3 space-y-3" data-testid="pitch-dashboard-composer">
            <section
              aria-label="Campaign duration"
              className="rounded-xl border border-gray-200 bg-white p-2.5"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                Campaign duration
              </p>
              <div className="mt-1">
                <DurationStepper
                  value={durationDays}
                  onChange={setDurationDays}
                />
              </div>
            </section>

            <CompactEstimate
              projection={projection}
              durationDays={durationDays}
              avgDaily={avgDaily}
            />

            <ProductSlot
              selectedAdvertiser={selectedAdvertiser}
              advsState={advs}
              onOpen={() => {
                if (advs.kind === 'idle') void fetchAdvertisers();
                setView('picker');
              }}
            />

            <div className="flex items-center justify-end gap-2">
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                DEMO
              </span>
              {!isClaimed ? (
                // Owner UX seal 2026-12-24: the "Claim your NEX ID"
                // affordance uses the brand orange so it reads as the
                // primary identity-level action, distinct from the
                // Add-product action.
                <button
                  type="button"
                  disabled
                  data-testid="pitch-dashboard-continue-disabled"
                  className="cursor-not-allowed rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white opacity-80"
                  aria-disabled
                >
                  Claim your NEX ID
                </button>
              ) : continueDisabled ? (
                <button
                  type="button"
                  disabled
                  data-testid="pitch-dashboard-continue-disabled-product"
                  className="cursor-not-allowed rounded-full bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-500"
                  aria-disabled
                  title="Choose a product to continue"
                >
                  Add product
                </button>
              ) : (
                // Owner UX seal 2026-12-24: the primary CTA reads
                // "Add product" to match the composer vocabulary. The
                // destination remains the existing booking + payment
                // flow at /live/sponsorship/book/[creatorId]?… — click
                // routes through there, and on successful confirmation
                // the user is returned to /live with a success banner.
                <Link
                  href={continueHref}
                  prefetch={false}
                  data-testid="pitch-dashboard-continue"
                  onClick={() => onClose()}
                  className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
                >
                  Add product
                </Link>
              )}
            </div>
          </div>
        )}

        {load.kind === 'ready' && view === 'picker' && (
          <>
            {advs.kind === 'loading' && (
              <p
                data-testid="product-picker-loading"
                className="mt-3 text-center text-sm text-gray-500"
              >
                Loading product catalogue…
              </p>
            )}
            {advs.kind === 'error' && (
              <div
                data-testid="product-picker-error"
                className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <p className="font-semibold">Could not load products</p>
                <p className="mt-1 text-xs">{advs.message}</p>
                <button
                  type="button"
                  onClick={() => void fetchAdvertisers()}
                  className="mt-2 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Retry
                </button>
              </div>
            )}
            {advs.kind === 'ready' && (
              <ProductPickerPanel
                advertisers={advs.advertisers}
                selectedAdvertiserId={selectedAdvertiserId}
                onSelect={(id) => {
                  setSelectedAdvertiserId(id);
                  setView('composer');
                }}
                onBack={() => setView('composer')}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Compact estimate row — single line when ready, explicit amber
 * placeholder when no history exists. Shorter than the former 3-row
 * panel so the composer stays single-container.
 */
function CompactEstimate({
  projection,
  durationDays,
  avgDaily,
}: {
  projection: ReturnType<typeof projectCampaignCost> | null;
  durationDays: number;
  avgDaily: number | null;
}) {
  if (projection === null) return null;
  if (!projection.ok) {
    return (
      <div
        data-testid="pitch-dashboard-estimate-no-history"
        className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900"
      >
        <p className="font-semibold">Estimate unavailable — no history yet</p>
        <p className="mt-0.5 text-[10px] leading-tight text-amber-800">
          No viewer history in the recent window. The estimate appears
          once the aggregator has at least one day of data.
        </p>
      </div>
    );
  }
  return (
    <div
      data-testid="pitch-dashboard-estimate"
      className="rounded-xl border border-gray-200 bg-white p-2.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-gray-500">
            Estimated campaign cost
          </p>
          <p
            data-testid="pitch-dashboard-estimate-cost"
            className="text-xl font-bold tabular-nums"
          >
            ${projection.costUsd.toLocaleString('en-US')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wide text-gray-500">
            Projected unique viewers · {durationDays} days
          </p>
          <p
            data-testid="pitch-dashboard-estimate-viewers"
            className="text-sm font-semibold tabular-nums"
          >
            {projection.projectedUniqueViewers.toLocaleString('en-US')}
          </p>
          <p className="text-[9px] text-gray-500">
            avg {avgDaily !== null ? avgDaily.toFixed(1) : '—'} / day
          </p>
        </div>
      </div>
      <p className="mt-1 text-[9px] leading-tight text-gray-500">
        Honest projection — unique viewers per creator per UTC day (not
        interactions). +VAT per billing country. No guaranteed views,
        impressions or sales.
      </p>
    </div>
  );
}

/**
 * Add product / Change product slot. Renders the Add CTA before
 * selection; after selection, shows the chosen product with a Change
 * affordance.
 */
function ProductSlot({
  selectedAdvertiser,
  advsState,
  onOpen,
}: {
  readonly selectedAdvertiser: DemoAdvertiser | null;
  readonly advsState: AdvertisersState;
  readonly onOpen: () => void;
}) {
  if (selectedAdvertiser !== null) {
    return (
      <button
        type="button"
        onClick={onOpen}
        data-testid="product-slot-selected"
        className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-2 text-left hover:border-gray-400"
      >
        <div
          aria-hidden
          className="h-12 w-16 shrink-0 rounded-lg"
          style={{ backgroundColor: selectedAdvertiser.accentColor }}
        />
        <div className="min-w-0 flex-1">
          <p
            data-testid="product-slot-title"
            className="truncate text-[12px] font-semibold text-gray-900"
          >
            {selectedAdvertiser.featuredProductTitle}
          </p>
          <p className="truncate text-[10px] text-gray-500">
            {selectedAdvertiser.displayName}
          </p>
          <p className="text-[9px] uppercase tracking-wide text-gray-400">
            Tap to change · colour placeholder, no catalogue image
          </p>
        </div>
      </button>
    );
  }
  const loading = advsState.kind === 'loading';
  // Square button with a pulsing "heartbeat" glow drawing the sponsor's
  // eye to the primary CTA. Animation is Tailwind's built-in
  // `animate-pulse` on an inset shadow — no new keyframes needed, no
  // new runtime deps, respects prefers-reduced-motion automatically.
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="product-slot-add"
      aria-label={loading ? 'Loading product catalogue' : 'Add product'}
      className="relative mx-auto flex aspect-square w-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-gray-900 bg-white p-3 text-center animate-heartbeat-glow hover:bg-gray-50"
    >
      <span className="text-3xl font-bold leading-none text-gray-900">+</span>
      <span className="text-[11px] font-semibold text-gray-900">Add product</span>
      <span className="text-[9px] leading-tight text-gray-500">
        {loading ? 'Loading…' : 'Tap to choose'}
      </span>
    </button>
  );
}
