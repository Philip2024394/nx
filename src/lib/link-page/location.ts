/**
 * NEX Link Page — Location View entitlement + public resolver.
 *
 * Owner directive 2026-12-26: the Location View is a Business+ paid
 * capability. This module is the single source of truth for:
 *
 *   1. `isLocationAllowed(ownerTier)` — route-level gate used by the
 *      PATCH handler. Writes from owners below Business are rejected
 *      with 403 `location_locked` BEFORE they touch the store.
 *   2. `resolveLocationForPublic(stored, ownerTier)` — public-renderer
 *      collapse. Returns null for owners below Business so a lapsed
 *      page never leaks the map pin or the location view. Mirrors the
 *      `resolveLinkLayout()` fallback pattern used by the layout
 *      feature.
 *   3. Deterministic URL builders for the Google Maps embed and the
 *      "Get directions" deep-link. Keeping these here (not in the
 *      renderer) makes them trivially unit-testable and keeps the
 *      public component framework-agnostic.
 */
import type { LinkPageLocation } from './types.ts';
import type { LinkPageTier } from './themes.ts';

/** Minimum tier required to configure OR publicly render a Location. */
export const LOCATION_MIN_TIER: LinkPageTier = 'business';

function tierRank(t: LinkPageTier): number {
  switch (t) {
    case 'free': return 0;
    case 'creator': return 1;
    case 'business': return 2;
    case 'pro': return 3;
  }
}

/** True when the owner's tier is Business or higher. */
export function isLocationAllowed(ownerTier: LinkPageTier): boolean {
  return tierRank(ownerTier) >= tierRank(LOCATION_MIN_TIER);
}

/**
 * Public-render gate. Collapses a stored location to `null` for owners
 * who no longer carry the Business entitlement. The underlying data is
 * preserved on the record (so a reinstated subscription brings the pin
 * back without any owner action) — this function only suppresses the
 * public exposure.
 *
 * Also returns null when the location is present but `enabled === false`
 * so the owner can switch the pin off without deleting the saved config.
 */
export function resolveLocationForPublic(
  stored: LinkPageLocation | null | undefined,
  ownerTier: LinkPageTier,
): LinkPageLocation | null {
  if (!stored) return null;
  if (!stored.enabled) return null;
  if (!isLocationAllowed(ownerTier)) return null;
  return stored;
}

/**
 * Collapse the owner's `addressVisibility` + raw address into the string
 * that should be publicly rendered on the Location view. Shape-only —
 * we never invent address fragments we weren't given.
 *
 *   - 'full'   → the stored address verbatim (or null if none saved).
 *   - 'city'   → the last comma-separated fragment (naive "city" heuristic).
 *   - 'hidden' → null regardless of whether an address is saved.
 */
export function visibleAddressFor(location: LinkPageLocation): string | null {
  if (location.addressVisibility === 'hidden') return null;
  const raw = (location.address ?? '').trim();
  if (raw.length === 0) return null;
  if (location.addressVisibility === 'full') return raw;
  // 'city' — take the last comma segment, trimmed. Covers "Jl. Foo 12,
  // Ubud, Bali" → "Bali"; a single-fragment string collapses to itself.
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  return parts[parts.length - 1] ?? null;
}

/**
 * Build the Google Maps embed URL. No API key required for `output=embed`.
 *
 * SECURITY: the output URL is assembled from the lat/lng numeric inputs
 * ONLY — callers must never pass raw address strings here. The lat/lng
 * are already validated in [-90..90] / [-180..180] by validation.ts so
 * no escaping is needed at this layer.
 */
export function googleMapsEmbedUrl(lat: number, lng: number): string {
  const q = `${lat},${lng}`;
  return `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed`;
}

/**
 * Build the "Get directions" deep-link. Opens Google Maps directions
 * with the destination preset to the pin. The user's origin is inferred
 * by Google Maps from their device.
 */
export function googleMapsDirectionsUrl(lat: number, lng: number): string {
  const q = `${lat},${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}
