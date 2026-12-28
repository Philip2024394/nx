/**
 * Unit tests for the pure OTP primitives.
 *
 * Coverage intent:
 *   - `hashEmail` normalises case + trim and produces stable hashes.
 *   - `generateCode` always six digits, always numeric, non-trivially
 *     entropic over a large sample.
 *   - `hashCode` rejects malformed codes; stable hash for a known code.
 *   - `compareCodeHashes` is true for equal, false for distinct, false
 *     for unequal lengths, and does not throw on malformed input.
 *   - `looksLikeEmail` accepts/rejects the expected shapes.
 *
 * These tests do not touch the data store or any environment; they
 * are the contract tests for the OTP crypto layer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashEmail,
  generateCode,
  hashCode,
  compareCodeHashes,
  looksLikeEmail,
} from './otp.ts';

test('hashEmail normalises case and trim', () => {
  const a = hashEmail('Alice@Example.com');
  const b = hashEmail('  alice@example.com ');
  assert.equal(a, b, 'case/trim must normalise to same hash');
  const c = hashEmail('bob@example.com');
  assert.notEqual(a, c, 'different emails must not collide');
});

test('hashEmail is a 64-char hex sha256', () => {
  const h = hashEmail('x@y.com');
  assert.match(h, /^[0-9a-f]{64}$/);
});

test('hashEmail rejects empty input', () => {
  assert.throws(() => hashEmail(''));
  assert.throws(() => hashEmail('   '));
});

test('generateCode is always six decimal digits', () => {
  for (let i = 0; i < 200; i += 1) {
    const code = generateCode();
    assert.match(code, /^[0-9]{6}$/);
  }
});

test('generateCode is non-trivially random over a 2000-sample window', () => {
  // Weak sanity check — if the RNG collapses, we'd see all-same codes.
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i += 1) seen.add(generateCode());
  // With a uniform distribution we expect ~2000 unique in a 10^6 space.
  assert.ok(seen.size > 1500, `expected broad distribution, got ${seen.size}`);
});

test('hashCode rejects malformed codes', () => {
  assert.throws(() => hashCode('12345'));   // too short
  assert.throws(() => hashCode('1234567')); // too long
  assert.throws(() => hashCode('12345a'));  // non-numeric
  assert.throws(() => hashCode(''));
});

test('hashCode is deterministic for a known value', () => {
  // Manually computed sha256 of the ASCII "000000".
  const h = hashCode('000000');
  assert.equal(
    h,
    '91b4d142823f7d20c5f08df69122de43f35f057a988d9619f6d3138485c9a203',
  );
});

test('compareCodeHashes returns true for equal, false for distinct', () => {
  const a = hashCode('000000');
  const b = hashCode('000000');
  const c = hashCode('000001');
  assert.equal(compareCodeHashes(a, b), true);
  assert.equal(compareCodeHashes(a, c), false);
});

test('compareCodeHashes is false for unequal lengths without throwing', () => {
  assert.equal(compareCodeHashes('abc', 'abcd'), false);
  assert.equal(compareCodeHashes('', 'abc'), false);
});

test('looksLikeEmail accepts common shapes and rejects junk', () => {
  assert.equal(looksLikeEmail('a@b.co'), true);
  assert.equal(looksLikeEmail('alice.smith+work@sub.example.com'), true);
  assert.equal(looksLikeEmail(''), false);
  assert.equal(looksLikeEmail('a@b'), false); // no dot in domain
  assert.equal(looksLikeEmail('a@@b.co'), false); // two @
  assert.equal(looksLikeEmail('@b.co'), false); // empty local
  assert.equal(looksLikeEmail('a@.co'), true); // we don't validate local dots
  const tooLong = 'x'.repeat(260) + '@example.com';
  assert.equal(looksLikeEmail(tooLong), false);
});
