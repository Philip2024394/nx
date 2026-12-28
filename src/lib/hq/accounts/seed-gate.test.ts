import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveHqSeedBootFromEnv } from './seed-gate.ts';

// ---------------------------------------------------------------------------
// Development branch — pre-gate behaviour preserved
// ---------------------------------------------------------------------------

test('dev: NODE_ENV=development + no env → ALLOW (implicit dev)', () => {
  const r = resolveHqSeedBootFromEnv({ NODE_ENV: 'development' });
  assert.equal(r.allow, true);
  assert.equal(r.code, 'dev_implicit_allow');
});

test('dev: NODE_ENV unset → ALLOW (treated as development)', () => {
  const r = resolveHqSeedBootFromEnv({});
  assert.equal(r.allow, true);
  assert.equal(r.code, 'dev_implicit_allow');
});

test('dev: explicit opt-out → DENY', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'development',
    NEX_HQ_SEED_OPT_IN: 'false',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'dev_opt_out');
});

test('dev: explicit opt-in → ALLOW', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'development',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, true);
  assert.equal(r.code, 'dev_implicit_allow');
});

// ---------------------------------------------------------------------------
// Test branch — default blocked, opt-in required
// ---------------------------------------------------------------------------

test('test: no opt-in → DENY (test-default-blocked)', () => {
  const r = resolveHqSeedBootFromEnv({ NODE_ENV: 'test' });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'test_default_blocked');
});

test('test: opt-in=true → ALLOW', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'test',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, true);
  assert.equal(r.code, 'test_opt_in');
});

test('test: opt-in=false → DENY (test-default-blocked)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'test',
    NEX_HQ_SEED_OPT_IN: 'false',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'test_default_blocked');
});

// ---------------------------------------------------------------------------
// Production branch — strictest; only staging-identity + opt-in may seed
// ---------------------------------------------------------------------------

test('prod: missing deployment identity → DENY', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_missing_deployment_identity');
});

test('prod: deployment=production → DENY (canonical prod never seeds)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'production',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_unauthorised_deployment_identity');
});

test('prod: deployment=development → DENY (contradictory)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'development',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_unauthorised_deployment_identity');
});

test('prod: deployment=test → DENY (contradictory)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'test',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_unauthorised_deployment_identity');
});

test('prod: deployment=staging + opt-in missing → DENY', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'staging',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_missing_opt_in');
});

test('prod: deployment=staging + opt-in=false → DENY', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'staging',
    NEX_HQ_SEED_OPT_IN: 'false',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_missing_opt_in');
});

test('prod: deployment=staging + opt-in=true → ALLOW (only auth. path)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'staging',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, true);
  assert.equal(r.code, 'prod_staging_opt_in');
});

test('prod: case-insensitive deployment identity', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'STAGING',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, true);
  assert.equal(r.code, 'prod_staging_opt_in');
});

// ---------------------------------------------------------------------------
// Input validation — malformed values fail closed
// ---------------------------------------------------------------------------

test('malformed opt-in value → DENY (contradictory)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'staging',
    NEX_HQ_SEED_OPT_IN: 'yes',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'contradictory_opt_in_value');
});

test('malformed deployment identity → DENY', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'preview',
    NEX_HQ_SEED_OPT_IN: 'true',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'prod_unauthorised_deployment_identity');
});

test('empty-string opt-in → DENY (contradictory, not falsy coercion)', () => {
  const r = resolveHqSeedBootFromEnv({
    NODE_ENV: 'production',
    NEX_DEPLOYMENT_ENV: 'staging',
    NEX_HQ_SEED_OPT_IN: '   ',
  });
  assert.equal(r.allow, false);
  assert.equal(r.code, 'contradictory_opt_in_value');
});

test('reason strings are non-empty and describe the decision', () => {
  // Spot-check a representative row from each branch — catches accidentally
  // blank reasons that would make boot-log forensics useless.
  for (const env of [
    { NODE_ENV: 'development' },
    { NODE_ENV: 'test' },
    { NODE_ENV: 'production', NEX_DEPLOYMENT_ENV: 'staging', NEX_HQ_SEED_OPT_IN: 'true' },
    { NODE_ENV: 'production' },
  ]) {
    const r = resolveHqSeedBootFromEnv(env);
    assert.ok(r.reason.length > 20, `reason too short for ${JSON.stringify(env)}`);
  }
});
