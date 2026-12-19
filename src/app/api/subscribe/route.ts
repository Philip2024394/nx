import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { resolveBillingMarket } from '@/lib/billing/market';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

/**
 * POST /api/subscribe
 *
 * This route has NO paid-write capability. Live billing requires:
 *   - separate owner approval,
 *   - a production payment-provider integration with cryptographic
 *     webhook verification + durable replay protection, and
 *   - the paid-write seam documented in `src/lib/data/store.ts`
 *     alongside `ensureFreeSubscription`.
 *
 * CC-W3-1 (owner-sealed 2026-12-19): the general-purpose
 * `setSubscription` writer has been removed from the store, so even
 * if a future code change reintroduced a `billingActive: true` write
 * here, the store would refuse it at the type level — there is no
 * exported function capable of accepting that value. The only way
 * ordinary application code can touch the subscriptions bucket is
 * `ensureFreeSubscription(userId)`, which is strictly create-if-absent
 * and only ever writes a Free non-entitled row.
 *
 * W-SEC changes carried forward (owner-authorised 2026-12-19):
 *   1. Strict request body — MUST be an empty JSON object.
 *      `.strict()` rejects unknown keys (plain `z.object({})` strips).
 *   2. Server-authoritative market — resolved from the visitor record
 *      via `resolveBillingMarket`, which currently returns `unresolved`
 *      for every user (W-POLICY/W-COUNTRY are deferred).
 *
 * Current responses:
 *   - 403 when caller is a guest
 *   - 400 on invalid JSON or unknown body keys
 *   - 409 `market_unresolved` otherwise (no subscription row is written)
 */
const Body = z.object({}).strict();

export async function POST(req: Request) {
  // CSRF: reject cross-origin subscribe. The route currently cannot
  // activate billing, but wiring the gate now means a future paid-write
  // enablement ships with the defence in place rather than having to be
  // retro-fitted under time pressure.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') {
    return NextResponse.json({ error: 'registration_required' }, { status: 403 });
  }

  // Rate limit — same rationale as CSRF above. 5/min is tight because
  // subscription is a one-shot state change for a user; a legitimate
  // flow retries on network error, not on 400/409 payload errors.
  if (!allow(`subscribe:${visitor.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const market = await resolveBillingMarket(visitor);
  if (market.state !== 'resolved') {
    return NextResponse.json(
      { error: 'market_unresolved', reason: market.reason },
      { status: 409 }
    );
  }

  // Unreachable today (market always `unresolved`). When W-POLICY lands,
  // this is NOT where paid activation will be wired in — a real paid-
  // write path requires provider-signed confirmation through the future
  // verifier described in `src/lib/data/store.ts`. This branch returns
  // the market-unresolved error so the surface is uniform until that
  // workstream lands.
  return NextResponse.json(
    { error: 'paid_activation_not_implemented' },
    { status: 501 }
  );
}
