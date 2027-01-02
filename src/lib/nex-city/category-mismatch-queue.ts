/**
 * NEX City — pure helpers for the HQ category-mismatch review queue.
 * Sealed 2027-01-02.
 *
 * This module has NO I/O. It takes already-loaded
 * `CityCategoryMismatchReview[]` rows and produces:
 *
 *   • `summarizeReviewQueue(rows)` — the small counts panel shown at
 *     the top of the HQ dashboard (pending / approved / flagged /
 *     total) plus a per-business repeat-offender summary so HQ can see
 *     "this merchant has 7 pending mismatches" without another pass.
 *
 *   • `groupReviewsByBusiness(rows)` — newest-first rows grouped by
 *     `businessId`, each group annotated with its per-status counts.
 *
 * Keeping these pure means the dashboard can call them on the server
 * render *and* tests can call them directly without spinning a store.
 */
import type { CityCategoryMismatchReview } from './types.ts';

export interface ReviewQueueCounts {
  readonly pending: number;
  readonly approved: number;
  readonly flagged: number;
  readonly total: number;
}

export interface BusinessReviewSummary {
  readonly businessId: string;
  readonly counts: ReviewQueueCounts;
  /** Newest first. Matches `listCategoryMismatchReviews` sort order. */
  readonly rows: readonly CityCategoryMismatchReview[];
}

export interface ReviewQueueSummary {
  readonly totals: ReviewQueueCounts;
  /** Sorted by `counts.pending` desc, then `counts.total` desc — HQ's
   *  "deal with active noise first" ordering. */
  readonly byBusiness: readonly BusinessReviewSummary[];
}

export function summarizeReviewQueue(
  rows: readonly CityCategoryMismatchReview[],
): ReviewQueueSummary {
  const totals = countByStatus(rows);

  const groups = new Map<string, CityCategoryMismatchReview[]>();
  for (const r of rows) {
    const g = groups.get(r.businessId);
    if (g) g.push(r);
    else groups.set(r.businessId, [r]);
  }

  const byBusiness: BusinessReviewSummary[] = [];
  for (const [businessId, groupRows] of groups) {
    const sorted = [...groupRows].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    byBusiness.push({
      businessId,
      counts: countByStatus(sorted),
      rows: sorted,
    });
  }
  byBusiness.sort((a, b) => {
    if (a.counts.pending !== b.counts.pending) {
      return b.counts.pending - a.counts.pending;
    }
    return b.counts.total - a.counts.total;
  });

  return { totals, byBusiness };
}

/**
 * Group newest-first, without reordering businesses by severity. Used
 * by the merchant-detail tab of the dashboard where the merchant is
 * already fixed and HQ only wants their chronological history.
 */
export function groupReviewsByBusiness(
  rows: readonly CityCategoryMismatchReview[],
): ReadonlyMap<string, readonly CityCategoryMismatchReview[]> {
  const groups = new Map<string, CityCategoryMismatchReview[]>();
  for (const r of rows) {
    const g = groups.get(r.businessId);
    if (g) g.push(r);
    else groups.set(r.businessId, [r]);
  }
  for (const [id, groupRows] of groups) {
    groups.set(
      id,
      [...groupRows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }
  return groups;
}

function countByStatus(
  rows: readonly CityCategoryMismatchReview[],
): ReviewQueueCounts {
  let pending = 0;
  let approved = 0;
  let flagged = 0;
  for (const r of rows) {
    if (r.status === 'pending') pending++;
    else if (r.status === 'approved') approved++;
    else if (r.status === 'flagged') flagged++;
  }
  return { pending, approved, flagged, total: rows.length };
}

/**
 * Exhaustive status list, for the filter tab row. Kept here so the
 * dashboard cannot drift from the store's `status` union.
 */
export const REVIEW_STATUSES = ['pending', 'approved', 'flagged'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/**
 * Narrow an arbitrary querystring parameter to a valid status. Returns
 * null for anything else so the dashboard can default to "pending".
 */
export function parseReviewStatusParam(raw: string | null): ReviewStatus | null {
  if (raw === 'pending' || raw === 'approved' || raw === 'flagged') return raw;
  return null;
}
