/**
 * POST /api/hq/event — client-side funnel event ingestion.
 *
 * Owner 2026-12-22 governance: analytics events are UNTRUSTED input.
 *   • Event name must be in the server-side allowlist.
 *   • Context keys are allowlisted per event; unknown keys dropped.
 *   • Context values are string-coerced and length-capped.
 *   • No conversation bodies, PINs, payment secrets, or vault item ids.
 *   • Raw IP is never stored — only SHA-256(ip + daily salt).
 *   • Always returns 204 — the endpoint is fire-and-forget and must
 *     not reveal whether a row landed.
 *
 * This endpoint is NOT admin-gated: it is called by every visitor,
 * including anonymous ones. The HQ dashboard READS this table
 * through the admin gate separately.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import {
  FunnelEventBodySchema,
  sanitizeFunnelContext,
  normaliseCountry,
  normalisePath,
  fingerprintSid,
  isBotUa,
} from '@/lib/hq/analytics/events';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const COOKIE = 'nex_sid';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    const parsed = FunnelEventBodySchema.safeParse(raw);
    if (!parsed.success) {
      // Silent reject — client gets 204 either way.
      return new NextResponse(null, { status: 204 });
    }

    const ua = req.headers.get('user-agent') ?? '';
    if (isBotUa(ua)) return new NextResponse(null, { status: 204 });

    const me = await getVisitorOrNull();
    const sid = req.cookies.get(COOKIE)?.value ?? null;

    const country = normaliseCountry(req.headers.get('cf-ipcountry'));
    const path = normalisePath(parsed.data.path);
    const context = sanitizeFunnelContext(parsed.data.name, parsed.data.context);

    const row = {
      at: new Date().toISOString(),
      name: parsed.data.name,
      owner_id: me?.id ?? null,
      session_fp: fingerprintSid(sid),
      country,
      path,
      context,
    };

    try {
      await admin().from('funnel_event').insert(row);
    } catch {
      // Supabase unavailable → silently drop. Analytics must never
      // impact a user flow.
    }
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    captureRouteError(err, {
      route: '/api/hq/event',
      httpMethod: 'POST',
      httpStatus: 204,
      errorCode: 'funnel_event_internal',
      severity: 'warn',
    });
    return new NextResponse(null, { status: 204 });
  }
}
