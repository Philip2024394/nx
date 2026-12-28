/**
 * POST /api/hq/shops/[shopUserId]/products
 *
 * HQ create a product on behalf of an HQ-managed shop account.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { createHqProduct, type HqProductInput } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(4000),
    priceMinor: z.number().int().nonnegative(),
    currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']),
    images: z.array(z.string()).max(12).default([]),
    published: z.boolean().default(true),
    sku: z.string().max(80).nullable().optional(),
    condition: z.enum(['new', 'used', 'refurbished']).nullable().optional(),
    tags: z.array(z.string().max(32)).max(20).optional(),
  })
  .strict();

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
    return NextResponse.json({ error: 'validation', issues: parsed.error.issues }, { status: 400 });
  }
  const input: HqProductInput = {
    name: parsed.data.name,
    description: parsed.data.description,
    priceMinor: parsed.data.priceMinor,
    currency: parsed.data.currency,
    images: parsed.data.images,
    published: parsed.data.published,
    sku: parsed.data.sku ?? null,
    condition: parsed.data.condition ?? null,
    tags: parsed.data.tags ?? null,
  };
  const product = await createHqProduct(shopUserId, input, gate.ctx.user.id);
  if (!product) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'product.created_by_hq',
    target: { table: 'products', id: product.id },
    details: { account_user_id: shopUserId, name: product.name },
  });
  return NextResponse.json({ ok: true, product });
}
