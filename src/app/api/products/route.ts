import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { createProduct, getSubscription, listProductsByShop, setSubscription } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';

const New = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  priceMinor: z.number().int().min(0).max(10_000_000),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']),
  published: z.boolean().default(false),
});

/** POST /api/products — create a product for the caller's shop. Enforces the 5-free limit on publish. */
export async function POST(req: Request) {
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = New.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  // Ensure the caller has a subscription row (defaults to free).
  let sub = await getSubscription(visitor.id);
  if (!sub) {
    sub = await setSubscription({
      userId: visitor.id, planId: 'free', market: null, status: 'none', billingActive: false,
    });
  }
  const plan = SHOP_PLANS[sub.planId];
  const allowance = plan.productAllowance;

  if (parsed.data.published) {
    const current = await listProductsByShop(visitor.id, { onlyPublished: true });
    if (current.length >= allowance) {
      return NextResponse.json({
        error: 'allowance_exceeded',
        allowance,
        upgrade: {
          uk:   { priceMinor: 999, currency: 'GBP' },
          asia: { priceMinor: 499, currency: 'GBP' },
          message: 'Your free shop includes 5 published products. Upgrade to the Shop Plan to publish more.',
        },
      }, { status: 402 });
    }
  }

  const p = await createProduct({
    shopUserId: visitor.id,
    name: parsed.data.name,
    description: parsed.data.description,
    priceMinor: parsed.data.priceMinor,
    currency: parsed.data.currency,
    images: [],
    published: parsed.data.published,
  });
  return NextResponse.json({ product: p });
}

/** GET /api/products?shopUserId=... — list products for a shop. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const shopUserId = url.searchParams.get('shopUserId');
  if (!shopUserId) return bad('missing_shopUserId');
  const visitor = await getOrCreateVisitor();
  const onlyPublished = shopUserId !== visitor.id;
  const products = await listProductsByShop(shopUserId, { onlyPublished });
  return NextResponse.json({ products });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
