/**
 * NX free-tier chat — client-side transport + subscription.
 *
 * `RelayTransport` implements the `NetworkTransport` contract against
 * `POST /api/chat/relay`. The engine never knows it is talking to the
 * relay versus the Supabase-backed `/api/messages` — the choice is made
 * by the `TierAwareTransport` wrapper based on the resolved tier.
 *
 * Responsibilities:
 *   • Encrypt plaintext through the per-conversation `EnvelopeCodec`
 *     before leaving the device.
 *   • Attach the sender-generated client message id so recipient dedup
 *     works across reconnection.
 *   • Report honest TransportResult kinds (never fake delivered state).
 *
 * The sibling `RelaySubscriber` opens the SSE stream for incoming
 * envelopes, handles reconnect with exponential backoff, dedupes on
 * envelope id, and calls `ack` once the recipient has persisted locally.
 */
import type {
  NetworkTransport,
  TransportResult,
  TransportSendInput,
} from './transport.ts';
import { IdentityCodec, type EnvelopeCodec } from './relay-crypto.ts';

export type Tier = 'free' | 'paid';

export interface TierSnapshot {
  tier: Tier;
  userId: string | null;
  /**
   * 'authoritative'          — verified against Supabase subscriptions.
   * 'cache'                  — read from users.tier because the
   *                            authoritative query was unavailable;
   *                            safe for reads but NOT safe for
   *                            destructive paid-only decisions.
   * 'default-anonymous'      — no userId (anonymous caller). Safe to
   *                            route as free.
   * 'default-no-admin'       — no admin binding (local dev). Safe to
   *                            route as free.
   * 'default-lookup-failed'  — admin IS bound but both subscription
   *                            and cache reads errored. NOT safe to
   *                            downgrade silently; callers must treat
   *                            this as fail-closed.
   */
  source?:
    | 'authoritative'
    | 'cache'
    | 'default-anonymous'
    | 'default-no-admin'
    | 'default-lookup-failed';
}

export interface CodecProvider {
  /**
   * Returns the codec used to encrypt/decrypt envelopes for the given
   * conversation. The provider owns the key material; the transport
   * only consumes the codec.
   */
  codecFor(conversationId: string): Promise<EnvelopeCodec>;
}

/**
 * Default codec provider — hands out an IdentityCodec (base64 only).
 * Use this in dev / until a key-exchange flow is wired. Swap for a
 * real provider in production.
 */
export class DevCodecProvider implements CodecProvider {
  private readonly codec = new IdentityCodec();
  async codecFor(_conversationId: string): Promise<EnvelopeCodec> {
    return this.codec;
  }
}

export interface RelayTransportOptions {
  /** Target user id — the other side of the conversation. */
  recipientUserId: string;
  /** Codec provider for ciphertext wrapping. */
  codecProvider: CodecProvider;
  /** Override for the API base (tests only). */
  fetchImpl?: typeof fetch;
  endpoint?: string;
}

export class RelayTransport implements NetworkTransport {
  readonly kind = 'messages-api' as const; // Honest TransportResult kind
  private readonly recipientUserId: string;
  private readonly codecProvider: CodecProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly endpoint: string;

  constructor(opts: RelayTransportOptions) {
    this.recipientUserId = opts.recipientUserId;
    this.codecProvider = opts.codecProvider;
    this.fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
    this.endpoint = opts.endpoint ?? '/api/chat/relay';
  }

  async send(input: TransportSendInput): Promise<TransportResult> {
    if (input.attachment) {
      // Free-tier media goes device-to-device over WebRTC, not through
      // the relay. Reject here rather than silently drop.
      return {
        kind: 'failed',
        reason: 'attachments_not_supported_on_free_relay',
      };
    }
    let codec: EnvelopeCodec;
    try {
      codec = await this.codecProvider.codecFor(input.conversationId);
    } catch (e) {
      return { kind: 'failed', reason: describeError(e) };
    }
    let ciphertext: string;
    try {
      ciphertext = await codec.encode(input.body);
    } catch (e) {
      return { kind: 'failed', reason: `encode_failed:${describeError(e)}` };
    }

    const envelope = {
      id: input.clientMessageId,
      recipientUserId: this.recipientUserId,
      ciphertext,
      sentAtClientIso: new Date().toISOString(),
      kind: 'message' as const,
    };

    let res: Response;
    try {
      res = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(envelope),
      });
    } catch (e) {
      return { kind: 'offline', reason: describeError(e) };
    }
    if (!res.ok) {
      return { kind: 'failed', reason: `http_${res.status}` };
    }
    // Relay publish returns 202 with an optional bufferedUntilIso. We
    // report as `accepted` — delivered-at-recipient is only confirmed
    // when the recipient's device ACKs over SSE.
    return { kind: 'accepted', serverMessageId: input.clientMessageId };
  }
}

// ── Subscription ────────────────────────────────────────────────────

