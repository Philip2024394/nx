import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryUploadAdapter } from './adapter.ts';
import { createInMemoryLedger } from './ledger.ts';
import { resolveUploadUrl, storeUpload } from './service.ts';
import type { UploadServiceDeps } from './service.ts';
import { UPLOAD_MAX_BYTES } from './types.ts';

function pngBytes(width = 800, height = 800): Uint8Array {
  // Minimal 8-byte PNG signature + trailing padding. Image magic is all
  // the service cares about — dimensions come from the probe stub.
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const rest = new Array(64).fill(0);
  return new Uint8Array([...sig, ...rest]);
}

function jpegBytes(): Uint8Array {
  const sig = [0xff, 0xd8, 0xff, 0xe0];
  const rest = new Array(64).fill(0);
  return new Uint8Array([...sig, ...rest]);
}

function makeDeps(width = 800, height = 800, overrides: Partial<UploadServiceDeps> = {}): UploadServiceDeps {
  return {
    adapter: createMemoryUploadAdapter(),
    ledger: createInMemoryLedger(),
    probeImage: async () => ({ width, height }),
    genId: () => 'up_fixed_1',
    now: () => '2026-12-25T00:00:00.000Z',
    ...overrides,
  };
}

test('storeUpload: empty bytes rejected', async () => {
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: new Uint8Array(0) }, makeDeps());
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'bytes_empty');
});

test('storeUpload: oversize rejected', async () => {
  const big = new Uint8Array(UPLOAD_MAX_BYTES + 1);
  big[0] = 0xff; big[1] = 0xd8; big[2] = 0xff;
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/jpeg', bytes: big }, makeDeps());
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'bytes_too_large');
});

test('storeUpload: disallowed mime rejected', async () => {
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/gif', bytes: pngBytes() }, makeDeps());
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'mime_not_allowed');
});

test('storeUpload: claimed mime must match magic bytes', async () => {
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/jpeg', bytes: pngBytes() }, makeDeps());
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'magic_mismatch');
});

test('storeUpload: unreadable bytes → dimensions_unreadable', async () => {
  const deps = makeDeps(undefined, undefined, { probeImage: async () => null });
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'dimensions_unreadable');
});

test('storeUpload: dimensions below floor rejected', async () => {
  const deps = makeDeps(100, 800);
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'dimensions_too_small');
});

test('storeUpload: dimensions above ceiling rejected', async () => {
  const deps = makeDeps(9000, 9000);
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'dimensions_too_large');
});

test('storeUpload: well-formed PNG → ledger row + storage write', async () => {
  const deps = makeDeps();
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.row.id, 'up_fixed_1');
    assert.equal(r.row.ownerUserId, 'u1');
    assert.equal(r.row.mime, 'image/png');
    assert.equal(r.row.width, 800);
    assert.equal(r.row.state, 'active');
    assert.equal(r.row.sha256.length, 64);
    assert.equal(r.row.createdAt, '2026-12-25T00:00:00.000Z');
    // Ledger + adapter wrote
    assert.ok(deps.ledger.get('up_fixed_1'));
    assert.ok((deps.adapter as ReturnType<typeof createMemoryUploadAdapter>)._get(r.row.storageKey));
  }
});

test('storeUpload: JPEG magic accepted', async () => {
  const deps = makeDeps();
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/jpeg', bytes: jpegBytes() }, deps);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.row.mime, 'image/jpeg');
});

test('storeUpload: storage failure → storage_write_failed (no ledger row)', async () => {
  const ledger = createInMemoryLedger();
  const deps = makeDeps(800, 800, {
    ledger,
    adapter: {
      put: async () => { throw new Error('nope'); },
      signed: async () => null,
      remove: async () => false,
    },
  });
  const r = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'storage_write_failed');
  assert.equal(ledger.listByOwner('u1').length, 0);
});

test('resolveUploadUrl: active row → signed data url', async () => {
  const deps = makeDeps();
  const stored = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(stored.ok, true);
  if (!stored.ok) return;
  const url = await resolveUploadUrl(stored.row.id, { adapter: deps.adapter, ledger: deps.ledger });
  assert.ok(url);
  assert.ok(url!.startsWith('data:image/png;base64,'));
});

test('resolveUploadUrl: unknown id → null', async () => {
  const deps = makeDeps();
  const url = await resolveUploadUrl('up_missing', { adapter: deps.adapter, ledger: deps.ledger });
  assert.equal(url, null);
});

test('resolveUploadUrl: non-active row → null (never leak replaced/deleted)', async () => {
  const deps = makeDeps();
  const stored = await storeUpload({ ownerUserId: 'u1', claimedMime: 'image/png', bytes: pngBytes() }, deps);
  assert.equal(stored.ok, true);
  if (!stored.ok) return;
  deps.ledger.setState(stored.row.id, 'replaced');
  const url = await resolveUploadUrl(stored.row.id, { adapter: deps.adapter, ledger: deps.ledger });
  assert.equal(url, null);
});
