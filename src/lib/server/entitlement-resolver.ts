/**
 * NEX authoritative entitlement resolver — SERVER ONLY.
 *
 * Single reader of per-capability entitlement state. Every feature
 * gate (Vault, Shop publish, Translator, Door Knocker) MUST consult
 * this resolver and nothing else. Pure logic (types, state ordering,
 * derived views) lives in the sibling `entitlement-resolver-core.ts`
 * so the same functions can be unit-tested without pulling in the
 * Supabase service-role chain.
 *
 * ─────────────────────────────────────────────────────────────
 * CC-W3-1 preservation (NOT weakened):
 *   The policy freeze existed because *client-reachable* writes
 *   could promote a row to `billingActive: true`. That attack
 *   surface is unchanged. This resolver resolves the freeze's
 *   underlying dependency by reading from a DIFFERENT TABLE —
 *   `entitlement_grants` — which has:
 *     • No INSERT/UPDATE/DELETE RLS policies at all.
 *     • Only the signature-verified Stripe webhook writes to it,
 *       via `service_role` after `stripe.webhooks.constructEvent`
 *       has verified `stripe-signature`.
 *     • No application code outside the webhook writes it.
 *     • No restore-from-JSON path touches it.
 *   Therefore the client cannot forge a grant row, and the
 *   resolver's answers cannot be poisoned by any app-reachable
 *   write. The CC-W3-1 posture is preserved end-to-end.
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CapabilityCode } from '../billing/capabilities.ts';
import {
  STATE_ORDER,
  type CapabilityGrant,
  type EntitlementSnapshot,
  type GrantState,
} from './entitlement-resolver-core.ts';

// Re-export everything pure so existing call sites keep their
// single import of `entitlement-resolver`.
export {
  hasActive,
  hasReadAccess,
  hasWriteAccess,
  toVaultView,
  toShopView,
  toTranslatorView,
  toDoorKnockerView,
  FREE_SHOP_ALLOWANCE,
  PAID_SHOP_ALLOWANCE,
  type GrantState,
  type CapabilityGrant,
  type EntitlementSnapshot,
  type VaultView,
  type ShopView,
  type TranslatorView,
  type DoorKnockerView,
} from './entitlement-resolver-core.ts';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

/**
 * Injection seam for tests. Production code must pass nothing.
 */
export interface ResolverDeps {
  client?: Pick<SupabaseClient, 'from'>;
}

export async function resolveEntitlementSnapshot(
  ownerId: string,
  deps: ResolverDeps = {},
): Promise<EntitlementSnapshot> {
  // Lazy import so the module can be imported in test environments
  // that inject a client stub, without pulling the full Supabase
  // service-role chain through the import graph.
  let client: Pick<SupabaseClient, 'from'>;
  if (deps.client) {
    client = deps.client;
  } else {
    const { admin } = await import('./supabase-admin.ts');
    client = admin();
  }

  const { data, error } = await client
    .from('entitlement_grants')
    .select('capability_code, state, source, source_ref, active_until, grace_until, updated_at')
    .eq('owner_id', ownerId);

  if (error || !data) {
    return { ownerId, byCapability: {} };
  }

  const byCapability: Record<string, CapabilityGrant> = {};
  for (const row of data) {
    const existing = byCapability[row.capability_code];
    const next: CapabilityGrant = {
      capabilityCode: row.capability_code as CapabilityCode,
      state: row.state as GrantState,
      source: row.source as 'subscription' | 'purchase' | 'trial',
      sourceRef: row.source_ref,
      activeUntil: row.active_until,
      graceUntil: row.grace_until,
      updatedAt: row.updated_at,
    };
    if (!existing || STATE_ORDER[next.state] > STATE_ORDER[existing.state]) {
      byCapability[row.capability_code] = next;
    }
  }

  return { ownerId, byCapability };
}
