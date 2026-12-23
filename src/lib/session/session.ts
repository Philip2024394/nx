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
import { getSessionSecret } from './secret.ts';
import type { NexUser } from '../types';

const COOKIE_NAME = 'nex_sid';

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
    const u = await getUser(sess.userId);
    if (u) {
      await touchUser(u.id);
      return u;
    }
  }

  // Sid present but no row yet — create user + session bound to sid.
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
    const u = await getUser(sess.userId);
    if (u) {
      await touchUser(u.id);
      return { visitor: u, sid };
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
  return getUser(sess.userId);
}
