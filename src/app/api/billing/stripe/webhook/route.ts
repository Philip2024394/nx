/**
 * POST /api/billing/stripe/webhook — signature-verified Stripe events.
 *
 * Three-layer billing doctrine: this route is the SOLE writer of
 * billing state (`customers`, `subscriptions`, `purchases`) and the
 * SOLE writer of the entitlement layer (`entitlement_grants`). No
 * client-driven route ever writes any of these tables.
 *
 * Idempotency: `billing_events.event_id` is the primary key. A replay
 * of the same event id becomes an `idempotent_skip` with no state
 * change.
 *
 * Owner identity: resolved from `checkout.session.completed`
 * `client_reference_id`, or from `customer.subscription.*` /
 * `payment_intent.*` metadata.nex_owner_id. If neither is present the
 * event is logged as `rejected` and no billing or entitlement row is
 * written — we require the identity to have been set at checkout.
 *
 * Events handled:
 *   checkout.session.completed          -> record customer, record
 *                                          subscription OR purchase,
 *                                          grant capabilities
 *   customer.subscription.{created,
 *     updated, deleted}                 -> update subscription row,
 *                                          move capabilities to grace
 *                                          or reactivate accordingly
 *   payment_intent.succeeded            -> back-stop for one-time
 *                                          purchases that didn't
 *                                          arrive via checkout.*
 *   invoice.payment_failed              -> move capabilities to grace
 *   charge.refunded                     -> mark purchase refunded,
 *                                          revoke matching caps
 */
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import type Stripe from 'stripe';
import { stripeClient, stripeWebhookSecret } from '@/lib/server/stripe';
import { admin } from '@/lib/server/supabase-admin';
import { packageByCode } from '@/lib/billing/catalog';
import {
  grantPackageCapabilities,
  graceCapabilitiesForSubscription,
  reactivateCapabilitiesForSubscription,
} from '@/lib/server/entitlement-writer';
import { captureRouteError } from '@/lib/server/error-logger';
import { syncUserTierFromBilling } from '@/lib/server/user-tier-sync';

export const dynamic = 'force-dynamic';

function fingerprint(raw: string): string {
  return createHash('sha256').update(raw).digest('base64url');
}

function extractOwnerId(event: Stripe.Event): string | null {
  const obj = event.data?.object as unknown as Record<string, unknown> | undefined;
  if (!obj) return null;
  const cr = (obj as { client_reference_id?: unknown }).client_reference_id;
  if (typeof cr === 'string' && cr.length > 0) return cr;
  const meta = (obj as { metadata?: Record<string, unknown> }).metadata ?? {};
  const mid = meta.nex_owner_id;
  if (typeof mid === 'string' && mid.length > 0) return mid;
  return null;
}

function extractPackageCode(event: Stripe.Event): string | null {
  const obj = event.data?.object as unknown as Record<string, unknown> | undefined;
  const meta = (obj as { metadata?: Record<string, unknown> } | undefined)?.metadata ?? {};
  const code = meta.nex_package_code;
  return typeof code === 'string' ? code : null;
}

type SubscriptionWithPeriod = Stripe.Subscription & {
  current_period_end?: number | null;
  ended_at?: number | null;
  canceled_at?: number | null;
};

// ---------------------------------------------------------------
// door_knocker: campaign row seed on first-confirmed purchase.
//
// Door Knocker is a one-time-purchase family (starter / professional
// / elite). On confirmed payment we seed a `door_knocker_campaigns`
// row in state 'pending_acceptance'. No further state transition is
// automatic — campaign acceptance (OWNER-DECISION-DK-1) and the
// 72-hour completion clock are owner-governed workflows that run
// outside this webhook.
//
// Idempotency: the schema has a unique constraint on
// (provider_payment_intent). A webhook replay therefore cannot create
// a second campaign row for the same payment, even if the back-stop
// path and checkout.session.completed both fire. The insert is done
// via upsert with onConflict so both call sites are safe.
// ---------------------------------------------------------------
async function ensureDoorKnockerCampaign(
  ownerId: string,
  packageCode: string,
  paymentIntent: string,
  purchaseRowId: string | null,
): Promise<void> {
  if (!packageCode.startsWith('door_knocker_')) return;
  const client = admin();
  await client.from('door_knocker_campaigns').upsert(
    {
      owner_id: ownerId,
      tier_code: packageCode,
      purchase_id: purchaseRowId,
      provider_payment_intent: paymentIntent,
      state: 'pending_acceptance',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'provider_payment_intent' },
  );
}

