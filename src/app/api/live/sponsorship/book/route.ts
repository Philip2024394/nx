/**
 * POST /api/live/sponsorship/book
 *
 * Creates a draft sponsorship campaign. Discriminated by `kind`:
 *   - `shop_shelf`         : general Shop Shelf campaign
 *   - `early_bird_creator` : Early Bird Creator Sponsorship (locked)
 *   - `free_discovery`     : Free Shop Discovery promotion
 *
 * Owner safeguards:
 *   - Server strips any client-supplied `__demo` or `id` fields.
 *   - Writes gated by `requireDemoMode()` (NEX_LIVE_DEMO=1).
 *   - Returns the full persisted record, not `{ok:true}`.
 */
import { NextResponse } from 'next/server';
import {
  bookShopShelf,
  bookEarlyBirdCreator,
  bookFreeDiscovery,
} from '@/lib/live/sponsorship/store';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const kind = body.kind;

  try {
    if (kind === 'shop_shelf') {
      const record = await bookShopShelf(body);
      return NextResponse.json({ ok: true, campaign: record });
    }
    if (kind === 'early_bird_creator') {
      const record = await bookEarlyBirdCreator(body);
      return NextResponse.json({ ok: true, campaign: record });
    }
    if (kind === 'free_discovery') {
      const record = await bookFreeDiscovery(body);
      return NextResponse.json({ ok: true, campaign: record });
    }
    return NextResponse.json(
      { error: 'invalid_kind', detail: `Unknown kind: ${String(kind)}` },
      { status: 400 },
    );
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        error: 'book_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 400 },
    );
  }
}
