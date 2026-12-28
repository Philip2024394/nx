/**
 * Pure entitlement helpers — safe to import from tests and non-server
 * modules. The DB-backed reader lives in `./entitlement-reader.ts` and is
 * `server-only`; this module contains only the shape types and the pure
 * predicate function.
 *
 * A capability is held when ALL of these are true:
 *   - a row exists with (owner_id, capability_code)
 *   - state is 'active' OR 'grace'
 *   - active_until is null (lifetime) OR in the future
 */
import type { CapabilityCode } from '@/lib/billing/capabilities';

export interface EntitlementGrantRow {
  owner_id: string;
  capability_code: CapabilityCode;
  state: 'active' | 'grace' | 'expired' | 'revoked';
  active_until: string | null;
  grace_until: string | null;
}

/**
 * Pure helper — takes a grant list and returns the predicate. Does not
 * touch the DB. Exported for tests and for upstream resolvers that already
 * have the rows in hand.
 */
export function predicateFromGrants(
  grants: Pick<EntitlementGrantRow, 'capability_code' | 'state' | 'active_until'>[],
  now: Date = new Date(),
): (cap: CapabilityCode) => boolean {
  const nowMs = now.getTime();
  const held = new Set<string>();
  for (const g of grants) {
    if (g.state !== 'active' && g.state !== 'grace') continue;
    const until = g.active_until ? Date.parse(g.active_until) : null;
    if (until !== null && until < nowMs) continue;
    held.add(g.capability_code);
  }
  return (cap) => held.has(cap);
}
