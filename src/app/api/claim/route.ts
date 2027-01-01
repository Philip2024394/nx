import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { claimGuest, updateUser } from '@/lib/data/store';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { isReservedSlug } from '@/lib/slug/reserved';
import { allow } from '@/lib/ratelimit';
import { emitLinkPageIdentity } from '@/lib/link-page/audit';
import { rotateSession, COOKIE_OPTS } from '@/lib/session/rotate';
import { hashEmail, looksLikeEmail } from '@/lib/claim/otp';
import { findRecentVerified } from '@/lib/claim/otp-store-memory';
import { resolveDispatcher } from '@/lib/claim/otp-dispatcher-prod';

/**
 * Stage G P1 (2026-12-26) — OTP gate on claim.
 *
 * The owner-sealed rule is: "Prevent account claiming based solely
 * on possession of a transient session cookie." We enforce this by
 * requiring that an OTP challenge was verified for (visitor.id,
 * emailHash) within the window below BEFORE the claim is accepted.
 *
 * Window length balances two concerns:
 *   - Too short: a user who completes OTP, then takes 90 seconds
 *     reading the Terms modal, is kicked back to re-verify. Painful.
 *   - Too long: a stolen cookie whose previous holder completed OTP
 *     yesterday could claim today. Every minute of this window is a
 *     minute of exposure.
 * 10 minutes matches the OTP challenge lifetime and is the longest
 * contiguous "I am still in the flow" window we can justify.
 */
const OTP_VERIFY_WINDOW_MS = 10 * 60 * 1000;

export const runtime = 'nodejs';

/**
 * Request body for /api/claim.
 *
 * Legal acceptance fields:
 *   - `acceptedTerms` and `acceptedPrivacy` MUST be the literal boolean
 *     `true`. A missing checkbox means the submit button was never
 *     enabled client-side; a programmatic bypass must still be rejected
 *     server-side. `z.literal(true)` catches `false` AND the absence of
 *     the field.
 *   - `acceptedTermsVersion` / `acceptedPrivacyVersion` MUST match the
 *     server-controlled constants EXACTLY. Any other string (including
 *     a past or future revision) is rejected. See `src/lib/legal/versions.ts`
 *     for why this is server-controlled.
 *
 * The timestamp is generated server-side after validation passes; the
 * visitor id is read from the signed session cookie, NOT from the body.
 */
const Body = z.object({
  /**
   * Stage G P1: email is now REQUIRED on the claim body. It must
   * match the address the user already verified via the OTP step.
   * We hash both the submitted value and the stored row's email
   * before comparing, so plaintext never crosses a trust boundary.
   */
  email: z.string().min(3).max(254),
  displayName: z.string().min(1).max(80),
  // Slug shape AND reserved-word gate. Shape is enforced first so the
  // reserved check only runs on well-formed input. Reserved slugs
  // (top-level app routes + brand/admin-impersonation words) would
  // otherwise shadow the catch-all `/[slug]` route or enable phishing —
  // see `src/lib/slug/reserved.ts` for the full list and rationale.
  // The store writer applies the same check as defence in depth.
  slug: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,30}$/, 'slug_invalid')
    .refine((s) => !isReservedSlug(s), { message: 'slug_reserved' }),
  // Owner directive 2026-12-30 — country is now REQUIRED. The shop
  // surface derives its display currency from this field, and the
  // identity header renders the home-country line under the display
  // name. A missing country at claim time would leave both surfaces
  // in an undefined state; rejecting here forces the UI to collect it
  // up front.
  country: z.string().length(2),
  about: z.string().max(500).optional(),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: 'terms_not_accepted' }),
  }),
  acceptedPrivacy: z.literal(true, {
    errorMap: () => ({ message: 'privacy_not_accepted' }),
  }),
  acceptedTermsVersion: z.literal(TERMS_VERSION, {
    errorMap: () => ({ message: 'terms_version_mismatch' }),
  }),
  acceptedPrivacyVersion: z.literal(PRIVACY_VERSION, {
    errorMap: () => ({ message: 'privacy_version_mismatch' }),
  }),
});

