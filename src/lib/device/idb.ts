/**
 * Minimal IndexedDB wrapper for device-local personal content.
 *
 * Rationale (why this file exists and why it is small):
 *   - The storage-boundary policy's `local_device` destination is a
 *     promise that free personal content lives on the user's device,
 *     not on NEX infrastructure. Today there is no implementation
 *     backing that promise — every write lands in `data/store.json`.
 *   - Adding a heavy wrapper (idb-keyval, Dexie, etc.) now would
 *     introduce a runtime dependency and a lock-in before we've
 *     exercised the shape. Instead, this module is a pure-TS
 *     adapter over the browser's native IndexedDB API: one object
 *     store, a key-value shape, Promise-based.
 *   - Everything is behind a small `DeviceStore` interface so routes
 *     and components can take the interface, and tests can inject a
 *     memory-backed implementation without touching `window`.
 *
 * What this module is NOT:
 *   - It is NOT a sync engine. Device-local means device-local; a
 *     future sync step is a separate workstream with its own
 *     consent + policy story.
 *   - It is NOT a cache. If the user clears site data, these
 *     records are gone — that is the correct behaviour for a
 *     "local-first" architecture.
 *   - It is NOT yet wired into any route, component, or
 *     persistence path. Wiring is a separate step gated on owner
 *     approval and on the policy flipping into `strict` mode.
 *
 * Shape:
 *   Database: `nex-device`
 *   Stores:
 *     - `messages`  — keyed by messageId; value = DeviceMessageRecord
 *     - `attachments` — keyed by attachmentId; value = DeviceAttachmentRecord
 */

/**
 * Delivery state for a free-personal message that lives on the user's
 * device. This is NOT a server-side "status" — the server does not
 * maintain a queue for free-personal content. It is a record of what
 * the device has observed:
 *
 *   - 'saved'     — written to IndexedDB; no transport attempt yet.
 *   - 'sending'   — a transport attempt is in flight.
 *   - 'accepted'  — the transport mediator (today the server JSON mock)
 *                   returned success. This proves the server received
 *                   and stored the body; it does NOT prove the peer
 *                   has opened, fetched or read the conversation.
 *                   This is the HONEST label for every HTTP-2xx reply
 *                   today and for every legacy server row we absorb
 *                   into the device without an accompanying `readAt`.
 *   - 'delivered' — RESERVED for a future transport that returns a
 *                   true recipient-side acknowledgement. The current
 *                   build never promotes a message to `'delivered'`
 *                   automatically — the storage mediator cannot prove
 *                   recipient-side receipt.
 *   - 'failed'    — the transport returned a 4xx/5xx and the device
 *                   has stopped retrying.
 *   - 'offline'   — the transport attempt threw (no network / timeout);
 *                   the message is held locally awaiting a retry.
 *
 * A message that is only `saved` or `offline` has NEVER left the
 * device. The UI must label these honestly — never as "delivered".
 * A message in `'accepted'` state has left the device but has NOT
 * been proven to have reached a human reader.
 */
export type DeliveryState = 'saved' | 'sending' | 'accepted' | 'delivered' | 'failed' | 'offline';

export interface DeviceMessageRecord {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  // Optional pointer into the attachments store. Attachments are kept
  // in a separate store so a conversation-wide read of message text
  // does not pull megabytes of base64 into memory.
  attachmentId?: string;
  /**
   * Delivery state. Optional on the record so legacy rows (pre-Part D)
   * still deserialise; readers treat `undefined` as `'saved'` to err
   * on the honest side.
   */
  deliveryState?: DeliveryState;
  /**
   * The id assigned by the server mediator once the message has been
   * accepted by it. Allows us to reconcile a server GET against the
   * device record and avoid double-rendering.
   */
  serverMessageId?: string;
  /**
   * If the transport failed, a short, non-leaky reason for debugging.
   * Not surfaced to the recipient — stays on the sender's device.
   */
  failureReason?: string;
}

export interface DeviceAttachmentRecord {
  id: string;
  messageId: string;
  name: string;
  mimeType: string;
  size: number;
  // Raw bytes (not base64). IndexedDB stores Blobs/ArrayBuffers
  // natively — base64 wrapping is a server-JSON concession we do
  // not want on the device.
  bytes: ArrayBuffer;
}

