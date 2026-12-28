import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPLACED_RETENTION_DAYS, reconcile } from './reconcile.ts';
import type { LinkPageUploadRow } from './types.ts';

function row(id: string, overrides: Partial<LinkPageUploadRow> = {}): LinkPageUploadRow {
  return {
    id,
    ownerUserId: 'u1',
    storageKey: `uploads/u1/${id}`,
    kind: 'image',
    mime: 'image/png',
    width: 1200,
    height: 1200,
    byteSize: 100_000,
    durationMs: null,
    sha256: 'a'.repeat(64),
    createdAt: '2026-12-01T00:00:00.000Z',
    state: 'active',
    ...overrides,
  };
}

test('reconcile: active row referenced by a page is NOT an orphan', () => {
  const r = reconcile({
    ledgerRows: [row('a')],
    activeReferences: [{ ownerUserId: 'u1', uploadRef: 'a' }],
  });
  assert.equal(r.orphanedActive.length, 0);
});

test('reconcile: active row NOT referenced → flagged as orphan', () => {
  const r = reconcile({
    ledgerRows: [row('a')],
    activeReferences: [],
  });
  assert.equal(r.orphanedActive.length, 1);
  assert.equal(r.orphanedActive[0]?.id, 'a');
});

test('reconcile: reference to missing row → dangling', () => {
  const r = reconcile({
    ledgerRows: [],
    activeReferences: [{ ownerUserId: 'u1', uploadRef: 'ghost' }],
  });
  assert.equal(r.danglingReferences.length, 1);
  assert.equal(r.danglingReferences[0]?.actualState, 'missing');
});

test('reconcile: reference to replaced row → dangling (state leaked)', () => {
  const r = reconcile({
    ledgerRows: [row('a', { state: 'replaced' })],
    activeReferences: [{ ownerUserId: 'u1', uploadRef: 'a' }],
  });
  assert.equal(r.danglingReferences.length, 1);
  assert.equal(r.danglingReferences[0]?.actualState, 'replaced');
});

test('reconcile: replaced row older than retention → retentionExpired', () => {
  const now = new Date('2026-12-25T00:00:00.000Z');
  const oldCreated = new Date(now.getTime() - (REPLACED_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString();
  const r = reconcile({
    ledgerRows: [row('a', { state: 'replaced', createdAt: oldCreated })],
    activeReferences: [],
    now,
  });
  assert.equal(r.retentionExpired.length, 1);
});

test('reconcile: replaced row younger than retention → NOT retentionExpired', () => {
  const now = new Date('2026-12-25T00:00:00.000Z');
  const recentCreated = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
  const r = reconcile({
    ledgerRows: [row('a', { state: 'replaced', createdAt: recentCreated })],
    activeReferences: [],
    now,
  });
  assert.equal(r.retentionExpired.length, 0);
});

test('reconcile: countsByState aggregates correctly', () => {
  const r = reconcile({
    ledgerRows: [
      row('a', { state: 'active', byteSize: 100 }),
      row('b', { state: 'active', byteSize: 200 }),
      row('c', { state: 'replaced' }),
      row('d', { state: 'deleted' }),
    ],
    activeReferences: [
      { ownerUserId: 'u1', uploadRef: 'a' },
      { ownerUserId: 'u1', uploadRef: 'b' },
    ],
  });
  assert.equal(r.countsByState.active, 2);
  assert.equal(r.countsByState.replaced, 1);
  assert.equal(r.countsByState.deleted, 1);
  assert.equal(r.activeBytes, 300);
});
