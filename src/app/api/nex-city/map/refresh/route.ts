/**
 * POST /api/nex-city/map/refresh — drop the cached NEX City map snapshot.
 *
 * Two authorised callers only:
 *
 *   1. An HQ operator with `city:environments:manage` (via the existing
 *      HQ admin session). The HQ-facing city-environments console uses
 *      this path as a "force refresh now" button when a new placement
 *      has just been approved and the operator doesn't want to wait for
 *      the nightly cron.
 *
 *   2. The platform cron (Vercel Cron or any scheduler). Identified by
 *      `Authorization: Bearer ${CRON_SECRET}` — the Vercel convention
 *      (env var auto-injected on cron invocations when the project has
 *      `CRON_SECRET` set). The sealed cron entry in `vercel.json` hits
 *      this route once a day so newly-approved merchants appear on the
 *      discovery map in the next daily batch — exactly the "HQ controls
 *      the schedule, runs automatically" contract. `NEX_CITY_CRON_SECRET`
 *      is also accepted as an override when a deployment wants to use a
 *      feature-scoped secret instead of the platform-wide one.
 *
 * Every failure mode collapses to 404 — we NEVER tell the caller which
 * authorisation path they tried or why it failed.
 *
 * Side-effect: calls `revalidateTag('nex-city-map-snapshot')`. The next
 * page render of `/nex-city/map` (or the next server-side read of
 * `getNexCityMapSnapshot`) will rebuild the marker set from the current
 * placements — no merchant data is mutated.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin, hqNotFound } from '@/lib/hq/server/require-admin';
import { isCityManager } from '@/lib/nex-city/permissions';
import { revalidateMapSnapshot } from '@/lib/nex-city/map-snapshot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Constant-time string compare so a bearer-token mismatch cannot be
 * distinguished by timing. `Buffer` is Node-only (matches `runtime =
 * 'nodejs'` above). Mismatched lengths return false without copying
 * either byte string.
 */
function timingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  // Side-channel: `timingSafeEqual` only runs when lengths match, which
  // is safe because the secret is a fixed-size token.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { timingSafeEqual: tse } = require('node:crypto') as typeof import('node:crypto');
  return tse(ba, bb);
}

function hasValidCronBearer(req: NextRequest): boolean {
  // Prefer the feature-scoped secret; fall back to the platform one
  // (Vercel auto-injects `CRON_SECRET` into cron invocations).
  const expected =
    process.env.NEX_CITY_CRON_SECRET ?? process.env.CRON_SECRET ?? null;
  if (!expected) return false;
  const header = req.headers.get('authorization') ?? '';
  const prefix = 'Bearer ';
  if (!header.startsWith(prefix)) return false;
  return timingSafeEqual(header.slice(prefix.length), expected);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // ─── Cron path ───────────────────────────────────────────────────
  if (hasValidCronBearer(req)) {
    revalidateMapSnapshot();
    return NextResponse.json(
      {
        ok: true,
        source: 'cron',
        refreshedAt: new Date().toISOString(),
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  }

  // ─── HQ operator path ────────────────────────────────────────────
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  if (!isCityManager(gate.ctx.role)) return hqNotFound();

  revalidateMapSnapshot();
  return NextResponse.json(
    {
      ok: true,
      source: 'hq',
      refreshedAt: new Date().toISOString(),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
