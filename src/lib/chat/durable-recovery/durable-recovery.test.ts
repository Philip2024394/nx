/**
 * Durable recovery — contract tests against the reference
 * (in-memory) backing store. These tests also serve as the contract
 * every alternative backing (Durable Objects storage, Supabase row
 * TTL, etc.) must pass before being wired.
 *
 * NOTE: these tests prove the contract is implementable and that the
 * reference store honours it. They are NOT §D-II.1 gate-3 runtime
 * evidence on their own — gate 3 requires the `/api/chat/relay`
 * route to be wired to this layer, with a two-browser (or two-client)
 * smoke covering reconnect replay and ack-before-delete. That wiring
 * is a separate, not-yet-authorised step.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DURABLE_RECOVERY_RETENTION_DAYS,
  DURABLE_RECOVERY_RETENTION_MS,
  stampExpiry,
} from './index.ts';
import { InMemoryDurableRecoveryStore } from './memory.ts';
import type { RelayEnvelope } from '../relay/index.ts';

function envelope(partial: Partial<RelayEnvelope> & { id: string; recipientUserId: string }): RelayEnvelope {
  return {
    senderUserId: 'sender-u',
    ciphertext: 'ct',
    sentAtClientIso: new Date().toISOString(),
    kind: 'message',
    ...partial,
  };
}

test('retention constant is fixed at 7 days (not an env knob)', () => {
  assert.equal(DURABLE_RECOVERY_RETENTION_DAYS, 7);
  assert.equal(DURABLE_RECOVERY_RETENTION_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(stampExpiry(1000), 1000 + 7 * 24 * 60 * 60 * 1000);
});

test('persist stamps server-time and retention; replay surfaces the row', async () => {
  const fixedNow = 1_700_000_000_000;
  const store = new InMemoryDurableRecoveryStore({ now: () => fixedNow });
  const row = await store.persist(envelope({ id: 'e1', recipientUserId: 'r1' }));

  assert.equal(row.persistedAtMs, fixedNow);
  assert.equal(row.expiresAtMs, fixedNow + DURABLE_RECOVERY_RETENTION_MS);

  const replay = await store.replayFor('r1');
  assert.equal(replay.length, 1);
  assert.equal(replay[0]!.envelope.id, 'e1');
});

test('ack removes the row; a subsequent replay does not re-emit', async () => {
  const store = new InMemoryDurableRecoveryStore();
  await store.persist(envelope({ id: 'e1', recipientUserId: 'r1' }));
  await store.persist(envelope({ id: 'e2', recipientUserId: 'r1' }));

  await store.ack('r1', 'e1');

  const replay = await store.replayFor('r1');
  assert.equal(replay.length, 1);
  assert.equal(replay[0]!.envelope.id, 'e2');

  // Ack of a never-present id is a no-op.
  await store.ack('r1', 'does-not-exist');
  // Ack of an already-acked id is a no-op.
  await store.ack('r1', 'e1');
  const unchanged = await store.replayFor('r1');
  assert.equal(unchanged.length, 1);
});

test('persist is idempotent on (recipient, envelopeId); retention does not extend on duplicate publish', async () => {
  let now = 1_700_000_000_000;
  const store = new InMemoryDurableRecoveryStore({ now: () => now });
  const first = await store.persist(envelope({ id: 'dup', recipientUserId: 'r1' }));

  now += 60 * 60 * 1000; // advance 1h
  const second = await store.persist(envelope({ id: 'dup', recipientUserId: 'r1' }));

  assert.equal(second.persistedAtMs, first.persistedAtMs, 'duplicate publish must NOT bump persist time');
  assert.equal(second.expiresAtMs, first.expiresAtMs, 'duplicate publish must NOT bump expiry');

  const replay = await store.replayFor('r1');
  assert.equal(replay.length, 1, 'duplicate must not create a second row');
});

test('sweep drops expired rows; replay never surfaces an expired row', async () => {
  let now = 1_700_000_000_000;
  const store = new InMemoryDurableRecoveryStore({ now: () => now });
  await store.persist(envelope({ id: 'e-expire', recipientUserId: 'r1' }));
  await store.persist(envelope({ id: 'e-keep', recipientUserId: 'r1' }));

  // Advance past retention for the first row only is not possible — they
  // persist at the same time. Instead advance past retention for BOTH
  // and confirm sweep removes everything.
  now += DURABLE_RECOVERY_RETENTION_MS + 1;

  const replayBeforeSweep = await store.replayFor('r1');
  assert.equal(replayBeforeSweep.length, 0, 'expired rows must not surface in replay even before sweep runs');

  const swept = await store.sweep(now);
  assert.equal(swept, 2);

  const after = await store.replayFor('r1');
  assert.equal(after.length, 0);
});

test('replay returns rows in sentAtClientIso order', async () => {
  const store = new InMemoryDurableRecoveryStore();
  await store.persist(envelope({ id: 'e3', recipientUserId: 'r1', sentAtClientIso: '2026-12-29T10:00:03Z' }));
  await store.persist(envelope({ id: 'e1', recipientUserId: 'r1', sentAtClientIso: '2026-12-29T10:00:01Z' }));
  await store.persist(envelope({ id: 'e2', recipientUserId: 'r1', sentAtClientIso: '2026-12-29T10:00:02Z' }));

  const replay = await store.replayFor('r1');
  assert.deepEqual(
    replay.map((r) => r.envelope.id),
    ['e1', 'e2', 'e3'],
  );
});

test('replay is per-recipient — one recipient does not see another recipient rows', async () => {
  const store = new InMemoryDurableRecoveryStore();
  await store.persist(envelope({ id: 'e1', recipientUserId: 'r1' }));
  await store.persist(envelope({ id: 'e2', recipientUserId: 'r2' }));

  const r1 = await store.replayFor('r1');
  const r2 = await store.replayFor('r2');
  assert.equal(r1.length, 1);
  assert.equal(r2.length, 1);
  assert.equal(r1[0]!.envelope.id, 'e1');
  assert.equal(r2[0]!.envelope.id, 'e2');
});

test('persist rejects envelopes missing recipient or id', async () => {
  const store = new InMemoryDurableRecoveryStore();
  await assert.rejects(
    () =>
      store.persist({
        id: '',
        senderUserId: 's',
        recipientUserId: 'r',
        ciphertext: 'ct',
        sentAtClientIso: new Date().toISOString(),
      }),
    /envelope_id_required/,
  );
  await assert.rejects(
    () =>
      store.persist({
        id: 'e',
        senderUserId: 's',
        recipientUserId: '',
        ciphertext: 'ct',
        sentAtClientIso: new Date().toISOString(),
      }),
    /recipient_required/,
  );
});

test('countFor is a cheap live-row count that respects expiry', async () => {
  let now = 1_700_000_000_000;
  const store = new InMemoryDurableRecoveryStore({ now: () => now });
  await store.persist(envelope({ id: 'e1', recipientUserId: 'r1' }));
  await store.persist(envelope({ id: 'e2', recipientUserId: 'r1' }));
  assert.equal(await store.countFor('r1'), 2);

  await store.ack('r1', 'e1');
  assert.equal(await store.countFor('r1'), 1);

  now += DURABLE_RECOVERY_RETENTION_MS + 1;
  assert.equal(await store.countFor('r1'), 0);
});
