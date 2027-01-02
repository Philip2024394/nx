/**
 * Unit tests for the Supabase env isolation layer.
 *
 * Covers:
 *   • Canonical HTTPS path: URL/projectRef match → resolves env.
 *   • Canonical HTTPS path: URL/projectRef mismatch → throws.
 *   • Missing vars → throws the correct discriminated error.
 *   • Loopback escape hatch (D4-A, sealed 2027-01-02):
 *       - honoured when NEX_SUPABASE_ALLOW_LOOPBACK=1 AND NODE_ENV !== 'production'
 *       - ignored in production even with the flag set
 *       - requires the synthetic projectRef marker `nx-local-sandbox`
 *       - does not permit non-loopback HTTP URLs
 *       - does not permit HTTPS loopback fallthrough
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  supabaseEnv,
  supabaseEnvOrNull,
  loopbackAllowed,
  __resetSupabaseEnvCacheForTests,
} from './env.ts';

type EnvSnapshot = Record<string, string | undefined>;

const KEYS = [
  'NEX_SUPABASE_URL',
  'NEX_SUPABASE_ANON_KEY',
  'NEX_SUPABASE_PROJECT_REF',
  'NEX_SUPABASE_ALLOW_LOOPBACK',
  'NODE_ENV',
] as const;

function snapshot(): EnvSnapshot {
  const snap: EnvSnapshot = {};
  for (const k of KEYS) snap[k] = process.env[k];
  return snap;
}
function restore(snap: EnvSnapshot): void {
  const env = process.env as Record<string, string | undefined>;
  for (const k of KEYS) {
    if (snap[k] === undefined) delete env[k];
    else env[k] = snap[k];
  }
  __resetSupabaseEnvCacheForTests();
}
function setEnv(vars: EnvSnapshot): void {
  const env = process.env as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  __resetSupabaseEnvCacheForTests();
}

// ─── Canonical HTTPS path ────────────────────────────────────────────

test('canonical HTTPS: URL + projectRef match → resolves', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://abcdef123456.supabase.co',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_xyz',
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NEX_SUPABASE_ALLOW_LOOPBACK: undefined,
      NODE_ENV: 'development',
    });
    const env = supabaseEnv();
    assert.equal(env.url, 'https://abcdef123456.supabase.co');
    assert.equal(env.anonKey, 'sb_publishable_xyz');
    assert.equal(env.projectRef, 'abcdef123456');
  } finally {
    restore(snap);
  }
});

test('canonical HTTPS: URL host does not match projectRef → throws mismatch', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://wrongproject.supabase.co',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_xyz',
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NEX_SUPABASE_ALLOW_LOOPBACK: undefined,
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('missing URL → throws missing_url', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: undefined,
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_xyz',
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_missing_url/);
  } finally {
    restore(snap);
  }
});

test('missing anon key → throws missing_anon_key', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://abcdef123456.supabase.co',
      NEX_SUPABASE_ANON_KEY: undefined,
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_missing_anon_key/);
  } finally {
    restore(snap);
  }
});

test('missing project ref → throws missing_project_ref', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://abcdef123456.supabase.co',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_xyz',
      NEX_SUPABASE_PROJECT_REF: undefined,
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_missing_project_ref/);
  } finally {
    restore(snap);
  }
});

// ─── Loopback escape hatch (D4-A) ─────────────────────────────────────

test('loopbackAllowed: false by default', () => {
  const snap = snapshot();
  try {
    setEnv({ NEX_SUPABASE_ALLOW_LOOPBACK: undefined, NODE_ENV: 'development' });
    assert.equal(loopbackAllowed(), false);
  } finally {
    restore(snap);
  }
});

test('loopbackAllowed: true when flag=1 and NODE_ENV=development', () => {
  const snap = snapshot();
  try {
    setEnv({ NEX_SUPABASE_ALLOW_LOOPBACK: '1', NODE_ENV: 'development' });
    assert.equal(loopbackAllowed(), true);
  } finally {
    restore(snap);
  }
});

test('loopbackAllowed: true when flag=1 and NODE_ENV=test', () => {
  const snap = snapshot();
  try {
    setEnv({ NEX_SUPABASE_ALLOW_LOOPBACK: '1', NODE_ENV: 'test' });
    assert.equal(loopbackAllowed(), true);
  } finally {
    restore(snap);
  }
});

test('loopbackAllowed: FALSE in production even when flag=1', () => {
  const snap = snapshot();
  try {
    setEnv({ NEX_SUPABASE_ALLOW_LOOPBACK: '1', NODE_ENV: 'production' });
    assert.equal(loopbackAllowed(), false);
  } finally {
    restore(snap);
  }
});

test('loopbackAllowed: false when flag is any value other than "1"', () => {
  const snap = snapshot();
  try {
    for (const v of ['0', 'true', 'yes', '']) {
      setEnv({ NEX_SUPABASE_ALLOW_LOOPBACK: v, NODE_ENV: 'development' });
      assert.equal(loopbackAllowed(), false, `flag=${JSON.stringify(v)}`);
    }
  } finally {
    restore(snap);
  }
});

test('loopback URL + nx-local-sandbox ref + flag=1 + non-prod → resolves', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'development',
    });
    const env = supabaseEnv();
    assert.equal(env.url, 'http://127.0.0.1:54321');
    assert.equal(env.projectRef, 'nx-local-sandbox');
  } finally {
    restore(snap);
  }
});

test('loopback URL + localhost host + flag=1 + non-prod → resolves', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://localhost:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'development',
    });
    const env = supabaseEnv();
    assert.equal(env.url, 'http://localhost:54321');
  } finally {
    restore(snap);
  }
});

test('loopback URL but PRODUCTION → throws (hatch inert in prod)', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'production',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('loopback URL but flag unset → throws (hatch requires opt-in)', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: undefined,
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('loopback URL + non-sandbox projectRef → throws (marker enforced)', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('non-loopback HTTP URL + sandbox ref + flag=1 → throws (only loopback permitted)', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'http://10.0.0.5:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('HTTPS loopback + sandbox ref + flag=1 → throws (hatch requires http://)', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://127.0.0.1:54321',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_sandbox',
      NEX_SUPABASE_PROJECT_REF: 'nx-local-sandbox',
      NEX_SUPABASE_ALLOW_LOOPBACK: '1',
      NODE_ENV: 'development',
    });
    assert.throws(() => supabaseEnv(), /supabase_env_project_ref_mismatch/);
  } finally {
    restore(snap);
  }
});

test('supabaseEnvOrNull: returns null on any throw', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: undefined,
      NEX_SUPABASE_ANON_KEY: undefined,
      NEX_SUPABASE_PROJECT_REF: undefined,
    });
    assert.equal(supabaseEnvOrNull(), null);
  } finally {
    restore(snap);
  }
});

test('trailing-slash URL is tolerated and stripped', () => {
  const snap = snapshot();
  try {
    setEnv({
      NEX_SUPABASE_URL: 'https://abcdef123456.supabase.co/',
      NEX_SUPABASE_ANON_KEY: 'sb_publishable_xyz',
      NEX_SUPABASE_PROJECT_REF: 'abcdef123456',
      NODE_ENV: 'development',
    });
    const env = supabaseEnv();
    assert.equal(env.url, 'https://abcdef123456.supabase.co');
  } finally {
    restore(snap);
  }
});
