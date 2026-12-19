/**
 * same-origin — unit tests for checkSameOrigin.
 *
 * Covers:
 *   - Legitimate same-origin Origin header → allow
 *   - Legitimate same-origin Referer fallback when Origin absent → allow
 *   - Cross-origin Origin → reject (origin_mismatch)
 *   - Cross-origin Referer → reject (referer_mismatch)
 *   - "null" Origin → reject (origin_null)
 *   - Malformed Origin → reject (malformed_origin)
 *   - Malformed Referer → reject (malformed_referer)
 *   - Both headers absent → reject (missing_origin_and_referer)
 *   - Host absent → reject (missing_host)
 *   - X-Forwarded-Proto respected for scheme choice
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSameOrigin } from './same-origin.ts';

function makeReq(headers: Record<string, string>): Request {
  return new Request('https://placeholder.invalid/api/x', {
    method: 'POST',
    headers,
  });
}

test('allows when Origin matches Host (dev http)', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'http://127.0.0.1:3131',
  }));
  assert.deepEqual(r, { allow: true, reason: 'allowed' });
});

test('allows when Origin matches Host (production https via xfp)', () => {
  const r = checkSameOrigin(makeReq({
    host: 'nex.example',
    origin: 'https://nex.example',
    'x-forwarded-proto': 'https',
  }));
  assert.equal(r.allow, true);
});

test('allows when Origin missing but Referer matches', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    referer: 'http://127.0.0.1:3131/me',
  }));
  assert.equal(r.allow, true);
});

test('rejects cross-origin Origin', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'https://evil.example',
  }));
  assert.deepEqual(r, { allow: false, reason: 'origin_mismatch' });
});

test('rejects "null" Origin', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'null',
  }));
  assert.deepEqual(r, { allow: false, reason: 'origin_null' });
});

test('rejects malformed Origin', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'not-a-url',
  }));
  assert.deepEqual(r, { allow: false, reason: 'malformed_origin' });
});

test('rejects cross-origin Referer when Origin absent', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    referer: 'https://evil.example/landing',
  }));
  assert.deepEqual(r, { allow: false, reason: 'referer_mismatch' });
});

test('rejects malformed Referer when Origin absent', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    referer: '::not a url',
  }));
  assert.deepEqual(r, { allow: false, reason: 'malformed_referer' });
});

test('rejects when both Origin and Referer absent', () => {
  const r = checkSameOrigin(makeReq({ host: '127.0.0.1:3131' }));
  assert.deepEqual(r, { allow: false, reason: 'missing_origin_and_referer' });
});

test('rejects when Host absent', () => {
  // Request object requires a URL; the headers map we pass is what
  // checkSameOrigin reads. We can't remove host from a real Request
  // created via fetch — but new Request() lets us start without it.
  const req = new Request('https://placeholder.invalid/api/x', {
    method: 'POST',
    headers: { origin: 'https://nex.example' },
  });
  // Delete-ish: build headers that will not include a host.
  // Note: in Node/undici runtime, host header isn't auto-added here.
  const r = checkSameOrigin(req);
  assert.deepEqual(r, { allow: false, reason: 'missing_host' });
});

test('port difference between Host and Origin is rejected', () => {
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'http://127.0.0.1:4000',
  }));
  assert.deepEqual(r, { allow: false, reason: 'origin_mismatch' });
});

test('scheme difference between Host and Origin is rejected', () => {
  // Host=127.0.0.1:3131 no xfp → expected = http://127.0.0.1:3131
  // Origin = https://127.0.0.1:3131 → mismatch
  const r = checkSameOrigin(makeReq({
    host: '127.0.0.1:3131',
    origin: 'https://127.0.0.1:3131',
  }));
  assert.deepEqual(r, { allow: false, reason: 'origin_mismatch' });
});
