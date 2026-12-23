/**
 * POST /api/live/footer/demo/reset
 *
 * Clears the footer sidecar — active placements + history + exposure
 * tally. Scope STRICTLY to the footer sidecar (owner default D5):
 * never touches the Batch C sponsorship store. Refuses to run if any
 * non-demo record is somehow present in the footer sidecar.
 */
import { NextResponse } from 'next/server';

import {
  resetDemoFooterPlacements,
  FooterDemoModeDisabledError,
} from '@/lib/live/footer/store';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const report = await resetDemoFooterPlacements();
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    if (err instanceof FooterDemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'footer_reset_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