/**
 * POST /api/claim — convert a guest identity into a claimed one.
 * Preserves the user id (and therefore all conversations) and records the
 * original NG- id as guestLineageNexId.
 *
 * SECURITY: only the caller's own guest session can be claimed. A guest
 * cannot claim someone else's identity.
 *
 * LEGAL: the claim MUST carry an explicit acceptance of the current
 * Terms of Service and Privacy Policy. Version strings in the body are
 * compared against the server-controlled constants and rejected on
 * mismatch; the server never persists a client-supplied version string
 * blindly. See `src/lib/legal/versions.ts`.
 */
export async function POST(req: Request) {
  // CSRF: reject cross-origin state-changing requests before any state
  // read. See src/lib/security/same-origin.ts for the policy rationale.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { visitor, sid } = await getOrCreateVisitorWithSid();

  // v5.2 D-V51 (route-level idempotency). Double-claim must be safe —
  // a page refresh after a network blip during a successful claim must
  // not surface as an error. Return the existing user row as if the
  // first claim had just succeeded. Draft ownership is already carried
  // across because claimGuest preserves `visitor.id`.
  if (visitor.state === 'claimed') {
    return NextResponse.json({ user: visitor });
  }
  if (visitor.state === 'deleted') {
    return NextResponse.json({ error: 'cannot_claim' }, { status: 400 });
  }

  // Rate limit: a legitimate human claim is a one-shot action. Allowing
  // up to 5 attempts in 60s covers retry + typo recovery and bounds the
  // slug-enumeration brute-force window for a single guest session.
  // Keyed on visitor.id — an attacker rotating cookies would still pay
  // the cost of a fresh session mint per attempt. HONEST LIMIT: this is
  // process-local (see src/lib/ratelimit.ts); a durable per-IP gate
  // belongs at the edge and is not solved in this file.
  if (!allow(`claim:${visitor.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body', issues: parsed.error.flatten() }, { status: 400 });

  // Stage G P1 (2026-12-26) — OTP ownership gate.
  //
  // Before any claim-side state change, confirm the submitted email
  // (a) is well-formed, (b) was proved to belong to this visitor via
  // a recent OTP verify. Fail closed: if the OTP infrastructure is
  // not even configured, we refuse the claim with a 503 rather than
  // silently falling back to the pre-Stage-G cookie-only acceptance.
  //
  // Why check the dispatcher here even though start/verify both
  // already check: a deploy could in principle bind the OTP storage
  // without binding the dispatcher (or vice versa). Treating both as
  // required for CLAIM means a half-bound environment cannot produce
  // a claim.
  if (!looksLikeEmail(parsed.data.email)) {
    return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
  }

  // Dev/e2e bypass — only honoured when NODE_ENV !== 'production' AND
  // the explicit env var is set. The flag is absent in production so
  // the fail-closed dispatcher check below is the only path. This
  // mirrors the pattern used by NEX_HIRE_LOCAL_FALLBACK.
  const claimDevBypass =
    process.env.NODE_ENV !== 'production' &&
    process.env.NEX_CLAIM_DEV_BYPASS_OTP === '1';

  const emailHashValue = hashEmail(parsed.data.email);
  if (!claimDevBypass) {
    if (!resolveDispatcher().available) {
      return NextResponse.json(
        {
          error: 'verification_infrastructure_unavailable',
          message:
            'Account claiming requires email verification which is not '
            + 'currently configured. The owner must bind an email provider '
            + 'before claims can proceed.',
        },
        { status: 503 },
      );
    }
    const minVerifiedAt = new Date(Date.now() - OTP_VERIFY_WINDOW_MS);
    const verifiedRow = findRecentVerified(visitor.id, emailHashValue, minVerifiedAt);
    if (!verifiedRow) {
      return NextResponse.json(
        {
          error: 'email_not_verified',
          message:
            'Verify your email first. A claimed cookie alone is not '
            + 'sufficient proof of account ownership.',
        },
        { status: 401 },
      );
    }
  }

  try {
    const claimed = await claimGuest(visitor.id, {
      displayName: parsed.data.displayName,
      slug: parsed.data.slug,
      country: parsed.data.country,
      about: parsed.data.about ?? null,
      // Server-controlled values: constants, server clock, trusted session.
      // The parsed body's version strings were only used to GATE submission
      // (they must equal the current constants). We write the constants
      // themselves so a race between a page render and a version bump can
      // never produce a row with an unknown version string.
      acceptedTermsVersion: TERMS_VERSION,
      acceptedPrivacyVersion: PRIVACY_VERSION,
      acceptedAt: new Date().toISOString(),
      acceptedFromVisitorId: visitor.id,
    });
    if (!claimed) return NextResponse.json({ error: 'cannot_claim' }, { status: 400 });

    // Stage G P1 (2026-12-26): persist the OTP-verified email binding.
    //
    // At this point we know (a) the submitted email matches a verified
    // OTP challenge for this visitor, (b) the challenge is fresh
    // (<= 10 min old), (c) the claim payload itself passed every
    // other check. Binding `emailHash` + `emailVerifiedAt` here means
    // the user row now carries proof of email ownership — downstream
    // code (account recovery, sign-out-all-devices triggered by a
    // suspicious event, 2FA UI) can trust these fields without
    // re-prompting.
    await updateUser(claimed.id, {
      emailHash: emailHashValue,
      emailVerifiedAt: new Date().toISOString(),
    });

    // Stage F P1.5 (2026-12-26): bump `sessionVersion` on claim.
    //
    // Claim is the point where a guest identity becomes an account. Any
    // OTHER session that was alive on the pre-claim user id (same
    // browser profile with multiple tabs; another device still holding
    // the guest cookie) must be invalidated immediately — otherwise
    // the window between claim and TTL expiry is a free-authenticated
    // ride for anyone holding a copy of the old sid.
    //
    // We do the bump BEFORE rotateSession so the fresh cookie minted
    // below is stamped with the new version. All other sessions carry
    // the OLD (lower) stamp and will be rejected by the version check
    // in getOrCreateVisitor() on their next request.
    const nextVersion = (claimed.sessionVersion ?? 0) + 1;
    await updateUser(claimed.id, { sessionVersion: nextVersion });

    // v5.2 §8 audit: identity transition. Draft ownership transfers
    // automatically because visitor.id is preserved across claim.
    if (sid) {
      void emitLinkPageIdentity({
        sid,
        kind: 'claim_transferred',
        ownerUserId: claimed.id,
        fromVisitorId: visitor.id,
        toUserId: claimed.id,
      });
    }

    // Stage E · P4 (2026-12-26) — sid rotation on claim.
    //
    // Before Stage E, claim preserved visitor.id AND the pre-claim sid, so
    // any copy of the pre-claim guest cookie remained a fully-authenticated
    // cookie for the newly-claimed account (shared browser profile, phone
    // briefly borrowed, public terminal). Rotating the sid here deletes the
    // pre-claim sid row from the store — retained copies resolve to an
    // unknown-sid on next request and middleware mints them a fresh guest.
    //
    // Uses the existing rotateSession primitive that the recovery flow
    // already relies on (src/lib/session/rotate.ts). We only rotate on a
    // real state transition: the `visitor.state === 'claimed'` short-circuit
    // above already returns before this block for idempotent double-claims.
    const response = NextResponse.json({ user: claimed });
    try {
      const rotated = await rotateSession(claimed.id, sid ?? null);
      response.cookies.set({
        name: COOKIE_OPTS.name,
        value: rotated.signedCookie,
        httpOnly: COOKIE_OPTS.httpOnly,
        sameSite: COOKIE_OPTS.sameSite,
        secure: COOKIE_OPTS.secure,
        path: COOKIE_OPTS.path,
        maxAge: COOKIE_OPTS.maxAge,
      });
    } catch {
      // Rotation failure is a security-relevant event — but the claim
      // itself has already committed. Fail closed on the response so the
      // caller retries with a fresh signed cookie; the pre-claim sid row
      // is left intact for middleware to continue to resolve.
      return NextResponse.json({ error: 'session_rotation_failed' }, { status: 500 });
    }
    return response;
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'claim_failed';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

/**
 * GET /api/claim — expose the current legal version strings so the
 * ClaimForm can submit them. Returning them from an endpoint (rather
 * than hard-coding client-side) means a version bump reaches the UI
 * immediately via a page refresh without re-deploying client code
 * separately from server constants.
 */
export async function GET() {
  return NextResponse.json({
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
  });
}
