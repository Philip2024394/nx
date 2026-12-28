import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryUploadAdapter } from './adapter.ts';
import { createInMemoryLedger } from './ledger.ts';
import {
  storeVideoUpload,
  resolveVideoUploadUrl,
  _detectVideoMagic,
} from './video-service.ts';
import type { VideoUploadServiceDeps } from './video-service.ts';
import {
  VIDEO_UPLOAD_MAX_BYTES,
  VIDEO_UPLOAD_MAX_DURATION_MS,
  VIDEO_UPLOAD_MIN_DURATION_MS,
} from './types.ts';

/* ------------------------------------------------------------------ *
 * Byte fixtures.
 *
 * We only need the leading magic bytes — the rest is zero padding; the
 * service never parses beyond what the dep-injected probe sees.
 * ------------------------------------------------------------------ */

function mp4Bytes(extraLen = 64): Uint8Array {
  // 4 bytes box size (irrelevant to detectMagic) + 'ftyp' at offset 4.
  const prelude = [0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32];
  const rest = new Array(extraLen).fill(0);
  return new Uint8Array([...prelude, ...rest]);
}

function webmBytes(extraLen = 64): Uint8Array {
  // EBML header: 1A 45 DF A3
  const prelude = [0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
  const rest = new Array(extraLen).fill(0);
  return new Uint8Array([...prelude, ...rest]);
}

function makeDeps(
  overrides: Partial<VideoUploadServiceDeps> = {},
  meta = { width: 1280, height: 720, durationMs: 8_000 },
): VideoUploadServiceDeps {
  return {
    adapter: createMemoryUploadAdapter(),
    ledger: createInMemoryLedger(),
    probeVideo: async () => meta,
    genId: () => 'vup_fixed_1',
    now: () => '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

/* ------------------------------------------------------------------ *
 * Magic detection.
 * ------------------------------------------------------------------ */

test('detectVideoMagic: MP4 ftyp box', () => {
  assert.equal(_detectVideoMagic(mp4Bytes()), 'video/mp4');
});

test('detectVideoMagic: WebM EBML header', () => {
  assert.equal(_detectVideoMagic(webmBytes()), 'video/webm');
});

test('detectVideoMagic: short buffer → null', () => {
  assert.equal(_detectVideoMagic(new Uint8Array([0, 1, 2])), null);
});

test('detectVideoMagic: unknown signature → null', () => {
  // GIF magic — image, not a video. Must not accidentally pass.
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(_detectVideoMagic(gif), null);
});

/* ------------------------------------------------------------------ *
 * storeVideoUpload — rejection branches.
 * ------------------------------------------------------------------ */

test('storeVideoUpload: empty bytes rejected', async () => {
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: new Uint8Array(0) },
    makeDeps(),
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'bytes_empty');
});

test('storeVideoUpload: oversize rejected (over 20MB)', async () => {
  const big = new Uint8Array(VIDEO_UPLOAD_MAX_BYTES + 1);
  // Set MP4 magic so the earlier magic check would otherwise pass.
  big.set([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]);
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: big },
    makeDeps(),
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'bytes_too_large');
});

test('storeVideoUpload: disallowed mime rejected (image masquerading as video)', async () => {
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'image/png', bytes: mp4Bytes() },
    makeDeps(),
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'mime_not_allowed');
});

test('storeVideoUpload: claimed mp4 but bytes are webm → magic_mismatch', async () => {
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: webmBytes() },
    makeDeps(),
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'magic_mismatch');
});

test('storeVideoUpload: claimed webm but bytes are mp4 → magic_mismatch', async () => {
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/webm', bytes: mp4Bytes() },
    makeDeps(),
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'magic_mismatch');
});

test('storeVideoUpload: probe returns null → metadata_unreadable', async () => {
  const deps = makeDeps({ probeVideo: async () => null });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'metadata_unreadable');
});

test('storeVideoUpload: dimensions below floor → dimensions_too_small', async () => {
  const deps = makeDeps({}, { width: 320, height: 240, durationMs: 5_000 });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'dimensions_too_small');
});

