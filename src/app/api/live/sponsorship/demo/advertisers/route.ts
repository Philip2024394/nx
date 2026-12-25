/**
 * NEX Live Sponsorship — demo advertisers read endpoint.
 *
 * GET /api/live/sponsorship/demo/advertisers
 *
 * Returns the DEMO advertiser catalogue (`advertisers.json`). Pure read;
 * does NOT redesign the Batch B write contract and introduces no new
 * state. Used by the sponsor composer's product-picker to populate
 * landscape cards from the existing catalogue — no new catalogue and
 * no fabricated product data.
 *
 * Demo-gated: `requireDemoMode()` is the first call.
 */

import { NextResponse } from 'next/server';
import {
  requireDemoMode,
  DemoModeDisabledError,
} from '@/lib/live/sponsorship/store/demo-guard';
import { listDemoAdvertisers } from '@/lib/live/sponsorship/demo/catalog';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    requireDemoMode();
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: 'demo_disabled' },
        { status: 403 },
      );
    }
    throw err;
  }

  const advertisers = await listDemoAdvertisers();
  return NextResponse.json({ ok: true, advertisers });
}
