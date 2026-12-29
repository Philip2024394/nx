/**
 * In-process chat relay — dev / test only.
 *
 * Implements the ChatRelay interface with a per-recipient mailbox held
 * in a Map on the Node.js process. Messages expire after RELAY_TTL_SECONDS.
 *
 * NOT for production: the mailbox is lost on process restart and does
 * not span multiple Worker instances. Production uses Durable Objects
 * (see `./durable.ts`) under the same interface.
 *
 * Durable recovery (M-9) wiring
 * -----------------------------
 * In addition to the short-lived (60s) relay mailbox, the LocalRelay
 * composes an `InMemoryDurableRecoveryStore` (7-day retention) so that
 * the in-process path upholds the same contract the production DO path
 * must uphold: a device that reconnects after hours/days replays every
 * unacked envelope addressed to it, and `acknowledge()` REMOVES the
 * durable row. The two layers are independent — the 60s relay timer
 * does NOT touch durable rows and vice versa. Only `kind === 'message'`
 * (or absent `kind`) is persisted durably; `'typing'` / `'ack'`
 * envelopes are transient and never replayed.
 */
import {
  RELAY_TTL_SECONDS,
  type ChatRelay,
  type PublishResult,
  type RelayEnvelope,
} from './index.ts';
import { InMemoryDurableRecoveryStore } from '../durable-recovery/memory.ts';
import type { DurableRecoveryStore } from '../durable-recovery/index.ts';

interface Mailbox {
  waiters: Array<(env: RelayEnvelope) => void>;
  pending: Array<{ envelope: RelayEnvelope; expiresAt: number }>;
}

// Hoisted to globalThis so Next.js HMR does not drop state between
// recompilations during `next dev`. Pattern mirrors live/store.ts.
const g = globalThis as unknown as {
  __nex_chat_relay_mailboxes__?: Map<string, Mailbox>;
  __nex_chat_relay_durable__?: DurableRecoveryStore;
};
if (!g.__nex_chat_relay_mailboxes__) {
  g.__nex_chat_relay_mailboxes__ = new Map();
}
if (!g.__nex_chat_relay_durable__) {
  g.__nex_chat_relay_durable__ = new InMemoryDurableRecoveryStore();
}
const mailboxes = g.__nex_chat_relay_mailboxes__;

// Dynamic accessor — the durable store reference MUST be looked up at
// call time, not captured at module load. `__unsafe_resetMailboxes`
// swaps the globalThis binding; if this were a `const` the swap would
// not be visible inside publish/subscribe/acknowledge after a test
// reset.
function durableStore(): DurableRecoveryStore {
  return g.__nex_chat_relay_durable__!;
}

function mailboxFor(userId: string): Mailbox {
  const existing = mailboxes.get(userId);
  if (existing) return existing;
  const m: Mailbox = { waiters: [], pending: [] };
  mailboxes.set(userId, m);
  return m;
}

function sweepExpired(m: Mailbox): void {
  const now = Date.now();
  m.pending = m.pending.filter((p) => p.expiresAt > now);
}

function isDurableKind(envelope: RelayEnvelope): boolean {
  // Durable recovery only applies to content messages. Typing
  // indicators and acks are transient routing hints that must not
  // replay on reconnect.
  return envelope.kind === undefined || envelope.kind === 'message';
}

export class LocalRelay implements ChatRelay {
  async publish(envelope: RelayEnvelope): Promise<PublishResult> {
    if (!envelope.recipientUserId) {
      return { ok: false, error: 'unauthorized' };
    }

    // Durable recovery persist happens BEFORE live delivery: a crash
    // between the fan-out and the durable write would leave the
    // envelope undeliverable on reconnect. Persist first, deliver
    // second. The call is idempotent on (recipient, envelopeId) so a
    // retry caused by a publish-time error does not double-insert.
    if (isDurableKind(envelope) && envelope.id) {
      try {
        await durableStore().persist(envelope);
      } catch {
        // Durable persist failure must not block ephemeral relay
        // delivery — the device-side still has the canonical copy.
      }
    }

    const m = mailboxFor(envelope.recipientUserId);

    // Deliver to the first active waiter if any.
    const waiter = m.waiters.shift();
    if (waiter) {
      try {
        waiter(envelope);
        return { ok: true, delivered: true };
      } catch {
        // waiter died — fall through to buffer
      }
    }

    // No waiter → buffer with TTL.
    const expiresAt = Date.now() + RELAY_TTL_SECONDS * 1000;
    m.pending.push({ envelope, expiresAt });
    return {
      ok: true,
      delivered: false,
      bufferedUntilIso: new Date(expiresAt).toISOString(),
    };
  }

