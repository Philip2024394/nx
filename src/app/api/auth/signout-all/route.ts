/**
 * POST /api/auth/signout-all — Stage G P2 (owner-sealed 2026-12-26).
 *
 * Invalidates every active session bound to the current user by
 * bumping `user.sessionVersion`. Every other session in flight has
 * its `sessionVersion` stamp frozen at the OLD value, so the
 * reader-side check in `getOrCreateVisitor()` rejects them on their
 * next request. The current session is additionally hard-revoked so
 * the caller does not have to wait for TTL or a future check.
 *
 * Why this is a separate route from /api/auth/signout:
 *   The "sign out the device I am holding" case is small-blast-radius
 *   and runs anonymously (no user id needed — just the sid). The
 *   "sign out every device" case has a bigger blast radius and
 *   requires that we KNOW who the caller is in the claimed sense;
 *   an anonymous visitor cannot invalidate sessions for a different
 *   user. The two paths share nothing structural beyond the cookie
 *   clear, so splitting the routes keeps each one explicit.
 *
 * Preconditions:
 *   - Same-origin CSRF gate.
 *   - Caller is a CLAIMED user. A transient guest session does not
 *     carry anyone else's sessions to invalidate; we 401 rather than
 *     silently no-op so the UI can route the user to the claim flow.
 *
 * Non-reveal:
 *   - Response body is `{ ok: true, invalidatedTo: <new version> }`
 *     on success. We disclose the new version so a client can
 *     verify, by checking its own cookie, that it is now the only
 *     surviving session. We do NOT disclose the count of sessions
 *     revoked — the user knows which devices they expected to be
 *     logged into; the server does not need to advertise the number.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { updateUser } from '@/lib/data/store';
import { rotateSession, revokeSession, COOKIE_OPTS } from '@/lib/session/rotate';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const { visitor, sid } = await getOrCreateVisitorWithSid();

  if (visitor.state !== 'claimed') {
    return NextResponse.json(
      {
        error: 'not_claimed',
        message:
          'Sign-out-all-devices requires a claimed account. A guest '
          + 'session owns no other sessions to invalidate.',
      },
      { status: 401 },
    );
  }

  // Step 1: bump the user's session version. Every OTHER cookie in
  // circulation with the pre-bump version is now a stale stamp and
  // will be rejected by the reader-side check in getOrCreateVisitor.
  const nextVersion = (visitor.sessionVersion ?? 0) + 1;
  await updateUser(visitor.id, { sessionVersion: nextVersion });

  // Step 2: mint a fresh cookie for the CALLER with the new stamp.
  // Without this the caller's own cookie, which carries the old
  // version, would be rejected on the next request — a self-logout
  // instead of "sign out everyone else." The old sid row is deleted
  // as part of rotateSession's contract.
  const rotated = await rotateSession(visitor.id, sid ?? null);

  // Step 3: belt-and-braces hard-revoke of the old sid in case the
  // user re-uses the previous cookie through some out-of-band
  // mechanism. rotateSession already deleted the row, but a
  // double-delete is safe.
  if (sid) {
    try { await revokeSession(sid); } catch { /* best effort */ }
  }

  const response = NextResponse.json({ ok: true, invalidatedTo: nextVersion });
  response.cookies.set({
    name: COOKIE_OPTS.name,
    value: rotated.signedCookie,
    httpOnly: COOKIE_OPTS.httpOnly,
    sameSite: COOKIE_OPTS.sameSite,
    secure: COOKIE_OPTS.secure,
    path: COOKIE_OPTS.path,
    maxAge: COOKIE_OPTS.maxAge,
  });
  return response;
}
