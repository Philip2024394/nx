/**
 * NEX Link Page — upload storage adapter.
 *
 * The storage adapter is the single boundary between the upload service
 * and the actual byte storage. Two adapters ship in v1:
 *
 *   - `createMemoryUploadAdapter()`  — for tests + local dev. Keeps
 *     bytes in a Map keyed by storageKey. Signed URLs are data URLs so
 *     the renderer can display them without a server round-trip.
 *
 *   - Supabase Storage adapter (in `adapter-supabase.ts`) — NOT yet
 *     wired because the owner has not authorised bucket provisioning.
 *     That file registers the interface only and intentionally throws
 *     until the owner confirms.
 *
 * The adapter interface is deliberately minimal:
 *   - put(key, bytes, mime) → write bytes under key.
 *   - signed(key)            → readable URL for the renderer. May be
 *                             short-lived (Supabase) or data: (memory).
 *   - remove(key)            → delete bytes (lifecycle).
 */
import type { LinkPageUploadMime } from './types.ts';

export interface UploadStorageAdapter {
  put(key: string, bytes: Uint8Array, mime: LinkPageUploadMime): Promise<void>;
  signed(key: string): Promise<string | null>;
  /** Returns true if the key existed and was removed. */
  remove(key: string): Promise<boolean>;
}

export interface MemoryUploadRecord {
  bytes: Uint8Array;
  mime: LinkPageUploadMime;
}

export interface MemoryUploadAdapter extends UploadStorageAdapter {
  /** Test introspection — list the currently-stored keys. */
  _keys(): string[];
  /** Test introspection — raw byte access. */
  _get(key: string): MemoryUploadRecord | null;
}

/**
 * In-memory adapter. Each instance is isolated — a test can construct
 * its own, and production/dev runtime holds a module-level singleton so
 * uploads survive within a single node process.
 */
export function createMemoryUploadAdapter(): MemoryUploadAdapter {
  const store = new Map<string, MemoryUploadRecord>();
  return {
    async put(key, bytes, mime) {
      store.set(key, { bytes: new Uint8Array(bytes), mime });
    },
    async signed(key) {
      const r = store.get(key);
      if (!r) return null;
      // Data URL is fine for local dev + Playwright. For small images
      // this is the smallest possible renderer round-trip.
      const base64 = Buffer.from(r.bytes).toString('base64');
      return `data:${r.mime};base64,${base64}`;
    },
    async remove(key) {
      return store.delete(key);
    },
    _keys() { return Array.from(store.keys()); },
    _get(key) { return store.get(key) ?? null; },
  };
}

/**
 * Process-wide singleton for local dev + Playwright. Tests should
 * construct their own via `createMemoryUploadAdapter()` and pass it in
 * explicitly rather than depend on this.
 */
let defaultAdapter: UploadStorageAdapter | null = null;

export function getDefaultUploadAdapter(): UploadStorageAdapter {
  if (!defaultAdapter) defaultAdapter = createMemoryUploadAdapter();
  return defaultAdapter;
}

/** Test seam — reset or swap the default adapter. */
export function __setDefaultUploadAdapter(a: UploadStorageAdapter | null): void {
  defaultAdapter = a;
}
