import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryUploadAdapter } from './adapter.ts';
import { createInMemoryLedger } from './ledger.ts';
import { hardDelete, markReplaced } from './lifecycle.ts';
import type { LinkPageUploadRow } from './types.ts';

function seed(ownerUserId = 'u1', id = 'up_1'): LinkPageUploadRow {
  return {
    id,
    ownerUserId,
    storageKey: `uploads/${ownerUserId}/${id}`,
    kind: 'image',
    mime: 'image/png',
    width: 1200,
    height: 1200,
    byteSize: 1000,
    durationMs: null,
    sha256: 'a'.repeat(64),
    createdAt: '2026-12-25T00:00:00.000Z',
    state: 'active',
  };
}

test('markReplaced: unknown ref → false', () => {
  const ledger = createInMemoryLedger();
  assert.equal(markReplaced('u1', 'missing', ledger), false);
});

test('markReplaced: wrong owner → false (no state change)', () => {
  const ledger = createInMemoryLedger();
  ledger.insert(seed('u1'));
  assert.equal(markReplaced('u2', 'up_1', ledger), false);
  assert.equal(ledger.get('up_1')?.state, 'active');
});

test('markReplaced: active → replaced', () => {
  const ledger = createInMemoryLedger();
  ledger.insert(seed('u1'));
  assert.equal(markReplaced('u1', 'up_1', ledger), true);
  assert.equal(ledger.get('up_1')?.state, 'replaced');
});

test('markReplaced: already-replaced is idempotent (returns true, no churn)', () => {
  const ledger = createInMemoryLedger();
  ledger.insert({ ...seed(), state: 'replaced' });
  assert.equal(markReplaced('u1', 'up_1', ledger), true);
  assert.equal(ledger.get('up_1')?.state, 'replaced');
});

test('hardDelete: unknown → false', async () => {
  const ledger = createInMemoryLedger();
  const adapter = createMemoryUploadAdapter();
  assert.equal(await hardDelete('u1', 'missing', { ledger, adapter }), false);
});

test('hardDelete: wrong owner → false (bytes NOT removed, state unchanged)', async () => {
  const ledger = createInMemoryLedger();
  const adapter = createMemoryUploadAdapter();
  ledger.insert(seed('u1'));
  await adapter.put('uploads/u1/up_1', new Uint8Array([1, 2, 3]), 'image/png');
  assert.equal(await hardDelete('u2', 'up_1', { ledger, adapter }), false);
  assert.equal(adapter._keys().length, 1);
  assert.equal(ledger.get('up_1')?.state, 'active');
});

test('hardDelete: flips state to deleted AND removes bytes', async () => {
  const ledger = createInMemoryLedger();
  const adapter = createMemoryUploadAdapter();
  ledger.insert(seed('u1'));
  await adapter.put('uploads/u1/up_1', new Uint8Array([1, 2, 3]), 'image/png');
  assert.equal(await hardDelete('u1', 'up_1', { ledger, adapter }), true);
  assert.equal(ledger.get('up_1')?.state, 'deleted');
  assert.equal(adapter._keys().length, 0);
});
