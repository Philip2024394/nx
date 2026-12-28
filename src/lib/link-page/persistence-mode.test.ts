import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePersistenceModeFromEnv } from './persistence-mode.ts';

test('default mode is memory in dev', () => {
  const r = resolvePersistenceModeFromEnv({ NODE_ENV: 'development' });
  assert.equal(r.mode, 'memory');
  assert.equal(r.bootError, null);
});

test('explicit memory in dev is allowed', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'development',
    NX_LINK_PAGE_ADAPTER: 'memory',
  });
  assert.equal(r.mode, 'memory');
  assert.equal(r.bootError, null);
});

test('production + memory (implicit) → bootError', () => {
  const r = resolvePersistenceModeFromEnv({ NODE_ENV: 'production' });
  assert.equal(r.mode, 'memory');
  assert.match(r.bootError ?? '', /link_page_persistence_misconfigured/);
  assert.match(r.bootError ?? '', /NODE_ENV=production forbids the memory adapter/);
});

test('production + memory (explicit) → bootError', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'production',
    NX_LINK_PAGE_ADAPTER: 'memory',
  });
  assert.match(r.bootError ?? '', /link_page_persistence_misconfigured/);
});

test('production + memory + escape hatch → allowed', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'production',
    NX_LINK_PAGE_ADAPTER: 'memory',
    NX_ALLOW_MEMORY_IN_PROD: '1',
  });
  assert.equal(r.mode, 'memory');
  assert.equal(r.bootError, null);
});

test('production + supabase → no error (mode returned)', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'production',
    NX_LINK_PAGE_ADAPTER: 'supabase',
  });
  assert.equal(r.mode, 'supabase');
  assert.equal(r.bootError, null);
});

test('case-insensitive adapter env', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'production',
    NX_LINK_PAGE_ADAPTER: 'SUPABASE',
  });
  assert.equal(r.mode, 'supabase');
  assert.equal(r.bootError, null);
});

test('unrecognised adapter value falls back to memory', () => {
  const r = resolvePersistenceModeFromEnv({
    NODE_ENV: 'development',
    NX_LINK_PAGE_ADAPTER: 'wat',
  });
  assert.equal(r.mode, 'memory');
  assert.equal(r.bootError, null);
});
