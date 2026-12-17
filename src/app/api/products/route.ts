import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { createProduct, getSubscription, listProductsByShop, setSubscription } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';

/**
 * Image data URL validator. Mirrors the avatar contract in /api/profile:
 * only webp/jpeg/png data URLs, size-capped so one listing can never bloat
 * store.json. Caller is expected to resize client-side.
 */
const DATA_IMAGE = z.string().max(600_000).regex(
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/,
);

const New = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  priceMinor: z.number().int().min(0).max(10_000_000),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']),
  // Explicit lifecycle. `published` legacy input still accepted and
  // normalised below.
  status: z.enum(['draft', 'published', 'paused']).optional(),
  published: z.boolean().optional(),
  images: z.array(DATA_IMAGE).max(6).default([]),
});

/**
 * POST /api/products — create a product for the caller's shop.
 * Enforces the 5-free published-product cap at creation time when the
 * caller tries to publish straight away.
 */
export async function POST(req: Request) {
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = New.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  // Resolve the lifecycle value. `status` wins when supplied; otherwise
  // the legacy `published` boolean maps onto published/draft.
  const status: 'draft' | 'published' | 'paused' =
    parsed.data.status ?? (parsed.data.published ? 'published' : 'draft');
  const published = status === 'published';

  // Ensure the caller has a subscription row (defaults to free).
  let sub = await getSubscription(visitor.id);
  if (!sub) {
    sub = await setSubscription({
      userId: visitor.id, planId: 'free', market: null, status: 'none', billingActive: false,
    });
  }
  const plan = SHOP_PLANS[sub.planId];
  const allowance = plan.productAllowance;

  if (published) {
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
    images: parsed.data.images,
    published,
    status,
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
