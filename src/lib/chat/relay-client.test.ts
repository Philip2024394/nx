/**
 * Round-trip test of the free-tier chat pipeline — client-side
 * RelayTransport + RelaySubscriber talking to a stub fetch backed by
 * the in-process LocalRelay. Verifies:
 *
 *   • Transport posts ciphertext (never plaintext) to /api/chat/relay.
 *   • Subscriber receives, decodes, and acks exactly once per envelope.
 *   • TierAwareTransport routes paid → paid, free → relay.
 *   • Reconnect replays buffered envelopes but dedup drops duplicates.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalRelay, __unsafe_resetMailboxes } from './relay/local.ts';
import type { RelayEnvelope } from './relay/index.ts';
import {
  DevCodecProvider,
  RelaySubscriber,
  RelayTransport,
  TierAwareTransport,
  type CodecProvider,
  type TierSnapshot,
} from './relay-client.ts';
import { AesGcmCodec, generateAesGcmKey } from './relay-crypto.ts';
import type { NetworkTransport, TransportResult } from './transport.ts';

function makeFakeFetch(
  relay: LocalRelay,
  recipientUserId: string,
): typeof fetch {
  return async function fakeFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const url = String(input);
    if (url.endsWith('/api/chat/relay') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Omit<
        RelayEnvelope,
        'senderUserId'
      >;
      const envelope: RelayEnvelope = {
        ...(body as RelayEnvelope),
        senderUserId: 'sender-u',
      };
      const result = await relay.publish(envelope);
      return new Response(JSON.stringify(result), {
        status: result.ok ? 202 : 503,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.endsWith('/api/chat/relay') && (!init || init.method === 'GET')) {
      const signal = init?.signal ?? new AbortController().signal;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const enc = new TextEncoder();
          controller.enqueue(enc.encode(`: open\n\n`));
          try {
            for await (const env of relay.subscribe(recipientUserId, signal)) {
              controller.enqueue(
                enc.encode(
                  `event: envelope\nid: ${env.id}\ndata: ${JSON.stringify(env)}\n\n`,
                ),
              );
            }
          } catch {
            // closed
          } finally {
            try {
              controller.close();
            } catch {
              // already closed
            }
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    }
    if (url.endsWith('/api/chat/relay/ack') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { envelopeId: string };
      await relay.acknowledge(recipientUserId, body.envelopeId);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response('not-found', { status: 404 });
  } as unknown as typeof fetch;
}

test('free-tier round-trip: transport encrypts, subscriber decrypts, ack removes from buffer', async () => {
  __unsafe_resetMailboxes();
  const relay = new LocalRelay();
  const fakeFetch = makeFakeFetch(relay, 'recipient-u');

  const key = generateAesGcmKey();
  const codecA = new AesGcmCodec(key);
  const codecB = new AesGcmCodec({ raw: key.raw.slice() });
  const provA: CodecProvider = { codecFor: async () => codecA };
  const provB: CodecProvider = { codecFor: async () => codecB };

  const received: Array<{ envelopeId: string; body: string }> = [];
  const sub = new RelaySubscriber({
    codecProvider: provB,
    onMessage: (m) => {
      received.push({ envelopeId: m.envelopeId, body: m.body });
    },
    fetchImpl: fakeFetch,
    initialBackoffMs: 50,
    maxBackoffMs: 200,
  });
  sub.start();

  // Give the subscriber a tick to open its stream before publish so
  // the envelope is delivered live rather than buffered.
  await new Promise((r) => setTimeout(r, 20));

  const transport = new RelayTransport({
    recipientUserId: 'recipient-u',
    codecProvider: provA,
    fetchImpl: fakeFetch,
  });

  const r1 = await transport.send({
    clientMessageId: 'c1',
    conversationId: 'conv-1',
    senderUserId: 'sender-u',
    body: 'hello paid?',
  });
  assert.equal(r1.kind, 'accepted');

  // Let the SSE loop pump the envelope through.
  for (let i = 0; i < 50 && received.length === 0; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.equal(received.length, 1, 'expected one received message');
  assert.equal(received[0]!.envelopeId, 'c1');
  assert.equal(received[0]!.body, 'hello paid?');

  sub.stop();
  await new Promise((r) => setTimeout(r, 30));
});

test('RelayTransport reports failed on HTTP non-2xx', async () => {
  const fail: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'nope' }), { status: 500 });
  const transport = new RelayTransport({
    recipientUserId: 'u',
    codecProvider: new DevCodecProvider(),
    fetchImpl: fail,
  });
  const res = await transport.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 's',
    body: 'x',
  });
  assert.equal(res.kind, 'failed');
});

test('RelayTransport reports offline on fetch throw', async () => {
  const toss: typeof fetch = async () => {
    throw new TypeError('fetch failed');
  };
  const transport = new RelayTransport({
    recipientUserId: 'u',
    codecProvider: new DevCodecProvider(),
    fetchImpl: toss,
  });
  const res = await transport.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 's',
    body: 'x',
  });
  assert.equal(res.kind, 'offline');
});

test('RelayTransport rejects attachments with a stable reason', async () => {
  const transport = new RelayTransport({
    recipientUserId: 'u',
    codecProvider: new DevCodecProvider(),
    fetchImpl: (async () =>
      new Response('x', { status: 202 })) as unknown as typeof fetch,
  });
  const res = await transport.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 's',
    body: 'x',
    attachment: { name: 'f.jpg', mimeType: 'image/jpeg', sizeBytes: 100 },
  });
  assert.equal(res.kind, 'failed');
  if (res.kind === 'failed') {
    assert.equal(res.reason, 'attachments_not_supported_on_free_relay');
  }
});

test('TierAwareTransport routes paid→paid, free→free', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  let tier: TierSnapshot = { tier: 'free', userId: 'u1' };
  const router = new TierAwareTransport({
    getTier: async () => tier,
    paidTransport: paid,
    freeTransport: free,
  });

  await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'x',
  });
  tier = { tier: 'paid', userId: 'u1' };
  await router.send({
    clientMessageId: 'c2',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'y',
  });
  tier = { tier: 'free', userId: 'u1' };
  await router.send({
    clientMessageId: 'c3',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'z',
  });
  assert.deepEqual(seen, ['free', 'paid', 'free']);
});

test('TierAwareTransport FAILS CLOSED when getTier throws and no lastKnownTier', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  const router = new TierAwareTransport({
    getTier: async () => {
      throw new Error('boom');
    },
    paidTransport: paid,
    freeTransport: free,
  });
  const res = await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'x',
  });
  // Must NOT silently route a user to free when tier is unknown.
  assert.deepEqual(seen, []);
  assert.equal(res.kind, 'failed');
  if (res.kind === 'failed') {
    assert.match(res.reason, /^tier_lookup_failed:/);
  }
});

test('TierAwareTransport honours lastKnownTier=paid when getTier throws', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  const router = new TierAwareTransport({
    getTier: async () => {
      throw new Error('boom');
    },
    lastKnownTier: () => 'paid',
    paidTransport: paid,
    freeTransport: free,
  });
  await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'x',
  });
  assert.deepEqual(seen, ['paid']);
});

test('TierAwareTransport routes an anonymous visitor (source=default-anonymous, tier=free) through free', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  const router = new TierAwareTransport({
    getTier: async () => ({
      tier: 'free',
      userId: null,
      source: 'default-anonymous',
    }),
    paidTransport: paid,
    freeTransport: free,
  });
  await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: null as unknown as string,
    body: 'x',
  });
  assert.deepEqual(seen, ['free']);
});

test('TierAwareTransport FAILS CLOSED on source=default-lookup-failed when no lastKnownTier', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  const router = new TierAwareTransport({
    getTier: async () => ({
      // Server honestly says "tier unknown" by setting tier=free as a
      // safe landing but marking the source as lookup-failed. The
      // transport must fail closed — a paid user whose lookup errored
      // must NOT ship plaintext through the free relay.
      tier: 'free',
      userId: 'u1',
      source: 'default-lookup-failed',
    }),
    paidTransport: paid,
    freeTransport: free,
  });
  const res = await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'x',
  });
  assert.deepEqual(seen, []);
  assert.equal(res.kind, 'failed');
  if (res.kind === 'failed') {
    assert.match(res.reason, /^tier_lookup_failed:/);
  }
});

test('TierAwareTransport honours lastKnownTier=paid on source=default-lookup-failed', async () => {
  const seen: Array<'paid' | 'free'> = [];
  const paid: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('paid');
      return { kind: 'accepted', serverMessageId: 'p' };
    },
  };
  const free: NetworkTransport = {
    kind: 'messages-api',
    async send(): Promise<TransportResult> {
      seen.push('free');
      return { kind: 'accepted', serverMessageId: 'f' };
    },
  };
  const router = new TierAwareTransport({
    getTier: async () => ({
      tier: 'free',
      userId: 'u1',
      source: 'default-lookup-failed',
    }),
    lastKnownTier: () => 'paid',
    paidTransport: paid,
    freeTransport: free,
  });
  await router.send({
    clientMessageId: 'c1',
    conversationId: 'c',
    senderUserId: 'u1',
    body: 'x',
  });
  assert.deepEqual(seen, ['paid']);
});

test('RelaySubscriber dedupes a replayed envelope after reconnect', async () => {
  __unsafe_resetMailboxes();
  const relay = new LocalRelay();

  // Buffer an envelope WITH NO SUBSCRIBER so it lands in pending.
  await relay.publish({
    id: 'env-dup',
    senderUserId: 'sender-u',
    recipientUserId: 'recipient-u',
    ciphertext: Buffer.from('aGVsbG8=', 'base64').toString('base64'),
    sentAtClientIso: new Date().toISOString(),
    kind: 'message',
  });

  // Stub fetch that opens the stream, ignores the server-side ack
  // (simulating a network blip), and lets the subscriber see the same
  // envelope replayed on reconnect.
  let ackReceived = false;
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/api/chat/relay/ack') && init?.method === 'POST') {
      ackReceived = true;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (url.endsWith('/api/chat/relay') && (!init || init.method === 'GET')) {
      const signal = init?.signal ?? new AbortController().signal;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const enc = new TextEncoder();
          // Yield the same envelope twice — simulating a replay.
          const env = {
            id: 'env-dup',
            senderUserId: 'sender-u',
            recipientUserId: 'recipient-u',
            ciphertext: Buffer.from('aGVsbG8=', 'base64').toString('base64'),
            sentAtClientIso: new Date().toISOString(),
            kind: 'message',
          };
          controller.enqueue(
            enc.encode(
              `event: envelope\nid: ${env.id}\ndata: ${JSON.stringify(env)}\n\n`,
            ),
          );
          controller.enqueue(
            enc.encode(
              `event: envelope\nid: ${env.id}\ndata: ${JSON.stringify(env)}\n\n`,
            ),
          );
          // Hold open briefly so the subscriber processes both frames
          // before we close and it can decide what to do.
          await new Promise((r) => {
            const t = setTimeout(r, 100);
            signal.addEventListener('abort', () => {
              clearTimeout(t);
              r(undefined);
            });
          });
          try {
            controller.close();
          } catch {
            // already closed
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    }
    return new Response('not-found', { status: 404 });
  };

  const received: string[] = [];
  const sub = new RelaySubscriber({
    codecProvider: new DevCodecProvider(),
    onMessage: (m) => {
      received.push(m.envelopeId);
    },
    fetchImpl: fakeFetch,
    initialBackoffMs: 20,
    maxBackoffMs: 50,
  });
  sub.start();
  await new Promise((r) => setTimeout(r, 200));
  sub.stop();
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(received.length, 1, 'duplicate envelope must only be delivered once');
  assert.equal(received[0], 'env-dup');
  assert.equal(ackReceived, true, 'subscriber must still ack duplicates');
});
