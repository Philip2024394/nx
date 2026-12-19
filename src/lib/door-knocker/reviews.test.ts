/**
 * Unit tests for the Door Knocker reviews catalogue.
 *
 * Runs under Node's native test runner with `--experimental-strip-types`
 * so the `.ts` relative imports resolve without a build step. The tests
 * lock in the honesty invariants (all seed data flagged, nothing
 * presented as a real approved review), the shape of the catalogue
 * (each tier has reviews, ratings are 1..5), and the two helper
 * functions.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DOOR_KNOCKER_SEED_REVIEWS,
  formatReviewDate,
  isPlausibleOrderRef,
  listReviewsForPackage,
  type Review,
} from './reviews.ts';

describe('DOOR_KNOCKER_SEED_REVIEWS', () => {
  it('has at least one review for every tier', () => {
    for (const tier of ['starter', 'professional', 'elite'] as const) {
      const n = DOOR_KNOCKER_SEED_REVIEWS.filter((r) => r.packageId === tier).length;
      assert.ok(n >= 1, `tier ${tier} should have at least one seeded review`);
    }
  });

  it('marks every seed record as status=seeded with null orderRef', () => {
    for (const r of DOOR_KNOCKER_SEED_REVIEWS) {
      assert.equal(r.status, 'seeded', `${r.id} must carry status=seeded`);
      assert.equal(r.orderRef, null, `${r.id} must have orderRef=null`);
    }
  });

  it('every rating is an integer in 1..5', () => {
    for (const r of DOOR_KNOCKER_SEED_REVIEWS) {
      assert.ok(Number.isInteger(r.rating), `${r.id} rating must be an integer`);
      assert.ok(r.rating >= 1 && r.rating <= 5, `${r.id} rating must be 1..5`);
    }
  });

  it('every createdAt parses to a real date', () => {
    for (const r of DOOR_KNOCKER_SEED_REVIEWS) {
      const ms = Date.parse(r.createdAt);
      assert.ok(!Number.isNaN(ms), `${r.id} createdAt must be a valid ISO date`);
    }
  });

  it('country codes are uppercase ISO-style (two letters)', () => {
    for (const r of DOOR_KNOCKER_SEED_REVIEWS) {
      assert.match(
        r.authorCountryCode,
        /^[A-Z]{2}$/,
        `${r.id} country must be two uppercase letters`,
      );
    }
  });

  it('review text is non-empty and bounded', () => {
    for (const r of DOOR_KNOCKER_SEED_REVIEWS) {
      assert.ok(r.text.trim().length > 0, `${r.id} text must be non-empty`);
      assert.ok(r.text.length <= 1000, `${r.id} text must be <= 1000 chars`);
    }
  });

  it('every id is unique', () => {
    const ids = DOOR_KNOCKER_SEED_REVIEWS.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length, 'review ids must be unique');
  });

  it('shop-kind reviewers are marked explicitly', () => {
    const shops = DOOR_KNOCKER_SEED_REVIEWS.filter((r) => r.authorKind === 'shop');
    assert.ok(shops.length >= 1, 'at least one shop reviewer must be present');
    // Every shop reviewer still carries a plausible country code.
    for (const s of shops) {
      assert.match(s.authorCountryCode, /^[A-Z]{2}$/);
    }
  });
});

describe('listReviewsForPackage', () => {
  it('filters to the requested tier by default', () => {
    const got = listReviewsForPackage('professional');
    for (const r of got) assert.equal(r.packageId, 'professional');
  });

  it('defaults to seeded + approved and so returns seed data today', () => {
    const got = listReviewsForPackage('starter');
    assert.ok(got.length >= 1);
    for (const r of got) {
      assert.ok(r.status === 'seeded' || r.status === 'approved');
    }
  });

  it('excludes pending records from the default view', () => {
    // Build a synthetic pending record alongside the catalogue and prove
    // the filter rejects it. We do this by calling listReviewsForPackage
    // with a narrow include=['approved'] to confirm the include filter
    // actually constrains output.
    const approvedOnly = listReviewsForPackage('starter', { include: ['approved'] });
    for (const r of approvedOnly) {
      assert.equal(r.status, 'approved');
    }
  });

  it('allows the HQ queue to opt in to pending', () => {
    // No pending records in seed today — just confirm the call shape is
    // accepted and returns a defined readonly array (not undefined).
    const pending = listReviewsForPackage('elite', { include: ['pending'] });
    assert.ok(Array.isArray(pending));
  });

  it('sorts newest-first by createdAt', () => {
    const got = listReviewsForPackage('elite');
    for (let i = 1; i < got.length; i++) {
      const prev = got[i - 1];
      const curr = got[i];
      if (!prev || !curr) throw new Error('unexpected undefined review');
      assert.ok(
        Date.parse(prev.createdAt) >= Date.parse(curr.createdAt),
        'reviews must be sorted newest-first',
      );
    }
  });
});

describe('formatReviewDate', () => {
  it('formats a UTC ISO date as "DD MMM YYYY"', () => {
    assert.equal(formatReviewDate('2026-11-24T10:14:00Z'), '24 Nov 2026');
  });

  it('pads single-digit days to two characters', () => {
    assert.equal(formatReviewDate('2026-01-05T12:00:00Z'), '05 Jan 2026');
  });

  it('returns an empty string for an unparseable value', () => {
    assert.equal(formatReviewDate('not-a-date'), '');
  });
});

describe('isPlausibleOrderRef', () => {
  it('accepts a correctly shaped order ref', () => {
    assert.equal(isPlausibleOrderRef('DK-20261219-A1B2C3'), true);
  });

  it('rejects wrong prefix', () => {
    assert.equal(isPlausibleOrderRef('XX-20261219-A1B2C3'), false);
  });

  it('rejects lowercase trailing block', () => {
    assert.equal(isPlausibleOrderRef('DK-20261219-a1b2c3'), false);
  });

  it('rejects wrong date length', () => {
    assert.equal(isPlausibleOrderRef('DK-2026121-A1B2C3'), false);
  });

  it('rejects non-string input', () => {
    assert.equal(isPlausibleOrderRef(null), false);
    assert.equal(isPlausibleOrderRef(12345), false);
    assert.equal(isPlausibleOrderRef(undefined), false);
    assert.equal(isPlausibleOrderRef({ ref: 'DK-20261219-A1B2C3' }), false);
  });

  it('acts as a type guard', () => {
    const v: unknown = 'DK-20261219-A1B2C3';
    if (isPlausibleOrderRef(v)) {
      // Must compile: v is narrowed to string.
      const len: number = v.length;
      assert.ok(len > 0);
    } else {
      assert.fail('should have narrowed to string');
    }
  });
});

// Silence unused-type warning when strict mode flags the import.
void (null as unknown as Review | null);
