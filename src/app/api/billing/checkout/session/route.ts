/**
 * POST /api/billing/checkout/session — create a Stripe Checkout Session
 * for any package in the universal catalogue.
 *
 * Request body:
 *   {
 *     packageCode: string,         // must exist in catalog.ts and be `available`
 *     returnPath?: string,         // in-app relative path to return to
 *     policyAccepted: true,        // required; failing this returns 412
 *     policyVersion: string        // must match catalogue entry
 *   }
 *
 * Three-layer doctrine:
 *   LAYER 1 (plan intent): this route records the user's checkout
 *      intent. It writes to `policy_acceptances` but never to
 *      `purchases`, `subscriptions`, or `entitlement_grants`.
 *   LAYER 2 (billing state): Stripe is authoritative. We rely on the
 *      checkout session as the single transaction boundary.
 *   LAYER 3 (entitlement): only the signature-verified webhook
 *      inserts into `entitlement_grants`.
 *
 * The client never sees price amounts directly — the amount is bound
 * to a Stripe price id resolved server-side so a tampered body can't
 * buy at a different price.
 */
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { getVisitorOrNull } from '@/lib/session/session';
import { stripeClient } from '@/lib/server/stripe';
import { priceIdForPackage, mintTransactionReference } from '@/lib/server/billing-price';
import { admin } from '@/lib/server/supabase-admin';
import { packageByCode } from '@/lib/billing/catalog';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';

function hashFingerprint(input: string): string {
  return createHash('sha256').update(input).digest('base64url').slice(0, 32);
}

export async function POST(req: Request): Promise<NextResponse> {
  let ownerIdForLog: string | null = null;
  try {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  ownerIdForLog = me?.id ?? null;
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  if (!allow(`checkout:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* fall through */ }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  const b = body as {
    packageCode?: unknown;
    returnPath?: unknown;
    policyAccepted?: unknown;
    policyVersion?: unknown;
  };

  if (typeof b.packageCode !== 'string') {
    return NextResponse.json({ error: 'invalid_package_code' }, { status: 400 });
  }
  const pkg = packageByCode(b.packageCode);
  if (!pkg) {
    return NextResponse.json({ error: 'unknown_package', packageCode: b.packageCode }, { status: 404 });
  }
  if (!pkg.available) {
    return NextResponse.json({ error: 'package_unavailable', packageCode: pkg.code }, { status: 409 });
  }

  if (b.policyAccepted !== true) {
    return NextResponse.json({ error: 'policy_not_accepted' }, { status: 412 });
  }
  if (typeof b.policyVersion !== 'string' || b.policyVersion !== pkg.disclosure.policyVersion) {
    return NextResponse.json({
      error: 'policy_version_mismatch',
      expected: pkg.disclosure.policyVersion,
      got: b.policyVersion,
    }, { status: 409 });
  }

  // Resolve the Stripe price id server-side. If the env is unset we
  // refuse — never mint a session with `undefined` as the price.
  let stripe;
  let priceId;
  try {
    stripe = stripeClient();
    priceId = priceIdForPackage(pkg);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'stripe_unavailable';
    return NextResponse.json({ error: msg }, { status: 503 });
  }

  const url = new URL(req.url);
  const base = `${url.protocol}//${url.host}`;
  const returnPath = typeof b.returnPath === 'string' && b.returnPath.startsWith('/')
    ? b.returnPath.slice(0, 200)
    : '/';

  const txnRef = mintTransactionReference();
  const ua = req.headers.get('user-agent') ?? '';
  const ipChain = req.headers.get('x-forwarded-for') ?? '';

  // Record the policy acceptance BEFORE creating the session. If the
  // record insert fails we don't create a billable session.
  const client = admin();
  const accept = await client.from('policy_acceptances').insert({
    owner_id: me.id,
    package_code: pkg.code,
    policy_version: pkg.disclosure.policyVersion,
    transaction_reference: txnRef,
    ip_fingerprint: hashFingerprint(ipChain),
    user_agent_fingerprint: hashFingerprint(ua),
  });
  if (accept.error) {
    return NextResponse.json({ error: 'policy_record_failed', detail: accept.error.message }, { status: 500 });
  }

  // If we have a prior customer row, reuse the Stripe customer id so
  // all charges for an owner land under one Stripe customer. Otherwise
  // let Stripe mint a new one; the webhook will persist the mapping on
  // the first `customer.*` event.
  const prior = await client
    .from('customers')
    .select('provider_customer_id')
    .eq('owner_id', me.id)
    .maybeSingle();
  const existingCustomer = prior.data?.provider_customer_id;

  const session = await stripe.checkout.sessions.create({
    mode: pkg.kind === 'recurring' ? 'subscription' : 'payment',
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: me.id,
    metadata: {
      nex_owner_id: me.id,
      nex_package_code: pkg.code,
      nex_policy_version: pkg.disclosure.policyVersion,
      nex_transaction_reference: txnRef,
    },
    // Mirror metadata onto the subscription / payment intent so later
    // events carry the identity even if `client_reference_id` isn't
    // available on that event type.
    ...(pkg.kind === 'recurring'
      ? {
          subscription_data: {
            metadata: {
              nex_owner_id: me.id,
              nex_package_code: pkg.code,
            },
          },
        }
      : {
          payment_intent_data: {
            metadata: {
              nex_owner_id: me.id,
              nex_package_code: pkg.code,
              nex_transaction_reference: txnRef,
            },
          },
        }),
    ...(existingCustomer ? { customer: existingCustomer } : { customer_creation: 'always' as const }),
    success_url: `${base}/checkout/success?txn=${encodeURIComponent(txnRef)}&pkg=${encodeURIComponent(pkg.code)}&return=${encodeURIComponent(returnPath)}`,
    cancel_url: `${base}/checkout/cancel?pkg=${encodeURIComponent(pkg.code)}&return=${encodeURIComponent(returnPath)}`,
    allow_promotion_codes: true,
  });

  // Record the session id onto the acceptance for cross-reference.
  await client
    .from('policy_acceptances')
    .update({ provider_checkout_session: session.id })
    .eq('transaction_reference', txnRef)
    .eq('owner_id', me.id);

  return NextResponse.json({
    url: session.url,
    sessionId: session.id,
    transactionReference: txnRef,
  });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/billing/checkout/session',
      httpMethod: 'POST',
      httpStatus: 500,
      errorCode: 'checkout_session_internal',
      ownerId: ownerIdForLog,
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}
