/**
 * NEX Live footer — eligibility predicate (pure).
 *
 * Used identically for the mock catalogue and the real Shop product source.
 * Any product that does not satisfy this predicate is excluded from the
 * organic rotation pool AND is evicted from any active placement on the
 * next rotation pass (with completionReason = 'product_became_ineligible').
 *
 * Rules (owner-recommended footer acceptance tests):
 *   - `published === true`
 *   - not soft-deleted, not purged
 *   - `status` either `'published'` or absent (paused / draft excluded)
 *   - at least one image present
 */

/**
 * Minimal shape the eligibility check inspects. This is a subset of the
 * real `Product` interface at `src/lib/types.ts:309` so mock JSON that
 * only ships the fields below passes the predicate unchanged.
 */
export interface EligibilityInput {
  readonly published?: boolean;
  readonly status?: string;
  readonly softDeletedAt?: string | null;
  readonly purgedAt?: string | null;
  /** Any truthy image source is acceptable at the predicate level — the
   *  landscape-image contract is enforced at the view-model layer. */
  readonly landscapeImage?: string | null;
  readonly images?: readonly string[];
}

export function isProductEligible(p: EligibilityInput): boolean {
  if (p.published !== true) return false;
  if (p.softDeletedAt != null) return false;
  if (p.purgedAt != null) return false;
  if (p.status != null && p.status !== 'published') return false;
  const hasLandscape =
    typeof p.landscapeImage === 'string' && p.landscapeImage.length > 0;
  const hasImages = Array.isArray(p.images) && p.images.length > 0;
  if (!hasLandscape && !hasImages) return false;
  return true;
}
