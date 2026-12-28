/**
 * Guest-first session system — read side.
 *
 * Cookies are minted and signed by the Edge middleware (src/middleware.ts).
 * This module only READS the cookie and lazily creates the user row in the
 * data store the first time a sid is seen.
 *
 * Rules:
 *  - The public NEX ID is NOT an authentication credential.
 *  - Sessions are opaque HMAC-signed values in HttpOnly SameSite=Lax cookies.
 *  - Clearing cookies may lose the guest identity if not yet claimed — the
 *    UI explains this.
 */
import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createGuestUserForSid, getSession, getUser, touchUser } from '../data/store';
import { revokeSession } from './rotate.ts';
import { getSessionSecret } from './secret.ts';
import type { NexUser } from '../types';

const COOKIE_NAME = 'nex_sid';
/**
 * Stage F P1.4 (2026-12-26): server-side TTL enforcement.
 *
 * Mirrors the Set-Cookie `maxAge` in middleware.ts + rotate.ts. The
 * browser already drops expired cookies; this is a belt-and-braces
 * check in case a cookie bypassed browser expiry (manual replay,
 * imported into another agent). Must stay in lockstep with those two
 * maxAge values — bump all three together.
 */
const COOKIE_MAX_AGE_MS = 60 * 60 * 24 * 14 * 1000;

function verify(signed: string): string | null {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const sid = signed.slice(0, dot);
  const mac = signed.slice(dot + 1);
  const expected = createHmac('sha256', getSessionSecret()).update(sid).digest('base64url');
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

/**
 * Return the current user. If the sid is new (first visit), lazily create a
 * guest row keyed by the sid. The cookie itself is set by middleware.
 */
export async function getOrCreateVisitor(): Promise<NexUser> {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  const sid = raw ? verify(raw) : null;

  if (!sid) {
    // Middleware should have set a cookie — this is reached only when a
    // client bypasses middleware entirely. Return a transient anonymous row
    // so UI doesn't crash; next request will carry the cookie.
    const transient = await createGuestUserForSid(`transient-${Math.random().toString(36).slice(2)}`);
    return transient;
  }

  const sess = await getSession(sid);
  if (sess) {
    // Stage F P1.4: server-side TTL. If the row was minted more than
    // COOKIE_MAX_AGE_MS ago, treat as expired — revoke and fall through
    // so the caller is remade as a fresh guest. The browser's own
    // cookie-expiry handles the normal case; this catches replayed or
    // artifact-persisted cookies.
    const createdMs = Date.parse(sess.createdAt);
    const ttlExpired = Number.isFinite(createdMs)
      && (Date.now() - createdMs) > COOKIE_MAX_AGE_MS;
    if (ttlExpired) {
      await revokeSession(sid);
    } else {
      const u = await getUser(sess.userId);
      if (u) {
        // Stage F P1.5: session-version enforcement. An identity-
        // critical mutation (claim, future recovery) bumps the user's
        // `sessionVersion`; sessions minted BEFORE that bump carry a
        // lower stamp and must be invalidated. Legacy rows with no
        // stamp on either side compare as 0 == 0 so they survive.
        const userVer = u.sessionVersion ?? 0;
        const sessVer = sess.sessionVersion ?? 0;
        if (sessVer < userVer) {
          await revokeSession(sid);
        } else {
          await touchUser(u.id);
          return u;
        }
      }
    }
  }

  // Sid present but no row yet (or just revoked by the two checks
  // above) — create user + session bound to sid. For a revoked session
  // this means the cookie now resolves to a fresh guest rather than
  // the previous claimed user, which is exactly what we want.
  return createGuestUserForSid(sid);
}

/**
 * Return `{ visitor, sid }` for routes that need both (audit emit,
 * write-bucket lookup). `sid` is null only when the client bypassed
 * middleware — the visitor row is still returned in a transient form
 * so the route can decide to reject or continue.
 */
export async function getOrCreateVisitorWithSid(): Promise<{ visitor: NexUser; sid: string | null }> {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  const sid = raw ? verify(raw) : null;
  if (!sid) {
    const transient = await createGuestUserForSid(`transient-${Math.random().toString(36).slice(2)}`);
    return { visitor: transient, sid: null };
  }
  const sess = await getSession(sid);
  if (sess) {
    // Mirror of the two checks in getOrCreateVisitor — kept in sync by
    // hand because this entry point is used by routes that need the
    // sid too (audit emit, write-bucket). Same semantics: invalid →
    // revoke the row, fall through to a fresh guest bound to the sid.
    const createdMs = Date.parse(sess.createdAt);
    const ttlExpired = Number.isFinite(createdMs)
      && (Date.now() - createdMs) > COOKIE_MAX_AGE_MS;
    if (ttlExpired) {
      await revokeSession(sid);
    } else {
      const u = await getUser(sess.userId);
      if (u) {
        const userVer = u.sessionVersion ?? 0;
        const sessVer = sess.sessionVersion ?? 0;
        if (sessVer < userVer) {
          await revokeSession(sid);
        } else {
          await touchUser(u.id);
          return { visitor: u, sid };
        }
      }
    }
  }
  const user = await createGuestUserForSid(sid);
  return { visitor: user, sid };
}

export async function getVisitorOrNull(): Promise<NexUser | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const sid = verify(raw);
  if (!sid) return null;
  const sess = await getSession(sid);
  if (!sess) return null;
  // Stage F P1.4/P1.5: same gates as getOrCreateVisitor. This entry
  // point is used by callers who want "are you a current logged-in
  // user?" with no side-effect. For them, TTL-expired or version-
  // mismatched sessions MUST read as null. We also revoke the dead
  // row opportunistically so the next write-side call doesn't trip
  // the same check — the caller doesn't need to know we did this.
  const createdMs = Date.parse(sess.createdAt);
  if (Number.isFinite(createdMs) && (Date.now() - createdMs) > COOKIE_MAX_AGE_MS) {
    await revokeSession(sid);
    return null;
  }
  const u = await getUser(sess.userId);
  if (!u) return null;
  const userVer = u.sessionVersion ?? 0;
  const sessVer = sess.sessionVersion ?? 0;
  if (sessVer < userVer) {
    await revokeSession(sid);
    return null;
  }
  return u;
}
