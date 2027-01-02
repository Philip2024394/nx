/**
 * NEX City Phase 7 — return-to-street memory tests.
 *
 * Doctrine invariants:
 *   • Missing / corrupt / wrong-shape memory → null, never throws.
 *   • `validateForBusiness` ignores a memory belonging to a different
 *     shop (protects against stale memory from a previous ENTER).
 *   • `returnHref` composes the district URL with a slot fragment.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  RETURN_TO_STREET_KEY,
  readReturnToStreet,
  returnHref,
  validateForBusiness,
  writeReturnToStreet,
  clearReturnToStreet,
  type ReturnToStreetMemory,
} from './return-to-street.ts';

function memory(
  overrides: Partial<ReturnToStreetMemory> = {},
): ReturnToStreetMemory {
  return {
    districtSlug: 'construction-tools',
    streetSlug: 'scaffolding-street',
    slotIndex: 2,
    businessId: 'biz-1',
    placementId: 'placement-1',
    enteredAt: 1700000000000,
    ...overrides,
  };
}

function fakeStorage(): Storage & { snapshot: () => Map<string, string> } {
  const map = new Map<string, string>();
  return {
    length: 0,
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: () => null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
    snapshot: () => map,
  };
}

test('readReturnToStreet: missing key → null', () => {
  const s = fakeStorage();
  assert.equal(readReturnToStreet(s), null);
});

test('readReturnToStreet: corrupt JSON → null (never throws)', () => {
  const s = fakeStorage();
  s.setItem(RETURN_TO_STREET_KEY, '{not valid');
  assert.equal(readReturnToStreet(s), null);
});

test('readReturnToStreet: wrong shape → null', () => {
  const s = fakeStorage();
  s.setItem(
    RETURN_TO_STREET_KEY,
    JSON.stringify({ districtSlug: 'x' }), // missing required fields
  );
  assert.equal(readReturnToStreet(s), null);
});

test('readReturnToStreet: negative slotIndex → null', () => {
  const s = fakeStorage();
  s.setItem(
    RETURN_TO_STREET_KEY,
    JSON.stringify(memory({ slotIndex: -1 })),
  );
  assert.equal(readReturnToStreet(s), null);
});

test('readReturnToStreet: non-integer slotIndex → null', () => {
  const s = fakeStorage();
  s.setItem(
    RETURN_TO_STREET_KEY,
    JSON.stringify(memory({ slotIndex: 2.5 })),
  );
  assert.equal(readReturnToStreet(s), null);
});

test('readReturnToStreet: missing placementId → null (v3 invariant)', () => {
  const s = fakeStorage();
  // Legacy pre-v3 payloads lack placementId. They must be treated as
  // invalid so the multi-street disambiguation layer cannot be fooled by
  // a stale record.
  const legacy = {
    districtSlug: 'construction-tools',
    streetSlug: 'scaffolding-street',
    slotIndex: 2,
    businessId: 'biz-1',
    enteredAt: 1700000000000,
  };
  s.setItem(RETURN_TO_STREET_KEY, JSON.stringify(legacy));
  assert.equal(readReturnToStreet(s), null);
});

test('writeReturnToStreet / readReturnToStreet: round-trip', () => {
  const s = fakeStorage();
  const m = memory();
  writeReturnToStreet(s, m);
  const out = readReturnToStreet(s);
  assert.deepEqual(out, m);
});

test('clearReturnToStreet: removes the key', () => {
  const s = fakeStorage();
  writeReturnToStreet(s, memory());
  clearReturnToStreet(s);
  assert.equal(readReturnToStreet(s), null);
});

test('validateForBusiness: null memory → null', () => {
  assert.equal(validateForBusiness(null, 'biz-1'), null);
});

test('validateForBusiness: matching businessId → returns memory', () => {
  const m = memory();
  assert.deepEqual(validateForBusiness(m, 'biz-1'), m);
});

test('validateForBusiness: mismatched businessId → null', () => {
  const m = memory({ businessId: 'biz-1' });
  assert.equal(validateForBusiness(m, 'biz-2'), null);
});

test('returnHref: district slug + slot fragment, URL-encoded', () => {
  const m = memory({ districtSlug: 'construction-tools', slotIndex: 5 });
  assert.equal(returnHref(m), '/nex-city/district/construction-tools#slot-5');
});

test('returnHref: encodes special characters in district slug', () => {
  // Defensive — district slugs never contain spaces in practice, but we
  // still run through encodeURIComponent so a corrupt payload can't
  // produce a broken URL.
  const m = memory({ districtSlug: 'food cafes', slotIndex: 0 });
  assert.equal(returnHref(m), '/nex-city/district/food%20cafes#slot-0');
});

test('readReturnToStreet: throwing storage → null (private-mode safety)', () => {
  const throwing: Pick<Storage, 'getItem'> = {
    getItem: () => {
      throw new Error('SecurityError: The operation is insecure.');
    },
  };
  assert.equal(readReturnToStreet(throwing), null);
});
