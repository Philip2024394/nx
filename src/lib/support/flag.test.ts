/**
 * Unit tests for the Supabase support-store feature flag.
 *
 * Pins:
 *   1. Default is OFF when the env var is unset.
 *   2. Only the literal string '1' flips the flag — '0', 'true', '',
 *      'yes', or any other value reads as OFF. This is deliberate: a
 *      typo in an .env file should NOT silently enable the Supabase
 *      path.
 *   3. The test seam (__setSupabaseSupportFlagForTests) overrides the
 *      env-reader without touching process.env.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSupabaseSupportStoreEnabled,
  isSupabaseSupportStoreEnabledInternal,
  __setSupabaseSupportFlagForTests,
} from './flag.ts';

const ENV_KEY = 'NX_SUPABASE_SUPPORT_STORE';

function withEnv(value: string | undefined, fn: () => void): void {
  const prior = process.env[ENV_KEY];
  if (value === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = value;
  try { fn(); } finally {
    if (prior === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = prior;
  }
}

test('flag is OFF when the env var is unset', () => {
  withEnv(undefined, () => {
    assert.equal(isSupabaseSupportStoreEnabled(), false);
    assert.equal(isSupabaseSupportStoreEnabledInternal(), false);
  });
});

test("flag is ON only for the literal string '1'", () => {
  withEnv('1', () => {
    assert.equal(isSupabaseSupportStoreEnabled(), true);
    assert.equal(isSupabaseSupportStoreEnabledInternal(), true);
  });
});

test("flag is OFF for near-truthy values: '0', '', 'true', 'yes', '01'", () => {
  for (const v of ['0', '', 'true', 'yes', '01', ' 1', '1 ']) {
    withEnv(v, () => {
      assert.equal(
        isSupabaseSupportStoreEnabled(),
        false,
        `env value ${JSON.stringify(v)} must NOT enable the flag`,
      );
    });
  }
});

test('test-seam override wins over env', () => {
  withEnv('1', () => {
    __setSupabaseSupportFlagForTests(() => false);
    try {
      assert.equal(isSupabaseSupportStoreEnabledInternal(), false);
    } finally {
      __setSupabaseSupportFlagForTests(null);
    }
  });
  // And clearing the override restores env semantics.
  withEnv('1', () => {
    assert.equal(isSupabaseSupportStoreEnabledInternal(), true);
  });
});
