/**
 * NEX Live Sponsorship — demo availability read endpoint.
 *
 * GET /api/live/sponsorship/demo/availability?creatorId=demo_creator_x
 *
 * Returns the UI's `CreatorAvailability` view-model for a single creator.
 * Pure read; does NOT redesign the Batch B write contract. The UI uses
 * this to re-fetch availability after a booking conflict.
 *
 * Demo-gated: `requireDemoMode()` is the first call.
 */

import { NextResponse } from 'next/server';
import { requireDemoMode, DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';
import { availabilityForCreator } from '@/lib/live/sponsorship/demo/availability';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<NextResponse> {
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

  const url = new URL(req.url);
  const creatorId = url.searchParams.get('creatorId');
  if (!creatorId) {
    return NextResponse.json(
      { ok: false, error: 'creatorId query parameter is required' },
      { status: 400 },
    );
  }

  const availability = await availabilityForCreator(creatorId);
  if (!availability) {
    return NextResponse.json(
      { ok: false, error: `Unknown creator: ${creatorId}` },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true, availability });
}
