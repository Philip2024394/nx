import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Install a tiny in-memory localStorage shim BEFORE importing the module
// under test so the module's `available()` probe sees it. node:test runs
// sequentially within a file; resetting between tests keeps each case
// isolated.
class MemLS {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number): string | null { return Array.from(this.map.keys())[i] ?? null; }
  getItem(k: string): string | null { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

function installLS() {
  const ls = new MemLS();
  (globalThis as unknown as { window: unknown }).window = { localStorage: ls };
  (globalThis as unknown as { localStorage: unknown }).localStorage = ls;
}

installLS();

const stickers = await import('./stickers.ts');

beforeEach(() => {
  // Reset localStorage before each test by swapping in a fresh instance.
  installLS();
});

test('listStickers returns [] when storage is empty', () => {
  assert.deepEqual(stickers.listStickers(), []);
});

test('addSticker rejects non-image data URLs', () => {
  const result = stickers.addSticker({ name: 's', dataUrl: 'data:text/plain;base64,aGVsbG8=' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'invalid_data');
});

test('addSticker rejects payloads above the size cap', () => {
  const big = 'data:image/png;base64,' + 'A'.repeat(200_000);
  const result = stickers.addSticker({ name: 's', dataUrl: big });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'too_large');
});

test('addSticker + listStickers round-trips a valid record', () => {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  const add = stickers.addSticker({ name: 'hello', dataUrl });
  assert.equal(add.ok, true);
  const list = stickers.listStickers();
  assert.equal(list.length, 1);
  const first = list[0];
  assert.ok(first);
  assert.equal(first.name, 'hello');
  assert.equal(first.dataUrl, dataUrl);
});

test('removeSticker deletes a known id, returns false for unknown', () => {
  const add = stickers.addSticker({ name: 's', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' });
  assert.equal(add.ok, true);
  if (!add.ok) return;
  assert.equal(stickers.removeSticker(add.record.id), true);
  assert.equal(stickers.listStickers().length, 0);
  assert.equal(stickers.removeSticker('does-not-exist'), false);
});
