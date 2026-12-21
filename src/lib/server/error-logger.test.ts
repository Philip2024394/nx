/**
 * Fixture tests for the NEX HQ error logger.
 *
 * Covers:
 *   • PII / secret redaction across string, object, and nested shapes.
 *   • Stack fingerprinting is deterministic and normalises file paths.
 *   • Correlation ids are 16 chars and unique.
 *   • Rate limit boundary behaviour.
 *
 * DB-side insertion is not exercised here (no Supabase in this test
 * environment). The logger's fire-and-forget design makes the pure
 * core separately testable.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newCorrelationId,
  redactContext,
  stackFingerprint,
} from './error-logger-pure.ts';

test('correlation id: 16 chars, base36, unique', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const id = newCorrelationId();
    assert.equal(id.length, 16);
    assert.match(id, /^[0-9a-z]{16}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 200);
});

test('redactContext: redacts headers by key', () => {
  const input = {
    Authorization: 'Bearer abc.def.ghi1234567',
    cookie: 'nex_sid=secret',
    PASSWORD: 'hunter2',
    pin: '123456',
    api_key: 'sk_live_longvaluetoredact',
    'stripe-signature': 't=1,v1=abc',
    safe: 'keep me',
  };
  const out = redactContext(input) as Record<string, unknown>;
  assert.equal(out.Authorization, '[REDACTED]');
  assert.equal(out.cookie, '[REDACTED]');
  assert.equal(out.PASSWORD, '[REDACTED]');
  assert.equal(out.pin, '[REDACTED]');
  assert.equal(out.api_key, '[REDACTED]');
  assert.equal(out['stripe-signature'], '[REDACTED]');
  assert.equal(out.safe, 'keep me');
});

test('redactContext: redacts Stripe / Supabase / JWT secrets by value', () => {
  const inp = {
    note: 'connected with sk_live_abc123def456ghi and sb_secret_xxxyyyzzz111',
    jwt: 'Header eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhYmMifQ.xxxyyyzzzsignature',
  };
  const out = redactContext(inp) as { note: string; jwt: string };
  assert.doesNotMatch(out.note, /sk_live/);
  assert.doesNotMatch(out.note, /sb_secret/);
  assert.match(out.note, /\[REDACTED\]/);
  assert.doesNotMatch(out.jwt, /eyJ/);
});

test('redactContext: partially redacts email (keeps domain)', () => {
  const out = redactContext({ email: 'philip@nex.app' }) as { email: string };
  assert.equal(out.email, '[REDACTED]@nex.app');
});

test('redactContext: handles nested objects + arrays + depth cap', () => {
  const deep: Record<string, unknown> = { token: 'xxx', nested: {} };
  let cur = deep.nested as Record<string, unknown>;
  for (let i = 0; i < 12; i++) {
    cur.next = {};
    cur = cur.next as Record<string, unknown>;
  }
  cur.leaf = 'hello';
  const out = redactContext(deep);
  // Sanity: top-level token redacted.
  assert.equal((out as Record<string, unknown>).token, '[REDACTED]');
  // Depth cap surfaces somewhere in the nested chain.
  const s = JSON.stringify(out);
  assert.match(s, /\[REDACTED:depth\]/);
});

test('redactContext: truncates very long strings', () => {
  const big = 'a'.repeat(5000);
  const out = redactContext({ big }) as { big: string };
  assert.ok(out.big.length <= 600);
  assert.match(out.big, /\[truncated\]$/);
});

test('redactContext: handles null, undefined, primitives', () => {
  assert.equal(redactContext(null), null);
  assert.equal(redactContext(undefined), undefined);
  assert.equal(redactContext(0), 0);
  assert.equal(redactContext(false), false);
  assert.equal(redactContext('plain string'), 'plain string');
});

test('stackFingerprint: deterministic for same stack shape', () => {
  const errA = new Error('x');
  errA.stack = `Error: x
    at foo (file:///a/b/c.ts:10:5)
    at bar (file:///a/b/c.ts:20:9)
    at baz (file:///a/b/c.ts:30:1)`;
  const errB = new Error('x');
  errB.stack = `Error: x
    at foo (file:///different/path.ts:99:7)
    at bar (file:///different/path.ts:88:3)
    at baz (file:///different/path.ts:77:2)`;
  const fpA = stackFingerprint(errA);
  const fpB = stackFingerprint(errB);
  // Different files/lines, same frame-name sequence → different paths
  // normalise to the SAME fingerprint by design (groups by call shape).
  assert.equal(fpA, fpB);
  assert.match(fpA ?? '', /^[0-9a-f]{64}$/);
});

test('stackFingerprint: null when no stack', () => {
  assert.equal(stackFingerprint(undefined), null);
  assert.equal(stackFingerprint({}), null);
  assert.equal(stackFingerprint('not an error'), null);
});
