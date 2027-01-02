/**
 * End-to-end test of the category-mismatch review store + triage
 * workflow. Sealed 2027-01-02.
 *
 * Exercises the exact sequence the HQ dashboard drives through:
 *   (a) recorder writes a row (pending, reviewer fields null)
 *   (b) list + count by status
 *   (c) HQ PATCH → status 'approved' stamps reviewedBy/reviewedAt/note
 *   (d) HQ PATCH → status 'flagged' works and does not unpublish
 *       anything (invariant: no product flag is toggled here — the
 *       queue is observational)
 *   (e) the queue summariser agrees with store counts for the same
 *       input
 *
 * Intentionally uses the store functions directly rather than booting
 * a Next.js request. The route handlers only wrap these calls after an
 * auth gate; the gate is covered elsewhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import {
  __resetNexCityStoreCache,
  countPriorMismatchReviewsForBusiness,
  getCategoryMismatchReview,
  insertCategoryMismatchReview,
  listCategoryMismatchReviews,
  updateCategoryMismatchReviewStatus,
} from './store.ts';
import { summarizeReviewQueue } from './category-mismatch-queue.ts';
import type { CityCategoryMismatchReview } from './types.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-mismatch-'));
  try {
    process.chdir(dir);
    __resetNexCityStoreCache();
    return await fn();
  } finally {
    process.chdir(original);
    __resetNexCityStoreCache();
    await fs.rm(dir, { recursive: true, force: true });
  }
}

function makeRow(
  id: string,
  businessId: string,
  createdAt: string,
  over: Partial<CityCategoryMismatchReview> = {},
): CityCategoryMismatchReview {
  return {
    id,
    businessId,
    productId: `prod-${id}`,
    merchantBusinessCategory: 'bakery',
    productDepartmentId: 'fashion_clothing',
    productCategoryId: 'shoes',
    level: 'warn',
    priorCountForBusiness: 0,
    createdAt,
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    reviewerNote: null,
    ...over,
  };
}

test('recorder → list → triage: pending row becomes approved with reviewer stamps', async () => {
  await inTempCwd(async () => {
    const row = makeRow('r1', 'biz-A', '2027-01-01T00:00:00Z');
    await insertCategoryMismatchReview(row);

    const pending = await listCategoryMismatchReviews({ status: 'pending' });
    assert.equal(pending.length, 1);
    assert.equal(pending[0]!.id, 'r1');
    assert.equal(pending[0]!.reviewedBy, null);
    assert.equal(pending[0]!.reviewedAt, null);

    const approved = await updateCategoryMismatchReviewStatus('r1', {
      status: 'approved',
      reviewedBy: 'hq-user-1',
      reviewerNote: 'Multi-line merchant; OK.',
    });
    assert.ok(approved);
    assert.equal(approved!.status, 'approved');
    assert.equal(approved!.reviewedBy, 'hq-user-1');
    assert.ok(approved!.reviewedAt && approved!.reviewedAt.length > 0);
    assert.equal(approved!.reviewerNote, 'Multi-line merchant; OK.');

    // Original row should be gone from the pending bucket, present in approved.
    const postPending = await listCategoryMismatchReviews({ status: 'pending' });
    assert.equal(postPending.length, 0);
    const postApproved = await listCategoryMismatchReviews({ status: 'approved' });
    assert.equal(postApproved.length, 1);
    assert.equal(postApproved[0]!.id, 'r1');
  });
});

test('triage: flag records status + reviewer without mutating snapshot fields', async () => {
  await inTempCwd(async () => {
    await insertCategoryMismatchReview(
      makeRow('r2', 'biz-B', '2027-01-02T00:00:00Z', {
        merchantBusinessCategory: 'fashion_clothing',
        productDepartmentId: 'food_grocery_beverages',
        productCategoryId: 'bakery',
      }),
    );
    const updated = await updateCategoryMismatchReviewStatus('r2', {
      status: 'flagged',
      reviewedBy: 'hq-user-2',
    });
    assert.ok(updated);
    assert.equal(updated!.status, 'flagged');
    // Snapshots (merchant + product categories) must survive triage
    // byte-for-byte — they are forensic evidence, not mutable state.
    assert.equal(updated!.merchantBusinessCategory, 'fashion_clothing');
    assert.equal(updated!.productDepartmentId, 'food_grocery_beverages');
    assert.equal(updated!.productCategoryId, 'bakery');
    assert.equal(updated!.level, 'warn');
    assert.equal(updated!.reviewerNote, null);
  });
});

test('triage: nonexistent id returns null without writing', async () => {
  await inTempCwd(async () => {
    const r = await updateCategoryMismatchReviewStatus('nope', {
      status: 'approved',
      reviewedBy: 'hq-user-3',
    });
    assert.equal(r, null);
    const all = await listCategoryMismatchReviews();
    assert.equal(all.length, 0);
  });
});

test('summariser agrees with store for the same row set (end-to-end sanity)', async () => {
  await inTempCwd(async () => {
    await insertCategoryMismatchReview(makeRow('a1', 'A', '2027-01-01T00:00:00Z'));
    await insertCategoryMismatchReview(makeRow('a2', 'A', '2027-01-02T00:00:00Z'));
    await insertCategoryMismatchReview(makeRow('b1', 'B', '2027-01-03T00:00:00Z'));
    await updateCategoryMismatchReviewStatus('a2', {
      status: 'approved',
      reviewedBy: 'hq-user-4',
    });
    await updateCategoryMismatchReviewStatus('b1', {
      status: 'flagged',
      reviewedBy: 'hq-user-4',
    });

    const rows = await listCategoryMismatchReviews();
    const summary = summarizeReviewQueue(rows);

    assert.deepEqual(summary.totals, {
      pending: 1,
      approved: 1,
      flagged: 1,
      total: 3,
    });
    // Two businesses. Ordered by pending desc — A has 1 pending, B has 0.
    assert.deepEqual(
      summary.byBusiness.map((g) => g.businessId),
      ['A', 'B'],
    );
  });
});

test('countPriorMismatchReviewsForBusiness matches raw filter', async () => {
  await inTempCwd(async () => {
    await insertCategoryMismatchReview(makeRow('x1', 'X', '2027-01-01T00:00:00Z'));
    await insertCategoryMismatchReview(makeRow('x2', 'X', '2027-01-02T00:00:00Z'));
    await insertCategoryMismatchReview(makeRow('y1', 'Y', '2027-01-03T00:00:00Z'));
    assert.equal(await countPriorMismatchReviewsForBusiness('X'), 2);
    assert.equal(await countPriorMismatchReviewsForBusiness('Y'), 1);
    assert.equal(await countPriorMismatchReviewsForBusiness('Z'), 0);
  });
});

test('getCategoryMismatchReview returns the row verbatim', async () => {
  await inTempCwd(async () => {
    const row = makeRow('g1', 'G', '2027-01-04T00:00:00Z');
    await insertCategoryMismatchReview(row);
    const fetched = await getCategoryMismatchReview('g1');
    assert.deepEqual(fetched, row);
    assert.equal(await getCategoryMismatchReview('missing'), null);
  });
});
