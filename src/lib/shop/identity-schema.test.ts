/**
 * ShopIdentity PATCH schema tests (owner-sealed 2027-01-02).
 *
 * Validates the wire shape accepted by /api/shop/identity. FK checks
 * (category-exists, asset-exists) are deliberately NOT here — those
 * live in the route against live stores. These tests cover shape
 * only, including the nullable/optional matrix.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { shopIdentityPatchSchema } from './identity-schema.ts';

function parseOk(body: unknown) {
  const r = shopIdentityPatchSchema.safeParse(body);
  assert.equal(r.success, true, JSON.stringify(r));
  return r.success ? r.data : null;
}

function parseFail(body: unknown) {
  const r = shopIdentityPatchSchema.safeParse(body);
  assert.equal(r.success, false);
}

/* ───────────────────────── valid shapes ───────────────────────── */

test('schema: empty object is valid (route rejects empty_patch separately)', () => {
  const r = parseOk({});
  assert.deepEqual(r, {});
});

test('schema: category slug alone is valid', () => {
  const r = parseOk({ businessCategorySlug: 'construction-tools' });
  assert.deepEqual(r, { businessCategorySlug: 'construction-tools' });
});

test('schema: explicit null category slug is valid (clears)', () => {
  const r = parseOk({ businessCategorySlug: null });
  assert.deepEqual(r, { businessCategorySlug: null });
});

test('schema: background override alone is valid', () => {
  const r = parseOk({
    backgroundOverride: {
      assetId: 'asset-bg-owner-custom',
      selectedAt: '2027-01-02T12:34:56.000Z',
    },
  });
  assert.equal(r?.backgroundOverride?.assetId, 'asset-bg-owner-custom');
});

test('schema: explicit null background override is valid (clears)', () => {
  const r = parseOk({ backgroundOverride: null });
  assert.deepEqual(r, { backgroundOverride: null });
});

test('schema: both fields together are valid', () => {
  const r = parseOk({
    businessCategorySlug: 'construction-tools',
    backgroundOverride: {
      assetId: 'asset-bg-owner-custom',
      selectedAt: '2027-01-02T00:00:00.000Z',
    },
  });
  assert.equal(r?.businessCategorySlug, 'construction-tools');
  assert.equal(r?.backgroundOverride?.assetId, 'asset-bg-owner-custom');
});

/* ──────────────────────── invalid slugs ───────────────────────── */

test('schema: empty slug is invalid', () => {
  parseFail({ businessCategorySlug: '' });
});

test('schema: slug with spaces is invalid', () => {
  parseFail({ businessCategorySlug: 'construction tools' });
});

test('schema: slug with uppercase is invalid', () => {
  parseFail({ businessCategorySlug: 'Construction-Tools' });
});

test('schema: slug with trailing dash is invalid', () => {
  parseFail({ businessCategorySlug: 'construction-' });
});

test('schema: slug with leading dash is invalid', () => {
  parseFail({ businessCategorySlug: '-construction' });
});

test('schema: slug with double dash is invalid', () => {
  parseFail({ businessCategorySlug: 'construction--tools' });
});

test('schema: overlong slug is invalid', () => {
  parseFail({ businessCategorySlug: 'x'.repeat(65) });
});

/* ───────────────────── invalid background override ───────────── */

test('schema: override missing assetId is invalid', () => {
  parseFail({
    backgroundOverride: { selectedAt: '2027-01-02T00:00:00.000Z' },
  });
});

test('schema: override empty assetId is invalid', () => {
  parseFail({
    backgroundOverride: { assetId: '', selectedAt: '2027-01-02T00:00:00.000Z' },
  });
});

test('schema: override missing selectedAt is invalid', () => {
  parseFail({ backgroundOverride: { assetId: 'asset-1' } });
});

test('schema: override non-ISO selectedAt is invalid', () => {
  parseFail({
    backgroundOverride: { assetId: 'asset-1', selectedAt: 'yesterday' },
  });
});

test('schema: override overlong assetId is invalid', () => {
  parseFail({
    backgroundOverride: {
      assetId: 'x'.repeat(129),
      selectedAt: '2027-01-02T00:00:00.000Z',
    },
  });
});

/* ─────────────────────── strict mode ──────────────────────────── */

test('schema: extra unknown fields are rejected (strict)', () => {
  parseFail({
    businessCategorySlug: 'construction-tools',
    somethingExtra: 'nope',
  });
});

test('schema: non-object body is invalid', () => {
  parseFail('construction-tools');
  parseFail(null);
  parseFail(42);
  parseFail([]);
});
