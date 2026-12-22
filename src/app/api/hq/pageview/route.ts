/**
 * POST /api/hq/pageview — client-side page view beacon.
 *
 * Writes an analytics row with:
 *   • normalised path (client-supplied, re-sanitised server-side)
 *   • country from the `cf-ipcountry` header (server-only)
 *   • hashed session / ip / ua fingerprints (daily salt)
 *   • referrer HOSTNAME only (never full URL)
 *
 * Always returns 204 — analytics must never impact the user path.
 * Unauthenticated calls are recorded with `owner_id=null`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import {
  normaliseCountry,
  normalisePath,
  referrerHost,
  fingerprintSid,
  fingerprintIp,
  fingerprintUa,
  isBotUa,
} from '@/lib/hq/analytics/events';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const COOKIE = 'nex_sid';

const BodySchema = z.object({
  path: z.string().max(200).optional(),
  referrer: z.string().max(500).optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return new NextResponse(null, { status: 204 });
    }
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) return new NextResponse(null, { status: 204 });

    const ua = req.headers.get('user-agent') ?? '';
    const bot = isBotUa(ua);

    const me = await getVisitorOrNull();
    const sid = req.cookies.get(COOKIE)?.value ?? null;
    const ip =
      req.headers.get('cf-connecting-ip') ??
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      null;

    const path = normalisePath(parsed.data.path);
    if (!path) return new NextResponse(null, { status: 204 });

    const row = {
      at: new Date().toISOString(),
      path,
      country: normaliseCountry(req.headers.get('cf-ipcountry')),
      owner_id: me?.id ?? null,
      session_fp: fingerprintSid(sid),
      ip_fp: fingerprintIp(ip),
      ua_fp: fingerprintUa(ua),
      referrer_host: referrerHost(parsed.data.referrer),
      is_bot: bot,
    };

    try {
      await admin().from('page_view').insert(row);
    } catch {
      // drop silently; analytics must not break the app
    }
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    captureRouteError(err, {
      route: '/api/hq/pageview',
      httpMethod: 'POST',
      httpStatus: 204,
      errorCode: 'pageview_internal',
      severity: 'warn',
    });
    return new NextResponse(null, { status: 204 });
  }
}
