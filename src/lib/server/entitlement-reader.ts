/**
 * Entitlement reader — SERVER ONLY.
 *
 * Reads `entitlement_grants` and exposes a predicate the Link Page and
 * other surfaces consult server-side. Pairs with entitlement-writer.ts:
 * the webhook is the sole writer; everyone else is a reader.
 *
 * A capability is held when ALL of these are true:
 *   - a row exists with (owner_id, capability_code)
 *   - state is 'active' OR 'grace'
 *   - active_until is null (lifetime) OR in the future
 *
 * Expired / revoked rows never satisfy a check. This is explicitly
 * server-side only; no browser client may call this.
 *
 * When the table is unreachable (missing env, missing migration) the
 * reader returns `null` so callers can decide between "deny" (strict) or
 * "fall back to Free" (defensive). The Link Page entitlement adapter
 * chooses deny — a lapsed Supabase connection must never leak Pro
 * features.
 */
import 'server-only';
import { admin } from '@/lib/server/supabase-admin';
import type { CapabilityCode } from '@/lib/billing/capabilities';
import type { EntitlementGrantRow } from './entitlement-reader-pure.ts';
export { predicateFromGrants } from './entitlement-reader-pure.ts';
export type { EntitlementGrantRow } from './entitlement-reader-pure.ts';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

/**
 * Fetch every live (active | grace) grant for an owner. Returns an empty
 * array when no grants exist OR the backend is unreachable — callers
 * must distinguish "no grants" from "unknown" using `fetchGrants` when
 * it matters.
 */
export async function fetchGrants(ownerId: string): Promise<{
  ok: true; grants: EntitlementGrantRow[];
} | { ok: false; reason: 'backend_unavailable' | 'query_failed'; detail?: string }> {
  try {
    const client = admin();
    const { data, error } = await client
      .from('entitlement_grants')
      .select('owner_id, capability_code, state, active_until, grace_until')
      .eq('owner_id', ownerId)
      .in('state', ['active', 'grace']);
    if (error) return { ok: false, reason: 'query_failed', detail: error.message };
    const now = Date.now();
    const live = (data ?? []).filter((row) => {
      const until = row.active_until ? Date.parse(row.active_until) : null;
      if (until !== null && until < now) return false;
      return true;
    });
    return { ok: true, grants: live as EntitlementGrantRow[] };
  } catch (e) {
    return {
      ok: false,
      reason: 'backend_unavailable',
      detail: e instanceof Error ? e.message : String(e),
    };
  }
}

/**
 * Predicate variant — closes over the fetched grant set. Callers who
 * check multiple capabilities should prefer this to minimise round trips.
 */
export async function capabilityPredicateForOwner(
  ownerId: string,
): Promise<(cap: CapabilityCode) => boolean> {
  const r = await fetchGrants(ownerId);
  if (!r.ok) return () => false; // deny on backend failure
  const held = new Set<string>(r.grants.map((g) => g.capability_code));
  return (cap) => held.has(cap);
}

// `predicateFromGrants` is exported from `./entitlement-reader-pure.ts` via
// the re-export at the top of this file. Tests import it from the pure
// module directly to avoid pulling `server-only` into the test runtime.
