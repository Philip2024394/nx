/**
 * Session rotation — Node-side primitive.
 *
 * Rotation story:
 *   - A sensitive action (recovery sign-in; later: passkey authn) must
 *     NEVER leave the pre-authenticated sid alive. A phone found open on a
 *     bus has a guest sid; recovering an account from it must mint a FRESH
 *     sid for the recovered account and invalidate the one the finder was
 *     holding.
 *   - We do that by:
 *       1. Generating a new random sid (24 random bytes, HMAC-signed).
 *       2. Writing a fresh Session row bound to the recovered userId.
 *       3. DELETING the old sid row so any later use of that cookie is an
 *          unknown-session and middleware mints it a new guest.
 *       4. Returning the signed cookie value for the caller to Set-Cookie.
 *
 * Why this is a separate module (not in session.ts):
 *   - session.ts is the READ side (verify + resolve). Rotation is a WRITE
 *     side with distinct responsibilities. Keeping them separate makes it
 *     obvious in diffs which side of the auth boundary a change is on.
 *
 * Why the pure helpers live below:
 *   - `randomSid` + `sign` are pure (depend only on node:crypto and the
 *     secret). They can be tested without touching the data store or
 *     Next.js runtime.
 *   - `rotateSessionWithStore` is the testable orchestrator — takes a
 *     store ops interface. Production code calls `rotateSession` which
 *     binds it to the real store.
 *
 * Why not reuse middleware's sign():
 *   - Middleware runs in Edge runtime (crypto.subtle). This module is
 *     Node-side (node:crypto). The SECRET and the HMAC algorithm match
 *     exactly, so a cookie signed here verifies against middleware's
 *     verify() and vice versa.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { getSessionSecret } from './secret.ts';
import type { Session } from '../types';

const COOKIE_NAME = 'nex_sid';

function toB64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomSid(): string {
  return toB64Url(randomBytes(24));
}

export function sign(sid: string): string {
  const mac = createHmac('sha256', getSessionSecret()).update(sid).digest('base64url');
  return `${sid}.${mac}`;
}

export interface SessionStoreOps {
  putSession(session: Session): Promise<void> | void;
  deleteSession(sid: string): Promise<void> | void;
  hasSession(sid: string): Promise<boolean> | boolean;
}

export interface RotateResult {
  /** The new opaque sid (unsigned, store key). */
  sid: string;
  /** The HMAC-signed cookie value — this is what goes into Set-Cookie. */
  signedCookie: string;
  /** The rotated-away sid, if the caller supplied one. For logging only. */
  previousSid: string | null;
}

/**
 * Testable orchestrator. Writes a new session, deletes the old one if
 * known, returns the signed cookie. No knowledge of the real store.
 *
 * Stage F P1.5 (2026-12-26): accepts an optional `sessionVersion` stamp
 * to mint onto the new row. Reader-side compare against the user's
 * current version is what gives sensitive mutations (claim, recovery)
 * an immediate-logout effect on every OTHER session that was alive at
 * the time. The parameter stays optional so pure-test callers can keep
 * their existing call sites.
 */
export async function rotateSessionWithStore(
  ops: SessionStoreOps,
  userId: string,
  previousSid: string | null,
  now: Date = new Date(),
  sessionVersion?: number,
): Promise<RotateResult> {
  if (!userId) throw new Error('rotateSession: userId required');
  const sid = randomSid();
  const iso = now.toISOString();
  await ops.putSession({ sid, userId, createdAt: iso, lastSeenAt: iso, sessionVersion });
  if (previousSid && (await ops.hasSession(previousSid))) {
    await ops.deleteSession(previousSid);
  }
  return { sid, signedCookie: sign(sid), previousSid };
}

/**
 * Convenience: build the Set-Cookie options block used by both rotation
 * (into an authenticated session) and sign-out (clearing to maxAge=0).
 * Mirrors the flags used by the middleware so cookie semantics do not
 * drift across minters.
 */
export const COOKIE_OPTS = {
  name: COOKIE_NAME,
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  // Stage F P1.1 (2026-12-26): matched to middleware's reduced 14d TTL.
  // Rotation emits this maxAge whenever the cookie is re-stamped (claim,
  // recovery, or future sensitive action). Kept in lockstep with
  // `COOKIE_MAX_AGE` in middleware.ts so the two minters cannot drift.
  maxAge: 60 * 60 * 24 * 14,
};

// ---------------------------------------------------------------------------
// Production bindings. Kept at the bottom of the module so test files can
// import the pure helpers (above) without the test-runner's ESM resolver
// also chasing the data-store import chain.
// ---------------------------------------------------------------------------

/**
 * Production entrypoint. Binds `rotateSessionWithStore` to the real data
 * store. Routes call this; tests call the pure variant with a stub.
 */
export async function rotateSession(
  userId: string,
  previousSid: string | null,
): Promise<RotateResult> {
  const { __unsafe_loadStore, __unsafe_persistSoon } = await import('../data/store');
  const store = await __unsafe_loadStore();
  const ops: SessionStoreOps = {
    putSession: (s) => { store.sessions[s.sid] = s; },
    deleteSession: (sid) => { delete store.sessions[sid]; },
    hasSession: (sid) => Boolean(store.sessions[sid]),
  };
  // Stage F P1.5: stamp the user's CURRENT sessionVersion onto the new
  // row. If the user has no stamp yet (legacy), stamp 0 — the compare
  // treats absent as 0 so no false logouts.
  const user = store.users[userId];
  const stamp = user?.sessionVersion ?? 0;
  const result = await rotateSessionWithStore(ops, userId, previousSid, new Date(), stamp);
  await __unsafe_persistSoon();
  return result;
}

/**
 * Hard-revoke: delete the sid row. Used by /api/auth/signout. The caller
 * is responsible for setting the clearing cookie on the response.
 */
export async function revokeSession(sid: string): Promise<void> {
  if (!sid) return;
  const { __unsafe_loadStore, __unsafe_persistSoon } = await import('../data/store');
  const store = await __unsafe_loadStore();
  if (store.sessions[sid]) {
    delete store.sessions[sid];
    await __unsafe_persistSoon();
  }
}
