/**
 * Vault entitlement read — SERVER ONLY.
 *
 * Thin adapter over the authoritative resolver. All access decisions
 * route through `resolveEntitlementSnapshot()` in
 * `src/lib/server/entitlement-resolver.ts`.
 *
 * Sealed grace policy (2026-12-21):
 *   tier=business state=active  → canRead + canSave
 *   tier=business state=grace   → canRead only (new uploads blocked)
 *   tier=business state=locked  → neither (files retained, never auto-deleted)
 *   tier=free                   → neither
 */
import 'server-only';
import { resolveEntitlementSnapshot, toVaultView } from './entitlement-resolver.ts';
import type { VaultEntitlementView } from '../vault/types.ts';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export async function resolveVaultEntitlement(ownerId: string): Promise<VaultEntitlementView> {
  const snap = await resolveEntitlementSnapshot(ownerId);
  const v = toVaultView(snap);
  return {
    tier: v.tier,
    state: v.state,
    graceUntil: v.graceUntil,
    canRead: v.canRead,
    canSave: v.canSave,
  };
}
