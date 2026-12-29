/**
 * Durable recovery — Cloudflare Durable Objects storage backing.
 *
 * Fulfils the `DurableRecoveryStore` contract against the per-DO
 * persistent `state.storage` API. One DO per recipient (same keyspace
 * the `NexChatMailbox` worker uses for the 60s relay buffer), with a
 * SEPARATE key prefix `dur:` so the 60s sweep cannot touch durable
 * rows.
 *
 * Status (2026-12-29).
 *
 *   • Compile-time types only on the Next.js origin. The DO worker
 *     (`workers/nex-chat-mailbox.ts`) imports this file as part of the
 *     Worker bundle via wrangler.
 *   • Wrangler-side DO binding is `NEX_CHAT_DO`; this adapter is
 *     invoked from inside the DO class and is scoped to that DO's
 *     own storage.
 *
 * Invariants.
 *
 *   • `persist` stamps server-controlled `persistedAtMs` (never trust
 *     the sender's clock). Duplicate id for the same recipient is a
 *     no-op — do NOT refresh the expiry, otherwise a sender could
 *     indefinitely extend retention by re-publishing.
 *   • `replayFor` returns only unacked, unexpired rows, sorted by
 *     `sentAtClientIso`.
 *   • `ack` REMOVES the row (not flags).
 *   • `sweep` drops rows past the 7-day watermark; idempotent.
 *
 * The 60s short-lived relay buffer (`buf:` prefix in the worker) and
 * this 7-day durable store (`dur:` prefix) are independent — a sweep
 * of one MUST NOT delete rows under the other prefix.
 */
import type { RelayEnvelope } from '../relay/index.ts';
import {
  stampExpiry,
  type DurableEnvelopeRow,
  type DurableRecoveryStore,
} from './index.ts';

export const DURABLE_RECOVERY_KEY_PREFIX = 'dur:';

/**
 * Subset of the Cloudflare Workers DurableObjectStorage interface this
 * adapter touches. Deliberately duplicated from
 * `workers/nex-chat-mailbox.ts` so this file can be typechecked by
 * Next.js tsconfig without pulling `@cloudflare/workers-types`.
 */
export interface DurableRecoveryStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  list<T = unknown>(options?: {
    prefix?: string;
    reverse?: boolean;
    limit?: number;
  }): Promise<Map<string, T>>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(keys: string | string[]): Promise<boolean | number>;
}

export interface DoStorageDurableRecoveryStoreOptions {
  /**
   * Clock injection. Defaults to `Date.now`. Exposed so tests can wire
   * this adapter against a mock storage with a mock clock.
   */
  now?: () => number;
}

interface StoredRow {
  envelope: RelayEnvelope;
  persistedAtMs: number;
  expiresAtMs: number;
}

export class DoStorageDurableRecoveryStore implements DurableRecoveryStore {
  private readonly storage: DurableRecoveryStorage;
  private readonly now: () => number;

  constructor(
    storage: DurableRecoveryStorage,
    opts: DoStorageDurableRecoveryStoreOptions = {},
  ) {
    this.storage = storage;
    this.now = opts.now ?? Date.now;
  }

  async persist(envelope: RelayEnvelope): Promise<DurableEnvelopeRow> {
    if (!envelope.recipientUserId) {
      throw new Error('recipient_required');
    }
    if (!envelope.id) {
      throw new Error('envelope_id_required');
    }

    const key = DURABLE_RECOVERY_KEY_PREFIX + envelope.id;
    const nowMs = this.now();

    // Idempotency on (recipient, envelopeId). The DO itself is keyed
    // per recipient, so `envelope.id` alone is unique within this
    // DO's storage. A duplicate publish of the same id within the
    // retention window returns the ORIGINAL row — the sender cannot
    // extend retention by republishing.
    const existing = await this.storage.get<StoredRow>(key);
    if (existing && existing.expiresAtMs > nowMs) {
      return {
        envelope: existing.envelope,
        persistedAtMs: existing.persistedAtMs,
        expiresAtMs: existing.expiresAtMs,
      };
    }

    const persistedAtMs = nowMs;
    const expiresAtMs = stampExpiry(persistedAtMs);
    const row: StoredRow = { envelope, persistedAtMs, expiresAtMs };
    await this.storage.put<StoredRow>(key, row);
    return { envelope, persistedAtMs, expiresAtMs };
  }

  async replayFor(_recipientUserId: string): Promise<DurableEnvelopeRow[]> {
    // The DO is addressed per-recipient so the storage is already
    // scoped. `recipientUserId` is kept for interface parity (and so
    // a cross-recipient DurableRecoveryStore could also share this
    // code path).
    const nowMs = this.now();
    const m = await this.storage.list<StoredRow>({
      prefix: DURABLE_RECOVERY_KEY_PREFIX,
    });
    const live: DurableEnvelopeRow[] = [];
    for (const row of m.values()) {
      if (row.expiresAtMs > nowMs) {
        live.push({
          envelope: row.envelope,
          persistedAtMs: row.persistedAtMs,
          expiresAtMs: row.expiresAtMs,
        });
      }
    }
    live.sort((a, b) =>
      a.envelope.sentAtClientIso.localeCompare(b.envelope.sentAtClientIso),
    );
    return live;
  }

  async ack(_recipientUserId: string, envelopeId: string): Promise<void> {
    if (!envelopeId) return;
    await this.storage.delete(DURABLE_RECOVERY_KEY_PREFIX + envelopeId);
  }

  async sweep(nowMs: number): Promise<number> {
    const m = await this.storage.list<StoredRow>({
      prefix: DURABLE_RECOVERY_KEY_PREFIX,
    });
    const expired: string[] = [];
    for (const [k, v] of m) {
      if (v.expiresAtMs <= nowMs) expired.push(k);
    }
    if (expired.length === 0) return 0;
    await this.storage.delete(expired);
    return expired.length;
  }

  async countFor(_recipientUserId: string): Promise<number> {
    const nowMs = this.now();
    const m = await this.storage.list<StoredRow>({
      prefix: DURABLE_RECOVERY_KEY_PREFIX,
    });
    let n = 0;
    for (const row of m.values()) {
      if (row.expiresAtMs > nowMs) n += 1;
    }
    return n;
  }
}
