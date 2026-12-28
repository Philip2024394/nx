/**
 * Fixture tests for `runPreflight`.
 *
 * Verifies that missing values, placeholder values, legacy-project
 * Supabase refs, live Stripe keys without the gate, mismatched
 * service-role, and short pepper all trip a failure. Baseline all-good
 * env passes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPreflight } from './preflight-env.ts';

const GOOD: NodeJS.ProcessEnv = {
  NEX_SESSION_SECRET: 'a'.repeat(64),
  NEX_PUBLIC_BASE_URL: 'https://nx.app',
  NEX_SUPABASE_URL: 'https://yhjbhovxzjpfsdktqenb.supabase.co',
  NEX_SUPABASE_PROJECT_REF: 'yhjbhovxzjpfsdktqenb',
  NEX_SUPABASE_ANON_KEY: 'sb_publishable_example_1234567890',
  NEX_SUPABASE_SERVICE_ROLE: 'sb_secret_example_0987654321',
  NEX_VAULT_PIN_PEPPER: 'b'.repeat(48),
  NEX_STRIPE_SECRET_KEY: 'sk_test_example_1234567890abcdef',
  NEX_STRIPE_WEBHOOK_SECRET: 'whsec_example_1234567890abcdef',
  NEX_ALLOW_STRIPE_LIVE: '0',
};

test('preflight: baseline good env passes', () => {
  const res = runPreflight(GOOD);
  assert.equal(res.ok, true, JSON.stringify(res.failures, null, 2));
  assert.equal(res.failures.length, 0);
});

test('preflight: missing session secret fails', () => {
  const env = { ...GOOD, NEX_SESSION_SECRET: '' };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
  assert.ok(res.failures.some((f) => f.name === 'NEX_SESSION_SECRET'));
});

test('preflight: placeholder session secret fails', () => {
  const env = { ...GOOD, NEX_SESSION_SECRET: 'replace_me_with_32_bytes_hex' };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
});

test('preflight: banned legacy Supabase ref fails', () => {
  const env = {
    ...GOOD,
    NEX_SUPABASE_URL: 'https://msdonkkechxzgagyguoe.supabase.co',
    NEX_SUPABASE_PROJECT_REF: 'msdonkkechxzgagyguoe',
  };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
  const urlFail = res.failures.find((f) => f.name === 'NEX_SUPABASE_URL');
  assert.ok(urlFail);
  assert.match(urlFail!.detail, /banned/);
});

test('preflight: sealed nexapp production ref is REJECTED (NX must not bind to it)', () => {
  // Regression guard — see D:/nx/CLAUDE.md § 8. Binding NX to the
  // sealed nexapp production project would breach nexapp's § 8.a
  // seal. The preflight MUST reject this ref even though NX previously
  // (before the 2026-12-26 audit) mis-documented it as canonical.
  const env = {
    ...GOOD,
    NEX_SUPABASE_URL: 'https://ijvqdvsvwtwxzcqmoqit.supabase.co',
    NEX_SUPABASE_PROJECT_REF: 'ijvqdvsvwtwxzcqmoqit',
  };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
  const urlFail = res.failures.find((f) => f.name === 'NEX_SUPABASE_URL');
  assert.ok(urlFail, 'URL rule must flag the sealed nexapp ref');
  assert.match(urlFail!.detail, /banned/);
  const refFail = res.failures.find(
    (f) => f.name === 'NEX_SUPABASE_PROJECT_REF',
  );
  assert.ok(refFail, 'PROJECT_REF rule must flag the sealed nexapp ref');
  assert.match(refFail!.detail, /banned|expected/);
});

test('preflight: service_role equals anon key fails', () => {
  const env = {
    ...GOOD,
    NEX_SUPABASE_ANON_KEY: 'same_key_12345',
    NEX_SUPABASE_SERVICE_ROLE: 'same_key_12345',
  };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
  assert.ok(res.failures.some((f) => f.name === 'NEX_SUPABASE_SERVICE_ROLE'));
});

test('preflight: live Stripe key without gate fails', () => {
  const env = {
    ...GOOD,
    NEX_STRIPE_SECRET_KEY: 'sk_live_abcdef1234567890',
    NEX_ALLOW_STRIPE_LIVE: '0',
  };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
  const stripeFail = res.failures.find((f) => f.name === 'NEX_STRIPE_SECRET_KEY');
  assert.ok(stripeFail);
  assert.match(stripeFail!.detail, /live_key_without/);
});

test('preflight: live Stripe key with gate=1 passes (but emits warn)', () => {
  const env = {
    ...GOOD,
    NEX_STRIPE_SECRET_KEY: 'sk_live_abcdef1234567890',
    NEX_ALLOW_STRIPE_LIVE: '1',
  };
  const res = runPreflight(env);
  assert.equal(res.ok, true);
  // But the LIVE_MODE_ENABLED warn is surfaced.
  assert.ok(res.failures.some((f) => f.severity === 'warn' && f.name === 'NEX_ALLOW_STRIPE_LIVE'));
});

test('preflight: invalid webhook secret prefix fails', () => {
  const env = { ...GOOD, NEX_STRIPE_WEBHOOK_SECRET: 'notawhsec' };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
});

test('preflight: short vault pepper fails', () => {
  const env = { ...GOOD, NEX_VAULT_PIN_PEPPER: 'short' };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
});

test('preflight: invalid base URL fails', () => {
  const env = { ...GOOD, NEX_PUBLIC_BASE_URL: 'nx.app' };
  const res = runPreflight(env);
  assert.equal(res.ok, false);
});
