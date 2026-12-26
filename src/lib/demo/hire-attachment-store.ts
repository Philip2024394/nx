/**
 * NEX Hire — attachment store (IndexedDB), used by the shared NEX chat.
 *
 * Scope
 * -----
 * Today this store is written to from the Hire intake path and read by
 * the shared NEX chat (`ChatDemoClient`) to render attachment previews
 * for Hire conversations. It is the current attachment implementation
 * in the NX application; it is NOT a disposable demo mock. It is,
 * however, SCOPED TO HIRE ATTACHMENTS — see the audit note below
 * before reusing it as a general-purpose chat attachment system.
 *
 * Storage honesty
 * ---------------
 * IndexedDB is per-browser-profile, per-origin, LOCAL-ONLY storage.
 * This store does NOT upload, sync, back up, or expose anything
 * outside the user's own browser. There is no server component, no
 * cross-device access, no permanence beyond the browser profile.
 * Server-backed attachment storage (Supabase Storage + size caps +
 * RLS) is a separate operational task in the canonical NEX
 * application; it is not provided here.
 *
 * Audit note — general-chat reuse
 * -------------------------------
 * Some pieces of this file ARE reusable for a general chat attachment
 * layer (the IndexedDB open/upgrade, SSR/private-mode safety, the
 * blob-URL rehydration pattern). Others would need rework:
 *   - The `conversationId` index is appropriate for any chat.
 *   - There is no size cap, no MIME allowlist, no server upload.
 *   - There is no distinction between "pending upload" and "stored
 *     server-side" — every record is a browser-local blob.
 *   - A 7-day garbage collection is correct for ephemeral Hire
 *     attachments; general chat likely needs different retention.
 *   - There is no deduplication by content hash.
 * See the fuller audit returned alongside this change.
 *
 * Lifecycle (Hire conversations today)
 * ------------------------------------
 *   1. HireHandoffClient.submit  → putAttachment(conv, meta, blob)
 *   2. ChatDemoClient.mount      → getAttachmentsForConversation(conv)
 *                                  (rebuilds blob URLs; renders)
 *   3. ChatDemoClient.unmount    → revoke the URLs it created
 *   4. ChatDemoClient.notFound   → clearAttachmentsForConversation(conv)
 *   5. Cross-session cleanup     → `purgeStaleAttachments(olderThanMs)`
 *      run on open; records older than 7 days are removed so a user
 *      who closes the tab without reaching the notFound branch does
 *      not leak blobs indefinitely.
 *
 * SSR / private-mode safety
 * -------------------------
 * `indexedDB` is undefined during SSR and in some privacy modes. Every
 * exported function checks and returns a safe empty / no-op result in
 * those environments. Callers do NOT need to feature-detect.
 */

const DB_NAME = 'nex-demo-hire';
const DB_VERSION = 1;
const STORE = 'attachments';
const CONV_INDEX = 'conversationId';
const DEFAULT_PURGE_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface StoredAttachment {
  clientId: string;
  conversationId: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  blob: Blob;
  storedAt: number;
}

/** Hydrated view for consumers that want a fresh blob URL per record. */
export interface HydratedAttachment {
  clientId: string;
  conversationId: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string;
  storedAt: number;
}

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

/** Open (or lazily create) the DB. Resolves to `null` if IDB is not
 *  available — callers treat `null` as "storage disabled". */
function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDB()) return Promise.resolve(null);
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'clientId' });
        store.createIndex(CONV_INDEX, 'conversationId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

/** Write one attachment blob, keyed by `clientId` and scoped to
 *  `conversationId`. Resolves `true` on success, `false` if storage is
 *  unavailable (SSR, private mode, quota exceeded). */
export async function putAttachment(
  conversationId: string,
  meta: { clientId: string; filename: string; sizeBytes: number; mimeType: string },
  blob: Blob,
): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, 'readwrite');
    } catch {
      db.close();
      resolve(false);
      return;
    }
    const store = tx.objectStore(STORE);
    const record: StoredAttachment = {
      clientId: meta.clientId,
      conversationId,
      filename: meta.filename,
      sizeBytes: meta.sizeBytes,
      mimeType: meta.mimeType,
      blob,
      storedAt: Date.now(),
    };
    try {
      store.put(record);
    } catch {
      db.close();
      resolve(false);
      return;
    }
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      resolve(false);
    };
    tx.onabort = () => {
      db.close();
      resolve(false);
    };
  });
}

/** Read every attachment stored for the given conversation, hydrating
 *  each with a FRESH blob URL. The caller owns URL lifetime and MUST
 *  revoke each `previewUrl` when it is no longer needed (component
 *  unmount) to free memory. */
export async function getAttachmentsForConversation(
  conversationId: string,
): Promise<HydratedAttachment[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, 'readonly');
    } catch {
      db.close();
      resolve([]);
      return;
    }
    const index = tx.objectStore(STORE).index(CONV_INDEX);
    const req = index.getAll(IDBKeyRange.only(conversationId));
    req.onsuccess = () => {
      const records = (req.result as StoredAttachment[]) ?? [];
      const hydrated: HydratedAttachment[] = records.map((r) => ({
        clientId: r.clientId,
        conversationId: r.conversationId,
        filename: r.filename,
        sizeBytes: r.sizeBytes,
        mimeType: r.mimeType,
        previewUrl: URL.createObjectURL(r.blob),
        storedAt: r.storedAt,
      }));
      db.close();
      resolve(hydrated);
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}

/** Delete every attachment record scoped to `conversationId`. Safe to
 *  call when storage is unavailable (no-op). Does NOT revoke any blob
 *  URLs — callers that have live URLs must revoke them separately. */
export async function clearAttachmentsForConversation(
  conversationId: string,
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, 'readwrite');
    } catch {
      db.close();
      resolve();
      return;
    }
    const index = tx.objectStore(STORE).index(CONV_INDEX);
    const req = index.openKeyCursor(IDBKeyRange.only(conversationId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        try {
          tx.objectStore(STORE).delete(cursor.primaryKey);
        } catch {
          /* ignore and continue */
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      resolve();
    };
  });
}

/** Opportunistic garbage collection: delete any record older than
 *  `olderThanMs` (default 7 days). Called on open so the store doesn't
 *  accumulate blobs from tabs that were closed without reaching the
 *  notFound branch. No-op when storage is unavailable. */
export async function purgeStaleAttachments(
  olderThanMs: number = DEFAULT_PURGE_AGE_MS,
): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, 'readwrite');
    } catch {
      db.close();
      resolve(0);
      return;
    }
    const cutoff = Date.now() - olderThanMs;
    const store = tx.objectStore(STORE);
    const req = store.openCursor();
    let deleted = 0;
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const value = cursor.value as StoredAttachment;
        if (value.storedAt < cutoff) {
          try {
            cursor.delete();
            deleted += 1;
          } catch {
            /* ignore and continue */
          }
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(deleted);
    };
    tx.onerror = () => {
      db.close();
      resolve(deleted);
    };
    tx.onabort = () => {
      db.close();
      resolve(deleted);
    };
  });
}
