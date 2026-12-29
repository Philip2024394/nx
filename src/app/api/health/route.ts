/**
 * GET /api/health — liveness probe.
 *
 * Purpose: confirm the Next.js runtime is reachable and responsive. No
 * external I/O, no database reads, no secret lookups. Always returns 200
 * unless the process itself is unable to serve requests (in which case
 * the platform load-balancer will take the instance out of rotation on
 * connection failure).
 *
 * Shape:
 *   { ok: true, service: "nx", uptimeSeconds, timestamp }
 *
 * No PII, no secrets, no env var values. Safe to expose publicly — same
 * surface a reverse proxy, uptime monitor, or Cloudflare Workers probe
 * will hit.
 *
 * Distinct from `/api/ready` which checks dependency configuration.
 * Liveness answers "is the process alive"; readiness answers "can the
 * process do useful work right now".
 */
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const BOOTED_AT_MS = Date.now();

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      ok: true,
      service: 'nx',
      uptimeSeconds: Math.floor((Date.now() - BOOTED_AT_MS) / 1000),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );
}
