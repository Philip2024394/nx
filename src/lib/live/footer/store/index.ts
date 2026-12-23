/**
 * NEX Live footer — store public API.
 *
 * Responsibilities:
 *   - `rotateExpiredPlacements({ now, eligible })` — idempotent rotation
 *     pass. Evicts expired/ineligible placements, fills open slots using
 *     fair-exposure ranking + seeded PRNG, updates the exposure tally.
 *   - `readActivePlacements()` — snapshot for the renderer.
 *   - `resetDemoFooterPlacements()` — demo-scoped reset with non-demo
 *     refusal predicate (same shape as Batch C reset, but scoped STRICTLY
 *     to the footer sidecar — never touches paid campaigns).
 *   - `countConfirmedPaidSlots()` — reads the Batch C sponsorship store
 *     read-only to compute `openOrganicSlots`.
 *
 * Every write goes through `withSerializedWrite()` — the same envelope
 * pattern as the sponsorship store, scoped to this sidecar.
 *
 * `__demo: true` is server-assigned here; callers cannot spoof it.
 */

import {
  withSerializedWrite,
  readSnapshot,
  ensureLoaded,
  footerDataFilePath,
  __resetInMemoryForTests,
} from './persistence.ts';
import { isDemoEnabled, isDemoId, DEMO_PREFIX } from '../../demo/enabled.ts';
import {
  ORGANIC_WINDOW_DAYS,
  FOOTER_MAX_SLOTS,
  FAIR_EXPOSURE_COOLDOWN_HOURS,
} from '../config.ts';
import {
  rankShopsForFairExposure,
  seededPrng,
  type RankCandidate,
} from '../fair-exposure.ts';
import type {
  FooterCardView,
  OrganicPlacement,
  CompletedPlacement,
  PlacementId,
  ShopExposureRecord,
  FooterPlacementStore,
} from '../types.ts';
import { listCampaigns } from '../../sponsorship/store/index.ts';

export class FooterDemoModeDisabledError extends Error {
  constructor() {
    super('NEX Live Footer: demo mode is disabled. Set NEX_LIVE_DEMO=1.');
    this.name = 'FooterDemoModeDisabledError';
  }
}

function requireDemoMode(): void {
  if (!isDemoEnabled()) throw new FooterDemoModeDisabledError();
}

