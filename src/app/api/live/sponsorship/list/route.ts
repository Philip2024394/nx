/**
 * GET /api/live/sponsorship/list
 *
 * Returns the full campaign list. Every record carries `__demo: true`
 * (safeguard 2 — server-enforced). The ranker in Batch D consumes this
 * endpoint to populate the Shop Shelf + attribution strips.
 */
import { NextResponse } from 'next/server';
import { listCampaigns } from '@/lib/live/sponsorship/store';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const campaigns = await listCampaigns();
    return NextResponse.json({ ok: true, campaigns });
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'list_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
