/**
 * NX chat relay — owner-sealed 2026-12-28.
 *
 * Abstract interface for free-tier private chat delivery. The server
 * acts as a SHORT-LIVED encrypted buffer, not a permanent store. The
 * sender's device encrypts messages end-to-end; the server holds them
 * only until the recipient's device acknowledges delivery or the TTL
 * expires, whichever comes first.
 *
 * Implementations:
 *   • `local.ts`   — in-process Map, suitable for `next dev` and local
 *                    Playwright runs. Zero infra dependency.
 *   • `durable.ts` — Cloudflare Durable Objects + WebSockets, the
 *                    production transport (owner-sealed decision
 *                    2026-12-28). Fulfils the same interface so a
 *                    deployment switch only changes which module is
 *                    bound.
 *
 * Paid users never touch this relay. Their messages persist to Supabase
 * via `src/lib/chat/transactional.ts`. The tier gate at the route layer
 * is the authority.
 *
 * TTL
 * ---
 * Undelivered messages are discarded after `RELAY_TTL_SECONDS` (default
 * 60s, configurable per environment). This is a design constraint, not
 * a bug: free users accept that chat is best-effort and that their
 * canonical history lives on their device.
 */
export const RELAY_TTL_SECONDS = Number(
  process.env.NEX_CHAT_RELAY_TTL_SECONDS ?? '60',
) || 60;

/**
 * An encrypted envelope as produced by the sender's device. The server
 * never decrypts or inspects the body; only the metadata is read.
 */
export interface RelayEnvelope {
  /** Sender-generated client-side ID (used for idempotency / dedup on
   *  recipient device). UUID or ULID. */
  id: string;
  /** Sender user id. The server verifies this against the session. */
  senderUserId: string;
  /** Recipient user id. The server routes by this. */
  recipientUserId: string;
  /** Opaque encrypted payload (base64 or binary-safe). Server never
   *  reads. */
  ciphertext: string;
  /** Sender wall-clock, for UI ordering only. Server does not trust
   *  for authorisation. */
  sentAtClientIso: string;
  /** Optional: envelope-level content kind (so the recipient knows
   *  what to decode as: 'message' | 'typing' | 'ack'). This is NOT
   *  message content — it is a routing hint. */
  kind?: 'message' | 'typing' | 'ack';
}

/**
 * Status returned by a publish call.
 */
export type PublishResult =
  | { ok: true; delivered: boolean; bufferedUntilIso?: string }
  | { ok: false; error: 'rate_limited' | 'unauthorized' | 'relay_unavailable' };

/**
 * The relay contract. Implementations must be safe under concurrent
 * callers.
 */
export interface ChatRelay {
  /**
   * Publish an envelope for delivery. If the recipient has an active
   * stream, the envelope is forwarded immediately and `delivered:true`.
   * Otherwise it is buffered up to `RELAY_TTL_SECONDS` and
   * `delivered:false` is returned with a `bufferedUntilIso` deadline.
   */
  publish(envelope: RelayEnvelope): Promise<PublishResult>;

  /**
   * Subscribe to envelopes addressed to `recipientUserId`. Returns an
   * async iterable; the caller streams envelopes into the HTTP response
   * (SSE or WebSocket). The iterable completes when the caller aborts.
   */
  subscribe(recipientUserId: string, signal: AbortSignal): AsyncIterable<RelayEnvelope>;

  /**
   * Acknowledge receipt of `envelopeId` by `recipientUserId`. Removes
   * the envelope from the server buffer (if still present). The
   * canonical copy is already on the recipient's device.
   */
  acknowledge(recipientUserId: string, envelopeId: string): Promise<void>;
}

/**
 * Resolve which relay implementation is active. In local dev / CI we
 * use the in-process relay. In production (bound to Cloudflare Worker
 * + Durable Objects), we use the DO-backed relay. The runtime decision
 * must happen at module load to keep the hot path allocation-free.
 */
let cached: ChatRelay | null = null;

export async function getChatRelay(): Promise<ChatRelay> {
  if (cached) return cached;
  // Cloudflare Worker runtime sets globalThis.caches and exposes a
  // Durable Objects namespace. Prefer the DO relay there; fall back to
  // the in-process relay for `next dev` and tests.
  const hasDurable =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as Record<string, unknown>).NEX_CHAT_DO !== 'undefined';

  if (hasDurable) {
    const mod = await import('./durable');
    cached = new mod.DurableObjectRelay();
    return cached;
  }
  const mod = await import('./local');
  cached = new mod.LocalRelay();
  return cached;
}