export interface DeviceStore {
  putMessage(record: DeviceMessageRecord): Promise<void>;
  getMessage(id: string): Promise<DeviceMessageRecord | null>;
  listMessages(conversationId: string): Promise<DeviceMessageRecord[]>;
  deleteMessage(id: string): Promise<void>;
  putAttachment(record: DeviceAttachmentRecord): Promise<void>;
  getAttachment(id: string): Promise<DeviceAttachmentRecord | null>;
  deleteAttachment(id: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// In-memory implementation — used in tests and in server-side runtime
// (where `indexedDB` is not available). The signature is the same so
// callers never branch on environment.
// ---------------------------------------------------------------------------
export class InMemoryDeviceStore implements DeviceStore {
  private readonly messages = new Map<string, DeviceMessageRecord>();
  private readonly attachments = new Map<string, DeviceAttachmentRecord>();

  async putMessage(r: DeviceMessageRecord): Promise<void> {
    this.messages.set(r.id, { ...r });
  }
  async getMessage(id: string): Promise<DeviceMessageRecord | null> {
    const r = this.messages.get(id);
    return r ? { ...r } : null;
  }
  async listMessages(conversationId: string): Promise<DeviceMessageRecord[]> {
    const out: DeviceMessageRecord[] = [];
    for (const r of this.messages.values()) {
      if (r.conversationId === conversationId) out.push({ ...r });
    }
    out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return out;
  }
  async deleteMessage(id: string): Promise<void> {
    this.messages.delete(id);
  }
  async putAttachment(r: DeviceAttachmentRecord): Promise<void> {
    this.attachments.set(r.id, { ...r, bytes: r.bytes.slice(0) });
  }
  async getAttachment(id: string): Promise<DeviceAttachmentRecord | null> {
    const r = this.attachments.get(id);
    return r ? { ...r, bytes: r.bytes.slice(0) } : null;
  }
  async deleteAttachment(id: string): Promise<void> {
    this.attachments.delete(id);
  }
}

// ---------------------------------------------------------------------------
// IndexedDB implementation — only works in a browser context.
// ---------------------------------------------------------------------------
const DB_NAME = 'nex-device';
const DB_VERSION = 1;
const STORE_MESSAGES = 'messages';
const STORE_ATTACHMENTS = 'attachments';

function hasIDB(): boolean {
  return typeof globalThis !== 'undefined' && typeof (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIDB()) {
      reject(new Error('indexeddb_unavailable'));
      return;
    }
    const req = (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
        const s = db.createObjectStore(STORE_MESSAGES, { keyPath: 'id' });
        s.createIndex('conversationId', 'conversationId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        db.createObjectStore(STORE_ATTACHMENTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb_open_failed'));
  });
}

function run<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const r = op(store);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('idb_op_failed'));
  });
}

export class IndexedDeviceStore implements DeviceStore {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private db(): Promise<IDBDatabase> {
    if (!this.dbPromise) this.dbPromise = openDb();
    return this.dbPromise;
  }

  async putMessage(r: DeviceMessageRecord): Promise<void> {
    const db = await this.db();
    await run<IDBValidKey>(db, STORE_MESSAGES, 'readwrite', (s) => s.put(r));
  }
  async getMessage(id: string): Promise<DeviceMessageRecord | null> {
    const db = await this.db();
    const r = await run<DeviceMessageRecord | undefined>(db, STORE_MESSAGES, 'readonly', (s) => s.get(id) as IDBRequest<DeviceMessageRecord | undefined>);
    return r ?? null;
  }
  async listMessages(conversationId: string): Promise<DeviceMessageRecord[]> {
    const db = await this.db();
    const results = await new Promise<DeviceMessageRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MESSAGES, 'readonly');
      const store = tx.objectStore(STORE_MESSAGES);
      const idx = store.index('conversationId');
      const req = idx.getAll(conversationId);
      req.onsuccess = () => resolve(req.result as DeviceMessageRecord[]);
      req.onerror = () => reject(req.error ?? new Error('idb_list_failed'));
    });
    results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return results;
  }
  async deleteMessage(id: string): Promise<void> {
    const db = await this.db();
    await run<undefined>(db, STORE_MESSAGES, 'readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
  }
  async putAttachment(r: DeviceAttachmentRecord): Promise<void> {
    const db = await this.db();
    await run<IDBValidKey>(db, STORE_ATTACHMENTS, 'readwrite', (s) => s.put(r));
  }
  async getAttachment(id: string): Promise<DeviceAttachmentRecord | null> {
    const db = await this.db();
    const r = await run<DeviceAttachmentRecord | undefined>(db, STORE_ATTACHMENTS, 'readonly', (s) => s.get(id) as IDBRequest<DeviceAttachmentRecord | undefined>);
    return r ?? null;
  }
  async deleteAttachment(id: string): Promise<void> {
    const db = await this.db();
    await run<undefined>(db, STORE_ATTACHMENTS, 'readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
  }
}

/**
 * Factory. Picks IndexedDB in the browser, in-memory elsewhere. Callers
 * that want to force a specific implementation (e.g. tests) pass one
 * directly.
 */
export function createDeviceStore(): DeviceStore {
  return hasIDB() ? new IndexedDeviceStore() : new InMemoryDeviceStore();
}
