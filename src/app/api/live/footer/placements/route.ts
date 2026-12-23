/**
 * GET /api/live/footer/placements
 *
 * Returns the composed footer slots for the current moment: paid first
 * (reads Batch C sponsorship store read-only), organic next, discovery
 * sentinel if the pool is empty.
 *
 * This endpoint is called by `FooterPlacementRail` on mount. It also
 * runs `rotateExpiredPlacements({now})` as an idempotent side effect so
 * the footer self-heals without needing a cron job.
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

export async function GET() {
  try {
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

    // 6) Compose.
    const slots = composeFooterSlots({
      paid,
      organic,
      maxSlots: FOOTER_MAX_SLOTS,
    });

    return NextResponse.json({
      ok: true,
      slots,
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
