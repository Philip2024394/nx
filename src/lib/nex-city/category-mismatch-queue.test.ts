/**
 * Tests for the pure dashboard helpers (`category-mismatch-queue.ts`).
 * Sealed 2027-01-02.
 *
 * Covers:
 *   • status counts (pending / approved / flagged / total)
 *   • per-business grouping + repeat-offender ordering
 *   • chronological ordering inside a business group
 *   • status-param narrowing
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeReviewQueue,
  groupReviewsByBusiness,
  parseReviewStatusParam,
} from './category-mismatch-queue.ts';
import type { CityCategoryMismatchReview } from './types.ts';

function row(
  partial: Partial<CityCategoryMismatchReview> & {
    id: string;
    businessId: string;
    productId: string;
    createdAt: string;
  },
): CityCategoryMismatchReview {
  return {
    merchantBusinessCategory: 'bakery',
    productDepartmentId: 'fashion_clothing',
    productCategoryId: 'shoes',
    level: 'warn',
    priorCountForBusiness: 0,
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    reviewerNote: null,
    ...partial,
  };
}

describe('summarizeReviewQueue', () => {
  it('returns all-zero counts for an empty input', () => {
    const s = summarizeReviewQueue([]);
    assert.deepEqual(s.totals, { pending: 0, approved: 0, flagged: 0, total: 0 });
    assert.equal(s.byBusiness.length, 0);
  });

  it('counts status buckets honestly', () => {
    const rows = [
      row({ id: 'r1', businessId: 'a', productId: 'p1', createdAt: '2027-01-01T00:00:00Z', status: 'pending' }),
      row({ id: 'r2', businessId: 'a', productId: 'p2', createdAt: '2027-01-02T00:00:00Z', status: 'approved', reviewedBy: 'hq1', reviewedAt: '2027-01-02T01:00:00Z' }),
      row({ id: 'r3', businessId: 'b', productId: 'p3', createdAt: '2027-01-03T00:00:00Z', status: 'flagged', reviewedBy: 'hq1', reviewedAt: '2027-01-03T01:00:00Z' }),
      row({ id: 'r4', businessId: 'b', productId: 'p4', createdAt: '2027-01-04T00:00:00Z', status: 'pending' }),
    ];
    const s = summarizeReviewQueue(rows);
    assert.deepEqual(s.totals, { pending: 2, approved: 1, flagged: 1, total: 4 });
  });

  it('orders businesses by pending desc, then total desc', () => {
    // Business A: 1 pending + 2 approved = total 3
    // Business B: 3 pending                = total 3
    // Business C: 2 pending + 1 flagged    = total 3
    // Expected order: B (3 pending), C (2 pending), A (1 pending).
    const rows: CityCategoryMismatchReview[] = [
      row({ id: 'a1', businessId: 'A', productId: 'p', createdAt: '2027-01-01T00:00:00Z', status: 'pending' }),
      row({ id: 'a2', businessId: 'A', productId: 'p', createdAt: '2027-01-02T00:00:00Z', status: 'approved', reviewedBy: 'x', reviewedAt: '2027-01-02T01:00:00Z' }),
      row({ id: 'a3', businessId: 'A', productId: 'p', createdAt: '2027-01-03T00:00:00Z', status: 'approved', reviewedBy: 'x', reviewedAt: '2027-01-03T01:00:00Z' }),

      row({ id: 'b1', businessId: 'B', productId: 'p', createdAt: '2027-01-04T00:00:00Z', status: 'pending' }),
      row({ id: 'b2', businessId: 'B', productId: 'p', createdAt: '2027-01-05T00:00:00Z', status: 'pending' }),
      row({ id: 'b3', businessId: 'B', productId: 'p', createdAt: '2027-01-06T00:00:00Z', status: 'pending' }),

      row({ id: 'c1', businessId: 'C', productId: 'p', createdAt: '2027-01-07T00:00:00Z', status: 'pending' }),
      row({ id: 'c2', businessId: 'C', productId: 'p', createdAt: '2027-01-08T00:00:00Z', status: 'pending' }),
      row({ id: 'c3', businessId: 'C', productId: 'p', createdAt: '2027-01-09T00:00:00Z', status: 'flagged', reviewedBy: 'x', reviewedAt: '2027-01-09T01:00:00Z' }),
    ];
    const s = summarizeReviewQueue(rows);
    assert.deepEqual(
      s.byBusiness.map((g) => g.businessId),
      ['B', 'C', 'A'],
    );
  });

  it('falls back to total desc when pending ties', () => {
    // Both merchants have 1 pending, but A has 3 total vs B has 1 total.
    const rows = [
      row({ id: 'a1', businessId: 'A', productId: 'p', createdAt: '2027-01-01T00:00:00Z', status: 'pending' }),
      row({ id: 'a2', businessId: 'A', productId: 'p', createdAt: '2027-01-02T00:00:00Z', status: 'approved', reviewedBy: 'x', reviewedAt: '2027-01-02T01:00:00Z' }),
      row({ id: 'a3', businessId: 'A', productId: 'p', createdAt: '2027-01-03T00:00:00Z', status: 'flagged', reviewedBy: 'x', reviewedAt: '2027-01-03T01:00:00Z' }),
      row({ id: 'b1', businessId: 'B', productId: 'p', createdAt: '2027-01-04T00:00:00Z', status: 'pending' }),
    ];
    const s = summarizeReviewQueue(rows);
    assert.deepEqual(
      s.byBusiness.map((g) => g.businessId),
      ['A', 'B'],
    );
  });

  it('places each row newest-first within a business group', () => {
    const rows = [
      row({ id: 'r1', businessId: 'A', productId: 'p', createdAt: '2027-01-01T00:00:00Z' }),
      row({ id: 'r3', businessId: 'A', productId: 'p', createdAt: '2027-01-03T00:00:00Z' }),
      row({ id: 'r2', businessId: 'A', productId: 'p', createdAt: '2027-01-02T00:00:00Z' }),
    ];
    const s = summarizeReviewQueue(rows);
    assert.deepEqual(
      s.byBusiness[0]!.rows.map((r) => r.id),
      ['r3', 'r2', 'r1'],
    );
  });
});

describe('groupReviewsByBusiness', () => {
  it('returns an empty map when fed nothing', () => {
    const g = groupReviewsByBusiness([]);
    assert.equal(g.size, 0);
  });

  it('keeps each business separate and newest-first inside each', () => {
    const rows = [
      row({ id: 'a1', businessId: 'A', productId: 'p', createdAt: '2027-01-01T00:00:00Z' }),
      row({ id: 'b2', businessId: 'B', productId: 'p', createdAt: '2027-01-02T00:00:00Z' }),
      row({ id: 'a3', businessId: 'A', productId: 'p', createdAt: '2027-01-03T00:00:00Z' }),
      row({ id: 'b4', businessId: 'B', productId: 'p', createdAt: '2027-01-04T00:00:00Z' }),
    ];
    const g = groupReviewsByBusiness(rows);
    assert.deepEqual(g.get('A')!.map((r) => r.id), ['a3', 'a1']);
    assert.deepEqual(g.get('B')!.map((r) => r.id), ['b4', 'b2']);
  });
});

describe('parseReviewStatusParam', () => {
  it('returns the input for valid statuses', () => {
    assert.equal(parseReviewStatusParam('pending'), 'pending');
    assert.equal(parseReviewStatusParam('approved'), 'approved');
    assert.equal(parseReviewStatusParam('flagged'), 'flagged');
  });

  it('returns null for anything else', () => {
    assert.equal(parseReviewStatusParam(null), null);
    assert.equal(parseReviewStatusParam(''), null);
    assert.equal(parseReviewStatusParam('all'), null);
    assert.equal(parseReviewStatusParam('PENDING'), null);
    assert.equal(parseReviewStatusParam('deleted'), null);
  });
});
