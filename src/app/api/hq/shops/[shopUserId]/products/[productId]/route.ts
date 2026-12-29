/**
 * PATCH  /api/hq/shops/[shopUserId]/products/[productId]
 * DELETE /api/hq/shops/[shopUserId]/products/[productId]
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import {
  softDeleteHqProduct,
  updateHqProduct,
} from '@/lib/hq/accounts/store';
import { getProduct } from '@/lib/data/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';
import type { Product, StockStatus, VariantAttributeAxis } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STOCK_STATUS = z.enum([
  'in_stock', 'low_stock', 'made_to_order', 'sold_out',
]);

const VARIANT_AXIS = z.enum([
  'size', 'colour', 'material', 'package', 'duration',
  'style', 'finish', 'fit', 'pack_size', 'other',
]);

const Variant = z.object({
  axis: VARIANT_AXIS,
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(120),
  priceMinorOverride: z.number().int().min(0).max(10_000_000).nullable().optional(),
  stockOverride: z.number().int().min(0).max(1_000_000).nullable().optional(),
  stockStatusOverride: STOCK_STATUS.nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

const SizeChart = z.object({
  unit: z.enum(['cm', 'in', '']).optional(),
  columns: z.array(z.string().max(20)).max(12),
  rows: z.array(z.object({
    label: z.string().max(12),
    values: z.array(z.string().max(16)).max(12),
  })).max(30),
});

const FAQ = z.object({
  question: z.string().min(1).max(160),
  answer: z.string().min(1).max(1200),
});

const AUDIENCE = z.enum(['mens', 'womens', 'children', 'unisex']);

const PatchBody = z
  .object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().max(4000).optional(),
    priceMinor: z.number().int().nonnegative().optional(),
    currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
    images: z.array(z.string().max(600_000)).max(12).optional(),
    status: z.enum(['draft', 'published', 'paused']).optional(),
    published: z.boolean().optional(),
    sku: z.string().max(80).nullable().optional(),
    condition: z.enum(['new', 'used', 'refurbished']).nullable().optional(),
    tags: z.array(z.string().max(40)).max(20).nullable().optional(),
    stockStatus: STOCK_STATUS.nullable().optional(),
    dispatchTime: z.string().max(80).nullable().optional(),
    sampleRequestTime: z.string().max(80).nullable().optional(),
    variants: z.array(Variant).max(50).nullable().optional(),
    sizeChart: SizeChart.nullable().optional(),
    audience: AUDIENCE.nullable().optional(),
    packageSize: z.string().max(80).nullable().optional(),
    packageWeightKg: z.number().positive().max(10_000).nullable().optional(),
    faqs: z.array(FAQ).max(20).nullable().optional(),
    departmentId: z.string().min(1).max(80).nullable().optional(),
    categoryId: z.string().min(1).max(120).nullable().optional(),
    spec: z.record(z.unknown()).nullable().optional(),
    discountPct: z.number().nullable().optional(),
    discountEndsAt: z.union([z.string().datetime(), z.null()]).optional(),
  })
  .strict();

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ shopUserId: string; productId: string }> },
): Promise<NextResponse> {
  const { shopUserId, productId } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:products:write',
    targetUserId: shopUserId,
  });
  if (!gate.ok) return gate.response;
  // Belt-and-braces: product must belong to shop.
  const existing = await getProduct(productId);
  if (!existing || existing.shopUserId !== shopUserId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = PatchBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }
  // Adapt the PATCH payload to the stored Product shape:
  //   • status/published are kept consistent (status wins when supplied).
  //   • variants get stable IDs + default sortOrder on replace.
  const patch: Partial<Product> = { ...parsed.data } as Partial<Product>;
  if (parsed.data.status) {
    patch.status = parsed.data.status;
    patch.published = parsed.data.status === 'published';
  }
  if (parsed.data.variants) {
    patch.variants = parsed.data.variants.map((v, idx) => ({
      id: `var_${Date.now().toString(36)}_${idx}`,
      label: v.label,
      attributes: [],
      axis: v.axis as VariantAttributeAxis,
      value: v.value,
      priceMinorOverride: v.priceMinorOverride ?? null,
      stockOverride: v.stockOverride ?? null,
      stockStatusOverride: (v.stockStatusOverride ?? null) as StockStatus | null,
      sortOrder: v.sortOrder ?? idx,
    }));
  }
  const updated = await updateHqProduct(productId, patch, gate.ctx.user.id);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'product.updated_by_hq',
    target: { table: 'products', id: productId },
    details: { account_user_id: shopUserId, changed_keys: Object.keys(parsed.data) },
  });
  return NextResponse.json({ ok: true, product: updated });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ shopUserId: string; productId: string }> },
): Promise<NextResponse> {
  const { shopUserId, productId } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:products:delete',
    targetUserId: shopUserId,
  });
  if (!gate.ok) return gate.response;
  const existing = await getProduct(productId);
  if (!existing || existing.shopUserId !== shopUserId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const deleted = await softDeleteHqProduct(productId, gate.ctx.user.id);
  if (!deleted) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'product.deleted_by_hq',
    target: { table: 'products', id: productId },
    details: { account_user_id: shopUserId },
  });
  return NextResponse.json({ ok: true });
}
