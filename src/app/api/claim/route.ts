import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { claimGuest } from '@/lib/data/store';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { isReservedSlug } from '@/lib/slug/reserved';
import { allow } from '@/lib/ratelimit';
import { emitLinkPageIdentity } from '@/lib/link-page/audit';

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
  country: z.string().length(2).optional(),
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

  try {
    const claimed = await claimGuest(visitor.id, {
      displayName: parsed.data.displayName,
      slug: parsed.data.slug,
      country: parsed.data.country ?? null,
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
    return NextResponse.json({ user: claimed });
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
