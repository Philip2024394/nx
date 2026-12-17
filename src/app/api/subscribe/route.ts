import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { setSubscription } from '@/lib/data/store';
import { planForMarket } from '@/lib/plans';

const Body = z.object({ market: z.enum(['UK', 'ASIA']) });

/**
 * POST /api/subscribe
 *
 * Records an INTENT to subscribe. No live billing. No real charge is made.
 * Live billing requires separate owner approval + provider credentials.
 */
export async function POST(req: Request) {
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return NextResponse.json({ error: 'registration_required' }, { status: 403 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 });

  const plan = planForMarket(parsed.data.market);
  const sub = await setSubscription({
    userId: visitor.id,
    planId: plan.id,
    market: plan.market,
    status: 'active', // dev-only — a real activation would wait for provider webhook
    renewedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    billingActive: false, // never true without owner approval
  });
  return NextResponse.json({ subscription: sub, note: 'dev_only_no_charge_taken' });
}
