/**
 * NexChatMailbox — Cloudflare Durable Object class for per-recipient
 * private chat delivery (owner-sealed two-tier architecture, 2026-12-28).
 *
 * One DO instance per recipient user id. Receives publishes over
 * `fetch()` from the Next.js origin, and fans them out to a single
 * attached WebSocket (the recipient's device SSE/WebSocket connection
 * proxied through the Worker).
 *
 * Durability
 * ----------
 * Buffered envelopes are mirrored into `state.storage`. Worker eviction,
 * DO restart, or temporary disconnect does NOT lose messages. Alarms
 * sweep expired envelopes at the TTL boundary.
 *
 * TTL
 * ---
 * Default 60s (configurable via env.NEX_CHAT_RELAY_TTL_SECONDS). After
 * the window, a buffered envelope is dropped and will NOT be redelivered
 * even if the recipient reconnects — the sender's device remains the
 * canonical history source.
 *
 * Replay / dedup
 * --------------
 * The DO dedupes on `envelope.id` within a 10-minute window so that a
 * publisher retrying after a transient 5xx cannot cause the recipient
 * to see two copies. The client subscriber also dedupes
 * (src/lib/chat/relay-client.ts) — belt-and-braces.
 *
 * Signature of fetch URLs (routed by DurableObjectRelay in the origin):
 *   POST /publish          body: RelayEnvelope
 *   GET  /subscribe        upgrade: text/event-stream  (server-sent)
 *   GET  /subscribe-ws     upgrade: websocket          (bidi)
 *   POST /ack              body: { envelopeId }
 *   POST /flush            body: {}  (owner purge, admin only)
 *
 * This file is TYPES-ONLY at the Next.js layer. Cloudflare Workers
 * compiles it as part of the Worker bundle via wrangler; wire-up lives
 * in wrangler.toml under `[[durable_objects.bindings]]` (block appended
 * in this change — not applied until "approve deploy").
 */

// ── Types from Cloudflare Workers runtime ───────────────────────────
//
// Only the methods this DO actually uses — we deliberately avoid
// depending on `@cloudflare/workers-types` here so the code can be
// typechecked by the Next.js tsconfig without additional deps. The
// Worker build injects the real types at bundle time.

interface DOStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  list<T = unknown>(options?: {
    prefix?: string;
    reverse?: boolean;
    limit?: number;
  }): Promise<Map<string, T>>;
  put<T = unknown>(entries: Record<string, T>): Promise<void>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(keys: string | string[]): Promise<boolean | number>;
  deleteAll(): Promise<void>;
  setAlarm(scheduledTimeMs: number): Promise<void>;
  getAlarm(): Promise<number | null>;
}

interface DOState {
  storage: DOStorage;
  waitUntil(promise: Promise<unknown>): void;
  acceptWebSocket?(ws: WebSocket, tags?: string[]): void;
}

interface Env {
  NEX_CHAT_RELAY_TTL_SECONDS?: string;
}

// ── Envelope shape — mirrors src/lib/chat/relay/index.ts ────────────

export interface RelayEnvelope {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  ciphertext: string;
  sentAtClientIso: string;
  kind?: 'message' | 'typing' | 'ack';
}

interface BufferedEnvelope {
  envelope: RelayEnvelope;
  expiresAtMs: number;
}

interface SeenEntry {
  firstSeenMs: number;
}

const BUF_PREFIX = 'buf:';   // buf:<envelopeId> → BufferedEnvelope
const SEEN_PREFIX = 'seen:'; // seen:<envelopeId> → SeenEntry
const DUR_PREFIX = 'dur:';   // dur:<envelopeId> → DurableRow (M-9, 7d retention)
const DEDUP_WINDOW_MS = 10 * 60_000;
// Durable recovery retention — owner-sealed 7 days, M-9. Independent
// of the 60s relay buffer under `buf:`. A sweep of one prefix MUST
// NOT touch the other.
const DURABLE_RECOVERY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

