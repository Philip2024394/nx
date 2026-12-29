/**
 * POST /api/account/reset — reset an UNCLAIMED guest's account back to
 * a fresh starting state while keeping the same public NEX ID.
 *
 * This is the server-side companion to the Settings page
 * "Reset my NEX Account" dialog. It is deliberately separate from
 * DELETE /api/account, because:
 *   - DELETE anonymises and retires the nexId forever.
 *   - This route PRESERVES the nexId so the guest keeps the ID they
 *     already know, and wipes only profile/settings/shop state.
 *
 * Preconditions:
 *   - Caller must be holding a valid session cookie (`nex_sid`).
 *   - Caller must be in `state: 'guest'`. Claimed accounts cannot
 *     reset — they must use DELETE /api/account (quietly re-identifying
 *     a user whose slug and contacts other people hold would be wrong).
 *   - Body must be `{ confirm: true }` — matches the DELETE guard.
 *
 * The session cookie is NOT cleared on success: the browser continues
 * to carry the same sid, which still points at the same user id, which
 * still carries the same nexId.
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getOrCreateVisitor } from '@/lib/session/session';
import { resetAccount } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

const COOKIE = 'nex_sid';

export async function POST(req: Request) {
  // CSRF: a stray cross-origin reset must not wipe anyone's state.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getOrCreateVisitor();

  // Light rate limit keyed by user id.
  if (!allow(`account-reset:${me.id}`, 3, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  // Only guests can reset. Claimed accounts must go through DELETE.
  if (me.state !== 'guest') {
    return NextResponse.json({ error: 'not_eligible', reason: 'reset_is_guest_only' }, { status: 400 });
  }

  // Deliberate second signal from the UI — same shape as DELETE.
  let body: unknown = null;
  try { body = await req.json(); } catch { /* body is optional-ish */ }
  const confirmed = typeof body === 'object'
    && body !== null
    && (body as { confirm?: unknown }).confirm === true;
  if (!confirmed) return NextResponse.json({ error: 'not_confirmed' }, { status: 400 });

  // Pull the current sid off the cookie so resetAccount can keep it
  // alive while revoking any other sessions bound to this user.
  const jar = await cookies();
  const currentSid = jar.get(COOKIE)?.value ?? '';
  if (!currentSid) {
    return NextResponse.json({ error: 'no_session' }, { status: 401 });
  }

  const report = await resetAccount(me.id, currentSid);
  if (!report) return NextResponse.json({ error: 'reset_failed' }, { status: 400 });

  // Cookie left intact — same sid, same user, same nexId.
  return NextResponse.json({ ok: true, nexId: me.nexId, report });
}

export const dynamic = 'force-dynamic';
