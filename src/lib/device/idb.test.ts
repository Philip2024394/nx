/**
 * Tests for the in-memory DeviceStore. This is the implementation that
 * real tests will inject when exercising code paths that touch
 * device-local persistence. The IndexedDB-backed implementation is
 * exercised in-browser (manual or Playwright); its contract is the
 * same `DeviceStore` interface.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryDeviceStore,
  createDeviceStore,
  type DeviceMessageRecord,
  type DeviceAttachmentRecord,
} from './idb.ts';

function msg(id: string, conversationId: string, body: string, createdAt: string): DeviceMessageRecord {
  return { id, conversationId, senderUserId: 'u1', body, createdAt };
}

test('InMemoryDeviceStore round-trips a message', async () => {
  const s = new InMemoryDeviceStore();
  const m = msg('m1', 'c1', 'hello', '2026-01-01T00:00:00Z');
  await s.putMessage(m);
  const r = await s.getMessage('m1');
  assert.deepEqual(r, m);
});

test('InMemoryDeviceStore returns null for missing message', async () => {
  const s = new InMemoryDeviceStore();
  assert.equal(await s.getMessage('nope'), null);
});

test('InMemoryDeviceStore lists messages by conversation, sorted by createdAt', async () => {
  const s = new InMemoryDeviceStore();
  await s.putMessage(msg('m2', 'c1', 'second', '2026-01-02T00:00:00Z'));
  await s.putMessage(msg('m1', 'c1', 'first',  '2026-01-01T00:00:00Z'));
  await s.putMessage(msg('x',  'c2', 'other',  '2026-01-01T00:00:00Z'));
  const list = await s.listMessages('c1');
  assert.deepEqual(list.map((m) => m.id), ['m1', 'm2']);
});

test('InMemoryDeviceStore deletes a message', async () => {
  const s = new InMemoryDeviceStore();
  await s.putMessage(msg('m1', 'c1', 'hi', '2026-01-01T00:00:00Z'));
  await s.deleteMessage('m1');
  assert.equal(await s.getMessage('m1'), null);
});

test('InMemoryDeviceStore stores attachment bytes defensively (mutation of returned bytes does not affect store)', async () => {
  const s = new InMemoryDeviceStore();
  const originalBytes = new Uint8Array([1, 2, 3, 4]).buffer;
  const rec: DeviceAttachmentRecord = {
    id: 'a1',
    messageId: 'm1',
    name: 'photo.webp',
    mimeType: 'image/webp',
    size: 4,
    bytes: originalBytes,
  };
  await s.putAttachment(rec);
  const r1 = await s.getAttachment('a1');
  assert.ok(r1, 'expected attachment');
  // Mutate the returned copy; a second read must NOT see the mutation.
  new Uint8Array(r1.bytes)[0] = 99;
  const r2 = await s.getAttachment('a1');
  assert.ok(r2, 'expected attachment again');
  assert.equal(new Uint8Array(r2.bytes)[0], 1, 'store must have defended against mutation');
});

test('InMemoryDeviceStore deletes an attachment', async () => {
  const s = new InMemoryDeviceStore();
  await s.putAttachment({
    id: 'a1',
    messageId: 'm1',
    name: 'a.webp',
    mimeType: 'image/webp',
    size: 1,
    bytes: new Uint8Array([7]).buffer,
  });
  await s.deleteAttachment('a1');
  assert.equal(await s.getAttachment('a1'), null);
});

test('createDeviceStore returns InMemoryDeviceStore in a non-browser environment', () => {
  // node:test runs with no `indexedDB` global, so the factory must
  // pick the in-memory implementation. The important guarantee is
  // that the factory never throws here — if it did, server-side code
  // that imports the device layer would crash on cold start.
  const s = createDeviceStore();
  assert.ok(s instanceof InMemoryDeviceStore);
});

// ---------------------------------------------------------------------------
// Local-first write invariants.
//
// These tests are the device-layer complement to the strict-mode
// policy tests: they prove that, once the policy flips to strict, a
// real DeviceStore target exists for free personal messages and
// attachments to land on — not a stub that silently drops data.
// ---------------------------------------------------------------------------
test('invariant: a message with an attachment pointer resolves to both records independently', async () => {
  const s = new InMemoryDeviceStore();
  await s.putAttachment({
    id: 'a1', messageId: 'm1', name: 'doc.pdf', mimeType: 'application/pdf',
    size: 3, bytes: new Uint8Array([1, 2, 3]).buffer,
  });
  await s.putMessage({
    id: 'm1', conversationId: 'c1', senderUserId: 'u1',
    body: '[📎 attachment]', createdAt: '2026-01-01T00:00:00Z',
    attachmentId: 'a1',
  });
  const m = await s.getMessage('m1');
  assert.ok(m?.attachmentId);
  const a = await s.getAttachment(m.attachmentId!);
  assert.equal(a?.name, 'doc.pdf');
  assert.equal(a?.size, 3);
});

test('invariant: deleting a message does NOT silently delete its attachment (separate retention)', async () => {
  // We want explicit cleanup in the UI flow, not implicit cascades.
  // If the device layer cascaded automatically, "undo delete" would
  // lose the attachment bytes forever even though the message
  // record could be restored.
  const s = new InMemoryDeviceStore();
  await s.putAttachment({
    id: 'a1', messageId: 'm1', name: 'x', mimeType: 'application/octet-stream',
    size: 1, bytes: new Uint8Array([9]).buffer,
  });
  await s.putMessage({
    id: 'm1', conversationId: 'c1', senderUserId: 'u1', body: '', createdAt: '2026-01-01T00:00:00Z', attachmentId: 'a1',
  });
  await s.deleteMessage('m1');
  const a = await s.getAttachment('a1');
  assert.ok(a, 'attachment must survive message deletion');
});
