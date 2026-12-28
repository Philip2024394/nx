/**
 * POST /api/claim/otp/verify — Stage G P1 (owner-sealed 2026-12-26).
 *
 * Step 2 of the OTP claim gate. Accepts `{ email, code }`, looks up
 * the active challenge for (visitor.id, emailHash), compares the
 * submitted code in constant time, and marks the challenge verified
 * on success. Does NOT itself mutate the user row — that write is
 * performed by `/api/claim` only when the claim body also arrives,
 * so a verified-but-unclaimed state exists briefly in the store but
 * never leaks to any publicly-readable surface.
 *
 * Non-reveal rules enforced here:
 *   - Response body is `{ ok: true }` on success or
 *     `{ error: <code> }` on failure. No challenge id, no attempts
 *     remaining, no email hash.
 *   - All failure codes except `too_many_attempts` collapse to
 *     `invalid_or_expired`. `too_many_attempts` is the only
 *     actionable signal ("start a new challenge") so hiding it
 *     would just confuse the UI without helping security.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { verifyChallenge } from '@/lib/claim/otp-service';
import { memoryOtpStore } from '@/lib/claim/otp-store-memory';
import { rid } from '@/lib/ids';

export const runtime = 'nodejs';

const Body = z.object({
  email: z.string().min(3).max(254),
  code: z.string().regex(/^[0-9]{6}$/, 'code_must_be_six_digits'),
});

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const { visitor } = await getOrCreateVisitorWithSid();

  // Verify is cheaper than start but still a brute-force surface —
  // 20 tries per 5 min per visitor is enough for a human to mistype
  // and resend-with-fresh-code while being well below a brute-force
  // rate against a 10^6-code space (the attempts cap on the row
  // itself is 5, so at most 5 true probes get through before the
  // row locks).
  if (!allow(`claim-otp-verify:${visitor.id}`, 20, 5 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const res = await verifyChallenge(
    memoryOtpStore,
    { userId: visitor.id, email: parsed.data.email, code: parsed.data.code },
    { now: () => new Date(), randomId: () => rid() },
  );

  if (res.kind === 'ok') {
    return NextResponse.json({ ok: true });
  }
  switch (res.code) {
    case 'too_many_attempts':
      return NextResponse.json(
        { error: 'too_many_attempts' },
        { status: 429 },
      );
    case 'invalid_email':
    case 'invalid_or_expired':
    default:
      return NextResponse.json(
        { error: 'invalid_or_expired' },
        { status: 400 },
      );
  }
}
