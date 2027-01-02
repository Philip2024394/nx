/**
 * POST /api/hq/shops/[shopUserId]/products
 *
 * HQ create a product on behalf of an HQ-managed shop account.
 *
 * Owner-sealed 2026-12-29 (world-class ecommerce product editor parity):
 * this route mirrors the public /api/products create contract so the HQ
 * ProductEditor can submit the same full payload (taxonomy, spec, images,
 * variants, stock, dispatch, tags, promo fields, size chart) against the
 * admin surface. Commercial gates (free-5 cap, promo entitlement, storage
 * boundary) are intentionally bypassed — HQ writes on behalf of the shop.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { createHqProduct, type HqProductInput } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';
import { DISCOUNT_OPTIONS } from '@/lib/promo/pricing';
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from '@/lib/products/catalogue/specs';
import type { DepartmentId } from '@/lib/products/catalogue/departments';
import type { StockStatus, VariantAttributeAxis } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Images: accept both uploaded data URLs (seller path) and external URLs
// (HQ can paste in already-hosted imagery). 600KB cap per item matches the
// seller contract.
const IMAGE = z.string().max(600_000);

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

const Body = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  priceMinor: z.number().int().min(0).max(10_000_000),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']),
  status: z.enum(['draft', 'published', 'paused']).optional(),
  published: z.boolean().optional(),
  images: z.array(IMAGE).max(12).default([]),
  // Taxonomy + spec
  departmentId: z.string().min(1).max(80).optional(),
  categoryId: z.string().min(1).max(120).optional(),
  spec: z.record(z.unknown()).optional(),
  // Stock + fulfilment
  stockStatus: STOCK_STATUS.optional(),
  dispatchTime: z.string().max(80).optional(),
  sampleRequestTime: z.string().max(80).optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  variants: z.array(Variant).max(50).optional(),
  sizeChart: SizeChart.optional(),
  // Universal product basics
  sku: z.string().max(80).nullable().optional(),
  condition: z.enum(['new', 'used', 'refurbished']).nullable().optional(),
  audience: AUDIENCE.nullable().optional(),
  packageSize: z.string().max(80).nullable().optional(),
  packageWeightKg: z.number().positive().max(10_000).nullable().optional(),
  faqs: z.array(FAQ).max(20).nullable().optional(),
  // Promo
  discountPct: z.number().refine(
    (n) => (DISCOUNT_OPTIONS as readonly number[]).includes(n),
    { message: 'discountPct must be one of the whitelisted percentages' },
  ).optional(),
  discountEndsAt: z.union([z.string().datetime(), z.null()]).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ shopUserId: string }> },
): Promise<NextResponse> {
  const { shopUserId } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:products:write',
    targetUserId: shopUserId,
  });
  if (!gate.ok) return gate.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // Taxonomy + category-spec validation (same contract as /api/products).
  let validatedSpec: Record<string, unknown> | null = null;
  if (parsed.data.departmentId || parsed.data.categoryId) {
    if (!parsed.data.departmentId || !parsed.data.categoryId) {
      return NextResponse.json({ error: 'dept_cat_both_required' }, { status: 422 });
    }
    const dept = parsed.data.departmentId as DepartmentId;
    const cat = parsed.data.categoryId;
    if (!isCategorySpecRegistered(dept, cat)) {
      return NextResponse.json({ error: 'unknown_dept_cat' }, { status: 422 });
    }
    const categorySpec = resolveCategorySpec(dept, cat);
    if (categorySpec) {
      const specResult = categorySpec.schema.safeParse(parsed.data.spec ?? {});
      if (!specResult.success) {
        return NextResponse.json({
          error: 'invalid_spec',
          issues: specResult.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        }, { status: 422 });
      }
      validatedSpec = specResult.data as Record<string, unknown>;
    }
  }

  // Normalise lifecycle. HQ may still send `published:true` from the
  // simple shop tab form; new editor sends `status`.
  const status: 'draft' | 'published' | 'paused' =
    parsed.data.status ?? (parsed.data.published === false ? 'draft' : 'published');
  const published = status === 'published';

  // Variants: assign stable IDs + default sortOrder, same mapping as the
  // seller flow. HQ doesn't impose a free-5 cap.
  const variants = (parsed.data.variants ?? []).map((v, idx) => ({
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

  const wantsPromo = (parsed.data.discountPct ?? 0) > 0;
  const discountPct = wantsPromo ? parsed.data.discountPct! : 0;
  const discountEndsAt = wantsPromo ? (parsed.data.discountEndsAt ?? null) : null;

  const input: HqProductInput = {
    name: parsed.data.name,
    description: parsed.data.description,
    priceMinor: parsed.data.priceMinor,
    currency: parsed.data.currency,
    images: parsed.data.images,
    published,
    status,
    discountPct,
    discountEndsAt,
    departmentId: parsed.data.departmentId ?? null,
    categoryId: parsed.data.categoryId ?? null,
    spec: validatedSpec,
    stockStatus: (parsed.data.stockStatus ?? null) as StockStatus | null,
    dispatchTime: parsed.data.dispatchTime ?? null,
    sampleRequestTime: parsed.data.sampleRequestTime ?? null,
    tags: parsed.data.tags ?? null,
    variants: variants.length > 0 ? variants : undefined,
    sizeChart: parsed.data.sizeChart ?? null,
    sku: parsed.data.sku ?? null,
    condition: parsed.data.condition ?? null,
    audience: parsed.data.audience ?? null,
    packageSize: parsed.data.packageSize ?? null,
    packageWeightKg: parsed.data.packageWeightKg ?? null,
    faqs: parsed.data.faqs ?? null,
  };

  // Soft Option B snapshot (owner-sealed 2027-01-02) — capture the
  // managed account's approved `businessCategory` BEFORE create so the
  // review row reflects state at publish time. Resolved once; never
  // blocks or mutates the product.
  const { resolveMerchantBusinessCategory } = await import('@/lib/nex-city/store');
  const merchantBusinessCategorySnapshot =
    await resolveMerchantBusinessCategory(shopUserId);

  const product = await createHqProduct(shopUserId, input, gate.ctx.user.id);
  if (!product) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  // Soft Option B recorder — fire-and-forget. Own try/catch inside the
  // recorder already swallows failures; wrap here to belt-and-braces.
  let mismatchReview: Awaited<
    ReturnType<typeof import('@/lib/nex-city/category-mismatch-review')['recordProductCategoryMismatch']>
  > | null = null;
  try {
    const { recordProductCategoryMismatch } = await import(
      '@/lib/nex-city/category-mismatch-review'
    );
    mismatchReview = await recordProductCategoryMismatch({
      businessId: shopUserId,
      productId: product.id,
      merchantBusinessCategory: merchantBusinessCategorySnapshot,
      productDepartmentId: input.departmentId ?? null,
      productCategoryId: input.categoryId ?? null,
    });
  } catch {
    mismatchReview = null;
  }

  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'product.created_by_hq',
    target: { table: 'products', id: product.id },
    details: {
      account_user_id: shopUserId,
      name: product.name,
      departmentId: input.departmentId,
      categoryId: input.categoryId,
      variants_count: variants.length,
      images_count: input.images?.length ?? 0,
      has_size_chart: Boolean(input.sizeChart),
      category_mismatch_review_level: mismatchReview?.level ?? null,
    },
  });
  return NextResponse.json({
    ok: true,
    product,
    categoryMismatch: mismatchReview
      ? {
          level: mismatchReview.level,
          merchantBusinessCategory: mismatchReview.merchantBusinessCategory,
          productDepartmentId: mismatchReview.productDepartmentId,
          productCategoryId: mismatchReview.productCategoryId,
        }
      : null,
  });
}