  async *subscribe(
    recipientUserId: string,
    signal: AbortSignal,
  ): AsyncIterable<RelayEnvelope> {
    if (!recipientUserId) return;
    const m = mailboxFor(recipientUserId);

    // Flush durable recovery rows FIRST (sentAtClientIso order). This
    // is the gate-3 behaviour: a device that was offline past the 60s
    // relay timer still catches up on reconnect, provided the row is
    // within the 7-day retention window and unacked. The durable
    // iteration intentionally runs before the short-lived pending
    // flush because the durable store is the stronger guarantee.
    try {
      const rows = await durableStore().replayFor(recipientUserId);
      for (const row of rows) {
        if (signal.aborted) return;
        yield row.envelope;
      }
    } catch {
      // A durable-store failure must not prevent the live stream from
      // attaching — fall through to the short-lived flush.
    }

    // Flush any buffered, unexpired short-lived envelopes next. There
    // may be overlap with durable rows for envelopes published just
    // now; the recipient device is responsible for envelope-id dedup
    // on its local store (see relay-client.ts).
    sweepExpired(m);
    while (m.pending.length > 0) {
      const next = m.pending.shift();
      if (next) yield next.envelope;
    }

    // Then stream new messages until the caller aborts.
    while (!signal.aborted) {
      const env = await new Promise<RelayEnvelope | 'abort'>((resolve) => {
        const push = (e: RelayEnvelope) => {
          signal.removeEventListener('abort', onAbort);
          resolve(e);
        };
        const onAbort = () => {
          const i = m.waiters.indexOf(push);
          if (i >= 0) m.waiters.splice(i, 1);
          resolve('abort');
        };
        m.waiters.push(push);
        signal.addEventListener('abort', onAbort, { once: true });
      });
      if (env === 'abort') return;
      yield env;
    }
  }

  async acknowledge(recipientUserId: string, envelopeId: string): Promise<void> {
    // Remove from the short-lived buffer so a reconnect does not
    // double-deliver via the pending path.
    const m = mailboxes.get(recipientUserId);
    if (m) {
      m.pending = m.pending.filter((p) => p.envelope.id !== envelopeId);
    }
    // Remove from the durable recovery store so a reconnect past the
    // 60s window also does not replay this envelope. Ack of an
    // unknown id is idempotent.
    try {
      await durableStore().ack(recipientUserId, envelopeId);
    } catch {
      // Treat durable ack failure as transient — the device may
      // retry; a subsequent replay is idempotent on the device.
    }
  }
}

// Exported for tests.
export function __unsafe_resetMailboxes(): void {
  mailboxes.clear();
  // Rebuild the durable store so tests start from a clean slate.
  // Production never calls this — it is a test-only hook alongside
  // the mailboxes reset.
  g.__nex_chat_relay_durable__ = new InMemoryDurableRecoveryStore();
}

/**
 * Test-only helper — clear only the short-lived (60s) pending mailbox
 * for the recipient, leaving the durable recovery store intact. Used
 * to simulate "the 60s relay timer has elapsed" without having to
 * wait real time or override RELAY_TTL_SECONDS. The durable store
 * continues to hold the envelope for the full 7-day retention.
 *
 * This is the exact state gate 3 cares about: after the short-lived
 * window elapses, a reconnecting device still receives the envelope
 * via durable replay.
 */
export function __unsafe_dropShortLivedPendingFor(recipientUserId: string): void {
  const m = mailboxes.get(recipientUserId);
  if (!m) return;
  m.pending = [];
}

/**
 * Test-only accessor for the in-process durable recovery store. Allows
 * suites to assert "the envelope is still persisted for 7 days after
 * the 60s relay timer sweeps". Production paths resolve the durable
 * store via `getChatRelay()` + the implementation's internal binding;
 * this accessor must not be used outside tests.
 */
export function __unsafe_getLocalDurableStore(): DurableRecoveryStore {
  return g.__nex_chat_relay_durable__!;
}
