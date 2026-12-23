/**
 * U1 — isProductEligible predicate.
 *
 * Covers the four rules in the eligibility doc comment.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isProductEligible } from './eligibility.ts';

test('U1a: published + has landscape image → eligible', () => {
  assert.equal(
    isProductEligible({ published: true, landscapeImage: '#7C2D12' }),
    true,
  );
});

test('U1b: unpublished → NOT eligible', () => {
  assert.equal(
    isProductEligible({ published: false, landscapeImage: '#7C2D12' }),
    false,
  );
});

test('U1c: soft-deleted → NOT eligible', () => {
  assert.equal(
    isProductEligible({
      published: true,
      softDeletedAt: '2026-12-20T00:00:00Z',
      landscapeImage: '#000',
    }),
    false,
  );
});

test('U1d: purged → NOT eligible', () => {
  assert.equal(
    isProductEligible({
      published: true,
      purgedAt: '2026-12-20T00:00:00Z',
      landscapeImage: '#000',
    }),
    false,
  );
});

test('U1e: status=paused → NOT eligible', () => {
  assert.equal(
    isProductEligible({
      published: true,
      status: 'paused',
      landscapeImage: '#000',
    }),
    false,
  );
});

test('U1f: status=draft → NOT eligible', () => {
  assert.equal(
    isProductEligible({
      published: true,
      status: 'draft',
      landscapeImage: '#000',
    }),
    false,
  );
});

test('U1g: no images anywhere → NOT eligible', () => {
  assert.equal(isProductEligible({ published: true }), false);
});

test('U1h: images array (no landscape) → eligible', () => {
  assert.equal(
    isProductEligible({ published: true, images: ['https://cdn/x.jpg'] }),
    true,
  );
});