// ---------------------------------------------------------------
// customer upsert — keep the owner_id ↔ stripe_customer_id mapping.
// ---------------------------------------------------------------
async function upsertCustomer(ownerId: string, customerId: string, email?: string | null, country?: string | null) {
  const client = admin();
  await client.from('customers').upsert({
    owner_id: ownerId,
    provider: 'stripe',
    provider_customer_id: customerId,
    email: email ?? null,
    country: country ?? null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'owner_id' });
}

// ---------------------------------------------------------------
// checkout.session.completed — may be subscription or payment.
// ---------------------------------------------------------------
async function applyCheckoutCompleted(event: Stripe.Event, ownerId: string): Promise<'applied' | 'rejected'> {
  const session = event.data.object as Stripe.Checkout.Session;
  const client = admin();
  const packageCode = extractPackageCode(event);
  const pkg = packageCode ? packageByCode(packageCode) : null;
  if (!pkg) return 'rejected';

  const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  if (!customerId) return 'rejected';

  await upsertCustomer(
    ownerId,
    customerId,
    session.customer_details?.email ?? null,
    session.customer_details?.address?.country ?? null,
  );

  const txnRef = (session.metadata?.nex_transaction_reference as string | undefined) ?? null;

  if (pkg.kind === 'recurring' && session.mode === 'subscription') {
    const subId = typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;
    if (!subId) return 'rejected';

    const sub = (await stripeClient().subscriptions.retrieve(subId)) as SubscriptionWithPeriod;
    const planCode = sub.items.data[0]?.price?.id ?? 'unknown';
    const periodEnd = sub.current_period_end
      ? new Date(sub.current_period_end * 1000)
      : null;

    const { error } = await client.from('subscriptions').upsert({
      owner_id: ownerId,
      provider: 'stripe',
      provider_customer_id: customerId,
      provider_subscription_id: sub.id,
      plan_code: planCode,
      status: sub.status,
      current_period_end: periodEnd ? periodEnd.toISOString() : null,
      expired_at: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'provider,provider_subscription_id' });
    if (error) return 'rejected';

    const g = await grantPackageCapabilities(ownerId, pkg.code, 'subscription', sub.id, periodEnd);
    return g.ok ? 'applied' : 'rejected';
  }

  if (pkg.kind === 'one_time' && session.mode === 'payment') {
    const pi = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
    if (!pi) return 'rejected';

    const upserted = await client.from('purchases').upsert({
      owner_id: ownerId,
      provider: 'stripe',
      provider_payment_intent: pi,
      provider_checkout_session: session.id,
      package_code: pkg.code,
      capability_codes: pkg.grants,
      amount_minor: session.amount_total ?? 0,
      currency: (session.currency ?? pkg.currency).toUpperCase(),
      status: 'succeeded',
      policy_version: pkg.disclosure.policyVersion,
      policy_accepted_at: new Date().toISOString(),
      transaction_reference: txnRef,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'provider,provider_payment_intent' }).select('id').maybeSingle();
    if (upserted.error) return 'rejected';

    // One-time purchases don't have an expiry; activeUntil = null.
    const g = await grantPackageCapabilities(ownerId, pkg.code, 'purchase', pi, null);
    if (!g.ok) return 'rejected';

    // Seed the Door Knocker campaign row on first-sight for this
    // payment intent. Idempotent via the unique constraint.
    await ensureDoorKnockerCampaign(ownerId, pkg.code, pi, upserted.data?.id ?? null);
    return 'applied';
  }

  return 'rejected';
}

