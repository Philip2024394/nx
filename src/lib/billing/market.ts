/**
 * Server-side billing market resolution — PROVISIONAL.
 *
 * Owner directive 2026-12-19 (W-SEC + W-UI authorisation): the billing
 * market MUST be resolved on the server from the authenticated visitor's
 * record, not supplied by the browser. The previous `/api/subscribe`
 * contract trusted a `{ market: 'UK' | 'ASIA' }` field from the client,
 * which allowed any browser to pick its own price tier — removed.
 *
 * Current state:
 *   - W-POLICY (approved billing-country list) is DEFERRED.
 *   - W-COUNTRY (country change rules + verification basis) is DEFERRED.
 *   - `NexUser.country` is a self-declared, optional ISO-2 string
 *     collected at claim time (see src/components/ClaimForm.tsx:88-90).
 *     It is NOT a verified billing jurisdiction.
 *
 * Until the owner seals a country→market mapping, this resolver returns
 * `unresolved` for every claimed user. No UK default, no Asia whitelist,
 * no IP inference, no silent fallback. Callers must present this as an
 * unresolved state in the UI; the subscribe route must reject activation
 * requests when the state is unresolved.
 *
 * When W-POLICY lands, extend `resolveBillingMarket` to evaluate against
 * the sealed country list and return `{ state: 'resolved', market, basis }`
 * with a traceable basis field (e.g. 'owner_approved_country_list_v1').
 */
import type { BillingMarket, NexUser } from '../types';

export type MarketResolution =
  | { state: 'resolved'; market: BillingMarket; basis: string }
  | { state: 'unresolved'; reason: 'policy_pending' };

/**
 * Resolve the billing market for a claimed visitor.
 *
 * Takes the user record by value — never reads from a Request or any
 * client-supplied field. The user argument is currently unused because
 * no country→market mapping is sealed yet; keeping it in the signature
 * lets W-POLICY plug in without touching call sites.
 */
export async function resolveBillingMarket(_user: NexUser): Promise<MarketResolution> {
  return { state: 'unresolved', reason: 'policy_pending' };
}
