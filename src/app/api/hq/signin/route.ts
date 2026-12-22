/**
 * POST /api/hq/signin
 *
 * Records a sign-in event. Called by the NEX sign-in / claim path once
 * the server-side session is established. The event kind is
 * SERVER-DETERMINED — the client cannot claim 'first_seen'.
 *
 *   kind='first_seen' — this user id had no prior signin_event rows
 *   kind='return'     — prior rows exist
 *   kind='claim'      — server caller asserted (reserved for the claim
 *                       flow; the route verifies by checking the
 *                       NexUser.claimedAt flag)
 *
 * Always returns 204. Client cannot distinguish signed-in vs new.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { normaliseCountry, fingerprintSid } from '@/lib/hq/analytics/events';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const COOKIE = 'nex_sid';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const me = await getVisitorOrNull();
    if (!me) return new NextResponse(null, { status: 204 });

    const country = normaliseCountry(req.headers.get('cf-ipcountry'));
    const sid = req.cookies.get(COOKIE)?.value ?? null;

    let kind: 'first_seen' | 'return' | 'claim' = 'return';
    // "claim" if the user row has a claimedAt timestamp set in the last
    // minute. The NexUser type carries this.
    const claimedAt = (me as { claimedAt?: string | null }).claimedAt ?? null;
    if (claimedAt) {
      const ageMs = Date.now() - new Date(claimedAt).getTime();
      if (ageMs < 60_000) kind = 'claim';
    }

    // Decide first_seen vs return by checking if any prior signin row exists.
    try {
      const db = admin();
      const { data: prior, error } = await db
        .from('signin_event')
        .select('id')
        .eq('owner_id', me.id)
        .limit(1);
      if (!error && (!prior || prior.length === 0) && kind !== 'claim') {
        kind = 'first_seen';
      }
      await db.from('signin_event').insert({
        at: new Date().toISOString(),
        owner_id: me.id,
        kind,
        country,
        session_fp: fingerprintSid(sid),
      });
    } catch {
      // never propagate analytics failures
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    captureRouteError(err, {
      route: '/api/hq/signin',
      httpMethod: 'POST',
      httpStatus: 204,
      errorCode: 'signin_event_internal',
      severity: 'warn',
    });
    return new NextResponse(null, { status: 204 });
  }
}
