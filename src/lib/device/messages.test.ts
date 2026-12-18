import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryDeviceStore, type DeviceStore } from './idb.ts';
import {
  createDeviceMessages,
  unionDeviceAndServer,
  type ServerMessageEcho,
} from './messages.ts';
import { isAbsorbableLegacyServerMessage } from './retention.ts';

function makeRepo(): { store: DeviceStore; repo: ReturnType<typeof createDeviceMessages> } {
  const store = new InMemoryDeviceStore();
  return { store, repo: createDeviceMessages(store) };
}

// ---------------------------------------------------------------------------
// saveOutgoing — the primary write path
// ---------------------------------------------------------------------------
test('saveOutgoing persists a message in state "saved"', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'hello',
  });
  assert.equal(record.deliveryState, 'saved');
  assert.equal(record.body, 'hello');
  assert.equal(record.conversationId, 'c1');
  assert.equal(record.senderUserId, 'u1');
  assert.ok(record.id.startsWith('dl_'), 'id has device-local prefix');

  const reloaded = await repo.getById(record.id);
  assert.deepEqual(reloaded, record);
});

test('saveOutgoing honours a caller-supplied id and createdAt', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({
    id: 'custom-1',
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'hi',
    createdAt: '2027-01-01T00:00:00.000Z',
  });
  assert.equal(record.id, 'custom-1');
  assert.equal(record.createdAt, '2027-01-01T00:00:00.000Z');
});

test('saveOutgoing with attachment stores bytes in the attachments store', async () => {
  const { repo } = makeRepo();
  const bytes = new Uint8Array([10, 20, 30, 40]).buffer;
  const { record } = await repo.saveOutgoing({
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'photo',
    attachment: { name: 'p.webp', mimeType: 'image/webp', bytes },
  });
  assert.ok(record.attachmentId, 'attachment id should be set');
  const att = await repo.getAttachment(record.attachmentId!);
  assert.ok(att, 'attachment should be retrievable');
  assert.equal(att!.size, 4);
  assert.equal(att!.mimeType, 'image/webp');
  const roundTrip = new Uint8Array(att!.bytes);
  assert.deepEqual(Array.from(roundTrip), [10, 20, 30, 40]);
});

test('saveOutgoing defensively copies attachment bytes (mutating caller bytes does not change store)', async () => {
  const { repo } = makeRepo();
  const caller = new Uint8Array([1, 2, 3, 4]);
  const { record } = await repo.saveOutgoing({
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'photo',
    attachment: { name: 'p.webp', mimeType: 'image/webp', bytes: caller.buffer },
  });
  caller[0] = 99;
  const att = await repo.getAttachment(record.attachmentId!);
  assert.equal(new Uint8Array(att!.bytes)[0], 1, 'store must not see caller mutation');
});

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------
test('markSending → markDelivered records the server id', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'x' });
  const sending = await repo.markSending(record.id);
  assert.equal(sending?.deliveryState, 'sending');
  const delivered = await repo.markDelivered(record.id, 'srv-42');
  assert.equal(delivered?.deliveryState, 'delivered');
  assert.equal(delivered?.serverMessageId, 'srv-42');
});

test('markFailed records a reason and clears sending state', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'x' });
  await repo.markSending(record.id);
  const failed = await repo.markFailed(record.id, 'http_500');
  assert.equal(failed?.deliveryState, 'failed');
  assert.equal(failed?.failureReason, 'http_500');
});

test('markOffline records a reason without claiming delivery', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'x' });
  const off = await repo.markOffline(record.id, 'fetch_threw');
  assert.equal(off?.deliveryState, 'offline');
  assert.notEqual(off?.deliveryState, 'delivered');
});

test('state mutators on a missing id return null (no crash)', async () => {
  const { repo } = makeRepo();
  assert.equal(await repo.markSending('nope'), null);
  assert.equal(await repo.markDelivered('nope'), null);
  assert.equal(await repo.markFailed('nope'), null);
  assert.equal(await repo.markOffline('nope'), null);
});

// ---------------------------------------------------------------------------
// Conversation isolation + ordering + delete
// ---------------------------------------------------------------------------
test('listByConversation returns only that conversation, ordered by createdAt', async () => {
  const { repo } = makeRepo();
  await repo.saveOutgoing({ id: 'a', conversationId: 'c1', senderUserId: 'u1', body: '1', createdAt: '2026-01-01T00:00:00Z' });
  await repo.saveOutgoing({ id: 'b', conversationId: 'c1', senderUserId: 'u1', body: '2', createdAt: '2026-01-02T00:00:00Z' });
  await repo.saveOutgoing({ id: 'x', conversationId: 'c2', senderUserId: 'u1', body: 'other', createdAt: '2026-01-01T12:00:00Z' });

  const c1 = await repo.listByConversation('c1');
  assert.deepEqual(c1.map((m) => m.id), ['a', 'b']);
  const c2 = await repo.listByConversation('c2');
  assert.deepEqual(c2.map((m) => m.id), ['x']);
});

