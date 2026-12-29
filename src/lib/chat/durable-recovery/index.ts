/**
 * Friends Chat — durable recovery layer (M-9).
 *
 * Owner-decided 2026-12-29: this layer is SEPARATE from the
 * short-lived relay buffer (`src/lib/chat/relay/*`, TTL seconds, 60s
 * default). Do NOT read this file as a replacement for the relay
 * timer; they serve different jobs:
 *
 *   • Relay timer (RELAY_TTL_SECONDS, ~60s) — "the server is briefly
 *     holding this envelope until the recipient's open socket drains
 *     it, or until a sub-minute buffer window expires". It is a
 *     transport implementation detail; it is NOT durable recovery.
 *
 *   • Durable recovery (this layer, 7 days) — "a device that was
 *     offline for hours or days can come back and replay every
 *     envelope it was supposed to have received, until the device
 *     explicitly acknowledges each one". It is the recovery
 *     guarantee Friends Chat requires for gate 3 beyond the relay
 *     buffer.
 *
 * Status.
 *
 *   • Interface + reference in-memory store are defined here.
 *   • No production backing store is chosen or wired (Durable Objects
 *     storage, Supabase table, etc. are explicit follow-ons).
 *   • The chat route (`/api/chat/relay` POST / GET / ack) is NOT
 *     wired to this layer. Wiring requires its own owner
 *     authorisation — this file is design + reference only.
 *   • §D-II.1 gate 3 "offline-then-online test" currently asserts the
 *     relay buffer path only (see `d-ii-gates.test.ts`). When the
 *     relay route is wired to this layer, the gate-3 skip for
 *     "TTL-exceeded notification" needs to be revisited: durable
 *     recovery recasts the question from "sender notified of
 *     expiry" to "message retained for the retention window and
 *     replayed on reconnect; sender notified only when the retention
 *     window itself lapses without recipient ack".
 *
 * Retention.
 *
 *   `DURABLE_RECOVERY_RETENTION_DAYS = 7`. Fixed by owner spec. Do NOT
 *   turn this into a per-deployment env var — the Friends Chat
 *   acceptance criteria are a product promise, not an ops knob. If the
 *   number ever changes, change it in the artifact first.
 *
 * Boundaries this layer does NOT cross.
 *
 *   • It does NOT decrypt. Envelopes are opaque in this store, same
 *     as in the ephemeral relay. The server still cannot read.
 *   • It is NOT a sync engine. It persists envelopes server-side
 *     long enough for the recipient's device to catch up; it is not
 *     the device-side durable store (`src/lib/device/idb.ts`) which
 *     owns the recipient's canonical history after ack.
 *   • It does NOT delete on the relay timer. The 60s relay timer and
 *     the 7-day durable retention are independent. A relay-layer
 *     sweep MUST NOT touch durable rows.
 */

import type { RelayEnvelope } from '../relay/index.ts';

/**
 * Fixed retention — 7 days from durable persist. Owner-spec per M-9.
 * Not an env var. A rolled-off durable row is unrecoverable; the
 * sender's device still has the canonical copy per the free-tier
 * architecture, but the recipient's chance to catch up via server
 * replay has lapsed.
 */
export const DURABLE_RECOVERY_RETENTION_DAYS = 7;

/**
 * Convenience — retention in milliseconds, computed from
 * `DURABLE_RECOVERY_RETENTION_DAYS`. Exposed so backing stores can
 * stamp `expiresAt` without duplicating the constant.
 */
export const DURABLE_RECOVERY_RETENTION_MS =
  DURABLE_RECOVERY_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/**
 * A durable envelope row. The envelope ciphertext is the same opaque
 * payload the relay layer carries; what this layer adds is a persisted
 * `expiresAt` and an ack flag.
 */
export interface DurableEnvelopeRow {
  /** The envelope as produced by the sender's device. Opaque. */
  envelope: RelayEnvelope;
  /**
   * Wall-clock at the time of durable persist. Set by the store, NOT
   * by the caller — a sender-supplied value would allow a backdated
   * row to extend retention past 7 days.
   */
  persistedAtMs: number;
  /**
   * `persistedAtMs + DURABLE_RECOVERY_RETENTION_MS`. The store sweeps
   * rows past this watermark.
   */
  expiresAtMs: number;
  /**
   * True once the recipient's device has acknowledged receipt via
   * `ack()`. Acked rows are REMOVED (not just flagged). The field
   * exists only on in-flight snapshots the store may emit for
   * diagnostics; a live row in the store is unacked by invariant.
   */
  ackedAtMs?: number;
}

/**
 * The durable-recovery store contract. A backing implementation may be
 * in-memory (tests + dev), Durable Objects persistent storage
 * (production candidate), or a Supabase table. Any backing MUST
 * uphold:
 *
 *   • Persisted at server-controlled time.
 *   • Replay EVERY unacked, unexpired row addressed to the recipient.
 *   • Ack REMOVES the row. A subsequent reconnect MUST NOT re-emit.
 *   • Sweep drops rows past `expiresAtMs`. Sweep is idempotent.
 *   • Concurrent persist + replay + ack are safe.
 */
export interface DurableRecoveryStore {
  /**
   * Persist an envelope for durable recovery. The store stamps the
   * persist time and returns the row so the caller can see the
   * deadline. If an envelope with the same `envelope.id` for the same
   * recipient already exists AND is unacked AND unexpired, the store
   * is a no-op (idempotent on envelope id).
   */
  persist(envelope: RelayEnvelope): Promise<DurableEnvelopeRow>;

  /**
   * Return every unacked, unexpired row for the given recipient, in
   * `sentAtClientIso` order. Called when a device reconnects. The
   * caller streams these to the device transport; the store does NOT
   * mark them acked — the device must ack once it has written each
   * envelope to its local store.
   */
  replayFor(recipientUserId: string): Promise<DurableEnvelopeRow[]>;

  /**
   * Mark an envelope as acknowledged by its recipient and REMOVE it
   * from the store. Idempotent — ack of an already-removed or
   * never-stored envelope is a no-op (the device replay path can
   * ack duplicates safely).
   */
  ack(recipientUserId: string, envelopeId: string): Promise<void>;

  /**
   * Remove every row whose `expiresAtMs` is less than or equal to
   * `nowMs`. Idempotent. Returns the number of rows swept — mostly
   * for test observability. A backing store with a native TTL (DO
   * storage alarm, Supabase row TTL) may choose to no-op this method
   * and rely on its native sweep.
   */
  sweep(nowMs: number): Promise<number>;

  /**
   * Diagnostic — return the count of live (unacked, unexpired) rows
   * for the recipient. Not a hot-path call; used by tests and
   * observability. A backing store may choose a cheap approximation.
   */
  countFor(recipientUserId: string): Promise<number>;
}

/**
 * Helper — stamp a row's expiry at the right watermark. Backing
 * implementations call this so the retention arithmetic lives in one
 * place.
 */
export function stampExpiry(persistedAtMs: number): number {
  return persistedAtMs + DURABLE_RECOVERY_RETENTION_MS;
}
