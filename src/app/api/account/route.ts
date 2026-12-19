/**
 * DELETE /api/account — permanently anonymise the caller's own NEX
 * account. Covers both claimed accounts ("Delete account") and the
 * unclaimed-guest case ("Reset my NEX Guest ID") — same cascade, only
 * the user-facing wording changes on the client.
 *
 * What happens server-side:
 *   1. The session is resolved from the HttpOnly cookie. If the caller
 *      isn't holding a session, there is nothing to delete.
 *   2. deleteAccount(me.id) runs the full cascade (see store.ts):
 *        - revokes every live session for that user (not just this one)
 *        - deletes products/subscription/baskets/invitations
 *        - anonymises quote-request PII
 *        - keeps conversations + messages intact so the other party's
 *          history continues to render
 *        - flips the user row to state='deleted' with PII cleared
 *   3. The response expires the current sid cookie so the browser's
 *      next request is treated as a brand-new visitor and middleware
 *      mints a fresh guest id.
 *
 * Honest limits called out in UI copy (NOT in this file):
 *   - No reach into backups or offline copies.
 *   - Other users' local caches may show the old name until they
 *     refetch.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { deleteAccount } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

const COOKIE = 'nex_sid';

export async function DELETE(req: Request) {
  // CSRF: a stray cross-origin DELETE must not take the account.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getOrCreateVisitor();

  // Light rate limit keyed by the acting user id — defensive against a
  // single compromised session flooding deletes on itself (idempotent
  // after the first success, but we still prefer not to log 1000 events).
  if (!allow(`account-delete:${me.id}`, 3, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  // Honesty: we treat 'deleted' as a successful no-op rather than error.
  if (me.state === 'deleted') {
    const res = NextResponse.json({ ok: true, alreadyDeleted: true });
    res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
    return res;
  }

  // Simple confirmation guard — the client must send a body with
  // { confirm: true } so a stray DELETE can't take the whole account.
  // Not a password re-prompt (we don't have passwords); it's a
  // deliberate second signal from the UI.
  let body: unknown = null;
  try { body = await req.json(); } catch { /* body is optional-ish */ }
  const confirmed = typeof body === 'object'
    && body !== null
    && (body as { confirm?: unknown }).confirm === true;
  if (!confirmed) return NextResponse.json({ error: 'not_confirmed' }, { status: 400 });

  const priorState = me.state;
  const report = await deleteAccount(me.id);
  if (!report) return NextResponse.json({ error: 'delete_failed' }, { status: 400 });

  const res = NextResponse.json({ ok: true, priorState, report });
  // Expire the sid cookie so the caller re-enters as a fresh guest.
  res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}

// Referenced only to silence an unused-import warning if the build
// insists on noting req parameters. The handler already consumes req.
export const dynamic = 'force-dynamic';