export interface IncomingEnvelope {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  ciphertext: string;
  sentAtClientIso: string;
  kind?: 'message' | 'typing' | 'ack';
}

export interface IncomingMessage {
  envelopeId: string;
  senderUserId: string;
  recipientUserId: string;
  body: string;
  sentAtClientIso: string;
  kind: 'message' | 'typing' | 'ack';
}

export interface RelaySubscriberOptions {
  codecProvider: CodecProvider;
  /**
   * Resolve the conversation id for a given incoming envelope so the
   * correct codec is picked. Default: concatenates sorted user ids so
   * both parties agree on a stable id without server hints.
   */
  conversationIdFor?: (env: IncomingEnvelope) => string;
  /** Called with each decoded message. */
  onMessage: (msg: IncomingMessage) => void | Promise<void>;
  /** Optional notice sink for lifecycle events. */
  onStatus?: (
    status:
      | { kind: 'open' }
      | { kind: 'closed' }
      | { kind: 'error'; detail: string }
      | { kind: 'reconnecting'; attempt: number; delayMs: number },
  ) => void;
  /** Fetch override (tests). */
  fetchImpl?: typeof fetch;
  endpoint?: string;
  ackEndpoint?: string;
  /** Initial reconnect delay (ms). Doubled on each failure up to max. */
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  /** TTL-ish window during which duplicate envelope ids are suppressed. */
  dedupWindowMs?: number;
}

function defaultConversationIdFor(env: IncomingEnvelope): string {
  const pair = [env.senderUserId, env.recipientUserId].sort();
  return `relay:${pair[0]}:${pair[1]}`;
}

export class RelaySubscriber {
  private readonly opts: Required<Omit<
    RelaySubscriberOptions,
    'onStatus' | 'conversationIdFor'
  >> & Pick<RelaySubscriberOptions, 'onStatus' | 'conversationIdFor'>;
  private controller: AbortController | null = null;
  private running = false;
  private attempt = 0;
  private seen = new Map<string, number>(); // envelope id → first-seen ms

  constructor(options: RelaySubscriberOptions) {
    this.opts = {
      conversationIdFor: options.conversationIdFor ?? defaultConversationIdFor,
      fetchImpl: options.fetchImpl ?? fetch.bind(globalThis),
      endpoint: options.endpoint ?? '/api/chat/relay',
      ackEndpoint: options.ackEndpoint ?? '/api/chat/relay/ack',
      initialBackoffMs: options.initialBackoffMs ?? 1000,
      maxBackoffMs: options.maxBackoffMs ?? 30_000,
      dedupWindowMs: options.dedupWindowMs ?? 10 * 60_000,
      codecProvider: options.codecProvider,
      onMessage: options.onMessage,
      onStatus: options.onStatus,
    };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.loop();
  }

  stop(): void {
    this.running = false;
    this.controller?.abort();
    this.controller = null;
  }

  private async loop(): Promise<void> {
    while (this.running) {
      try {
        await this.connectOnce();
      } catch (e) {
        this.opts.onStatus?.({ kind: 'error', detail: describeError(e) });
      }
      if (!this.running) break;
      this.attempt += 1;
      const delay = Math.min(
        this.opts.maxBackoffMs,
        this.opts.initialBackoffMs * Math.pow(2, Math.min(this.attempt, 6)),
      );
      this.opts.onStatus?.({
        kind: 'reconnecting',
        attempt: this.attempt,
        delayMs: delay,
      });
      await sleep(delay);
    }
    this.opts.onStatus?.({ kind: 'closed' });
  }

  private async connectOnce(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    const res = await this.opts.fetchImpl(this.opts.endpoint, {
      method: 'GET',
      headers: { accept: 'text/event-stream' },
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`relay_stream_http_${res.status}`);
    }
    this.attempt = 0; // reset backoff on successful open
    this.opts.onStatus?.({ kind: 'open' });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (this.running) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += decoder.decode(value, { stream: true });
      let idx = buf.indexOf('\n\n');
      while (idx >= 0) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        await this.handleFrame(frame);
        idx = buf.indexOf('\n\n');
      }
    }
  }

  private async handleFrame(frame: string): Promise<void> {
    const dataLine = frame
      .split('\n')
      .find((l) => l.startsWith('data: '));
    if (!dataLine) return; // keepalive / comment
    const json = dataLine.slice(6);
    let env: IncomingEnvelope;
    try {
      env = JSON.parse(json) as IncomingEnvelope;
    } catch {
      return;
    }
    if (!env.id || !env.senderUserId || !env.ciphertext) return;

    // Dedup within the configured window — mitigates replay across a
    // reconnection that re-plays buffered messages.
    this.gcSeen();
    if (this.seen.has(env.id)) {
      // Still ack so the server stops holding it.
      await this.ack(env.id);
      return;
    }
    this.seen.set(env.id, Date.now());

    const conversationId = this.opts.conversationIdFor!(env);
    let codec: EnvelopeCodec;
    try {
      codec = await this.opts.codecProvider.codecFor(conversationId);
    } catch {
      return;
    }
    let plaintext: string;
    try {
      plaintext = await codec.decode(env.ciphertext);
    } catch (e) {
      this.opts.onStatus?.({
        kind: 'error',
        detail: `decode_failed:${describeError(e)}`,
      });
      return;
    }
    await this.opts.onMessage({
      envelopeId: env.id,
      senderUserId: env.senderUserId,
      recipientUserId: env.recipientUserId,
      body: plaintext,
      sentAtClientIso: env.sentAtClientIso,
      kind: env.kind ?? 'message',
    });
    await this.ack(env.id);
  }

  private async ack(envelopeId: string): Promise<void> {
    try {
      await this.opts.fetchImpl(this.opts.ackEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ envelopeId }),
      });
    } catch {
      // Ack is best-effort; the envelope will either TTL out or be
      // replayed on next reconnect (where our dedup will drop it).
    }
  }

  private gcSeen(): void {
    const cutoff = Date.now() - this.opts.dedupWindowMs;
    for (const [id, ts] of this.seen) {
      if (ts < cutoff) this.seen.delete(id);
    }
  }
}

