/**
 * POST /api/claim/otp/start — Stage G P1 (owner-sealed 2026-12-26).
 *
 * Kicks off the out-of-band verification required before any claim
 * can convert a guest session into a NEX account. The route:
 *
 *   1. Rejects cross-origin requests (CSRF).
 *   2. Reads the trusted visitor id from the session cookie — the
 *      body is NEVER trusted for identity.
 *   3. Checks the configured OTP dispatcher is bound. If not, returns
 *      503 `verification_infrastructure_unavailable`. We never
 *      fabricate a fake success.
 *   4. Rate-limits by visitor id so a cookie-holder cannot spam the
 *      dispatcher bill. The resend cap inside the service is an
 *      additional belt-and-braces check.
 *   5. Calls `startChallenge`, which generates a six-digit code,
 *      hashes it for storage, and hands the plaintext to the
 *      dispatcher. The code NEVER appears in any response body.
 *
 * Owner-sealed guarantees this route honours:
 *   - "Prevent account claiming based solely on possession of a
 *     transient session cookie." — this is Step 1 of the two-step
 *     claim gate.
 *   - "Never expose OTPs in logs, responses or browser storage." —
 *     the response body is `{ ok: true }` on success; nothing more.
 *   - "Fail closed when verification infrastructure is unavailable."
 *     — 503 on no dispatcher, no partial state written.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { startChallenge } from '@/lib/claim/otp-service';
import { memoryOtpStore } from '@/lib/claim/otp-store-memory';
import { resolveDispatcher } from '@/lib/claim/otp-dispatcher-prod';
import { rid } from '@/lib/ids';

export const runtime = 'nodejs';

const Body = z.object({
  email: z.string().min(3).max(254),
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

  // Rate-limit per visitor id. Three sends in 15 minutes mirrors the
  // service-level cap; this edge-closest cap short-circuits before we
  // even generate a code or touch the store.
  if (!allow(`claim-otp-start:${visitor.id}`, 3, 15 * 60_000)) {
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

  const dispatcher = resolveDispatcher();
  const res = await startChallenge(
    memoryOtpStore,
    dispatcher,
    { userId: visitor.id, email: parsed.data.email },
    { now: () => new Date(), randomId: () => rid() },
  );

  if (res.kind === 'ok') {
    return NextResponse.json({ ok: true });
  }
  switch (res.code) {
    case 'infrastructure_unavailable':
      return NextResponse.json(
        {
          error: 'verification_infrastructure_unavailable',
          message:
            'Email verification is not currently configured. Account '
            + 'claiming is unavailable until an owner-approved email '
            + 'provider is bound.',
        },
        { status: 503 },
      );
    case 'invalid_email':
      return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
    case 'resend_limit_exceeded':
      return NextResponse.json(
        { error: 'resend_limit_exceeded' },
        { status: 429 },
      );
    case 'dispatcher_rejected':
      return NextResponse.json(
        { error: 'dispatcher_rejected' },
        { status: 502 },
      );
    default:
      return NextResponse.json({ error: 'unknown_error' }, { status: 500 });
  }
}
