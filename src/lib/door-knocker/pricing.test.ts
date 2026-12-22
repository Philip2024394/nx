import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOOR_KNOCKER_PACKAGES,
  DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE,
  formatDoorKnockerPrice,
  getDoorKnockerPackage,
  listDoorKnockerPackages,
} from './pricing.ts';

test('all three package tiers exist', () => {
  const ids = Object.keys(DOOR_KNOCKER_PACKAGES).sort();
  assert.deepEqual(ids, ['elite', 'professional', 'starter']);
});

test('isAvailableForPurchase is false (payment lane not live)', () => {
  assert.equal(DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE, false);
});

test('indicative prices match owner defaults ($55 / $95 / $125)', () => {
  assert.equal(DOOR_KNOCKER_PACKAGES.starter.priceMinor, 5500);
  assert.equal(DOOR_KNOCKER_PACKAGES.professional.priceMinor, 9500);
  assert.equal(DOOR_KNOCKER_PACKAGES.elite.priceMinor, 12500);
});

test('door-knock counts are 100 / 200 / 300', () => {
  assert.equal(DOOR_KNOCKER_PACKAGES.starter.knocks, 100);
  assert.equal(DOOR_KNOCKER_PACKAGES.professional.knocks, 200);
  assert.equal(DOOR_KNOCKER_PACKAGES.elite.knocks, 300);
});

test('all three tiers share the owner-authored door-knock image (2026-12-22)', () => {
  // Owner directive 2026-12-22: Door Knocker tiers use one shared hero
  // image (a fist knocking on a wooden door). All three cards must point
  // at the same public asset so the catalogue reads consistently.
  const shared = '/door-knocker/door-knock.png';
  assert.equal(DOOR_KNOCKER_PACKAGES.starter.imageSrc, shared);
  assert.equal(DOOR_KNOCKER_PACKAGES.professional.imageSrc, shared);
  assert.equal(DOOR_KNOCKER_PACKAGES.elite.imageSrc, shared);
});

test('listDoorKnockerPackages returns tiers in ascending order', () => {
  const order = listDoorKnockerPackages().map((p) => p.id);
  assert.deepEqual(order, ['starter', 'professional', 'elite']);
});

test('getDoorKnockerPackage returns a tier for valid ids', () => {
  assert.equal(getDoorKnockerPackage('starter')?.id, 'starter');
  assert.equal(getDoorKnockerPackage('professional')?.id, 'professional');
  assert.equal(getDoorKnockerPackage('elite')?.id, 'elite');
});

test('getDoorKnockerPackage returns null for unknown ids', () => {
  assert.equal(getDoorKnockerPackage('platinum'), null);
  assert.equal(getDoorKnockerPackage(''), null);
  assert.equal(getDoorKnockerPackage(null), null);
  assert.equal(getDoorKnockerPackage(42), null);
});

test('formatDoorKnockerPrice renders USD symbol + integer dollars', () => {
  assert.equal(formatDoorKnockerPrice(DOOR_KNOCKER_PACKAGES.starter), '$55');
  assert.equal(formatDoorKnockerPrice(DOOR_KNOCKER_PACKAGES.professional), '$95');
  assert.equal(formatDoorKnockerPrice(DOOR_KNOCKER_PACKAGES.elite), '$125');
});
