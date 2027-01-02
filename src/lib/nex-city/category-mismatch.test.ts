/**
 * Tests for the pure Option B classifier (`category-mismatch.ts`).
 * Sealed 2027-01-02.
 *
 * Contract anchors:
 *   • No I/O, deterministic outputs, no side effects.
 *   • Unknown → `none` (never cries wolf).
 *   • Sub-category match inside the same department → `none`.
 *   • Cross-department → `warn`.
 *   • History upgrade `warn → review` fires at the sealed threshold.
 *
 * These tests cite REAL sealed taxonomy ids from
 * `lib/products/catalogue/departments.ts` — no invented ids.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMismatch,
  upgradeWithHistory,
  formatMerchantCategoryLabel,
} from './category-mismatch.ts';

describe('classifyMismatch', () => {
  it('returns none when merchant has no primary set', () => {
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: null,
        productDepartmentId: 'fashion_clothing',
        productCategoryId: 'shoes',
      }),
      'none',
    );
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: undefined,
        productDepartmentId: 'fashion_clothing',
        productCategoryId: 'shoes',
      }),
      'none',
    );
  });

  it('returns none when product has no sealed ids (legacy row)', () => {
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'fashion_clothing',
        productDepartmentId: null,
        productCategoryId: null,
      }),
      'none',
    );
  });

  it('returns none when merchant slug is unknown (never cries wolf)', () => {
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'not_a_real_slug',
        productDepartmentId: 'fashion_clothing',
        productCategoryId: 'shoes',
      }),
      'none',
    );
  });

  it('returns none for exact sub-category match', () => {
    // Real sealed sub-category: bakery lives inside food_grocery_beverages.
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'bakery',
        productDepartmentId: 'food_grocery_beverages',
        productCategoryId: 'bakery',
      }),
      'none',
    );
  });

  it('returns none when merchant is sub-category-scoped but product is in same dept (multi-line)', () => {
    // Merchant primary = bakery (sub-cat). Product in same dept but
    // different sub-cat is tolerated at department level.
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'bakery',
        productDepartmentId: 'food_grocery_beverages',
        productCategoryId: 'dairy_eggs',
      }),
      'none',
    );
  });

  it('returns none when merchant is department-scoped and product matches department', () => {
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'fashion_clothing',
        productDepartmentId: 'fashion_clothing',
        productCategoryId: 'shoes',
      }),
      'none',
    );
  });

  it('returns warn for cross-department listing', () => {
    // Merchant primary: bakery (food dept). Product in fashion dept.
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'bakery',
        productDepartmentId: 'fashion_clothing',
        productCategoryId: 'shoes',
      }),
      'warn',
    );
  });

  it('returns warn for department-scoped merchant when product is in a different department', () => {
    assert.equal(
      classifyMismatch({
        merchantBusinessCategory: 'fashion_clothing',
        productDepartmentId: 'food_grocery_beverages',
        productCategoryId: 'bakery',
      }),
      'warn',
    );
  });
});

describe('upgradeWithHistory', () => {
  it('passes none through unchanged', () => {
    assert.equal(upgradeWithHistory('none', 0), 'none');
    assert.equal(upgradeWithHistory('none', 99), 'none');
  });

  it('keeps warn below the review threshold', () => {
    assert.equal(upgradeWithHistory('warn', 0), 'warn');
    assert.equal(upgradeWithHistory('warn', 1), 'warn');
    assert.equal(upgradeWithHistory('warn', 2), 'warn');
  });

  it('upgrades warn to review at or above the review threshold', () => {
    assert.equal(upgradeWithHistory('warn', 3), 'review');
    assert.equal(upgradeWithHistory('warn', 10), 'review');
  });
});

describe('formatMerchantCategoryLabel', () => {
  it('returns null for null / undefined / empty', () => {
    assert.equal(formatMerchantCategoryLabel(null), null);
    assert.equal(formatMerchantCategoryLabel(undefined), null);
    assert.equal(formatMerchantCategoryLabel(''), null);
  });

  it('resolves a sealed department id to its human label', () => {
    // fashion_clothing is a real sealed department — its label is
    // whatever DEPARTMENTS carries, we just assert it is non-empty
    // and differs from the raw slug.
    const label = formatMerchantCategoryLabel('fashion_clothing');
    assert.ok(label && label.length > 0);
    assert.notEqual(label, 'fashion_clothing');
  });

  it('resolves a sealed sub-category id to its human label', () => {
    const label = formatMerchantCategoryLabel('bakery');
    assert.ok(label && label.length > 0);
  });

  it('falls back to the raw slug for unknown inputs (never invents)', () => {
    assert.equal(
      formatMerchantCategoryLabel('not_a_real_slug'),
      'not_a_real_slug',
    );
  });
});