// ── TierAwareTransport ──────────────────────────────────────────────

export interface TierAwareTransportOptions {
  getTier: () => Promise<TierSnapshot>;
  paidTransport: NetworkTransport;
  freeTransport: NetworkTransport;
}

/**
 * Picks the correct underlying transport per-send based on the current
 * resolved tier. The gate is re-checked on every send — a user who
 * upgrades mid-session flips to the paid transport without a page
 * reload. The server remains the authority: a client that lies about
 * its tier will be rejected at the endpoint.
 *
 * FAIL-CLOSED on tier lookup failure
 * ----------------------------------
 * If `getTier()` throws, this transport MUST NOT silently route a paid
 * user's message through the free relay (which would store ciphertext
 * only ephemerally and never persist to Supabase). Instead it returns a
 * `failed` TransportResult so the engine surfaces the problem honestly
 * and the client can retry after the tier endpoint recovers. The user
 * can override this safety with `lastKnownTier` — e.g. an app that
 * cached 'paid' on a previous successful fetch may choose to continue
 * using the paid transport during a brief outage.
 */
export interface TierAwareTransportOptionsStrict
  extends TierAwareTransportOptions {
  /**
   * Hint from recent successful getTier() calls. If supplied AND the
   * current lookup fails, the transport continues on `lastKnownTier`
   * rather than returning `failed`. Call sites that want strict fail-
   * closed behaviour omit this.
   */
  lastKnownTier?: () => Tier | null;
}

export class TierAwareTransport implements NetworkTransport {
  readonly kind = 'messages-api' as const;
  private readonly getTier: () => Promise<TierSnapshot>;
  private readonly paid: NetworkTransport;
  private readonly free: NetworkTransport;
  private readonly lastKnownTier?: () => Tier | null;
  constructor(opts: TierAwareTransportOptionsStrict) {
    this.getTier = opts.getTier;
    this.paid = opts.paidTransport;
    this.free = opts.freeTransport;
    this.lastKnownTier = opts.lastKnownTier;
  }
  async send(input: TransportSendInput): Promise<TransportResult> {
    let snap: TierSnapshot | null = null;
    try {
      snap = await this.getTier();
    } catch (e) {
      // Fail-closed: a paid user whose tier lookup fails must not be
      // silently routed to the free relay. Return a `failed` result so
      // the engine surfaces this — the message stays in state 'saved'
      // on the device and the caller can retry when the tier endpoint
      // recovers.
      const fallback = this.lastKnownTier?.() ?? null;
      if (fallback === 'paid') {
        return this.paid.send(input);
      }
      if (fallback === 'free') {
        return this.free.send(input);
      }
      return {
        kind: 'failed',
        reason: `tier_lookup_failed:${describeError(e)}`,
      };
    }
    // `default-lookup-failed` means the admin WAS bound but both the
    // authoritative and cache reads errored — the true tier is unknown
    // and we must fail closed to avoid silently routing a paid user
    // through the free relay. `default-anonymous` and `default-no-admin`
    // are safe because they imply there is no paid identity to protect.
    if (snap.source === 'default-lookup-failed') {
      const fallback = this.lastKnownTier?.() ?? null;
      if (fallback === 'paid') return this.paid.send(input);
      if (fallback === 'free') return this.free.send(input);
      return {
        kind: 'failed',
        reason: 'tier_lookup_failed:default-lookup-failed',
      };
    }
    const transport = snap.tier === 'paid' ? this.paid : this.free;
    return transport.send(input);
  }
}

// ── utils ───────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function describeError(e: unknown): string {
  if (e instanceof Error) {
    return e.name === 'AbortError' ? 'aborted' : e.message || 'error';
  }
  return 'error';
}
