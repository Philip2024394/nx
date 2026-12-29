/**
 * Country → currency suggestion (owner-sealed 2026-12-29).
 *
 * Suggests a sensible default currency for a shop based on its home
 * country. The suggestion is advisory only — ShopProfile tracks whether
 * the owner has deliberately chosen a currency via
 * `baseCurrencyIsExplicit`, and the ShopBasicsEditor only ever applies
 * a suggestion when that flag is false.
 *
 * NEX currency set is deliberately small (GBP / USD / IDR / EUR). Every
 * country not in the eurozone / UK / US / Indonesia buckets falls back
 * to GBP as the house default. The mapping is explicit so a future
 * country addition is a one-line change, not a currency guess.
 */
import type { Country } from '../countries.ts';
import type { Currency } from '../types.ts';

/** Explicit ISO 3166-1 alpha-2 → Currency map. */
const COUNTRY_TO_CURRENCY: Record<string, Currency> = {
  // Pound sterling
  GB: 'GBP',
  // US dollar
  US: 'USD',
  // Indonesian rupiah
  ID: 'IDR',
  // Euro area (current members)
  AT: 'EUR', BE: 'EUR', HR: 'EUR', CY: 'EUR', EE: 'EUR', FI: 'EUR',
  FR: 'EUR', DE: 'EUR', GR: 'EUR', IE: 'EUR', IT: 'EUR', LV: 'EUR',
  LT: 'EUR', LU: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR', SK: 'EUR',
  SI: 'EUR', ES: 'EUR',
};

/**
 * Default currency when the ISO is unknown or no mapping is registered.
 * GBP mirrors the historical NEX default (ProductEditor used to hardcode
 * it) so existing behaviour is preserved when a country is not set.
 */
export const DEFAULT_CURRENCY: Currency = 'GBP';

/**
 * Suggest a currency for a given country code.
 *
 *   • Uppercase the input defensively (owner may pass "gb").
 *   • Null / empty / unknown ISOs resolve to DEFAULT_CURRENCY.
 *   • Return value is advisory. Callers MUST consult
 *     `baseCurrencyIsExplicit` before applying it to a stored profile.
 */
export function suggestCurrencyForCountry(
  iso: string | null | undefined,
): Currency {
  if (!iso) return DEFAULT_CURRENCY;
  const code = iso.toUpperCase();
  return COUNTRY_TO_CURRENCY[code] ?? DEFAULT_CURRENCY;
}

/**
 * Narrow helper for the editor — a Country row from COUNTRIES, passed
 * through suggestCurrencyForCountry for its code. Kept here so callers
 * never have to unpack Country.code at the site.
 */
export function suggestCurrencyForCountryRow(c: Country | null | undefined): Currency {
  return suggestCurrencyForCountry(c?.code ?? null);
}
