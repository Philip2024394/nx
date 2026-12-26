/**
 * NEX Chat — network transport contract.
 *
 * The chat engine sits on top of a `DeviceStore` for device-local
 * persistence (survives refresh), and on top of a `NetworkTransport`
 * for the optional over-the-wire step. Swapping transports is the
 * explicit seam where NEX chat flips from "local-only demo" to a
 * server-backed implementation.
 *
 * Today two concrete transports are provided:
 *
 *   • `LocalOnlyTransport` — never attempts a network write. Messages
 *     stay in state 'saved' on the device. This is the honest default
 *     for demo surfaces where no NexUser session is involved. It does
 *     NOT lie about delivery.
 *
 *   • `MessagesApiTransport` — posts to the existing `/api/messages`
 *     route. Honest reporting:
 *       - HTTP 2xx         → `accepted`  (server mediator stored it;
 *                                         recipient-side receipt is
 *                                         NOT implied).
 *       - HTTP 4xx/5xx     → `failed`
 *       - fetch threw       → `offline`
 *     This transport is NOT yet used by the demo chat (the demo has
 *     no NexUser session to sign for it) but it exists so routes
 *     under a real session can adopt the engine without a rewrite.
 *
 * Any new transport (Supabase Realtime, a future server-authoritative
 * mediator, etc.) implements `NetworkTransport` and slots in cleanly.
 */

export type TransportResult =
  | { kind: 'accepted'; serverMessageId: string }
  | { kind: 'failed'; reason: string }
  | { kind: 'offline'; reason: string }
  /**
   * Local-only transports report `local-only`; the engine leaves the
   * device record in state 'saved'. This is distinct from 'offline',
   * which implies a transport attempt that failed to reach a network.
   */
  | { kind: 'local-only' };

export interface TransportSendInput {
  /**
   * Caller-generated idempotency key. The engine uses this as the
   * device-local record id so that a replay of the same send call
   * does not create two rows.
   */
  clientMessageId: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  /**
   * Optional attachment metadata. The transport itself does NOT upload
   * blobs today — /api/messages rejects attachments with HTTP 413. The
   * field is here so a future transport can accept it without changing
   * the engine contract.
   */
  attachment?: {
    name: string;
    mimeType: string;
    sizeBytes: number;
  };
}

export interface NetworkTransport {
  readonly kind: 'local-only' | 'messages-api';
  send(input: TransportSendInput): Promise<TransportResult>;
}

/** A transport that never leaves the device. Honest by default. */
export class LocalOnlyTransport implements NetworkTransport {
  readonly kind = 'local-only' as const;
  async send(_input: TransportSendInput): Promise<TransportResult> {
    return { kind: 'local-only' };
  }
}

/**
 * Transport that targets the existing `/api/messages` route.
 *
 * Reservations:
 *   - The current route rejects attachment payloads with HTTP 413; this
 *     transport surfaces that as `failed` with a stable reason, not as
 *     silent drop.
 *   - The current route is backed by the JSON store (`data/store.json`),
 *     which is NOT a durable or transactional server. The HTTP-2xx
 *     reply therefore maps to `accepted`, NEVER to `delivered`.
 */
export class MessagesApiTransport implements NetworkTransport {
  readonly kind = 'messages-api' as const;
  private readonly ownerUserId: string;
  constructor(ownerUserId: string) {
    this.ownerUserId = ownerUserId;
  }

  async send(input: TransportSendInput): Promise<TransportResult> {
    if (input.attachment) {
      // /api/messages rejects attachment payloads. Be honest instead
      // of pretending to have uploaded.
      return {
        kind: 'failed',
        reason: 'attachments_not_supported_by_messages_api',
      };
    }
    let res: Response;
    try {
      res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          ownerUserId: this.ownerUserId,
          body: input.body,
        }),
      });
    } catch (e) {
      return { kind: 'offline', reason: describeError(e) };
    }
    if (!res.ok) {
      return { kind: 'failed', reason: `http_${res.status}` };
    }
    let serverMessageId = '';
    try {
      const data = (await res.json()) as { message?: { id?: string } };
      serverMessageId = data?.message?.id ?? '';
    } catch {
      // Honest: we got a 2xx but couldn't parse a server id. Treat as
      // accepted but with an empty server id — the device record keeps
      // the client id.
    }
    return { kind: 'accepted', serverMessageId };
  }
}

function describeError(e: unknown): string {
  if (e instanceof Error) return e.name === 'AbortError' ? 'aborted' : 'fetch_threw';
  return 'fetch_threw';
}
