/**
 * POST /api/products/[id]/duplicate
 *
 * Creates a draft copy of a listing the caller owns. Everything from the
 * original is copied except: a fresh id, status forced to 'draft'
 * (so the 5-free cap is never touched by duplication), and a "Copy of"
 * prefix on the name so the seller can distinguish the two in the
 * workspace list.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { createProduct, getProduct } from '@/lib/data/store';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') {
    return NextResponse.json({ error: 'registration_required' }, { status: 403 });
  }

  const existing = await getProduct(id);
  if (!existing) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (existing.shopUserId !== visitor.id) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const copy = await createProduct({
    shopUserId: visitor.id,
    name: `Copy of ${existing.name}`.slice(0, 200),
    description: existing.description,
    priceMinor: existing.priceMinor,
    currency: existing.currency,
    images: [...existing.images],
    published: false,
    status: 'draft',
    sku: existing.sku ?? null,
    condition: existing.condition ?? null,
    specifications: existing.specifications ? [...existing.specifications] : undefined,
    variants: existing.variants ? existing.variants.map((v) => ({ ...v })) : undefined,
  });

  return NextResponse.json({ product: copy });
}
