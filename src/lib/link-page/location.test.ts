import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocationAllowed,
  resolveLocationForPublic,
  visibleAddressFor,
  googleMapsEmbedUrl,
  googleMapsDirectionsUrl,
  LOCATION_MIN_TIER,
} from './location.ts';
import type { LinkPageLocation } from './types.ts';

function loc(overrides: Partial<LinkPageLocation> = {}): LinkPageLocation {
  return {
    lat: -8.5069,
    lng: 115.2625,
    address: 'Jl. Raya Ubud 12, Ubud, Bali',
    label: 'Warung Lily',
    description: null,
    addressVisibility: 'full',
    hours: null,
    hasParking: null,
    enabled: true,
    ...overrides,
  };
}

test('LOCATION_MIN_TIER is business', () => {
  assert.equal(LOCATION_MIN_TIER, 'business');
});

test('isLocationAllowed: free + creator = denied, business + pro = allowed', () => {
  assert.equal(isLocationAllowed('free'), false);
  assert.equal(isLocationAllowed('creator'), false);
  assert.equal(isLocationAllowed('business'), true);
  assert.equal(isLocationAllowed('pro'), true);
});

test('resolveLocationForPublic hides for owners below Business even when enabled', () => {
  assert.equal(resolveLocationForPublic(loc(), 'free'), null);
  assert.equal(resolveLocationForPublic(loc(), 'creator'), null);
});

test('resolveLocationForPublic hides when enabled=false even for Pro owners', () => {
  assert.equal(resolveLocationForPublic(loc({ enabled: false }), 'pro'), null);
});

test('resolveLocationForPublic shows for Business+ owners with enabled location', () => {
  const r = resolveLocationForPublic(loc(), 'business');
  assert.notEqual(r, null);
});

test('resolveLocationForPublic is null-safe', () => {
  assert.equal(resolveLocationForPublic(null, 'business'), null);
  assert.equal(resolveLocationForPublic(undefined, 'business'), null);
});

test('visibleAddressFor: full returns the whole address', () => {
  const r = visibleAddressFor(loc());
  assert.equal(r, 'Jl. Raya Ubud 12, Ubud, Bali');
});

test('visibleAddressFor: city returns the last comma segment', () => {
  const r = visibleAddressFor(loc({ addressVisibility: 'city' }));
  assert.equal(r, 'Bali');
});

test('visibleAddressFor: hidden always returns null', () => {
  const r = visibleAddressFor(loc({ addressVisibility: 'hidden' }));
  assert.equal(r, null);
});

test('visibleAddressFor: null address returns null', () => {
  assert.equal(visibleAddressFor(loc({ address: null })), null);
  assert.equal(visibleAddressFor(loc({ address: '   ', addressVisibility: 'full' })), null);
});

test('googleMapsEmbedUrl: assembles with q + output=embed', () => {
  const url = googleMapsEmbedUrl(-8.5069, 115.2625);
  assert.ok(url.startsWith('https://www.google.com/maps?q='));
  assert.ok(url.includes('output=embed'));
  assert.ok(url.includes(encodeURIComponent('-8.5069,115.2625')));
});

test('googleMapsDirectionsUrl: uses maps/dir with destination', () => {
  const url = googleMapsDirectionsUrl(-8.5069, 115.2625);
  assert.ok(url.startsWith('https://www.google.com/maps/dir/?api=1'));
  assert.ok(url.includes('destination='));
  assert.ok(url.includes(encodeURIComponent('-8.5069,115.2625')));
});