function newPlacementId(): PlacementId {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${DEMO_PREFIX}fp_${stamp}_${rand}`;
}

// ---------------------------------------------------------------------------
// Reads.
// ---------------------------------------------------------------------------

export async function readActivePlacements(): Promise<
  readonly OrganicPlacement[]
> {
  requireDemoMode();
  const snap = await readSnapshot();
  return Object.values(snap.activePlacements);
}

export async function readPlacementHistory(): Promise<
  readonly CompletedPlacement[]
> {
  requireDemoMode();
  const snap = await readSnapshot();
  return Object.values(snap.placementHistory);
}

export async function readExposureTally(): Promise<
  Readonly<Record<string, ShopExposureRecord>>
> {
  requireDemoMode();
  const snap = await readSnapshot();
  return snap.fairExposureTally;
}

/**
 * Count paid campaigns currently in the `confirmed` state — read-only
 * snapshot of the Batch C sponsorship store. This is the ONLY cross-module
 * call; we never write to the sponsorship store from here.
 */
export async function countConfirmedPaidSlots(): Promise<number> {
  const campaigns = await listCampaigns();
  return campaigns.filter((c) => c.status === 'confirmed').length;
}

// ---------------------------------------------------------------------------
// Rotation — the write path.
// ---------------------------------------------------------------------------

export interface RotateArgs {
  readonly now: Date;
  /** Current eligible-product pool, pre-filtered by `isProductEligible`. */
  readonly eligible: readonly FooterCardView[];
  /** Max footer slots. Defaults to `FOOTER_MAX_SLOTS`. */
  readonly maxSlots?: number;
  /**
   * Current count of confirmed paid campaigns. Caller supplies this so
   * rotation is unit-testable without needing the sponsorship store set
   * up. Production callers typically pass the result of
   * `countConfirmedPaidSlots()`.
   */
  readonly paidSlotCount: number;
  /** Optional seed override — tests pin this for determinism. */
  readonly seed?: number;
}

export interface RotateReport {
  readonly inserted: readonly OrganicPlacement[];
  readonly evictedExpired: readonly PlacementId[];
  readonly evictedIneligible: readonly PlacementId[];
}

/**
 * Idempotent rotation pass.
 *
 * Running this twice with the same `now` and same inputs produces the
 * same store state — no double-evictions, no double-inserts.
 */
export async function rotateExpiredPlacements(
  args: RotateArgs,
): Promise<RotateReport> {
  requireDemoMode();
  const {
    now,
    eligible,
    maxSlots = FOOTER_MAX_SLOTS,
    paidSlotCount,
    seed,
  } = args;

  return withSerializedWrite((store) => {
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const effectiveSeed = seed ?? Math.floor(nowMs / 1000);

    // 1) Evict expired.
    const evictedExpired: PlacementId[] = [];
    const activeIds = Object.keys(store.activePlacements);
    for (const id of activeIds) {
      const p = store.activePlacements[id];
      if (!p) continue;
      if (new Date(p.placementExpiresAt).getTime() <= nowMs) {
        evictExpired(store, id, nowIso, 'window_expired');
        evictedExpired.push(id);
      }
    }

    // 2) Evict ineligible (product left the catalogue).
    const evictedIneligible: PlacementId[] = [];
    const eligibleIds = new Set(eligible.map((c) => c.productId));
    const activeIdsAfterExpiry = Object.keys(store.activePlacements);
    for (const id of activeIdsAfterExpiry) {
      const p = store.activePlacements[id];
      if (!p) continue;
      if (!eligibleIds.has(p.productId)) {
        evictExpired(store, id, nowIso, 'product_became_ineligible');
        evictedIneligible.push(id);
      }
    }

    // 3) Compute open organic slots.
    const openSlots = Math.max(
      0,
      maxSlots - paidSlotCount - Object.keys(store.activePlacements).length,
    );
    if (openSlots <= 0) {
      return {
        inserted: [],
        evictedExpired,
        evictedIneligible,
      };
    }

    // 4) Build per-shop-owner candidate buckets from the eligible pool,
    //    excluding products already in active placements.
    const occupiedProductIds = new Set(
      Object.values(store.activePlacements).map((p) => p.productId),
    );
    const byShop = new Map<string, FooterCardView[]>();
    for (const card of eligible) {
      if (occupiedProductIds.has(card.productId)) continue;
      const bucket = byShop.get(card.shopUserId) ?? [];
      bucket.push(card);
      byShop.set(card.shopUserId, bucket);
    }
    if (byShop.size === 0) {
      return {
        inserted: [],
        evictedExpired,
        evictedIneligible,
      };
    }

    // Build a product→most-recent-completion-time map so the rotation
    // can prefer products that have not been placed recently (per the
    // scope §5 "different product after expiry when pool > 1" rule).
    const lastCompletedByProduct = new Map<string, number>();
    for (const h of Object.values(store.placementHistory)) {
      const t = new Date(h.completedAt).getTime();
      const prev = lastCompletedByProduct.get(h.productId);
      if (prev === undefined || t > prev) {
        lastCompletedByProduct.set(h.productId, t);
      }
    }

    const inserted: OrganicPlacement[] = [];
    const rand = seededPrng(effectiveSeed);
    const expiresMs = nowMs + ORGANIC_WINDOW_DAYS * 86_400_000;

    for (let i = 0; i < openSlots; i++) {
      if (byShop.size === 0) break;

      const candidates: RankCandidate[] = Array.from(byShop.keys()).map(
        (shopUserId) => ({
          shopUserId,
          exposure: store.fairExposureTally[shopUserId],
        }),
      );
      const ranked = rankShopsForFairExposure({
        candidates,
        now,
        cooldownHours: FAIR_EXPOSURE_COOLDOWN_HOURS,
        seed: effectiveSeed + i,
      });
      const chosenShop = ranked[0];
      if (!chosenShop) break;

      const bucket = byShop.get(chosenShop);
      if (!bucket || bucket.length === 0) {
        byShop.delete(chosenShop);
        i--; // retry this slot with another shop
        continue;
      }
      // Within the shop's bucket: prefer products that have NOT been
      // placed recently. Never-placed products sort first, then by
      // oldest completion ASC. Ties resolved by seeded PRNG jitter.
      const jitters = new Map(bucket.map((b) => [b.productId, rand()]));
      bucket.sort((a, b) => {
        const aT = lastCompletedByProduct.get(a.productId) ?? -1;
        const bT = lastCompletedByProduct.get(b.productId) ?? -1;
        if (aT !== bT) return aT - bT;
        return (
          (jitters.get(a.productId) ?? 0) - (jitters.get(b.productId) ?? 0)
        );
      });
      const picked = bucket[0];
      if (!picked) break;
      // Remove the picked product so we don't pick it again this cycle.
      bucket.splice(0, 1);
      if (bucket.length === 0) byShop.delete(chosenShop);

      const placement: OrganicPlacement = {
        id: newPlacementId(),
        productId: picked.productId,
        shopUserId: picked.shopUserId,
        placementStartedAt: nowIso,
        placementExpiresAt: new Date(expiresMs).toISOString(),
        selectedBy: 'random',
        __demo: true,
      };
      store.activePlacements[placement.id] = placement;
      inserted.push(placement);

      // Update exposure tally.
      const prior = store.fairExposureTally[chosenShop];
      store.fairExposureTally[chosenShop] = {
        shopUserId: chosenShop,
        activePlacementCount: (prior?.activePlacementCount ?? 0) + 1,
        lifetimePlacementCount: (prior?.lifetimePlacementCount ?? 0) + 1,
        lastSelectedAt: nowIso,
      };
    }

    return {
      inserted,
      evictedExpired,
      evictedIneligible,
    };
  });
}

function evictExpired(
  store: FooterPlacementStore,
  id: PlacementId,
  nowIso: string,
  reason: 'window_expired' | 'product_became_ineligible' | 'manual_evict',
): void {
  const p = store.activePlacements[id];
  if (!p) return;
  store.placementHistory[id] = {
    ...p,
    completedAt: nowIso,
    completionReason: reason,
  };
  // Decrement exposure tally's active count.
  const prior = store.fairExposureTally[p.shopUserId];
  if (prior) {
    store.fairExposureTally[p.shopUserId] = {
      ...prior,
      activePlacementCount: Math.max(0, prior.activePlacementCount - 1),
    };
  }
  delete store.activePlacements[id];
}

// ---------------------------------------------------------------------------
// Manual evict (used by tests + optionally by an admin surface).
// ---------------------------------------------------------------------------

export async function evictPlacement(
  id: PlacementId,
  now: Date,
): Promise<void> {
  requireDemoMode();
  await withSerializedWrite((store) => {
    evictExpired(store, id, now.toISOString(), 'manual_evict');
  });
}

// ---------------------------------------------------------------------------
// Demo reset — scoped STRICTLY to the footer sidecar. Owner default D5:
// separate from Batch C's paid-campaign reset.
// ---------------------------------------------------------------------------

export interface FooterResetReport {
  readonly deletedActivePlacements: readonly PlacementId[];
  readonly deletedHistoryEntries: readonly PlacementId[];
  readonly deletedExposureRows: readonly string[];
  readonly preservedNonDemoCount: number;
}

export async function resetDemoFooterPlacements(): Promise<FooterResetReport> {
  requireDemoMode();
  return withSerializedWrite((store) => {
    // Refuse to reset if any non-demo record is present. The whole store
    // is demo-only by construction, but we check defensively.
    let nonDemo = 0;
    for (const id of Object.keys(store.activePlacements)) {
      if (!isDemoId(id)) nonDemo++;
    }
    for (const id of Object.keys(store.placementHistory)) {
      if (!isDemoId(id)) nonDemo++;
    }
    if (nonDemo > 0) {
      throw new Error(
        `Refusing to reset footer: ${nonDemo} non-demo record(s) detected.`,
      );
    }

    const active = Object.keys(store.activePlacements);
    const history = Object.keys(store.placementHistory);
    const exposure = Object.keys(store.fairExposureTally);
    for (const id of active) delete store.activePlacements[id];
    for (const id of history) delete store.placementHistory[id];
    for (const id of exposure) delete store.fairExposureTally[id];

    return {
      deletedActivePlacements: active,
      deletedHistoryEntries: history,
      deletedExposureRows: exposure,
      preservedNonDemoCount: 0,
    };
  });
}

export {
  ensureLoaded,
  footerDataFilePath,
  __resetInMemoryForTests,
};
