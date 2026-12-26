/**
 * NEX Chat Messaging Engine.
 *
 * ONE engine serves every conversation kind the shared NEX chat
 * supports (personal, hire, and any future kind). The engine is
 * conversation-kind-agnostic — it does not know or care whether a
 * descriptor carries a Hire brief. Hire-specific chrome (pinned
 * brief, payment safety notice) lives in the UI layer and keys off
 * `ConversationDescriptor.kind`.
 *
 * The engine composes three pieces:
 *
 *   1. `DeviceStore`     — IndexedDB (browser) or in-memory (tests /
 *                          SSR). Provides durability across refresh.
 *   2. `DeviceMessages`  — a repo over the store that already enforces
 *                          the honest delivery-state transitions
 *                          (saved → sending → accepted|failed|offline,
 *                          with 'delivered' RESERVED for a transport
 *                          that proves recipient-side receipt).
 *   3. `NetworkTransport` — the optional over-the-wire step. See
 *                          `./transport.ts` for the two concrete
 *                          transports and their honest reporting.
 *
 * What the engine adds on top of the repo:
 *
 *   • Observer pattern — React components subscribe and get notified
 *     when messages for a conversation change.
 *   • Send pipeline — mint id, save locally FIRST, then transition
 *     through sending → accepted|failed|offline based on transport
 *     result. The device record is never dropped on failure — this
 *     matches the owner directive about retry semantics.
 *   • Idempotency — the client message id is BOTH the device record
 *     key AND the idempotency key passed to the transport. Replaying
 *     the same send upserts the same row.
 *   • Seeding — some conversation entry points (Hire advertised,
 *     Hire custom) need to prime the thread with an opener + reply.
 *     `seedConversation` writes them only if the conversation is
 *     empty on the device, so a refresh does not duplicate seeds.
 *
 * Non-goals (honest):
 *   • Real-time pub/sub. The engine has NO subscription channel to a
 *     server; a future RealtimeTransport can be added behind the same
 *     interface without changing callers.
 *   • Cross-device history. The engine persists on THIS device only.
 *     Logout / different device = different data until a server-backed
 *     transport is wired. The UI must not claim otherwise.
 *   • Durable server storage. The engine does not create or own any
 *     server record. That is the transport's business, and both
 *     shipped transports today either do nothing on the wire or hit
 *     a JSON-backed demo route.
 */
import { createDeviceMessages, type DeviceMessages } from '../device/messages.ts';
import type {
  DeviceMessageRecord,
  DeviceStore,
} from '../device/idb.ts';
import type { NetworkTransport } from './transport.ts';
import { LocalOnlyTransport } from './transport.ts';

export type EngineListener = (messages: DeviceMessageRecord[]) => void;

export interface SeedMessage {
  /** Stable id for this seed. If a message with this id already exists
   *  on the device, seeding is a no-op (so refresh is idempotent). */
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  /** How the seed should be labelled on the device. Openers sent by
   *  the current user go in as 'saved' (never actually sent anywhere);
   *  synthetic incoming replies go in as 'accepted' via server-echo
   *  path so the UI treats them as inbound. */
  origin: 'outgoing-saved' | 'incoming-accepted';
}

export interface SendInput {
  conversationId: string;
  senderUserId: string;
  body: string;
  /** Optional attachment metadata. Blobs are stored via
   *  DeviceMessages.saveOutgoing; the transport currently cannot
   *  upload them. */
  attachment?: {
    name: string;
    mimeType: string;
    bytes: ArrayBuffer;
  };
  /** Idempotency key. When omitted the engine mints one. Reusing the
   *  same key makes the save a no-op for a row that already exists. */
  clientMessageId?: string;
}

export interface MessagingEngine {
  /** Load all messages for a conversation from the device. */
  list(conversationId: string): Promise<DeviceMessageRecord[]>;
  /** Subscribe to change events for a conversation. Returns an
   *  unsubscribe function. Fires once immediately with the current
   *  snapshot so the caller doesn't have to call `list` separately. */
  subscribe(conversationId: string, listener: EngineListener): () => void;
  /** Send a message. The device record is written BEFORE the
   *  transport attempt, so a crash mid-send does not lose the body. */
  send(input: SendInput): Promise<DeviceMessageRecord>;
  /** Retry a prior failed or offline message. The device row is
   *  kept; only its delivery state is updated. */
  retry(id: string): Promise<DeviceMessageRecord | null>;
  /** Seed openers / synthetic replies. Idempotent — if the seed id
   *  already exists on the device, the write is skipped. */
  seedConversation(conversationId: string, seeds: SeedMessage[]): Promise<void>;
  /** Access to the underlying repo for advanced callers (e.g. UI
   *  that wants attachment bytes). */
  readonly repo: DeviceMessages;
  readonly transport: NetworkTransport;
}

function mintId(): string {
  // Matches the device-repo mint scheme so the engine and repo agree
  // on id shape even without importing a generator.
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `dl_${t}_${r}`;
}

