/**
 * Device-local messages — the domain layer that sits on top of
 * `DeviceStore` and implements the owner directive:
 *
 *   "Free personal message content must not be permanently stored on
 *    NEX servers."
 *
 * This module is the source of truth for the sender's view of a
 * conversation. The server JSON mock is tolerated today as a
 * transitional mediator (so the recipient can see messages while a
 * real transport is still being designed), but the device record is
 * what survives a browser refresh and what the UI renders first.
 *
 * Design notes:
 *   - The module is pure logic over `DeviceStore`. Routes and
 *     components receive a `DeviceStore` and pass it in; tests inject
 *     `InMemoryDeviceStore`.
 *   - No `window`, no `fetch`, no React. Delivery is driven by the
 *     caller — this module just records the state transitions it is
 *     told about.
 *   - Delivery states never silently promote themselves. `saved` only
 *     becomes `delivered` if the caller explicitly reports a
 *     successful transport.
 *   - Attachments are stored as raw `ArrayBuffer`. Nothing in this
 *     module encodes bytes to base64 — base64 is a server-JSON
 *     concession, not a device-storage concern.
 */
import type {
  DeliveryState,
  DeviceAttachmentRecord,
  DeviceMessageRecord,
  DeviceStore,
} from './idb.ts';

export interface OutgoingDraft {
  conversationId: string;
  senderUserId: string;
  body: string;
  /**
   * Optional attachment bytes. Stored in the attachments object store
   * as raw bytes; the message row carries only an `attachmentId`.
   */
  attachment?: {
    name: string;
    mimeType: string;
    bytes: ArrayBuffer;
  };
  /**
   * The caller may supply an id (e.g. to echo a server-assigned id
   * when back-filling from a legacy server read). If omitted, a new
   * id is minted. Ids are URL-safe strings — callers must not rely
   * on them being UUIDs.
   */
  id?: string;
  /**
   * Optional explicit timestamp. If omitted, `now()` is used.
   */
  createdAt?: string;
}

/**
 * Minimal id generator. This file is pure TS and runs in Node tests,
 * so we avoid `crypto.randomUUID` (not available in every Node
 * runtime we target) and use a time-based + random suffix. Collision
 * probability is negligible for a single device.
 */
function mintId(): string {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `dl_${t}_${r}`;
}

export interface SaveOutgoingResult {
  record: DeviceMessageRecord;
}

export interface DeviceMessages {
  /**
   * Save an outgoing draft to the device BEFORE any transport
   * attempt. The returned record is in state `'saved'` — the caller
   * is responsible for promoting it via `markSending` / `markDelivered`
   * / `markFailed` / `markOffline` as the transport proceeds.
   */
  saveOutgoing(draft: OutgoingDraft): Promise<SaveOutgoingResult>;

  /**
   * Save a message observed from the transitional server mediator
   * (so the sender's refresh sees a complete history even for
   * messages sent from another device). Server-observed messages are
   * stored with `deliveryState: 'accepted'` — the server mediator
   * holds them, but we have no evidence the recipient has opened or
   * read them. A caller that has an authoritative recipient-side
   * `readAt` may promote the record separately; this entry point
   * never fabricates one.
   */
  saveFromServer(input: {
    serverMessageId: string;
    conversationId: string;
    senderUserId: string;
    body: string;
    createdAt: string;
  }): Promise<DeviceMessageRecord>;

  markSending(id: string): Promise<DeviceMessageRecord | null>;
  /**
   * Record that the transport mediator (the server JSON mock today)
   * accepted the message. This DOES NOT claim recipient-side delivery.
   */
  markAccepted(id: string, serverMessageId?: string): Promise<DeviceMessageRecord | null>;
  /**
   * RESERVED for a future transport that returns a true recipient-side
   * acknowledgement. The current build has no automatic caller for
   * this — HTTP-2xx replies go through `markAccepted`.
   */
  markDelivered(id: string, serverMessageId?: string): Promise<DeviceMessageRecord | null>;
  markFailed(id: string, reason?: string): Promise<DeviceMessageRecord | null>;
  markOffline(id: string, reason?: string): Promise<DeviceMessageRecord | null>;

  listByConversation(conversationId: string): Promise<DeviceMessageRecord[]>;
  getById(id: string): Promise<DeviceMessageRecord | null>;
  deleteById(id: string): Promise<void>;

  /**
   * Retrieve attachment bytes. Returns `null` when the attachment
   * has been deleted or the message has no attachment pointer.
   */
  getAttachment(attachmentId: string): Promise<DeviceAttachmentRecord | null>;
}

/**
 * Union a device-local message list with a server-observed list such
 * that the device record wins when both share a `serverMessageId`.
 * The union is deduplicated and sorted by `createdAt` ascending.
 *
 * Exposed as a pure helper so the UI (which does the actual fetch)
 * and the tests share one source of truth for merge semantics.
 */
export interface ServerMessageEcho {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
}

