/**
 * POST /api/live/sponsorship/demo/reset
 *
 * Deletes every demo-tagged sponsorship record. Server-side predicate:
 * (`id` starts with DEMO_PREFIX) AND (`__demo === true`). Refuses to
 * run if any non-demo record is detected — guards against a future
 * bug silently wiping real data.
 *
 * Owner safeguard 2026-12-23 reset-isolation requirement: this route
 * is the only one authorised to delete sponsorship records in bulk.
 */
import { NextResponse } from 'next/server';
import { resetDemoRecords } from '@/lib/live/sponsorship/store';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const report = await resetDemoRecords();
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'reset_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 400 },
    );
  }
}