test('listByConversation preserves insertion-independent ordering on out-of-order writes', async () => {
  const { repo } = makeRepo();
  await repo.saveOutgoing({ id: 'late', conversationId: 'c1', senderUserId: 'u1', body: 'late', createdAt: '2026-02-01T00:00:00Z' });
  await repo.saveOutgoing({ id: 'early', conversationId: 'c1', senderUserId: 'u1', body: 'early', createdAt: '2026-01-01T00:00:00Z' });
  const list = await repo.listByConversation('c1');
  assert.deepEqual(list.map((m) => m.id), ['early', 'late']);
});

test('deleteById removes the message AND its attachment bytes', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'img',
    attachment: { name: 'f.webp', mimeType: 'image/webp', bytes: new Uint8Array([9]).buffer },
  });
  const attId = record.attachmentId!;
  await repo.deleteById(record.id);
  assert.equal(await repo.getById(record.id), null);
  assert.equal(await repo.getAttachment(attId), null, 'orphan attachment must be swept');
});

test('deleteById is a no-op for an unknown id', async () => {
  const { repo } = makeRepo();
  await repo.deleteById('does-not-exist'); // must not throw
  assert.ok(true);
});

// ---------------------------------------------------------------------------
// Union with server-observed messages
// ---------------------------------------------------------------------------
test('unionDeviceAndServer: pure device, pure server, and overlap all merge correctly', async () => {
  const { repo, store } = makeRepo();

  // device-only (never left the device — "saved")
  const local = await repo.saveOutgoing({
    id: 'local-1', conversationId: 'c1', senderUserId: 'me',
    body: 'typed offline', createdAt: '2026-01-02T00:00:00Z',
  });
  void local;

  // server-only (appeared via mediator, device has no record of it)
  const serverOnly: ServerMessageEcho = {
    id: 'srv-a', conversationId: 'c1', senderUserId: 'peer',
    body: 'from the other side', createdAt: '2026-01-03T00:00:00Z',
  };

  // overlap — device record points to a server id
  await store.putMessage({
    id: 'dl_x', conversationId: 'c1', senderUserId: 'me',
    body: 'delivered', createdAt: '2026-01-01T00:00:00Z',
    deliveryState: 'delivered', serverMessageId: 'srv-b',
  });
  const serverEcho: ServerMessageEcho = {
    id: 'srv-b', conversationId: 'c1', senderUserId: 'me',
    body: 'delivered', createdAt: '2026-01-01T00:00:00Z',
  };

  const deviceList = await repo.listByConversation('c1');
  const unified = unionDeviceAndServer(deviceList, [serverOnly, serverEcho]);

  // chronological order
  assert.deepEqual(unified.map((m) => m.body), ['delivered', 'typed offline', 'from the other side']);
  // device wins on overlap (preserves its 'delivered' state + source)
  const overlap = unified.find((m) => m.id === 'srv-b')!;
  assert.equal(overlap.source, 'device');
  // server-only row is tagged as such, and its delivery state is
  // the HONEST 'accepted' (server mediator stored it, recipient-side
  // delivery is NOT implied).
  const srvOnly = unified.find((m) => m.id === 'srv-a')!;
  assert.equal(srvOnly.source, 'server');
  assert.equal(srvOnly.deliveryState, 'accepted');
  assert.notEqual(srvOnly.deliveryState, 'delivered');
});

test('unionDeviceAndServer: device-only "saved" row surfaces with source=device, state=saved', () => {
  const unified = unionDeviceAndServer(
    [{
      id: 'dl_1', conversationId: 'c1', senderUserId: 'me',
      body: 'draft that never left', createdAt: '2026-01-01T00:00:00Z',
      deliveryState: 'saved',
    }],
    [],
  );
  assert.equal(unified.length, 1);
  const first = unified[0]!;
  assert.equal(first.deliveryState, 'saved');
  assert.equal(first.source, 'device');
});

test('unionDeviceAndServer: legacy device row without deliveryState defaults to "saved" (honest)', () => {
  const unified = unionDeviceAndServer(
    [{
      id: 'dl_legacy', conversationId: 'c1', senderUserId: 'me',
      body: 'old row', createdAt: '2026-01-01T00:00:00Z',
      // no deliveryState field
    }],
    [],
  );
  assert.equal(unified[0]!.deliveryState, 'saved');
});

