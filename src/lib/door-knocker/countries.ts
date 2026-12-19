/**
 * Door Knocker — country whitelist.
 *
 * Scope change (owner-authorised 2026-12-19): the V1 Indonesia-only
 * whitelist is lifted. Door Knocker is now offered across every country
 * in the platform's countries table. Operational rollout per geography
 * is tracked separately and is NOT the same thing as this whitelist —
 * adding a country here MUST NOT be interpreted as enabling live
 * payment for that country.
 *
 * The list stays deliberately independent of the W-POLICY billing
 * market list — the two answer different questions:
 *
 *   - W-POLICY country list → "can this user be charged in their market?"
 *   - Door Knocker country list → "is Door Knocker offered to this user?"
 */

import { COUNTRIES } from '../countries.ts';

export const DOOR_KNOCKER_SUPPORTED_COUNTRIES: readonly string[] = COUNTRIES.map(
  (c) => c.code,
);

/** Case-strict guard — the list is uppercase ISO codes; callers must pass uppercase. */
export function isDoorKnockerSupportedCountry(code: unknown): code is string {
  if (typeof code !== 'string') return false;
  return DOOR_KNOCKER_SUPPORTED_COUNTRIES.includes(code);
}
