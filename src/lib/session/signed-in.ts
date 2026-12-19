/**
 * Signed-in session hook (owner directive 2026-12-19 — mobile splash
 * page + direct app entry).
 *
 * This is the server-side resolution point referenced by the mobile
 * splash routing in `src/app/page.tsx`: when a user opens NEX on
 * mobile, call `getSignedInSession()`; if it returns non-null, the
 * entry page redirects straight into the app (Chat tab). If it
 * returns null, the user sees the splash.
 *
 * ---
 *
 * ## Current implementation: ALWAYS RETURNS NULL
 *
 * NEX does not yet have a credential-based authentication system (no
 * email/password, no session token issued by a Sign In action). The
 * `NexUser` identity model has three states — `guest` / `claimed` /
 * `deleted` — and the owner has sealed the rule that "Claiming a NEX
 * ID is not the same as signing in." A `claimed` visitor cookie is
 * still a cookie-state transition, not an authenticated identity.
 *
 * Until the credential-auth screen ships (tracked separately), this
 * function returns `null` unconditionally. That means every mobile
 * entry today sees the splash — no visitor is ever treated as signed
 * in, no cookie is interpreted as an authentication token, and no
 * client-supplied flag is trusted.
 *
 * ## When credential auth lands
 *
 * Replace the `return null` below with the real check — read the
 * signed session cookie, verify the HMAC, resolve the user row. The
 * entry-page redirect at `src/app/page.tsx` is already wired against
 * this helper, so no caller changes are needed when the real check
 * is dropped in.
 *
 * Do NOT change the shape of what's returned without updating the
 * caller: a non-null return means "signed-in — redirect to Chat".
 */
import type { NexUser } from '../types';

/**
 * Current signed-in session. Returns `null` when the visitor is not
 * holding a credential-authenticated session.
 *
 * Dependency: credential-auth entry point (owner directive §3). Until
 * that lands this function is dormant — never returns non-null — and
 * the mobile splash shows for every unsigned visitor.
 */
export async function getSignedInSession(): Promise<NexUser | null> {
  // No credential model exists yet. See module header for the full
  // honest explanation. Flip this to a real cookie+HMAC verify once
  // the Sign In screen issues a real session token.
  return null;
}
