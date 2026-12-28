/**
 * Dev-only test helper — seeds a creator_service product for the
 * current claimed caller. Needed by e2e/launch-phases.spec.ts (Phase 3)
 * because the public /api/products route does not expose `productKind`.
 *
 * Gated to NODE_ENV !== 'production'. In production this returns 404.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { createProduct } from '@/lib/data/store';
import { checkSameOrigin } from '@/lib/security/same-origin';

const Body = z.object({
  name: z.string().min(1).max(200).default('Portrait session'),
  description: z.string().max(4000).default(
    'One-hour portrait session; delivery of 10 edited photos.',
  ),
  priceMinor: z.number().int().min(0).max(10_000_000).default(12000),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']).default('USD'),
});

export async function POST(req: Request) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  }
  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  let json: unknown = {};
  try { json = await req.json(); } catch { /* use defaults */ }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  const p = await createProduct({
    shopUserId: visitor.id,
    name: parsed.data.name,
    description: parsed.data.description,
    priceMinor: parsed.data.priceMinor,
    currency: parsed.data.currency,
    images: [],
    published: true,
    status: 'published',
    productKind: 'creator_service',
  });
  return NextResponse.json({ ok: true, product: p }, { status: 201 });
}
