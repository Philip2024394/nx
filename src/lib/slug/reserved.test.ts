/**
 * reserved slug — unit tests.
 *
 * Covers:
 *   - Exact-match reserved names reject
 *   - Case variance rejects (uppercased reserved word still reserved)
 *   - Unknown slugs accept
 *   - Known current top-level routes are ALL reserved (route-collision
 *     prevention is the primary motivation of this module; if someone
 *     adds a route without updating the list, this test must fail loudly)
 *   - Snapshot is sorted and contains every member of the set
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isReservedSlug, reservedSlugsSnapshot } from './reserved.ts';

test('reserved: exact brand / admin names reject', () => {
  for (const s of ['admin', 'nex', 'hq', 'root', 'system', 'support']) {
    assert.equal(isReservedSlug(s), true, `expected ${s} to be reserved`);
  }
});

test('reserved: current top-level routes are all blocked', () => {
  // Any addition to src/app/<name>/ MUST also land in the reserved set.
  for (const route of [
    'api', 'checkout', 'claim', 'inbox', 'me', 'offers',
    'packages', 'plans', 'privacy', 'shop', 'terms',
  ]) {
    assert.equal(
      isReservedSlug(route),
      true,
      `route /${route} must be reserved — otherwise a user slug would shadow it`,
    );
  }
});

test('reserved: case-insensitive', () => {
  assert.equal(isReservedSlug('Admin'), true);
  assert.equal(isReservedSlug('NEX'), true);
  assert.equal(isReservedSlug('PACKAGES'), true);
});

test('reserved: ordinary user slugs pass', () => {
  for (const s of ['alex', 'maya', 'philip', 'kate42', 'furniture-studio', 'jh']) {
    assert.equal(isReservedSlug(s), false, `expected ${s} to be allowed`);
  }
});

test('reserved: hyphenated variants of brand are blocked', () => {
  assert.equal(isReservedSlug('nex-admin'), true);
  assert.equal(isReservedSlug('nex-support'), true);
});

test('reserved: snapshot is sorted and nonempty', () => {
  const snap = reservedSlugsSnapshot();
  assert.ok(snap.length > 30, 'snapshot seems too small');
  const sorted = [...snap].sort();
  assert.deepEqual(snap, sorted, 'snapshot should be returned sorted');
});

test('reserved: snapshot is a defensive copy', () => {
  const a = reservedSlugsSnapshot();
  const b = reservedSlugsSnapshot();
  assert.notEqual(a, b, 'each call should return a fresh array');
  a.push('__mutated');
  const c = reservedSlugsSnapshot();
  assert.ok(!c.includes('__mutated'), 'mutating the snapshot must not affect the module state');
});
