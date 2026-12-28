/**
 * POST /api/auth/signout — Stage F P1.2 (2026-12-26).
 *
 * The missing dedicated logout endpoint flagged in the Stage E P4 audit.
 * Prior to this route, "log out" was a pure client-side cookie clear,
 * which left the server-side session row alive in the store — a stolen
 * cookie survived the user's intent to end the session.
 *
 * Behaviour:
 *   1. Same-origin CSRF check (identical gate to /api/claim). A sign-
 *      out triggered by an unexpected origin is refused so a CSRF
 *      cannot force-log-out a user.
 *   2. Read the signed sid from the cookie and hard-revoke it in the
 *      session store via `revokeSession`. Verification uses the same
 *      HMAC path as `getVisitorOrNull` — a forged cookie is silently
 *      treated as "no sid to revoke" (the response still clears the
 *      cookie on the caller for defence in depth).
 *   3. Clear the client cookie by setting maxAge=0. The browser drops
 *      the stored value immediately.
 *
 * What this route does NOT do:
 *   - It does not sign-out "all devices." That's intentionally a
 *     separate action (and will use the `sessionVersion` bump in
 *     Stage F P1.5 when added). A per-cookie revoke is the minimum
 *     primitive every UI logout button needs.
 *   - It does not require a request body. Logout is idempotent and
 *     always safe to re-invoke.
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSessionSecret } from '@/lib/session/secret';
import { revokeSession, COOKIE_OPTS } from '@/lib/session/rotate';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const runtime = 'nodejs';

const COOKIE_NAME = 'nex_sid';

/**
 * Local verify — mirrors the one in session.ts. Duplicated (rather than
 * imported) to keep this route's import surface narrow: we only need to
 * recover the sid for revocation, not the full visitor row.
 */
function verifySid(signed: string): string | null {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const sid = signed.slice(0, dot);
  const mac = signed.slice(dot + 1);
  const expected = createHmac('sha256', getSessionSecret())
    .update(sid)
    .digest('base64url');
  try {
    const a = Buffer.from(mac, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return sid;
}

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value ?? '';
  const sid = raw ? verifySid(raw) : null;

  // Hard-revoke only when we can resolve a sid. A forged/garbage cookie
  // has no store row to delete; still fall through to clear the cookie.
  if (sid) {
    try {
      await revokeSession(sid);
    } catch {
      // Store-side failures do not block the client-side clear. The
      // response below drops the cookie regardless; a later request
      // with the same signed cookie will hit the TTL/version check.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: COOKIE_OPTS.name,
    value: '',
    httpOnly: COOKIE_OPTS.httpOnly,
    sameSite: COOKIE_OPTS.sameSite,
    secure: COOKIE_OPTS.secure,
    path: COOKIE_OPTS.path,
    maxAge: 0,
  });
  return response;
}
