/**
 * Entitlement writer — SERVER ONLY. The webhook is the only caller.
 *
 * Writes into `entitlement_grants`, one row per (owner_id,
 * capability_code). Idempotent by composite PK — upsert replaces the
 * state + lifecycle timestamps.
 */
import 'server-only';
import { admin } from '@/lib/server/supabase-admin';
import { packageByCode } from '@/lib/billing/catalog';
import type { CapabilityCode } from '@/lib/billing/capabilities';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export type GrantState = 'active' | 'grace' | 'expired' | 'revoked';

export interface GrantInput {
  ownerId: string;
  capabilityCode: CapabilityCode;
  source: 'subscription' | 'purchase' | 'trial';
  sourceRef: string;
  state: GrantState;
  activeFrom?: Date;
  activeUntil?: Date | null;
  graceUntil?: Date | null;
}

export async function upsertGrant(g: GrantInput): Promise<{ ok: boolean; error?: string }> {
  const client = admin();
  const { error } = await client.from('entitlement_grants').upsert({
    owner_id: g.ownerId,
    capability_code: g.capabilityCode,
    source: g.source,
    source_ref: g.sourceRef,
    state: g.state,
    active_from: (g.activeFrom ?? new Date()).toISOString(),
    active_until: g.activeUntil ? g.activeUntil.toISOString() : null,
    grace_until: g.graceUntil ? g.graceUntil.toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'owner_id,capability_code' });
  return { ok: !error, error: error?.message };
}

/**
 * Grant every capability in a package to the owner. Used by the
 * webhook on `checkout.session.completed` (one-time or recurring).
 */
export async function grantPackageCapabilities(
  ownerId: string,
  packageCode: string,
  source: 'subscription' | 'purchase',
  sourceRef: string,
  activeUntil: Date | null,
): Promise<{ ok: boolean; error?: string }> {
  const pkg = packageByCode(packageCode);
  if (!pkg) return { ok: false, error: `unknown_package:${packageCode}` };
  for (const cap of pkg.grants) {
    const r = await upsertGrant({
      ownerId,
      capabilityCode: cap,
      source,
      sourceRef,
      state: 'active',
      activeUntil,
    });
    if (!r.ok) return r;
  }
  return { ok: true };
}

/**
 * Transition every capability sourced from a specific subscription
 * into a grace state, keeping the source_ref and starting a 30-day
 * grace clock. Business policy per sealed owner decision 2026-12-21:
 * 30-day read-only grace; no auto-delete.
 */
export async function graceCapabilitiesForSubscription(
  ownerId: string,
  subscriptionId: string,
): Promise<void> {
  const client = admin();
  const graceUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await client
    .from('entitlement_grants')
    .update({
      state: 'grace',
      grace_until: graceUntil.toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('owner_id', ownerId)
    .eq('source', 'subscription')
    .eq('source_ref', subscriptionId);
}

export async function reactivateCapabilitiesForSubscription(
  ownerId: string,
  subscriptionId: string,
  activeUntil: Date | null,
): Promise<void> {
  const client = admin();
  await client
    .from('entitlement_grants')
    .update({
      state: 'active',
      grace_until: null,
      active_until: activeUntil ? activeUntil.toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('owner_id', ownerId)
    .eq('source', 'subscription')
    .eq('source_ref', subscriptionId);
}