// ---------------------------------------------------------------
// subscription lifecycle — updates `subscriptions` + grace/reactivate.
// ---------------------------------------------------------------
async function applySubscriptionLifecycle(event: Stripe.Event, ownerId: string): Promise<'applied' | 'rejected'> {
  const sub = event.data.object as SubscriptionWithPeriod;
  const client = admin();
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
  if (!customerId) return 'rejected';

  const planCode = sub.items.data[0]?.price?.id ?? 'unknown';
  const periodEnd = sub.current_period_end ? new Date(sub.current_period_end * 1000) : null;
  const endedAtUnix = sub.ended_at ?? sub.canceled_at ?? null;
  const expiredAt = (sub.status === 'canceled' || sub.status === 'incomplete_expired')
    ? (endedAtUnix ? new Date(endedAtUnix * 1000) : new Date())
    : null;

  const { error } = await client.from('subscriptions').upsert({
    owner_id: ownerId,
    provider: 'stripe',
    provider_customer_id: customerId,
    provider_subscription_id: sub.id,
    plan_code: planCode,
    status: sub.status,
    current_period_end: periodEnd ? periodEnd.toISOString() : null,
    expired_at: expiredAt ? expiredAt.toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'provider,provider_subscription_id' });
  if (error) return 'rejected';

  if (sub.status === 'active' || sub.status === 'trialing') {
    await reactivateCapabilitiesForSubscription(ownerId, sub.id, periodEnd);
  } else if (sub.status === 'past_due' || sub.status === 'unpaid') {
    await graceCapabilitiesForSubscription(ownerId, sub.id);
  } else if (sub.status === 'canceled' || sub.status === 'incomplete_expired') {
    await graceCapabilitiesForSubscription(ownerId, sub.id);
  }
  return 'applied';
}

// ---------------------------------------------------------------
// payment_intent.succeeded — back-stop in case the checkout.session
// event wasn't delivered. Creates the `purchases` row if missing;
// grants capabilities idempotently.
// ---------------------------------------------------------------
async function applyPaymentIntentSucceeded(event: Stripe.Event, ownerId: string): Promise<'applied' | 'rejected'> {
  const pi = event.data.object as Stripe.PaymentIntent;
  const client = admin();
  const packageCode = extractPackageCode(event);
  const pkg = packageCode ? packageByCode(packageCode) : null;
  if (!pkg || pkg.kind !== 'one_time') return 'rejected';

  const existing = await client
    .from('purchases')
    .select('id')
    .eq('provider', 'stripe')
    .eq('provider_payment_intent', pi.id)
    .maybeSingle();
  if (existing.data) return 'applied';

  const txnRef = (pi.metadata?.nex_transaction_reference as string | undefined) ?? null;
  const customerId = typeof pi.customer === 'string' ? pi.customer : pi.customer?.id;
  if (customerId) await upsertCustomer(ownerId, customerId);

  const inserted = await client.from('purchases').insert({
    owner_id: ownerId,
    provider: 'stripe',
    provider_payment_intent: pi.id,
    package_code: pkg.code,
    capability_codes: pkg.grants,
    amount_minor: pi.amount_received ?? pi.amount ?? 0,
    currency: (pi.currency ?? pkg.currency).toUpperCase(),
    status: 'succeeded',
    policy_version: pkg.disclosure.policyVersion,
    policy_accepted_at: new Date().toISOString(),
    transaction_reference: txnRef,
  }).select('id').maybeSingle();
  if (inserted.error) return 'rejected';

  const g = await grantPackageCapabilities(ownerId, pkg.code, 'purchase', pi.id, null);
  if (!g.ok) return 'rejected';

  await ensureDoorKnockerCampaign(ownerId, pkg.code, pi.id, inserted.data?.id ?? null);
  return 'applied';
}

// ---------------------------------------------------------------
// charge.refunded — mark purchase refunded; revoke capabilities.
// ---------------------------------------------------------------
async function applyChargeRefunded(event: Stripe.Event, ownerId: string): Promise<'applied' | 'rejected'> {
  const ch = event.data.object as Stripe.Charge;
  const client = admin();
  const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
  if (!pi) return 'rejected';

  const prior = await client
    .from('purchases')
    .select('capability_codes')
    .eq('provider', 'stripe')
    .eq('provider_payment_intent', pi)
    .maybeSingle();

  await client
    .from('purchases')
    .update({ status: 'refunded', updated_at: new Date().toISOString() })
    .eq('provider', 'stripe')
    .eq('provider_payment_intent', pi);

  if (prior.data?.capability_codes?.length) {
    await client
      .from('entitlement_grants')
      .update({
        state: 'revoked',
        updated_at: new Date().toISOString(),
      })
      .eq('owner_id', ownerId)
      .eq('source', 'purchase')
      .eq('source_ref', pi);
  }
  return 'applied';
}

