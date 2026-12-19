/**
 * Shop entitlement resolver — EXPLICITLY PROVISIONAL.
 *
 * Owner directive 2026-12-19: CC-W3-1 narrow hardening is now in place —
 * the general-purpose `setSubscription` writer has been removed from
 * `src/lib/data/store.ts`; ordinary application code writes only Free,
 * non-entitled rows via `ensureFreeSubscription(userId)`; persisted
 * paid-looking rows fail closed on restore. Even so, this resolver
 * STILL does not consult `billingActive`, because no provider-confirmed
 * paid-write path exists in this build. A real entitlement reading
 * must wait for the gated provider-verification workstream (W-POLICY,
 * W-TRANS) + the paid-write seam documented in `store.ts`.
 *
 * Until that workstream lands, this resolver returns the Free plan for
 * every claimed user. It does NOT consult `billingActive`.
 *
 * The `provisional: true` flag is intentional and surfaced on the type
 * so every consumer must acknowledge it in code. When the entitlement
 * model is production-grade, drop the literal and introduce a proper
 * provenance field.
 */
import type { NexUser, ShopPlan } from '../types';
import { SHOP_PLANS } from '../plans';

export interface Entitlement {
  plan: ShopPlan;
  /**
   * True ONLY when billing has been activated by an approved provider.
   * Always `false` in this build. Do not derive from the local
   * subscription record — see CC-W3-1 note above.
   */
  billingActive: false;
  /**
   * Explicit provisional flag. Blocks callers from accidentally treating
   * this resolver as production-grade entitlement intelligence.
   */
  provisional: true;
}

export async function resolveEntitlement(_user: NexUser): Promise<Entitlement> {
  return {
    plan: SHOP_PLANS.free,
    billingActive: false,
    provisional: true,
  };
}