interface DurableRow {
  envelope: RelayEnvelope;
  persistedAtMs: number;
  expiresAtMs: number;
}

export class NexChatMailbox {
  private readonly state: DOState;
  private readonly ttlSeconds: number;
  private subscribers = new Set<WebSocket>();

  constructor(state: DOState, env: Env) {
    this.state = state;
    const n = Number(env.NEX_CHAT_RELAY_TTL_SECONDS ?? '60');
    this.ttlSeconds = Number.isFinite(n) && n > 0 ? n : 60;
    void this.scheduleSweep();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === 'POST' && url.pathname === '/publish') {
        return this.handlePublish(request);
      }
      if (request.method === 'GET' && url.pathname === '/subscribe') {
        return this.handleSubscribeSSE();
      }
      if (request.method === 'GET' && url.pathname === '/subscribe-ws') {
        return this.handleSubscribeWS(request);
      }
      if (request.method === 'POST' && url.pathname === '/ack') {
        return this.handleAck(request);
      }
      if (request.method === 'POST' && url.pathname === '/flush') {
        return this.handleFlush();
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json(
        { error: 'do_internal', detail: (e as Error)?.message ?? String(e) },
        500,
      );
    }
  }

  // ── publish ───────────────────────────────────────────────────────

  private async handlePublish(request: Request): Promise<Response> {
    const envelope = (await request.json()) as RelayEnvelope;
    if (
      !envelope ||
      typeof envelope.id !== 'string' ||
      typeof envelope.recipientUserId !== 'string' ||
      typeof envelope.senderUserId !== 'string' ||
      typeof envelope.ciphertext !== 'string'
    ) {
      return json({ ok: false, error: 'invalid_envelope' }, 400);
    }

    // Dedup inside the window.
    const seen = await this.state.storage.get<SeenEntry>(
      SEEN_PREFIX + envelope.id,
    );
    if (seen) {
      return json({ ok: true, delivered: false, deduped: true }, 200);
    }
    await this.state.storage.put<SeenEntry>(SEEN_PREFIX + envelope.id, {
      firstSeenMs: Date.now(),
    });

    // Durable recovery (M-9) persist. Independent of the 60s relay
    // buffer below — a reconnect past the relay TTL but within the
    // 7-day durable retention window must still replay this
    // envelope. Only content messages are persisted durably; typing
    // and ack frames stay transient. Idempotent on envelope.id: a
    // duplicate publish within retention returns the existing row
    // and MUST NOT refresh the expiry (would let a sender extend
    // retention indefinitely).
    if (envelope.kind === undefined || envelope.kind === 'message') {
      const existingDur = await this.state.storage.get<DurableRow>(
        DUR_PREFIX + envelope.id,
      );
      const nowMs = Date.now();
      if (!existingDur || existingDur.expiresAtMs <= nowMs) {
        const persistedAtMs = nowMs;
        const durRow: DurableRow = {
          envelope,
          persistedAtMs,
          expiresAtMs: persistedAtMs + DURABLE_RECOVERY_RETENTION_MS,
        };
        await this.state.storage.put<DurableRow>(
          DUR_PREFIX + envelope.id,
          durRow,
        );
      }
    }

    // Live fan-out if any subscriber is attached.
    if (this.subscribers.size > 0) {
      const frame = JSON.stringify(envelope);
      const dead: WebSocket[] = [];
      for (const ws of this.subscribers) {
        try {
          ws.send(frame);
        } catch {
          dead.push(ws);
        }
      }
      for (const ws of dead) this.subscribers.delete(ws);
      // Even when live-delivered, buffer the envelope until an ack
      // arrives. The recipient device's local store is the source of
      // truth; the DO only drops the envelope once the recipient has
      // acknowledged persistence.
    }

    const expiresAtMs = Date.now() + this.ttlSeconds * 1000;
    await this.state.storage.put<BufferedEnvelope>(
      BUF_PREFIX + envelope.id,
      { envelope, expiresAtMs },
    );
    await this.scheduleSweep();

    return json(
      {
        ok: true,
        delivered: this.subscribers.size > 0,
        bufferedUntilIso: new Date(expiresAtMs).toISOString(),
      },
      202,
    );
  }

  // ── subscribe (SSE) ───────────────────────────────────────────────

  private async handleSubscribeSSE(): Promise<Response> {
    // SSE one-shot delivery: FIRST drain the durable recovery store
    // (M-9, 7-day retention — a device that was offline past the 60s
    // relay timer must still catch up here), THEN the short-lived
    // relay buffer, THEN stream future publishes until abort. The
    // recipient device is responsible for envelope-id dedup when the
    // durable row and the buf row overlap (same envelope within 60s).
    const durable = await this.listDurable();
    const buffered = await this.listBuffered();

    const { readable, writable } = new TransformStream<Uint8Array>();
    const writer = writable.getWriter();
    const enc = new TextEncoder();

    // Open-frame.
    await writer.write(enc.encode(`: open\n\n`));
    for (const dr of durable) {
      await writer.write(
        enc.encode(
          `event: envelope\nid: ${dr.envelope.id}\ndata: ${JSON.stringify(dr.envelope)}\n\n`,
        ),
      );
    }
    for (const be of buffered) {
      await writer.write(
        enc.encode(
          `event: envelope\nid: ${be.envelope.id}\ndata: ${JSON.stringify(be.envelope)}\n\n`,
        ),
      );
    }

    // Attach a write-only pseudo-WebSocket so publish can fan out to
    // this SSE stream too. Light wrapper:
    const sseWs: WebSocket = {
      send(data: string | ArrayBuffer | ArrayBufferView) {
        const text =
          typeof data === 'string'
            ? data
            : new TextDecoder().decode(data as ArrayBuffer);
        void writer.write(
          enc.encode(`event: envelope\ndata: ${text}\n\n`),
        );
      },
      close() {
        try {
          void writer.close();
        } catch {
          // already closed
        }
      },
      // Unused stubs — SSE pseudo-ws doesn't need them.
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return true;
      },
      readyState: 1 as number,
    } as unknown as WebSocket;

    this.subscribers.add(sseWs);

    // Keepalive every 20s.
    const keepaliveMs = 20_000;
    this.state.waitUntil(
      (async () => {
        try {
          while (this.subscribers.has(sseWs)) {
            await sleep(keepaliveMs);
            if (!this.subscribers.has(sseWs)) return;
            await writer.write(enc.encode(`: keepalive\n\n`));
          }
        } catch {
          this.subscribers.delete(sseWs);
        }
      })(),
    );

    return new Response(readable, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
        'x-accel-buffering': 'no',
      },
    });
  }

  // ── subscribe (WebSocket) ─────────────────────────────────────────

  private async handleSubscribeWS(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return json({ error: 'expected_websocket_upgrade' }, 426);
    }
    const pair = new (globalThis as unknown as {
      WebSocketPair: new () => { 0: WebSocket; 1: WebSocket };
    }).WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    // Use hibernation API if available for lower idle cost.
    if (typeof this.state.acceptWebSocket === 'function') {
      this.state.acceptWebSocket(server, ['subscriber']);
    } else {
      (server as unknown as { accept?: () => void }).accept?.();
    }
    this.subscribers.add(server);

    // Flush durable recovery store FIRST, then the short-lived
    // buffer. Same rationale as the SSE path: a reconnect past the
    // 60s relay TTL but within the 7-day durable retention must
    // still catch up.
    const durable = await this.listDurable();
    for (const dr of durable) {
      try {
        server.send(JSON.stringify(dr.envelope));
      } catch {
        // peer gone before we finish flushing — drop from set below.
      }
    }
    const buffered = await this.listBuffered();
    for (const be of buffered) {
      try {
        server.send(JSON.stringify(be.envelope));
      } catch {
        // peer gone before we finish flushing — drop from set below.
      }
    }

    // Removal on close.
    server.addEventListener('close', () => this.subscribers.delete(server));
    server.addEventListener('error', () => this.subscribers.delete(server));

    return new Response(null, {
      status: 101,
      webSocket: client,
    } as ResponseInit & { webSocket: WebSocket });
  }

  // ── ack ──────────────────────────────────────────────────────────

  private async handleAck(request: Request): Promise<Response> {
    const body = (await request.json()) as { envelopeId?: unknown };
    const envelopeId =
      typeof body?.envelopeId === 'string' ? body.envelopeId : '';
    if (!envelopeId) return json({ ok: false, error: 'missing_id' }, 400);
    // Remove from BOTH the short-lived buf and the 7-day durable
    // store. Ack of an unknown id is a no-op in either prefix.
    await this.state.storage.delete(BUF_PREFIX + envelopeId);
    await this.state.storage.delete(DUR_PREFIX + envelopeId);
    return json({ ok: true });
  }

  // ── flush (admin only — gated at the origin) ──────────────────────

  private async handleFlush(): Promise<Response> {
    await this.state.storage.deleteAll();
    this.subscribers.clear();
    return json({ ok: true });
  }

  // ── alarms / housekeeping ─────────────────────────────────────────

  async alarm(): Promise<void> {
    await this.sweepExpired();
    await this.scheduleSweep();
  }

  private async scheduleSweep(): Promise<void> {
    const existing = await this.state.storage.getAlarm();
    if (existing) return;
    await this.state.storage.setAlarm(Date.now() + this.ttlSeconds * 1000);
  }

  private async sweepExpired(): Promise<void> {
    const now = Date.now();
    // 60s short-lived relay buffer.
    const buffered = await this.state.storage.list<BufferedEnvelope>({
      prefix: BUF_PREFIX,
    });
    const expiredKeys: string[] = [];
    for (const [k, v] of buffered) {
      if (v.expiresAtMs <= now) expiredKeys.push(k);
    }
    if (expiredKeys.length) await this.state.storage.delete(expiredKeys);

    // 10-minute dedup window.
    const seen = await this.state.storage.list<SeenEntry>({
      prefix: SEEN_PREFIX,
    });
    const cutoff = now - DEDUP_WINDOW_MS;
    const gcKeys: string[] = [];
    for (const [k, v] of seen) {
      if (v.firstSeenMs < cutoff) gcKeys.push(k);
    }
    if (gcKeys.length) await this.state.storage.delete(gcKeys);

    // 7-day durable recovery store (M-9). Independent watermark — a
    // BUF_PREFIX sweep MUST NOT touch DUR_PREFIX rows and vice versa.
    const durable = await this.state.storage.list<DurableRow>({
      prefix: DUR_PREFIX,
    });
    const durExpired: string[] = [];
    for (const [k, v] of durable) {
      if (v.expiresAtMs <= now) durExpired.push(k);
    }
    if (durExpired.length) await this.state.storage.delete(durExpired);
  }

  private async listBuffered(): Promise<BufferedEnvelope[]> {
    const now = Date.now();
    const m = await this.state.storage.list<BufferedEnvelope>({
      prefix: BUF_PREFIX,
    });
    const out: BufferedEnvelope[] = [];
    for (const v of m.values()) {
      if (v.expiresAtMs > now) out.push(v);
    }
    return out;
  }

  private async listDurable(): Promise<DurableRow[]> {
    const now = Date.now();
    const m = await this.state.storage.list<DurableRow>({
      prefix: DUR_PREFIX,
    });
    const out: DurableRow[] = [];
    for (const v of m.values()) {
      if (v.expiresAtMs > now) out.push(v);
    }
    out.sort((a, b) =>
      a.envelope.sentAtClientIso.localeCompare(b.envelope.sentAtClientIso),
    );
    return out;
  }
}

// ── utils ───────────────────────────────────────────────────────────

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
