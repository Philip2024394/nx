/**
 * NEX Live — sponsor pricing projection (owner-sealed 2026-12-24).
 *
 * Pure functions. No I/O, no component imports, no implicit state. Safe
 * to call from both the pitch dashboard (client) and the state-machine
 * (server). Tested by `pricing.test.ts`.
 *
 * Honest-metric contract:
 *   - The projection input is `averageDailyUniqueViewers` — a count of
 *     distinct viewers per creator per UTC day as produced by the
 *     daily-views aggregator (`DailyViewPoint.uniqueViews`).
 *   - Callers MUST label the output volume as "projected unique
 *     viewers", NOT "verified interactions". The signal set that would
 *     justify an "interaction" label (unique viewer + ≥3s dwell · Shop
 *     click · enquiry · verified purchase) is NOT what this aggregator
 *     measures today.
 *   - Zero-history creators return `{ ok: false, reason: 'no_history' }`
 *     — callers MUST render "Estimate unavailable — no history yet" and
 *     MUST NOT substitute a fabricated average.
 *
 * Rate-card contract:
 *   - `cost = baseUsd + blockUsd * (ceil(N / blockSize) - 1)` for N ≥ 1
 *   - `cost = 0` for N = 0 (no interactions, no sale, no charge)
 *   - Enforced minimum charge = `minUsd` when a campaign RUNS but hits
 *     fewer than `blockSize` units. That enforcement happens at BILL
 *     time, not projection time — projecting zero stays honest.
 */
import type { SponsorRateCard } from './config.ts';
import { SPONSOR_CURRENT_RATE_CARD } from './config.ts';
import type { DailyViewPoint } from './aggregator/daily-views.ts';

export type PricingProjection =
  | {
      readonly ok: true;
      readonly projectedUniqueViewers: number;
      readonly costUsd: number;
      readonly rateCardVersion: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'no_history';
    };

/**
 * Compute the raw rate-card cost for a given block count. Does NOT
 * enforce the `minUsd` floor — that applies at bill time when the
 * campaign ran but delivered fewer than `blockSize` units. Projecting
 * zero stays honestly zero (no history → no projection).
 */
export function rateCardCost(
  totalUnits: number,
  rateCard: SponsorRateCard = SPONSOR_CURRENT_RATE_CARD,
): number {
  if (!Number.isFinite(totalUnits) || totalUnits <= 0) return 0;
  const blocks = Math.ceil(totalUnits / rateCard.blockSize);
  // Marginal per-block price never drops below `floorPerBlockUsd` —
  // this is a guard for future configs where `blockUsd` is parameterised
  // and could accidentally be set below the floor.
  const marginalPerBlock = Math.max(rateCard.blockUsd, rateCard.floorPerBlockUsd);
  return rateCard.baseUsd + marginalPerBlock * Math.max(0, blocks - 1);
}

/**
 * Compute the mean daily unique viewers from the aggregator's output.
 * Returns `null` when the window has no data points — distinct from an
 * average of zero (which is a creator who is quiet but has history).
 *
 * The caller decides how to treat the zero vs null boundary. The
 * current pitch dashboard treats `null` (no history) differently from
 * `0` (history, but no activity). Both lead to a non-numeric estimate;
 * the copy differs so the viewer knows which.
 */
export function averageDailyUniqueViewers(
  points: readonly DailyViewPoint[],
): number | null {
  if (points.length === 0) return null;
  let total = 0;
  for (const p of points) total += p.uniqueViews;
  return total / points.length;
}

/**
 * Project the cost of running a campaign for `days` days given the
 * creator's recent daily-unique-viewers average.
 *
 * Returns `{ ok: false, reason: 'no_history' }` when the creator has
 * no data; callers MUST render that honestly and MUST NOT invent an
 * average. Returns `{ ok: true, projectedUniqueViewers: 0, costUsd: 0 }`
 * when the creator has history but the recent window was quiet — the
 * campaign could still run, it would just cost nothing (at projection
 * time; the minUsd floor would apply at bill time if the campaign
 * runs and delivers < blockSize units).
 */
export function projectCampaignCost(args: {
  readonly averageDailyUniqueViewers: number | null;
  readonly days: number;
  readonly rateCard?: SponsorRateCard;
}): PricingProjection {
  if (args.averageDailyUniqueViewers === null) {
    return { ok: false, reason: 'no_history' };
  }
  const rateCard = args.rateCard ?? SPONSOR_CURRENT_RATE_CARD;
  const avg = Math.max(0, args.averageDailyUniqueViewers);
  const days = Math.max(0, Math.floor(args.days));
  const projectedUniqueViewers = Math.round(avg * days);
  const costUsd = rateCardCost(projectedUniqueViewers, rateCard);
  return {
    ok: true,
    projectedUniqueViewers,
    costUsd,
    rateCardVersion: rateCard.version,
  };
}
