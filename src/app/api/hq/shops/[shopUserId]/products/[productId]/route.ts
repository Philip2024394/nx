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

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PatchBody = z
  .object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().max(4000).optional(),
    priceMinor: z.number().int().nonnegative().optional(),
    currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
    images: z.array(z.string()).max(12).optional(),
    published: z.boolean().optional(),
    sku: z.string().max(80).nullable().optional(),
    condition: z.enum(['new', 'used', 'refurbished']).nullable().optional(),
    tags: z.array(z.string().max(32)).max(20).nullable().optional(),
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
  const updated = await updateHqProduct(productId, parsed.data, gate.ctx.user.id);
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
