/**
 * NEX City — Option B recorder (server-only). Sealed 2027-01-02.
 *
 * Call after a product is created or updated. When the classifier
 * returns `warn`, a review row is written to `cityCategoryMismatchReviews`
 * carrying:
 *   • snapshots of the merchant + product taxonomy at the moment of
 *     record (so later schema drift can't rewrite history),
 *   • the prior-mismatch count for the business (so HQ's queue can sort
 *     by repeat-offender without aggregating),
 *   • the classifier's upgraded `level` — `warn` for one-offs, `review`
 *     once the prior-count threshold is crossed.
 *
 * Doctrine:
 *   • Never blocks publication. The API route calls this AFTER
 *     createProduct, never instead of it.
 *   • Never mutates the product. The row is observational.
 *   • Never fabricates an "HQ approved" claim. A row in `pending` means
 *     HQ has not yet looked; no product surface may read `status === 'pending'`
 *     and display it as "HQ approved" — only `'approved'` literally set
 *     by HQ qualifies.
 */
import 'server-only';
import {
  classifyMismatch,
  upgradeWithHistory,
  type MismatchLevel,
} from './category-mismatch.ts';
import {
  countPriorMismatchReviewsForBusiness,
  insertCategoryMismatchReview,
} from './store.ts';
import type { CityCategoryMismatchReview } from './types.ts';

/**
 * Record a possibly-mismatched product publication. Returns:
 *   • null when the classifier says `'none'` (nothing to record).
 *   • the inserted review otherwise.
 *
 * The caller should treat this as fire-and-forget context — failures
 * must NOT bubble up as product-save errors. A write-through try/catch
 * is applied here so the product persists even if the review store is
 * momentarily unavailable.
 */
export async function recordProductCategoryMismatch(input: {
  businessId: string;
  productId: string;
  merchantBusinessCategory: string | null;
  productDepartmentId: string | null;
  productCategoryId: string | null;
}): Promise<CityCategoryMismatchReview | null> {
  const rawLevel: MismatchLevel = classifyMismatch({
    merchantBusinessCategory: input.merchantBusinessCategory,
    productDepartmentId: input.productDepartmentId,
    productCategoryId: input.productCategoryId,
  });
  if (rawLevel === 'none') return null;

  let priorCount = 0;
  try {
    priorCount = await countPriorMismatchReviewsForBusiness(input.businessId);
  } catch {
    // If the count read fails, default to 0 so we still write the row
    // and HQ can see the mismatch. Silent — product save must not fail.
    priorCount = 0;
  }
  const upgraded: MismatchLevel = upgradeWithHistory(rawLevel, priorCount);
  // `upgraded` can only be `'warn'` or `'review'` given rawLevel !== 'none'.
  const level: 'warn' | 'review' = upgraded === 'review' ? 'review' : 'warn';

  const review: CityCategoryMismatchReview = {
    id: `ccmr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    businessId: input.businessId,
    productId: input.productId,
    merchantBusinessCategory: input.merchantBusinessCategory,
    productDepartmentId: input.productDepartmentId,
    productCategoryId: input.productCategoryId,
    level,
    priorCountForBusiness: priorCount,
    createdAt: new Date().toISOString(),
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    reviewerNote: null,
  };

  try {
    await insertCategoryMismatchReview(review);
    return review;
  } catch {
    // Same contract: never let the recorder break the product save.
    return null;
  }
}
