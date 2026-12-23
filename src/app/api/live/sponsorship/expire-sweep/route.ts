/**
 * POST /api/live/sponsorship/expire-sweep
 *
 * Idempotent lazy sweep: transitions all confirmed campaigns past
 * their `expiresAt` into `expired`, freeing capacity in the same
 * serialized-write critical section.
 *
 * Returns the ids that were swept.
 */
import { NextResponse } from 'next/server';
import { sweepExpiredCampaigns } from '@/lib/live/sponsorship/store';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const expiredIds = await sweepExpiredCampaigns();
    return NextResponse.json({ ok: true, expiredIds });
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'expire_sweep_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
