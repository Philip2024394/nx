/**
 * Unit tests for src/lib/hq/session/hmac.ts
 * Run: node --test --experimental-strip-types src/lib/hq/session/hmac.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sign, verify } from './hmac.ts';

test('sign is deterministic for the same secret + payload', () => {
  const a = sign('hello', 'secret-1');
  const b = sign('hello', 'secret-1');
  assert.equal(a, b);
});

test('sign differs across secrets', () => {
  const a = sign('hello', 'secret-1');
  const b = sign('hello', 'secret-2');
  assert.notEqual(a, b);
});

test('sign differs across payloads', () => {
  const a = sign('hello', 'secret-1');
  const b = sign('hellO', 'secret-1');
  assert.notEqual(a, b);
});

test('verify returns payload for valid token', () => {
  const tok = sign('user-42', 'secret-1');
  assert.equal(verify(tok, { current: 'secret-1' }), 'user-42');
});

test('verify returns null for wrong secret', () => {
  const tok = sign('user-42', 'secret-1');
  assert.equal(verify(tok, { current: 'secret-2' }), null);
});

test('verify returns null for tampered payload', () => {
  const tok = sign('user-42', 'secret-1');
  const tampered = 'user-43' + tok.slice('user-42'.length);
  assert.equal(verify(tampered, { current: 'secret-1' }), null);
});

test('verify returns null for truncated signature', () => {
  const tok = sign('user-42', 'secret-1');
  const truncated = tok.slice(0, -2);
  assert.equal(verify(truncated, { current: 'secret-1' }), null);
});

test('verify returns null for garbage input', () => {
  assert.equal(verify('', { current: 's' }), null);
  assert.equal(verify('no-dot-anywhere', { current: 's' }), null);
  assert.equal(verify('.just-sig', { current: 's' }), null);
  assert.equal(verify('payload.', { current: 's' }), null);
});

test('verify accepts a previous secret (rotation window)', () => {
  const old = sign('user-42', 'old-secret');
  assert.equal(
    verify(old, { current: 'new-secret', previous: ['old-secret'] }),
    'user-42',
  );
});

test('verify rejects after previous secret expires', () => {
  const old = sign('user-42', 'old-secret');
  assert.equal(verify(old, { current: 'new-secret' }), null);
});

test('sign refuses empty secret', () => {
  assert.throws(() => sign('p', ''));
});

test('verify tolerates payloads containing dots', () => {
  const payload = 'nx.evt.123';
  const tok = sign(payload, 'secret-1');
  assert.equal(verify(tok, { current: 'secret-1' }), payload);
});
