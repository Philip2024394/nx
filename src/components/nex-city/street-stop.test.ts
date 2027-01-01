/**
 * Phase 6 doctrine test — the street stop narrowing helper refuses to
 * fabricate merchant fields. Every optional value that is absent on the
 * source user / products collapses to `undefined`, never a substitute.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toStreetStop } from './street-stop.ts';

test('toStreetStop: maps a complete user + products faithfully', () => {
  const stop = toStreetStop(
    'place-1',
    'user-1',
    {
      displayName: 'Jakarta Brew House',
      tagline: 'Single-origin, slow-pour',
      profileImage: 'https://example.invalid/logo.png',
      slug: 'jakarta-brew-house',
    },
    [
      { images: ['https://example.invalid/latte.jpg', 'https://example.invalid/beans.jpg'] },
      { images: ['https://example.invalid/mug.jpg'] },
    ],
  );

  assert.equal(stop.placementId, 'place-1');
  assert.equal(stop.businessId, 'user-1');
  assert.equal(stop.name, 'Jakarta Brew House');
  assert.equal(stop.tagline, 'Single-origin, slow-pour');
  assert.equal(stop.logoUrl, 'https://example.invalid/logo.png');
  // Storefront thumb comes from the first product's FIRST image only.
  assert.equal(stop.storefrontThumbUrl, 'https://example.invalid/latte.jpg');
  assert.equal(stop.productCount, 2);
  assert.equal(stop.slug, 'jakarta-brew-house');
});

test('toStreetStop: optional user fields become undefined, never invented', () => {
  const stop = toStreetStop(
    'p',
    'u',
    { displayName: 'Bare Business' },
    [],
  );

  assert.equal(stop.name, 'Bare Business');
  assert.equal(stop.tagline, undefined);
  assert.equal(stop.logoUrl, undefined);
  assert.equal(stop.storefrontThumbUrl, undefined);
  assert.equal(stop.productCount, 0);
  assert.equal(stop.slug, undefined);
});

test('toStreetStop: null user fields collapse to undefined (never `null` passing through)', () => {
  const stop = toStreetStop(
    'p',
    'u',
    {
      displayName: 'Null Fields',
      tagline: null,
      profileImage: null,
      slug: null,
    },
    [],
  );

  assert.equal(stop.tagline, undefined);
  assert.equal(stop.logoUrl, undefined);
  assert.equal(stop.slug, undefined);
});

test('toStreetStop: product with empty images array yields no storefront thumb', () => {
  const stop = toStreetStop(
    'p',
    'u',
    { displayName: 'Imageless Shop' },
    [{ images: [] }, { images: ['later.jpg'] }],
  );

  // The first product has no images; we refuse to "skip" to the second
  // product just to fill the card. Storefront is honestly empty.
  assert.equal(stop.storefrontThumbUrl, undefined);
  assert.equal(stop.productCount, 2);
});

test('toStreetStop: product count is the raw length, never clamped', () => {
  const many = Array.from({ length: 27 }, () => ({ images: [] }));
  const stop = toStreetStop('p', 'u', { displayName: 'Many' }, many);
  assert.equal(stop.productCount, 27);
});