export interface UnifiedMessage {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  deliveryState: DeliveryState;
  source: 'device' | 'server';
  attachmentId?: string;
}

export function unionDeviceAndServer(
  device: DeviceMessageRecord[],
  server: ServerMessageEcho[],
): UnifiedMessage[] {
  const out = new Map<string, UnifiedMessage>();

  // Server messages first. These become the baseline — they were
  // accepted by the transitional server mediator. `readAt` (when the
  // server reports it) is the authoritative signal for actual
  // recipient-side viewing and is carried through separately; the
  // delivery state itself stays at the honest 'accepted' until a
  // future transport proves recipient-side delivery.
  for (const s of server) {
    out.set(s.id, {
      id: s.id,
      conversationId: s.conversationId,
      senderUserId: s.senderUserId,
      body: s.body,
      createdAt: s.createdAt,
      readAt: s.readAt ?? null,
      deliveryState: 'accepted',
      source: 'server',
    });
  }

  // Device messages override. If a device record carries a
  // `serverMessageId` matching a server row, the device row replaces
  // the server row in-place to preserve its state (e.g. `failed`).
  for (const d of device) {
    const key = d.serverMessageId ?? d.id;
    out.set(key, {
      id: key,
      conversationId: d.conversationId,
      senderUserId: d.senderUserId,
      body: d.body,
      createdAt: d.createdAt,
      readAt: null,
      deliveryState: d.deliveryState ?? 'saved',
      source: 'device',
      attachmentId: d.attachmentId,
    });
  }

  return Array.from(out.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

/**
 * Create a `DeviceMessages` repo bound to a given `DeviceStore`.
 * Keeping this as a factory (rather than a class) lets us swap the
 * store cleanly in tests without a mocking library.
 */
export function createDeviceMessages(store: DeviceStore): DeviceMessages {
  async function update(
    id: string,
    patch: Partial<Omit<DeviceMessageRecord, 'id'>>,
  ): Promise<DeviceMessageRecord | null> {
    const current = await store.getMessage(id);
    if (!current) return null;
    const next: DeviceMessageRecord = { ...current, ...patch };
    await store.putMessage(next);
    return next;
  }

  return {
    async saveOutgoing(draft: OutgoingDraft): Promise<SaveOutgoingResult> {
      const id = draft.id ?? mintId();
      const createdAt = draft.createdAt ?? new Date().toISOString();

      let attachmentId: string | undefined;
      if (draft.attachment) {
        attachmentId = `att_${id}`;
        // Defensive copy so the caller cannot mutate the stored bytes.
        const bytes = draft.attachment.bytes.slice(0);
        const rec: DeviceAttachmentRecord = {
          id: attachmentId,
          messageId: id,
          name: draft.attachment.name,
          mimeType: draft.attachment.mimeType,
          size: draft.attachment.bytes.byteLength,
          bytes,
        };
        await store.putAttachment(rec);
      }

      const record: DeviceMessageRecord = {
        id,
        conversationId: draft.conversationId,
        senderUserId: draft.senderUserId,
        body: draft.body,
        createdAt,
        attachmentId,
        deliveryState: 'saved',
      };
      await store.putMessage(record);
      return { record };
    },

    async saveFromServer(input): Promise<DeviceMessageRecord> {
      const record: DeviceMessageRecord = {
        id: `srv_${input.serverMessageId}`,
        conversationId: input.conversationId,
        senderUserId: input.senderUserId,
        body: input.body,
        createdAt: input.createdAt,
        // Server mediator accepted and stored; recipient-side receipt
        // is not implied. Honest default = 'accepted'.
        deliveryState: 'accepted',
        serverMessageId: input.serverMessageId,
      };
      await store.putMessage(record);
      return record;
    },

    markSending(id) {
      return update(id, { deliveryState: 'sending', failureReason: undefined });
    },
    markAccepted(id, serverMessageId) {
      return update(id, {
        deliveryState: 'accepted',
        serverMessageId,
        failureReason: undefined,
      });
    },
    markDelivered(id, serverMessageId) {
      return update(id, {
        deliveryState: 'delivered',
        serverMessageId,
        failureReason: undefined,
      });
    },
    markFailed(id, reason) {
      return update(id, { deliveryState: 'failed', failureReason: reason });
    },
    markOffline(id, reason) {
      return update(id, { deliveryState: 'offline', failureReason: reason });
    },

    listByConversation(conversationId) {
      return store.listMessages(conversationId);
    },
    getById(id) {
      return store.getMessage(id);
    },
    async deleteById(id) {
      // Delete the message row AND any attachment it owns. Reading
      // the row first keeps the attachment lifecycle honest — we
      // never orphan bytes in the attachments store.
      const existing = await store.getMessage(id);
      await store.deleteMessage(id);
      if (existing?.attachmentId) {
        await store.deleteAttachment(existing.attachmentId);
      }
    },
    getAttachment(attachmentId) {
      return store.getAttachment(attachmentId);
    },
  };
}
