/**
 * POST /api/live/sponsorship/renew
 *
 * Records a renewal offer at the then-current rate. Owner principle:
 * "no automatic renewal and no automatic charge at expiry" — the offer
 * is explicitly `accepted: false`. The advertiser must POST a fresh
 * `/book` + `/transition` chain to actually re-book.
 *
 * Body: { campaignId: string, currentMetrics: PerformanceMetrics }
 */
import { NextResponse } from 'next/server';
import { offerRenewal } from '@/lib/live/sponsorship/store';
import { CampaignNotFoundError } from '@/lib/live/sponsorship/store/state-machine';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';
import type { PerformanceMetrics } from '@/lib/live/sponsorship/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: {
    campaignId?: unknown;
    currentMetrics?: PerformanceMetrics;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (typeof body.campaignId !== 'string' || body.campaignId.length === 0) {
    return NextResponse.json({ error: 'missing_campaignId' }, { status: 400 });
  }
  if (!body.currentMetrics || typeof body.currentMetrics !== 'object') {
    return NextResponse.json(
      { error: 'missing_currentMetrics' },
      { status: 400 },
    );
  }

  try {
    const offer = await offerRenewal(body.campaignId, body.currentMetrics);
    return NextResponse.json({ ok: true, offer });
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    if (err instanceof CampaignNotFoundError) {
      return NextResponse.json(
        { error: 'not_found', detail: err.message },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        error: 'renew_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 400 },
    );
  }
}
