/**
 * Unit tests for `createMessagingEngine`.
 *
 * Coverage goals:
 *   • Send pipeline — a saveOutgoing → markSending → final-state
 *     transition, with the device record persisting at every step.
 *   • local-only transport ends the row in state 'saved' (never
 *     'offline' — offline implies a transport attempted a network).
 *   • messages-api-shaped transport results map through markAccepted /
 *     markFailed / markOffline honestly.
 *   • Idempotency — reusing the same clientMessageId does not create
 *     two rows.
 *   • Retry — re-attempts failed/offline rows, leaves accepted rows
 *     alone.
 *   • seedConversation is idempotent across calls (refresh case).
 *   • subscribe emits an initial snapshot and re-emits on every send.
 *   • Cross-engine persistence — a fresh engine pointed at the same
 *     InMemoryDeviceStore sees previously-sent rows (the IDB-backed
 *     real engine behaves the same; this test exercises the contract).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

const { InMemoryDeviceStore } = await import('../device/idb.ts');
const { createMessagingEngine } = await import('./engine.ts');
const { LocalOnlyTransport } = await import('./transport.ts');
import type { NetworkTransport, TransportResult, TransportSendInput } from './transport.ts';
import type { DeliveryState, DeviceMessageRecord } from '../device/idb.ts';

class ScriptedTransport implements NetworkTransport {
  readonly kind = 'messages-api' as const;
  calls: TransportSendInput[] = [];
  private readonly results: TransportResult[];
  constructor(results: TransportResult[]) {
    this.results = results;
  }
  async send(input: TransportSendInput): Promise<TransportResult> {
    this.calls.push(input);
    const next = this.results.shift();
    if (!next) throw new Error('scripted_transport_exhausted');
    return next;
  }
}

test('send: local-only transport leaves the row saved and durable', async () => {
  const store = new InMemoryDeviceStore();
  const engine = createMessagingEngine(store, new LocalOnlyTransport());
  const rec = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'hello',
  });
  assert.strictEqual(rec.conversationId, 'c1');
  assert.strictEqual(rec.senderUserId, 'u_self');
  assert.strictEqual(rec.body, 'hello');
  assert.strictEqual(rec.deliveryState, 'saved');
  assert.strictEqual(rec.failureReason, undefined);

  // Durable — a fresh engine over the same store sees the row.
  const engine2 = createMessagingEngine(store);
  const list = await engine2.list('c1');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0]!.id, rec.id);
  assert.strictEqual(list[0]!.deliveryState, 'saved');
});

test('send: accepted transport result promotes row to accepted (not delivered)', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([
    { kind: 'accepted', serverMessageId: 'srv_42' },
  ]);
  const engine = createMessagingEngine(store, transport);
  const rec = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'hi',
  });
  assert.strictEqual(rec.deliveryState, 'accepted');
  assert.strictEqual(rec.serverMessageId, 'srv_42');
  // Never auto-promotes to delivered — that state is reserved for a
  // future transport that proves recipient-side receipt.
  assert.notStrictEqual(rec.deliveryState, 'delivered');
});

test('send: failed transport result leaves the row failed with reason', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([{ kind: 'failed', reason: 'http_500' }]);
  const engine = createMessagingEngine(store, transport);
  const rec = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'nope',
  });
  assert.strictEqual(rec.deliveryState, 'failed');
  assert.strictEqual(rec.failureReason, 'http_500');
  // Row is NOT deleted — retry needs the body to be present.
  const list = await engine.list('c1');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0]!.body, 'nope');
});

test('send: offline transport result leaves the row offline with reason', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([{ kind: 'offline', reason: 'fetch_threw' }]);
  const engine = createMessagingEngine(store, transport);
  const rec = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'offline body',
  });
  assert.strictEqual(rec.deliveryState, 'offline');
  assert.strictEqual(rec.failureReason, 'fetch_threw');
});

test('send: reusing clientMessageId is idempotent (upsert, not insert)', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([
    { kind: 'local-only' },
    { kind: 'local-only' },
  ]);
  const engine = createMessagingEngine(store, transport);
  const id = 'client_fixed_42';
  await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'first',
    clientMessageId: id,
  });
  await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'second-body-overwrite',
    clientMessageId: id,
  });
  const list = await engine.list('c1');
  assert.strictEqual(list.length, 1, 'same client id must not create two rows');
  assert.strictEqual(list[0]!.id, id);
});

test('retry: re-attempts failed rows, succeeds on second try', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([
    { kind: 'failed', reason: 'http_503' },
    { kind: 'accepted', serverMessageId: 'srv_ok' },
  ]);
  const engine = createMessagingEngine(store, transport);
  const first = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'retry me',
  });
  assert.strictEqual(first.deliveryState, 'failed');

  const retried = await engine.retry(first.id);
  assert.ok(retried);
  assert.strictEqual(retried!.deliveryState, 'accepted');
  assert.strictEqual(retried!.serverMessageId, 'srv_ok');
  assert.strictEqual(retried!.failureReason, undefined);
});

test('retry: does NOT re-send an already-accepted row', async () => {
  const store = new InMemoryDeviceStore();
  const transport = new ScriptedTransport([
    { kind: 'accepted', serverMessageId: 'srv_a' },
  ]);
  const engine = createMessagingEngine(store, transport);
  const rec = await engine.send({
    conversationId: 'c1',
    senderUserId: 'u_self',
    body: 'already ok',
  });
  // Retry should early-return the existing row without burning a
  // transport call — if it attempted one the scripted transport would
  // throw ("exhausted").
  const after = await engine.retry(rec.id);
  assert.strictEqual(after!.deliveryState, 'accepted');
  assert.strictEqual(transport.calls.length, 1, 'retry must not re-send accepted');
});

test('seedConversation: idempotent across repeated calls (refresh case)', async () => {
  const store = new InMemoryDeviceStore();
  const engine = createMessagingEngine(store);
  const seeds = [
    {
      id: 'opener_c1',
      senderUserId: 'u_self',
      body: 'opener',
      createdAt: new Date('2026-01-01T00:00:00Z').toISOString(),
      origin: 'outgoing-saved' as const,
    },
    {
      id: 'reply_c1',
      senderUserId: 'creator_a',
      body: 'reply',
      createdAt: new Date('2026-01-01T00:01:30Z').toISOString(),
      origin: 'incoming-accepted' as const,
    },
  ];
  await engine.seedConversation('c1', seeds);
  await engine.seedConversation('c1', seeds);
  await engine.seedConversation('c1', seeds);
  const list = await engine.list('c1');
  assert.strictEqual(list.length, 2, 'seeds must not duplicate on repeated calls');
  const opener = list.find((r) => r.body === 'opener');
  assert.ok(opener);
  assert.strictEqual(opener!.deliveryState, 'saved');
  const reply = list.find((r) => r.body === 'reply');
  assert.ok(reply);
  assert.strictEqual(reply!.deliveryState, 'accepted');
});

test('subscribe: fires initial snapshot and re-emits on send', async () => {
  const store = new InMemoryDeviceStore();
  const engine = createMessagingEngine(store, new LocalOnlyTransport());
  const snapshots: DeviceMessageRecord[][] = [];
  const unsub = engine.subscribe('c1', (snap) => {
    snapshots.push(snap);
  });
  // Yield so the initial snapshot resolves.
  await new Promise((r) => setTimeout(r, 0));
  assert.strictEqual(snapshots[0]?.length, 0);
  await engine.send({ conversationId: 'c1', senderUserId: 'u_self', body: 'one' });
  // send performs multiple publishes: saved → sending → final.
  assert.ok(snapshots.length >= 2);
  const last = snapshots[snapshots.length - 1]!;
  assert.strictEqual(last.length, 1);
  assert.strictEqual(last[0]!.body, 'one');
  // Final state for local-only transport is 'saved'.
  const finalState: DeliveryState | undefined = last[0]!.deliveryState;
  assert.strictEqual(finalState, 'saved');
  unsub();
});

test('subscribe: unsubscribe stops further emissions', async () => {
  const store = new InMemoryDeviceStore();
  const engine = createMessagingEngine(store, new LocalOnlyTransport());
  let calls = 0;
  const unsub = engine.subscribe('c1', () => {
    calls += 1;
  });
  await new Promise((r) => setTimeout(r, 0));
  const before = calls;
  unsub();
  await engine.send({ conversationId: 'c1', senderUserId: 'u_self', body: 'x' });
  assert.strictEqual(calls, before, 'no callbacks after unsubscribe');
});