// ---------------------------------------------------------------------------
// saveFromServer — transitional legacy absorption
// ---------------------------------------------------------------------------
test('saveFromServer records a server-mediated echo as "accepted" — NEVER as "delivered"', async () => {
  // A legacy server row proves the mediator accepted + stored the
  // message. It does NOT prove the recipient has viewed it. The
  // honest device state is therefore 'accepted'. Promoting it to
  // 'delivered' here would confuse server acceptance with recipient
  // delivery — the exact conflation Part D.1 fixes.
  const { repo } = makeRepo();
  const rec = await repo.saveFromServer({
    serverMessageId: 'srv-1',
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'relayed',
    createdAt: '2026-01-01T00:00:00Z',
  });
  assert.equal(rec.deliveryState, 'accepted');
  assert.notEqual(rec.deliveryState, 'delivered');
  assert.equal(rec.serverMessageId, 'srv-1');
  const list = await repo.listByConversation('c1');
  assert.equal(list.length, 1);
});

test('markAccepted records server acceptance without claiming recipient-side delivery', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'x' });
  await repo.markSending(record.id);
  const accepted = await repo.markAccepted(record.id, 'srv-99');
  assert.equal(accepted?.deliveryState, 'accepted');
  assert.notEqual(accepted?.deliveryState, 'delivered');
  assert.equal(accepted?.serverMessageId, 'srv-99');
});

test('markAccepted on a missing id returns null (no crash)', async () => {
  const { repo } = makeRepo();
  assert.equal(await repo.markAccepted('nope'), null);
});

// ---------------------------------------------------------------------------
// Retention predicate
// ---------------------------------------------------------------------------
test('isAbsorbableLegacyServerMessage: accepts normal server rows', () => {
  assert.equal(
    isAbsorbableLegacyServerMessage({
      id: 's1', body: 'hi', createdAt: '2026-01-01T00:00:00Z', senderUserId: 'u1',
    }),
    true,
  );
});

test('isAbsorbableLegacyServerMessage: rejects attachment-prefix rows', () => {
  assert.equal(
    isAbsorbableLegacyServerMessage({
      id: 's2', body: '[📎 attachment]\nfoo', createdAt: '2026-01-01T00:00:00Z', senderUserId: 'u1',
    }),
    false,
  );
  assert.equal(
    isAbsorbableLegacyServerMessage({
      id: 's3', body: '[📷 photo]\ndata:image/png;base64,AAA', createdAt: '2026-01-01T00:00:00Z', senderUserId: 'u1',
    }),
    false,
  );
});

test('isAbsorbableLegacyServerMessage: rejects malformed rows', () => {
  assert.equal(isAbsorbableLegacyServerMessage({ id: '', body: 'x', createdAt: 't', senderUserId: 'u' }), false);
  assert.equal(isAbsorbableLegacyServerMessage({ id: 'a', body: '', createdAt: 't', senderUserId: 'u' }), false);
  assert.equal(isAbsorbableLegacyServerMessage({ id: 'a', body: 'x', createdAt: '', senderUserId: 'u' }), false);
  assert.equal(isAbsorbableLegacyServerMessage({ id: 'a', body: 'x', createdAt: 't', senderUserId: '' }), false);
  // missing fields
  assert.equal(isAbsorbableLegacyServerMessage({}), false);
});

// ---------------------------------------------------------------------------
// Failure-isolation: if the store throws, the repo surfaces the error
// honestly instead of silently swallowing it
// ---------------------------------------------------------------------------
test('saveOutgoing propagates an underlying store failure (no silent "success")', async () => {
  const explode: DeviceStore = {
    putMessage: async () => { throw new Error('idb_quota'); },
    getMessage: async () => null,
    listMessages: async () => [],
    deleteMessage: async () => { /* unused */ },
    putAttachment: async () => { /* unused */ },
    getAttachment: async () => null,
    deleteAttachment: async () => { /* unused */ },
  };
  const repo = createDeviceMessages(explode);
  await assert.rejects(
    () => repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'x' }),
    /idb_quota/,
  );
});