test('storeVideoUpload: dimensions above ceiling → dimensions_too_large', async () => {
  const deps = makeDeps({}, { width: 7680, height: 4320, durationMs: 5_000 });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'dimensions_too_large');
});

test('storeVideoUpload: too-short duration rejected', async () => {
  const deps = makeDeps({}, { width: 1280, height: 720, durationMs: VIDEO_UPLOAD_MIN_DURATION_MS - 1 });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'duration_too_short');
});

test('storeVideoUpload: too-long duration rejected (over 15s)', async () => {
  const deps = makeDeps({}, { width: 1280, height: 720, durationMs: VIDEO_UPLOAD_MAX_DURATION_MS + 1 });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'duration_too_long');
});

test('storeVideoUpload: storage failure → storage_write_failed (no ledger row)', async () => {
  const ledger = createInMemoryLedger();
  const deps = makeDeps({
    ledger,
    adapter: {
      put: async () => { throw new Error('nope'); },
      signed: async () => null,
      remove: async () => false,
    },
  });
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'storage_write_failed');
  assert.equal(ledger.listByOwner('u1').length, 0);
});

/* ------------------------------------------------------------------ *
 * Happy path + resolver.
 * ------------------------------------------------------------------ */

test('storeVideoUpload: well-formed MP4 → ledger row with kind=video + durationMs', async () => {
  const deps = makeDeps();
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.row.id, 'vup_fixed_1');
    assert.equal(r.row.kind, 'video');
    assert.equal(r.row.mime, 'video/mp4');
    assert.equal(r.row.width, 1280);
    assert.equal(r.row.height, 720);
    assert.equal(r.row.durationMs, 8_000);
    assert.equal(r.row.state, 'active');
    assert.equal(r.row.sha256.length, 64);
    assert.equal(r.row.createdAt, '2026-12-28T00:00:00.000Z');
    // Distinct storage key prefix to make video objects easy to spot
    // during reconciliation.
    assert.ok(r.row.storageKey.includes('/video/'));
  }
});

test('storeVideoUpload: WebM magic accepted', async () => {
  const deps = makeDeps();
  const r = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/webm', bytes: webmBytes() },
    deps,
  );
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.row.mime, 'video/webm');
});

test('resolveVideoUploadUrl: active video row → signed data url', async () => {
  const deps = makeDeps();
  const stored = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(stored.ok, true);
  if (!stored.ok) return;
  const url = await resolveVideoUploadUrl(stored.row.id, { adapter: deps.adapter, ledger: deps.ledger });
  assert.ok(url);
  assert.ok(url!.startsWith('data:video/mp4;base64,'));
});

test('resolveVideoUploadUrl: rejects an image row even if ref matches (kind guard)', async () => {
  // Hand-insert an image row and then try to resolve it as video.
  const deps = makeDeps();
  deps.ledger.insert({
    id: 'img_1',
    ownerUserId: 'u1',
    storageKey: 'uploads/u1/img_1',
    kind: 'image',
    mime: 'image/png',
    width: 1200,
    height: 1200,
    byteSize: 100,
    durationMs: null,
    sha256: 'f'.repeat(64),
    createdAt: '2026-12-28T00:00:00.000Z',
    state: 'active',
  });
  const url = await resolveVideoUploadUrl('img_1', { adapter: deps.adapter, ledger: deps.ledger });
  assert.equal(url, null);
});

test('resolveVideoUploadUrl: non-active row → null (lifecycle fence)', async () => {
  const deps = makeDeps();
  const stored = await storeVideoUpload(
    { ownerUserId: 'u1', claimedMime: 'video/mp4', bytes: mp4Bytes() },
    deps,
  );
  assert.equal(stored.ok, true);
  if (!stored.ok) return;
  deps.ledger.setState(stored.row.id, 'replaced');
  const url = await resolveVideoUploadUrl(stored.row.id, { adapter: deps.adapter, ledger: deps.ledger });
  assert.equal(url, null);
});
