/**
 * Pure server-side narrowing helper for the Phase 6 Interactive Street.
 *
 * Extracted from `InteractiveStreet.tsx` so the doctrine-critical
 * invariants (no fabricated fields, first-image-only for the storefront
 * thumb, raw product count) are unit-testable without touching React.
 *
 * Doctrine (sealed 2027-01-01):
 *   • Every optional value absent on the source user collapses to
 *     `undefined` — NEVER a substitute string, NEVER an invented image.
 *   • The storefront thumb comes exclusively from `products[0].images[0]`.
 *     We refuse to "skip" to a later product to fill the card, because
 *     the merchant chose the first product deliberately.
 *   • `productCount` is the raw length — we never clamp or embellish.
 */

export interface StreetStop {
  placementId: string;
  businessId: string;
  /** Business display name — resolved server-side from the real user record. */
  name: string;
  /** Tagline/bio line. Only shown when non-empty. */
  tagline?: string;
  /** Business logo url. Only shown when non-empty. */
  logoUrl?: string;
  /** First product image (if any) — used as the storefront hero thumb. */
  storefrontThumbUrl?: string;
  /** Number of published products on record. Used for an honest meta line. */
  productCount: number;
  /** Public profile slug — used for the Sample-2 fallback link. */
  slug?: string;
}

export interface StreetStopUser {
  displayName: string;
  tagline?: string | null;
  profileImage?: string | null;
  slug?: string | null;
}

export interface StreetStopProduct {
  images: string[];
}

export function toStreetStop(
  placementId: string,
  businessId: string,
  user: StreetStopUser,
  products: StreetStopProduct[],
): StreetStop {
  return {
    placementId,
    businessId,
    name: user.displayName,
    tagline: user.tagline ?? undefined,
    logoUrl: user.profileImage ?? undefined,
    storefrontThumbUrl: products[0]?.images?.[0] ?? undefined,
    productCount: products.length,
    slug: user.slug ?? undefined,
  };
}
