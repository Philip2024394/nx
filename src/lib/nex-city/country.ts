/**
 * NEX City — active country resolution.
 *
 * Sealed 2027-01-02 (owner directive: header country flag + dropdown).
 *
 * The NEX City surface is scoped to a single country at a time — the
 * header shows its flag and the merchant list is filtered to businesses
 * physically based there. This module is the single source of truth for
 * (a) the default, (b) the valid-country guard, and (c) the priority
 * order used to read the active country on a given request.
 *
 * Priority order:
 *   1. `?country=XX` query string (explicit intent, e.g. link from
 *      an email or a user who just picked from the dropdown).
 *   2. `nex_city_country` cookie (sticky preference from a prior visit).
 *   3. `DEFAULT_CITY_COUNTRY` — the product's primary market today.
 *
 * Why not geolocate from the IP: the NEX doctrine (§5) forbids
 * inventing location data. We show the user the flag they chose, or the
 * sealed default, never a guess.
 */
import { findCountry } from '../countries.ts';

/**
 * Default country when the visitor hasn't picked one and no cookie is
 * set. Indonesia reflects NEX's primary launch market; change this in
 * one place if that shifts.
 */
export const DEFAULT_CITY_COUNTRY = 'ID' as const;

/** Name of the cookie that persists the visitor's country choice. */
export const CITY_COUNTRY_COOKIE = 'nex_city_country' as const;

/** Name of the URL query parameter that carries an explicit override. */
export const CITY_COUNTRY_QUERY_PARAM = 'country' as const;

/**
 * Canonicalise a candidate country code. Returns null when the input is
 * not a known ISO-2 from `COUNTRIES`. Case-insensitive; trims
 * whitespace.
 */
export function canonicaliseCountry(
  candidate: string | null | undefined,
): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim().toUpperCase();
  if (trimmed.length !== 2) return null;
  return findCountry(trimmed)?.code ?? null;
}

/**
 * Resolve the active country for a NEX City server render.
 *
 * `searchParamValue` is the raw `country` query param (string or
 * string[] per Next 15 conventions). `cookieValue` is the raw cookie
 * string. Both may be undefined.
 *
 * Returns a valid uppercase ISO-2 string — always falls back to
 * `DEFAULT_CITY_COUNTRY` rather than throwing, because the UI must
 * always render a flag.
 */
export function resolveCityCountry(
  searchParamValue: string | string[] | undefined,
  cookieValue: string | undefined,
): string {
  const fromQuery =
    typeof searchParamValue === 'string'
      ? canonicaliseCountry(searchParamValue)
      : Array.isArray(searchParamValue)
        ? canonicaliseCountry(searchParamValue[0])
        : null;
  if (fromQuery) return fromQuery;
  const fromCookie = canonicaliseCountry(cookieValue);
  if (fromCookie) return fromCookie;
  return DEFAULT_CITY_COUNTRY;
}