// ---------------------------------------------------------------
// Router
// ---------------------------------------------------------------
export async function POST(req: Request): Promise<NextResponse> {
  const sig = req.headers.get('stripe-signature');
  if (!sig) return NextResponse.json({ error: 'missing_signature' }, { status: 400 });

  let stripe;
  let whsec;
  try {
    stripe = stripeClient();
    whsec = stripeWebhookSecret();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'stripe_unavailable';
    return NextResponse.json({ error: msg }, { status: 503 });
  }

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, whsec);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'bad_signature';
    return NextResponse.json({ error: 'invalid_signature', detail: msg }, { status: 400 });
  }

  const client = admin();

  // Idempotency: look up by event_id.
  const existing = await client
    .from('billing_events')
    .select('event_id, write_outcome')
    .eq('event_id', event.id)
    .maybeSingle();
  if (existing.data) {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  const ownerId = extractOwnerId(event);
  let outcome: 'applied' | 'rejected' | 'idempotent_skip' = 'rejected';

  try {
    if (!ownerId) {
      outcome = 'rejected';
    } else if (event.type === 'checkout.session.completed') {
      outcome = await applyCheckoutCompleted(event, ownerId);
    } else if (
      event.type === 'customer.subscription.created' ||
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      outcome = await applySubscriptionLifecycle(event, ownerId);
    } else if (event.type === 'payment_intent.succeeded') {
      outcome = await applyPaymentIntentSucceeded(event, ownerId);
    } else if (event.type === 'invoice.payment_failed') {
      const inv = event.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null };
      const subId = typeof inv.subscription === 'string' ? inv.subscription : inv.subscription?.id;
      if (subId) {
        await graceCapabilitiesForSubscription(ownerId, subId);
        outcome = 'applied';
      } else {
        outcome = 'rejected';
      }
    } else if (event.type === 'charge.refunded') {
      outcome = await applyChargeRefunded(event, ownerId);
    } else {
      outcome = 'idempotent_skip';
    }

    // Recompute users.tier cache + user_tier_events ledger for any
    // event that could have moved the user between free and paid.
    // Idempotent — a no-op write when the computed tier matches the
    // cached value. Failures are logged via captureRouteError (the
    // outer try/catch catches them) and do not revert the billing
    // writes above; the cache can self-heal on the next event.
    if (
      outcome === 'applied' &&
      ownerId &&
      (event.type === 'checkout.session.completed' ||
        event.type === 'customer.subscription.created' ||
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted' ||
        event.type === 'invoice.payment_failed' ||
        event.type === 'charge.refunded')
    ) {
      try {
        await syncUserTierFromBilling(ownerId, event.type);
      } catch (e) {
        captureRouteError(e, {
          route: '/api/billing/stripe/webhook',
          httpMethod: 'POST',
          httpStatus: 200,
          errorCode: 'user_tier_sync_failed',
          ownerId,
          context: { event_type: event.type, event_id: event.id },
        });
      }
    }
  } catch (e: unknown) {
    outcome = 'rejected';
    const cid = captureRouteError(e, {
      route: '/api/billing/stripe/webhook',
      httpMethod: 'POST',
      httpStatus: 200,
      errorCode: 'stripe_webhook_apply_failed',
      ownerId: ownerId ?? null,
      context: { event_type: event.type, event_id: event.id },
    });
    await client.from('billing_events').insert({
      event_id: event.id,
      provider: 'stripe',
      event_type: event.type,
      signature_verified: true,
      source: 'webhook',
      payload_fingerprint: fingerprint(raw),
      previous_state: null,
      new_state: { error: e instanceof Error ? e.message : String(e), correlation_id: cid },
      write_outcome: outcome,
    });
    return NextResponse.json({ ok: true, outcome });
  }

  await client.from('billing_events').insert({
    event_id: event.id,
    provider: 'stripe',
    event_type: event.type,
    signature_verified: true,
    source: 'webhook',
    payload_fingerprint: fingerprint(raw),
    previous_state: null,
    new_state: null,
    write_outcome: outcome,
  });

  return NextResponse.json({ ok: true, outcome });
}