export function createMessagingEngine(
  store: DeviceStore,
  transport: NetworkTransport = new LocalOnlyTransport(),
): MessagingEngine {
  const repo = createDeviceMessages(store);
  const listeners = new Map<string, Set<EngineListener>>();

  async function publish(conversationId: string): Promise<void> {
    const set = listeners.get(conversationId);
    if (!set || set.size === 0) return;
    const snapshot = await repo.listByConversation(conversationId);
    for (const l of set) {
      try {
        l(snapshot);
      } catch {
        /* a bad listener must not break others */
      }
    }
  }

  function subscribe(conversationId: string, listener: EngineListener): () => void {
    let set = listeners.get(conversationId);
    if (!set) {
      set = new Set();
      listeners.set(conversationId, set);
    }
    set.add(listener);
    // Fire once immediately with the current snapshot. The caller gets
    // a consistent initial state without a second round-trip.
    void repo.listByConversation(conversationId).then((snapshot) => {
      try {
        listener(snapshot);
      } catch {
        /* ignore */
      }
    });
    return () => {
      const s = listeners.get(conversationId);
      if (!s) return;
      s.delete(listener);
      if (s.size === 0) listeners.delete(conversationId);
    };
  }

  return {
    repo,
    transport,

    list(conversationId) {
      return repo.listByConversation(conversationId);
    },

    subscribe,

    async send(input): Promise<DeviceMessageRecord> {
      const clientMessageId = input.clientMessageId ?? mintId();
      const { record } = await repo.saveOutgoing({
        id: clientMessageId,
        conversationId: input.conversationId,
        senderUserId: input.senderUserId,
        body: input.body,
        attachment: input.attachment,
      });
      await publish(input.conversationId);

      // Attempt the transport. The device record is already durable,
      // so any failure below is a state transition, never a loss.
      await repo.markSending(record.id);
      await publish(input.conversationId);

      const result = await transport.send({
        clientMessageId,
        conversationId: input.conversationId,
        senderUserId: input.senderUserId,
        body: input.body,
        attachment: input.attachment
          ? {
              name: input.attachment.name,
              mimeType: input.attachment.mimeType,
              sizeBytes: input.attachment.bytes.byteLength,
            }
          : undefined,
      });

      let final: DeviceMessageRecord | null;
      switch (result.kind) {
        case 'accepted':
          final = await repo.markAccepted(record.id, result.serverMessageId);
          break;
        case 'failed':
          final = await repo.markFailed(record.id, result.reason);
          break;
        case 'offline':
          final = await repo.markOffline(record.id, result.reason);
          break;
        case 'local-only':
          // The transport never touched a network. The message is
          // durable on this device; its honest state is 'saved'
          // ("never left the device"), NOT 'offline' (which implies a
          // transport attempt that failed to reach a network).
          final = await repo.getById(record.id);
          if (final) {
            final = {
              ...final,
              deliveryState: 'saved',
              failureReason: undefined,
            };
            await store.putMessage(final);
          }
          break;
      }
      await publish(input.conversationId);
      return final ?? record;
    },

    async retry(id): Promise<DeviceMessageRecord | null> {
      const current = await repo.getById(id);
      if (!current) return null;
      // Only re-try messages that are honestly stuck. 'accepted' or
      // 'delivered' rows should never be re-sent.
      if (current.deliveryState !== 'failed' && current.deliveryState !== 'offline') {
        return current;
      }
      await repo.markSending(id);
      await publish(current.conversationId);
      const result = await transport.send({
        clientMessageId: id,
        conversationId: current.conversationId,
        senderUserId: current.senderUserId,
        body: current.body,
      });
      let final: DeviceMessageRecord | null;
      switch (result.kind) {
        case 'accepted':
          final = await repo.markAccepted(id, result.serverMessageId);
          break;
        case 'failed':
          final = await repo.markFailed(id, result.reason);
          break;
        case 'offline':
          final = await repo.markOffline(id, result.reason);
          break;
        case 'local-only':
          final = await repo.getById(id);
          if (final) {
            final = { ...final, deliveryState: 'saved', failureReason: undefined };
            await store.putMessage(final);
          }
          break;
      }
      await publish(current.conversationId);
      return final;
    },

    async seedConversation(conversationId, seeds): Promise<void> {
      if (seeds.length === 0) return;
      let wrote = false;
      for (const s of seeds) {
        const existing = await repo.getById(s.id);
        if (existing) continue;
        if (s.origin === 'outgoing-saved') {
          await repo.saveOutgoing({
            id: s.id,
            conversationId,
            senderUserId: s.senderUserId,
            body: s.body,
            createdAt: s.createdAt,
          });
        } else {
          // Incoming synthetic (e.g. demo auto-reply) — the record
          // represents a message received from the counterparty. Use
          // saveFromServer so it is keyed under `srv_` and marked
          // 'accepted' (NOT 'delivered' — we have no proof of
          // recipient-side receipt because there is no recipient here).
          await repo.saveFromServer({
            serverMessageId: s.id,
            conversationId,
            senderUserId: s.senderUserId,
            body: s.body,
            createdAt: s.createdAt,
          });
        }
        wrote = true;
      }
      if (wrote) await publish(conversationId);
    },
  };
}
