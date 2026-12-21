/**
 * POST /api/billing/portal — create a Stripe Customer Portal session.
 *
 * The owner lands in Stripe's hosted UI to manage payment methods,
 * download invoices, update billing details, and cancel. Portal events
 * flow back through the webhook so our billing state stays current.
 *
 * We refuse the request if we have no `customers` row for the caller —
 * portal only makes sense once there's a Stripe customer attached.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { stripeClient } from '@/lib/server/stripe';
import { admin } from '@/lib/server/supabase-admin';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<NextResponse> {
  let ownerIdForLog: string | null = null;
  try {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  ownerIdForLog = me.id;

  if (!allow(`portal:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const client = admin();
  const { data } = await client
    .from('customers')
    .select('provider_customer_id')
    .eq('owner_id', me.id)
    .maybeSingle();

  if (!data?.provider_customer_id) {
    return NextResponse.json({ error: 'no_customer' }, { status: 404 });
  }

  let stripe;
  try {
    stripe = stripeClient();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'stripe_unavailable';
    return NextResponse.json({ error: msg }, { status: 503 });
  }

  const url = new URL(req.url);
  const base = `${url.protocol}//${url.host}`;

  const session = await stripe.billingPortal.sessions.create({
    customer: data.provider_customer_id,
    return_url: `${base}/billing`,
  });

  return NextResponse.json({ url: session.url });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/billing/portal',
      httpMethod: 'POST',
      httpStatus: 500,
      errorCode: 'portal_session_internal',
      ownerId: ownerIdForLog,
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}
