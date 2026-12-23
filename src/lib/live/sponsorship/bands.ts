/**
 * NEX Live — Creator Sponsorship band computation.
 *
 * Pure functions. No I/O. Given a PerformanceMetrics bag + a weights
 * bag, returns the composite score, the band, and the monthly rate the
 * owner's config currently assigns to that band.
 *
 * Why diminishing returns for likes / shares / comments: these signals
 * are the most inflatable by bot farms. A flat multiplier would let a
 * small raw-like injection cross a band threshold on its own. Using
 * log1p(n) means doubling raw likes adds a bounded increment to the
 * score, keeping band advancement anchored on the harder-to-fake
 * signals (verified purchases, enquiries, shop clicks, watch-time).
 *
 * This file is deliberately framework-free so it can be unit tested
 * without a React / Next / Supabase harness.
 */

import {
  BAND_MONTHLY_RATE,
  BAND_SCORE_FLOOR,
  DEFAULT_BAND_WEIGHTS,
  type BandSignalWeights,
  type SponsorshipBandId,
} from './config.ts';
import type { BandComputation, PerformanceMetrics } from './types.ts';

// ---------------------------------------------------------------------------
// Band ordering — low → high. Used by the floor lookup.
// ---------------------------------------------------------------------------

const BAND_ORDER: readonly SponsorshipBandId[] = [
  'early_bird',
  'growing',
  'strong',
  'established',
];

// ---------------------------------------------------------------------------
// Diminishing-returns weighting.
//
// Math.log1p(n) grows without bound but slowly: log1p(10) ≈ 2.4,
// log1p(100) ≈ 4.6, log1p(1_000) ≈ 6.9. So a creator with 1_000 likes
// contributes ~2.9x the likes-score of one with 10 likes, not 100x.
// ---------------------------------------------------------------------------

function diminished(count: number, weight: number): number {
  if (!Number.isFinite(count) || count <= 0) {
    return 0;
  }
  return Math.log1p(count) * weight;
}

function linear(count: number, weight: number): number {
  if (!Number.isFinite(count) || count <= 0) {
    return 0;
  }
  return count * weight;
}

// ---------------------------------------------------------------------------
// Score computation.
//
// Verified purchases + enquiries + shop clicks dominate. Watch time and
// unique viewers contribute meaningfully. Likes / shares / comments
// contribute a bounded tail.
// ---------------------------------------------------------------------------

export function computeBandScore(
  metrics: PerformanceMetrics,
  weights: BandSignalWeights = DEFAULT_BAND_WEIGHTS,
): number {
  const highSignal =
    linear(metrics.verifiedPurchases, weights.verifiedPurchase) +
    linear(metrics.enquiries, weights.enquiry) +
    linear(metrics.shopClicks, weights.shopClick);

  const audienceSignal =
    linear(metrics.uniqueViewers, weights.uniqueViewer) +
    linear(metrics.watchTimeMinutes, weights.watchTimeMinute) +
    linear(metrics.completedWatches, weights.completedWatch);

  const softSignal =
    diminished(metrics.likes, weights.likeDiminished) +
    diminished(metrics.shares, weights.shareDiminished) +
    diminished(metrics.comments, weights.commentDiminished);

  return highSignal + audienceSignal + softSignal;
}

// ---------------------------------------------------------------------------
// Band lookup — walks BAND_ORDER high→low and returns the first band
// whose floor the score meets or exceeds.
// ---------------------------------------------------------------------------

export function computeBandFromScore(score: number): SponsorshipBandId {
  for (let i = BAND_ORDER.length - 1; i >= 0; i--) {
    const band = BAND_ORDER[i];
    if (band !== undefined && score >= BAND_SCORE_FLOOR[band]) {
      return band;
    }
  }
  return 'early_bird';
}

export function computeCurrentRate(band: SponsorshipBandId): number {
  return BAND_MONTHLY_RATE[band];
}

// ---------------------------------------------------------------------------
// Convenience — the single entry point most call-sites need.
// ---------------------------------------------------------------------------

export function computeBand(
  metrics: PerformanceMetrics,
  weights: BandSignalWeights = DEFAULT_BAND_WEIGHTS,
): BandComputation {
  const score = computeBandScore(metrics, weights);
  const band = computeBandFromScore(score);
  const monthlyRate = computeCurrentRate(band);
  return { score, band, monthlyRate };
}

// ---------------------------------------------------------------------------
// Introspection helper — exposes the band progression ladder to the UI
// (next-band preview, "X points to {band}" chips, etc.).
// ---------------------------------------------------------------------------

export interface BandLadderEntry {
  readonly band: SponsorshipBandId;
  readonly floor: number;
  readonly monthlyRate: number;
}

export function bandLadder(): readonly BandLadderEntry[] {
  return BAND_ORDER.map((band) => ({
    band,
    floor: BAND_SCORE_FLOOR[band],
    monthlyRate: BAND_MONTHLY_RATE[band],
  }));
}

export function nextBand(
  current: SponsorshipBandId,
): SponsorshipBandId | null {
  const idx = BAND_ORDER.indexOf(current);
  if (idx === -1 || idx === BAND_ORDER.length - 1) {
    return null;
  }
  return BAND_ORDER[idx + 1] ?? null;
}
