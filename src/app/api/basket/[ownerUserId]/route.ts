/**
 * Basket API — one basket per (business owner, visitor). Server-authoritative.
 *
 *  GET    /api/basket/[ownerUserId]
 *    Returns { basket, hydrated: { items: [{...snapshot}], subtotalMinor, currency } }
 *
 *  POST   /api/basket/[ownerUserId]
 *    Body: { productId, variantId?, qty }
 *    Adds / merges a line. Price is NEVER taken from the client — the
 *    server derives it from the live product/variant.
 *
 *  PATCH  /api/basket/[ownerUserId]
 *    Body: { itemId, qty }
 *    Updates quantity on an existing line.
 *
 *  DELETE /api/basket/[ownerUserId]?itemId=...
 *    Removes a single item.
 *    /api/basket/[ownerUserId]?clear=1 — clears the whole basket.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  basketAddItem,
  basketClear,
  basketRemoveItem,
  basketUpdateQty,
  getBasket,
  getProduct,
  getUser,
  resolveUnitPrice,
} from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import type { Basket, Currency } from '@/lib/types';

interface HydratedLine {
  itemId: string;
  productId: string;
  variantId: string | null;
  qty: number;
  name: string;
  variantLabel: string | null;
  unitPriceMinor: number;
  currency: Currency;
  lineSubtotalMinor: number;
  image: string | null;
  sku: string | null;
  available: boolean;
}

interface HydrateResult {
  lines: HydratedLine[];
  subtotalMinor: number;
  currency: Currency | null;
  mixedCurrency: boolean;
}

async function hydrate(basket: Basket): Promise<HydrateResult> {
  const lines: HydratedLine[] = [];
  const currencyBag = new Set<Currency>();
  for (const row of basket.items) {
    const p = await getProduct(row.productId);
    if (!p || p.shopUserId !== basket.ownerUserId || !p.published) {
      // Product went away or was unpublished — do NOT silently remove.
      // Report unavailability so the UI can prevent submission.
      lines.push({
        itemId: row.id,
        productId: row.productId,
        variantId: row.variantId,
        qty: row.qty,
        name: '(no longer available)',
        variantLabel: null,
        unitPriceMinor: 0,
        currency: 'GBP',
        lineSubtotalMinor: 0,
        image: null,
        sku: null,
        available: false,
      });
      continue;
    }
    const priced = resolveUnitPrice(p, row.variantId);
    if (!priced) {
      lines.push({
        itemId: row.id,
        productId: row.productId,
        variantId: row.variantId,
        qty: row.qty,
        name: p.name,
        variantLabel: null,
        unitPriceMinor: 0,
        currency: p.currency,
        lineSubtotalMinor: 0,
        image: null,
        sku: p.sku ?? null,
        available: false,
      });
      continue;
    }
    const variant = row.variantId ? (p.variants ?? []).find((x) => x.id === row.variantId) : null;
    currencyBag.add(priced.currency);
    lines.push({
      itemId: row.id,
      productId: row.productId,
      variantId: row.variantId,
      qty: row.qty,
      name: p.name,
      variantLabel: variant?.label ?? null,
      unitPriceMinor: priced.priceMinor,
      currency: priced.currency,
      lineSubtotalMinor: priced.priceMinor * row.qty,
      image: variant?.image ?? p.images[0] ?? null,
      sku: variant?.sku ?? p.sku ?? null,
      available: true,
    });
  }
  const mixed = currencyBag.size > 1;
  let subtotalMinor = 0;
  let currency: Currency | null = null;
  if (!mixed && currencyBag.size === 1) {
    currency = [...currencyBag][0] ?? null;
    subtotalMinor = lines.filter((l) => l.available).reduce((acc, l) => acc + l.lineSubtotalMinor, 0);
  }
  return { lines, subtotalMinor, currency, mixedCurrency: mixed };
}

export async function GET(_req: Request, context: { params: Promise<{ ownerUserId: string }> }) {
  const { ownerUserId } = await context.params;
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  const visitor = await getOrCreateVisitor();
  const basket = await getBasket(ownerUserId, visitor.id);
  const hydrated = await hydrate(basket);
  return NextResponse.json({ basket, hydrated });
}

const PostBody = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable().optional(),
  qty: z.number().int().min(1).max(999),
});

export async function POST(req: Request, context: { params: Promise<{ ownerUserId: string }> }) {
  // CSRF: reject cross-origin basket add.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { ownerUserId } = await context.params;
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  const visitor = await getOrCreateVisitor();
  if (visitor.id === owner.id) return bad('cannot_shop_own');
  if (!allow(`basket:${visitor.id}`, 60, 60_000)) return bad('rate_limited', 429);
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = PostBody.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { productId, variantId, qty } = parsed.data;
  const result = await basketAddItem(ownerUserId, visitor.id, productId, variantId ?? null, qty);
  if ('error' in result) return bad(result.error, 400);
  const hydrated = await hydrate(result);
  return NextResponse.json({ basket: result, hydrated });
}

const PatchBody = z.object({
  itemId: z.string().min(1),
  qty: z.number().int().min(1).max(999),
});

export async function PATCH(req: Request, context: { params: Promise<{ ownerUserId: string }> }) {
  // CSRF: reject cross-origin basket quantity update.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { ownerUserId } = await context.params;
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  const visitor = await getOrCreateVisitor();
  if (!allow(`basket:${visitor.id}`, 120, 60_000)) return bad('rate_limited', 429);
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = PatchBody.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const result = await basketUpdateQty(ownerUserId, visitor.id, parsed.data.itemId, parsed.data.qty);
  if ('error' in result) return bad(result.error, 400);
  const hydrated = await hydrate(result);
  return NextResponse.json({ basket: result, hydrated });
}

export async function DELETE(req: Request, context: { params: Promise<{ ownerUserId: string }> }) {
  // CSRF: reject cross-origin basket remove/clear.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { ownerUserId } = await context.params;
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  const visitor = await getOrCreateVisitor();
  if (!allow(`basket:${visitor.id}`, 120, 60_000)) return bad('rate_limited', 429);
  const url = new URL(req.url);
  if (url.searchParams.get('clear') === '1') {
    await basketClear(ownerUserId, visitor.id);
    const basket = await getBasket(ownerUserId, visitor.id);
    const hydrated = await hydrate(basket);
    return NextResponse.json({ basket, hydrated });
  }
  const itemId = url.searchParams.get('itemId');
  if (!itemId) return bad('missing_itemId');
  const result = await basketRemoveItem(ownerUserId, visitor.id, itemId);
  if ('error' in result) return bad(result.error, 400);
  const hydrated = await hydrate(result);
  return NextResponse.json({ basket: result, hydrated });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
