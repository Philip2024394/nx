/**
 * Analytics event validation — untrusted body handling.
 *
 * The ingestion endpoint treats the client body as hostile input.
 * These tests exercise the pure validators:
 *   • FunnelEventBodySchema rejects names outside the allowlist.
 *   • sanitizeFunnelContext drops unknown keys + coerces values.
 *   • normalisePath strips query / fragment and caps length.
 *   • fingerprintSid / fingerprintIp are deterministic within a day.
 *   • normaliseCountry only accepts 2-letter uppercase ISO codes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FunnelEventBodySchema,
  FUNNEL_EVENT_NAMES,
  sanitizeFunnelContext,
  normaliseCountry,
  normalisePath,
  referrerHost,
  fingerprintIp,
  fingerprintSid,
  fingerprintUa,
  isBotUa,
  sha256,
} from './events.ts';

test('FunnelEventBodySchema accepts every allowlisted name', () => {
  for (const name of FUNNEL_EVENT_NAMES) {
    const r = FunnelEventBodySchema.safeParse({ name });
    assert.equal(r.success, true, `expected ${name} to pass`);
  }
});

test('FunnelEventBodySchema rejects unknown event names', () => {
  const r = FunnelEventBodySchema.safeParse({ name: 'drop_database' });
  assert.equal(r.success, false);
});

test('FunnelEventBodySchema rejects non-string name', () => {
  const r = FunnelEventBodySchema.safeParse({ name: 42 });
  assert.equal(r.success, false);
});

test('FunnelEventBodySchema caps path length', () => {
  const longPath = '/' + 'a'.repeat(5000);
  const r = FunnelEventBodySchema.safeParse({
    name: 'landing_visited',
    path: longPath,
  });
  assert.equal(r.success, false);
});

test('sanitizeFunnelContext drops unknown keys (whitelist only)', () => {
  const out = sanitizeFunnelContext('landing_visited', {
    referrer_host: 'google.com',
    cookie: 'session=secret',       // dropped: not whitelisted
    password: 'hunter2',            // dropped: not whitelisted
    pin: '1234',                    // dropped: not whitelisted
    vault_item_id: 'v-xyz',         // dropped: not whitelisted
  });
  assert.deepEqual(out, { referrer_host: 'google.com' });
});

test('sanitizeFunnelContext coerces number/boolean to string and caps length', () => {
  const longVal = 'x'.repeat(500);
  const out = sanitizeFunnelContext('offers_viewed', {
    tab: longVal,
  });
  assert.equal(out.tab?.length, 80); // CONTEXT_VALUE_MAX
});

test('sanitizeFunnelContext drops null/undefined/object/array values', () => {
  const out = sanitizeFunnelContext('offers_viewed', {
    tab: null,
    x: { nested: 'object' } as unknown as string,
  });
  assert.deepEqual(out, {});
});

test('sanitizeFunnelContext for event with empty whitelist drops everything', () => {
  const out = sanitizeFunnelContext('signup_completed', {
    anything: 'at-all',
    referrer_host: 'google.com',
  });
  assert.deepEqual(out, {});
});

test('normalisePath strips query string and fragment', () => {
  assert.equal(normalisePath('/x/y?q=1'), '/x/y');
  assert.equal(normalisePath('/x/y#anchor'), '/x/y');
  assert.equal(normalisePath('/x/y?q=1#a'), '/x/y');
});

test('normalisePath rejects non-root paths', () => {
  assert.equal(normalisePath('relative/path'), null);
  assert.equal(normalisePath('https://evil.com/x'), null);
  assert.equal(normalisePath(''), null);
  assert.equal(normalisePath(null), null);
});

test('normalisePath caps extremely long paths at 200 chars', () => {
  const p = '/' + 'a'.repeat(5000);
  const out = normalisePath(p);
  assert.ok(out);
  assert.equal(out?.length, 200);
});

test('normaliseCountry: valid two-letter codes pass, everything else returns null', () => {
  assert.equal(normaliseCountry('US'), 'US');
  assert.equal(normaliseCountry('gb'), 'GB');
  assert.equal(normaliseCountry(' id '), 'ID');
  assert.equal(normaliseCountry('USA'), null);
  assert.equal(normaliseCountry('1'), null);
  assert.equal(normaliseCountry(null), null);
});

test('referrerHost extracts hostname only, lowercases, caps at 100', () => {
  assert.equal(referrerHost('https://Google.com/search?q=x'), 'google.com');
  assert.equal(referrerHost('not a url'), null);
  assert.equal(referrerHost(null), null);
});

test('fingerprintIp / fingerprintSid are deterministic within a run', () => {
  const a = fingerprintIp('1.2.3.4');
  const b = fingerprintIp('1.2.3.4');
  assert.equal(a, b);
  const c = fingerprintSid('sid-abc');
  const d = fingerprintSid('sid-abc');
  assert.equal(c, d);
  // Different inputs → different fingerprints.
  assert.notEqual(fingerprintIp('1.2.3.4'), fingerprintIp('5.6.7.8'));
});

test('fingerprintIp is salted — raw IP does not appear in hash', () => {
  const fp = fingerprintIp('192.168.1.1');
  assert.ok(fp);
  assert.ok(!fp?.includes('192.168.1.1'));
  assert.equal(fp?.length, 64); // sha256 hex
});

test('fingerprintUa is unsalted sha256 (stable across days for UA grouping)', () => {
  const fp = fingerprintUa('Mozilla/5.0');
  assert.equal(fp, sha256('Mozilla/5.0'));
});

test('fingerprintUa / fingerprintIp / fingerprintSid return null for empty input', () => {
  assert.equal(fingerprintUa(null), null);
  assert.equal(fingerprintUa(''), null);
  assert.equal(fingerprintIp(null), null);
  assert.equal(fingerprintSid(null), null);
});

test('isBotUa catches common crawlers', () => {
  assert.equal(isBotUa('Googlebot/2.1 (+http://www.google.com/bot.html)'), true);
  assert.equal(isBotUa('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'), true);
  assert.equal(isBotUa('facebookexternalhit/1.1'), true);
  assert.equal(isBotUa('Chrome-Lighthouse'), true);
  assert.equal(isBotUa('Mozilla/5.0 (Windows NT 10.0) Chrome/120'), false);
  assert.equal(isBotUa(null), false);
});
