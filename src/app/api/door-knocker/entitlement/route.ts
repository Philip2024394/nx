/**
 * /api/door-knocker/entitlement
 *
 *   GET  → { entitlement: null }
 *   POST → 503 payment_lane_not_live
 *
 * Scope (owner-authorised 2026-12-19, public-facing batch): this build
 * ships only the public-facing Door Knocker experience. There is NO
 * admin granting, NO entitlement persistence, and NO live payment
 * lane. This route exists so the public `/checkout/door-knocker` page
 * has a stable surface for its "Buy" CTA to hit — and so any direct
 * API attempt (curl, automation, a client that ignores a disabled
 * button) receives a clear structured refusal.
 *
 * Design invariants:
 *   - POST returns 503 BEFORE any store read, mutation or side effect.
 *     The only thing it does before responding is run the same-origin
 *     and rate-limit gates, so cross-origin callers get the same 403
 *     posture they would for any state-changing route, and burst
 *     callers get a 429 instead of being able to flood the endpoint.
 *   - GET does not create, infer, or simulate an entitlement row. It
 *     returns null for every caller including claimed shop owners.
 *     Later batches will introduce the store bucket; until then, the
 *     honest answer is "no entitlement exists in this build."
 *   - No `Set-Cookie`, no state mutation, no activation-looking
 *     response shapes anywhere in this file.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

export async function GET() {
  // GET is intentionally permissive (no CSRF check — reads are safe)
  // and intentionally honest: the public-facing batch has no
  // entitlement store. Anyone who asks gets null.
  const me = await getOrCreateVisitor();
  return NextResponse.json({
    entitlement: null,
    userId: me.id,
    reason: 'public_preview_build_has_no_entitlement_store',
  });
}

export async function POST(req: Request) {
  // Same-origin first — before any body parse, store read, or logging
  // that includes user data. Mirrors the posture on /api/subscribe.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  // Resolve visitor for the rate-limit key only. We do NOT branch the
  // 503 on guest vs claimed — the whole endpoint is dark in this
  // build; discriminating here would leak that a different response
  // exists for claimed users, which it does not.
  const me = await getOrCreateVisitor();
  if (!allow(`door-knocker-purchase:${me.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  // Structured refusal. 503 Service Unavailable is the honest HTTP
  // code: the resource exists but the payment lane behind it is not
  // live in this build.
  return NextResponse.json(
    {
      error: 'payment_lane_not_live',
      message:
        'Door Knocker purchase is not live in this build. No charge is ever taken here; no entitlement is created.',
    },
    { status: 503 },
  );
}
