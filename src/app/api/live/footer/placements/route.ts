/**
 * GET /api/live/footer/placements?pageKey=<post-id>&pageCreatorUserId=<uid>
 *
 * Returns the composed footer slot (one product) for the currently-viewed
 * feed page. Owner-sealed 2026-12-23: ONE product per feed page, bound to
 * the page, stays fixed while the viewer is on that page, swaps only on
 * swipe to the next page.
 *
 * Page-based assignment (interim; Batch E owns the full pipeline):
 *   - Build the combined pool from paid (first) + organic (next).
 *   - Exclude products owned by the active page's creator (so creators
 *     never unintentionally sponsor themselves).
 *   - Deterministically pick one item from the pool using a cheap hash
 *     of `pageKey`, so each page consistently shows a different product
 *     and, where the pool is diverse enough, a different seller.
 *   - No `pageKey` → fall back to the first eligible item (bootstrap).
 *
 * Idempotent side effect: `rotateExpiredPlacements({now})` self-heals
 * expired/ineligible rows without a cron.
 */
import { NextResponse } from 'next/server';

import {
  rotateExpiredPlacements,
  readActivePlacements,
  countConfirmedPaidSlots,
} from '@/lib/live/footer/store';
import { loadEligibleProducts } from '@/lib/live/footer/eligible-products';
import { composeFooterSlots } from '@/lib/live/footer/compose';
import {
  FOOTER_MAX_SLOTS,
  FOOTER_VISIBLE_AT_REST_MOBILE,
  FOOTER_VISIBLE_AT_REST_DESKTOP,
  FOOTER_SOURCE_PAID,
} from '@/lib/live/footer/config';
import { listCampaigns } from '@/lib/live/sponsorship/store';
import { FooterDemoModeDisabledError } from '@/lib/live/footer/store';

export const dynamic = 'force-dynamic';

/** Cheap deterministic positive-int hash over a string. */
function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const pageKey = url.searchParams.get('pageKey');
    const pageCreatorUserId = url.searchParams.get('pageCreatorUserId');
    const now = new Date();

    // 1) Read eligible pool.
    const eligible = await loadEligibleProducts();

    // 2) Read paid campaign count (read-only snapshot of Batch C store).
    const paidSlotCount = await countConfirmedPaidSlots();

    // 3) Rotate — idempotent; evicts expired/ineligible, fills open slots.
    await rotateExpiredPlacements({
      now,
      eligible,
      paidSlotCount,
    });

    // 4) Build paid cards from confirmed campaigns (ordered by confirmedAt ASC).
    const campaigns = await listCampaigns();
    const confirmedPaid = campaigns
      .filter((c) => c.status === 'confirmed')
      .sort((a, b) => {
        const aAt = a.confirmedAt ?? '';
        const bAt = b.confirmedAt ?? '';
        return aAt.localeCompare(bAt) || a.id.localeCompare(b.id);
      });

    // Paid cards use a minimal view shape — sponsorship cards reuse the
    // same landscape dimensions so the owner-sealed consistency rule holds.
    const paid = confirmedPaid.map((c) => ({
      card: {
        productId: c.featuredProductId,
        shopUserId: c.shopAccountId,
        shopDisplayName: c.advertiserId,
        name: c.featuredProductId,
        priceMinor: 0,
        currency: 'GBP',
        landscapeImage: '#1E40AF',
        productUrl: `/shop/${c.shopAccountId}/${c.featuredProductId}?source=${FOOTER_SOURCE_PAID}`,
      },
    }));

    // 5) Build organic view entries from the active placements.
    const active = await readActivePlacements();
    const eligibleById = new Map(eligible.map((e) => [e.productId, e]));
    const organic = active
      .map((p) => {
        const card = eligibleById.get(p.productId);
        if (!card) return null;
        return { placementId: p.id, card };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);

    // 6) Compose into the ordered pool (paid first, then organic).
    const pool = composeFooterSlots({
      paid,
      organic,
      maxSlots: Math.max(paid.length + organic.length, 1),
    });

    // 7) Page-based assignment — pick ONE slot for this feed page.
    //    - Exclude slots owned by the active page's creator so a
    //      creator doesn't inadvertently sponsor themselves.
    //    - Deterministically hash `pageKey` to an index so the same
    //      page always shows the same product and consecutive pages
    //      show different products.
    let selected: readonly typeof pool[number][];
    if (pool.length === 1 && pool[0]?.kind === 'discovery') {
      selected = pool;
    } else {
      const filtered = pool.filter((slot) => {
        if (slot.kind === 'discovery') return false;
        if (!pageCreatorUserId) return true;
        return slot.card.shopUserId !== pageCreatorUserId;
      });
      const candidates = filtered.length > 0 ? filtered : pool;
      if (pageKey && candidates.length > 0 && candidates[0]?.kind !== 'discovery') {
        const idx = hashString(pageKey) % candidates.length;
        selected = [candidates[idx]!];
      } else {
        selected = [candidates[0] ?? pool[0]!];
      }
    }

    return NextResponse.json({
      ok: true,
      slots: selected,
      config: {
        maxSlots: FOOTER_MAX_SLOTS,
        visibleAtRestMobile: FOOTER_VISIBLE_AT_REST_MOBILE,
        visibleAtRestDesktop: FOOTER_VISIBLE_AT_REST_DESKTOP,
      },
    });
  } catch (err) {
    if (err instanceof FooterDemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'footer_placements_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
