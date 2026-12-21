/**
 * DELETE /api/vault/items/[id] — remove one item.
 *
 * Deletion is HARD: both the vault_items row and the storage object
 * are removed. Quotas are decremented. This differs from account
 * deletion (where media is retained during grace); a per-item delete
 * is an explicit user action and treated as consent to erase.
 *
 * Ownership check: `owner_id = me.id` on the SELECT; service_role
 * bypasses RLS so this explicit filter is the boundary.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { readUnlock } from '@/lib/server/vault-unlock';
import { resolveVaultEntitlement } from '@/lib/server/vault-entitlement';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

const BUCKET = 'vault-media';

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  const unlock = await readUnlock(me.id);
  if (!unlock) return NextResponse.json({ error: 'locked' }, { status: 423 });

  // Delete is a canRead-level op (allow during grace so the user can
  // still curate their archive during the 30-day read-only window).
  const entitlement = await resolveVaultEntitlement(me.id);
  if (!entitlement.canRead) {
    return NextResponse.json({ error: 'entitlement_denied', entitlement }, { status: 402 });
  }

  const { id } = await ctx.params;
  if (!id || typeof id !== 'string') {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  if (!allow(`vault-items-delete:${me.id}`, 120, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const client = admin();
  const { data, error } = await client
    .from('vault_items')
    .select('id, owner_id, storage_path, size_bytes, status')
    .eq('id', id)
    .maybeSingle();

  if (error || !data) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (data.owner_id !== me.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (data.status !== 'active') {
    return NextResponse.json({ ok: true, alreadyDeleted: true });
  }

  const rm = await client.storage.from(BUCKET).remove([data.storage_path]);
  if (rm.error) {
    return NextResponse.json({ error: 'storage_remove_failed', detail: rm.error.message }, { status: 500 });
  }

  const del = await client
    .from('vault_items')
    .delete()
    .eq('id', id)
    .eq('owner_id', me.id);

  if (del.error) {
    return NextResponse.json({ error: 'delete_failed', detail: del.error.message }, { status: 500 });
  }

  // Decrement quotas. Clamp to zero in the corner case where a prior
  // reconciliation left the counters low.
  const { data: q } = await client
    .from('vault_quotas')
    .select('bytes_used, item_count')
    .eq('owner_id', me.id)
    .maybeSingle();
  if (q) {
    await client
      .from('vault_quotas')
      .update({
        bytes_used: Math.max(0, Number(q.bytes_used ?? 0) - Number(data.size_bytes ?? 0)),
        item_count: Math.max(0, (q.item_count ?? 0) - 1),
        updated_at: new Date().toISOString(),
      })
      .eq('owner_id', me.id);
  }

  return NextResponse.json({ ok: true });
}
