/**
 * Durable recovery — in-memory reference implementation.
 *
 * This is the DeviceStore-style in-memory contract-filler: usable by
 * tests and local dev, NOT a production backing. A Node restart drops
 * every row, so this implementation would VIOLATE the 7-day retention
 * promise if deployed. Production must bind either Cloudflare Durable
 * Objects persistent storage or a Supabase table — each with its own
 * owner authorisation and migration review.
 *
 * Invariants upheld:
 *   • `persist` stamps server-controlled time (not sender-supplied).
 *   • `replayFor` returns only unacked, unexpired rows, in
 *     `sentAtClientIso` order.
 *   • `ack` REMOVES the row — a reconnect after ack never replays it.
 *   • `sweep` drops expired rows, idempotent.
 *   • Per-recipient / per-envelope-id dedup on persist — a duplicate
 *     publish of the same envelope id is a no-op.
 */
import type { RelayEnvelope } from '../relay/index.ts';
import {
  stampExpiry,
  type DurableEnvelopeRow,
  type DurableRecoveryStore,
} from './index.ts';

interface Row {
  envelope: RelayEnvelope;
  persistedAtMs: number;
  expiresAtMs: number;
}

export interface InMemoryDurableRecoveryStoreOptions {
  /**
   * Clock injection for deterministic tests. Defaults to `Date.now`.
   */
  now?: () => number;
}

export class InMemoryDurableRecoveryStore implements DurableRecoveryStore {
  private readonly rowsByRecipient = new Map<string, Map<string, Row>>();
  private readonly now: () => number;

  constructor(opts: InMemoryDurableRecoveryStoreOptions = {}) {
    this.now = opts.now ?? Date.now;
  }

  async persist(envelope: RelayEnvelope): Promise<DurableEnvelopeRow> {
    if (!envelope.recipientUserId) {
      throw new Error('recipient_required');
    }
    if (!envelope.id) {
      throw new Error('envelope_id_required');
    }
    const persistedAtMs = this.now();
    const expiresAtMs = stampExpiry(persistedAtMs);

    const byId = this.getOrCreateBucket(envelope.recipientUserId);
    const existing = byId.get(envelope.id);
    // Idempotency: a duplicate persist of the same envelope id for
    // the same recipient while still unacked and unexpired is a
    // no-op. Return the existing row so the caller sees the original
    // deadline (not a refreshed one — that would let a sender
    // repeatedly extend retention).
    if (existing && existing.expiresAtMs > persistedAtMs) {
      return {
        envelope: existing.envelope,
        persistedAtMs: existing.persistedAtMs,
        expiresAtMs: existing.expiresAtMs,
      };
    }

    const row: Row = { envelope, persistedAtMs, expiresAtMs };
    byId.set(envelope.id, row);
    return { envelope, persistedAtMs, expiresAtMs };
  }

  async replayFor(recipientUserId: string): Promise<DurableEnvelopeRow[]> {
    const byId = this.rowsByRecipient.get(recipientUserId);
    if (!byId) return [];
    const nowMs = this.now();
    const live: DurableEnvelopeRow[] = [];
    for (const row of byId.values()) {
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

  async ack(recipientUserId: string, envelopeId: string): Promise<void> {
    const byId = this.rowsByRecipient.get(recipientUserId);
    if (!byId) return;
    byId.delete(envelopeId);
    if (byId.size === 0) {
      this.rowsByRecipient.delete(recipientUserId);
    }
  }

  async sweep(nowMs: number): Promise<number> {
    let swept = 0;
    for (const [recipient, byId] of this.rowsByRecipient.entries()) {
      for (const [id, row] of byId.entries()) {
        if (row.expiresAtMs <= nowMs) {
          byId.delete(id);
          swept += 1;
        }
      }
      if (byId.size === 0) {
        this.rowsByRecipient.delete(recipient);
      }
    }
    return swept;
  }

  async countFor(recipientUserId: string): Promise<number> {
    const byId = this.rowsByRecipient.get(recipientUserId);
    if (!byId) return 0;
    const nowMs = this.now();
    let n = 0;
    for (const row of byId.values()) {
      if (row.expiresAtMs > nowMs) n += 1;
    }
    return n;
  }

  private getOrCreateBucket(recipientUserId: string): Map<string, Row> {
    const existing = this.rowsByRecipient.get(recipientUserId);
    if (existing) return existing;
    const bucket = new Map<string, Row>();
    this.rowsByRecipient.set(recipientUserId, bucket);
    return bucket;
  }
}