// ---------------------------------------------------------------------------
// Full send lifecycle — the contract the client (ChatView) must follow
// ---------------------------------------------------------------------------
test('send lifecycle: saved → sending → accepted (current transport happy path)', async () => {
  // The transitional transport mediator (server JSON mock) can only
  // prove server-side acceptance. The honest happy path today is
  // therefore saved → sending → accepted, NOT saved → sending →
  // delivered. 'delivered' is reserved for a future transport that
  // returns a true recipient-side acknowledgement.
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'hi' });
  assert.equal(record.deliveryState, 'saved', 'must start as saved — never claim delivery before transport');
  const sending = await repo.markSending(record.id);
  assert.equal(sending?.deliveryState, 'sending');
  const accepted = await repo.markAccepted(record.id, 'srv-1');
  assert.equal(accepted?.deliveryState, 'accepted');
  assert.notEqual(accepted?.deliveryState, 'delivered', 'HTTP-2xx must not auto-promote to delivered');
  assert.equal(accepted?.serverMessageId, 'srv-1', 'must record server id on acceptance');
});

test('send lifecycle: markDelivered remains reserved for a future transport that proves recipient delivery', async () => {
  // This is a contract test for the reserved method. Callers that
  // one day wire a transport capable of returning a true recipient
  // acknowledgement may still promote a device record to 'delivered'
  // explicitly — nothing else in the current build does.
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'hi' });
  const sending = await repo.markSending(record.id);
  assert.equal(sending?.deliveryState, 'sending');
  const delivered = await repo.markDelivered(record.id, 'srv-1');
  assert.equal(delivered?.deliveryState, 'delivered');
  assert.equal(delivered?.serverMessageId, 'srv-1');
});

test('send lifecycle: saved → sending → offline (network failure keeps message on device)', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'hi' });
  await repo.markSending(record.id);
  const offline = await repo.markOffline(record.id, 'fetch_threw');
  assert.equal(offline?.deliveryState, 'offline');
  // Message is STILL on the device — the owner directive: do not
  // report a message as successfully delivered merely because it was
  // saved locally, and do not drop it on a transport failure.
  const still = await repo.getById(record.id);
  assert.ok(still, 'offline message must remain on the device');
  assert.equal(still?.body, 'hi');
});

test('send lifecycle: saved → sending → failed → re-sending keeps the device row', async () => {
  const { repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'hi' });
  await repo.markSending(record.id);
  await repo.markFailed(record.id, 'http_500');
  // Retry pattern: mark sending again, then accepted (the honest
  // success state under the current transitional transport).
  const retrying = await repo.markSending(record.id);
  assert.equal(retrying?.deliveryState, 'sending');
  assert.equal(retrying?.failureReason, undefined, 'retry must clear prior failure reason');
  const accepted = await repo.markAccepted(record.id, 'srv-retry');
  assert.equal(accepted?.deliveryState, 'accepted');
});

test('saveFromServer never re-keys an existing device-originated row', async () => {
  // Scenario: user sent a message on this device (local id dl_X),
  // the transport delivered it (serverMessageId stored on the dl_X row).
  // The server GET later echoes srv-Y; the device must NOT duplicate
  // the row — union handles that, but saveFromServer itself uses
  // `srv_${serverMessageId}` keying so it cannot collide with the
  // `dl_` keyspace.
  const { store, repo } = makeRepo();
  const { record } = await repo.saveOutgoing({ conversationId: 'c1', senderUserId: 'u1', body: 'hello' });
  await repo.markDelivered(record.id, 'srv-Y');

  await repo.saveFromServer({
    serverMessageId: 'srv-Y',
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'hello',
    createdAt: new Date().toISOString(),
  });

  const list = await store.listMessages('c1');
  // Two rows exist (one dl_, one srv_); union de-dupes them by
  // serverMessageId. That is the contract — the repo does NOT merge
  // rows, it just gives the UI enough information to.
  assert.equal(list.length, 2);
  const unified = unionDeviceAndServer(list, [{
    id: 'srv-Y', conversationId: 'c1', senderUserId: 'u1',
    body: 'hello', createdAt: list[0]!.createdAt,
  }]);
  assert.equal(unified.length, 1, 'union must collapse echo back to one row');
  assert.equal(unified[0]!.source, 'device', 'device row wins over echo');
});

test('listByConversation propagates a failing read instead of returning empty silently', async () => {
  const store: DeviceStore = {
    putMessage: async () => { /* unused */ },
    getMessage: async () => null,
    listMessages: async () => { throw new Error('idb_corrupt'); },
    deleteMessage: async () => { /* unused */ },
    putAttachment: async () => { /* unused */ },
    getAttachment: async () => null,
    deleteAttachment: async () => { /* unused */ },
  };
  const repo = createDeviceMessages(store);
  await assert.rejects(() => repo.listByConversation('c1'), /idb_corrupt/);
});
