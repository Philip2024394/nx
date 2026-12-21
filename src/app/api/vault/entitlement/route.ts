/**
 * GET /api/vault/entitlement — public view of the caller's Vault
 * entitlement + quota.
 *
 * Reads only the `entitlements` table (via resolveVaultEntitlement) and
 * `vault_quotas`. Never reads `subscriptions` / `billing_events`.
 * This preserves the three-layer doctrine at the response boundary.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { resolveVaultEntitlement } from '@/lib/server/vault-entitlement';
import type { VaultQuota } from '@/lib/vault/types';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const me = await getVisitorOrNull();
  if (!me) {
    return NextResponse.json({
      entitlement: {
        tier: 'free' as const,
        state: 'active' as const,
        graceUntil: null,
        canSave: false,
        canRead: false,
      },
      quota: null as VaultQuota | null,
    });
  }

  const entitlement = await resolveVaultEntitlement(me.id);

  const client = admin();
  const { data: q } = await client
    .from('vault_quotas')
    .select('bytes_used, item_count, bytes_cap, item_cap')
    .eq('owner_id', me.id)
    .maybeSingle();

  const quota: VaultQuota | null = q
    ? {
        bytesUsed: Number(q.bytes_used ?? 0),
        bytesCap: Number(q.bytes_cap ?? 0),
        itemCount: q.item_count ?? 0,
        itemCap: q.item_cap ?? 0,
      }
    : null;

  return NextResponse.json({ entitlement, quota });
}
