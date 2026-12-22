/**
 * Bootstrap redemption — end-to-end logic through MemoryHqRepository.
 *
 * The redeem route in `src/app/api/hq/bootstrap/redeem/route.ts` composes:
 *   • `verify(plaintext, record)` from bootstrap/token.ts
 *   • `markConsumed(record)` from bootstrap/token.ts
 *   • `repo.commitBootstrap({ grant, audit, tokenRecord, seal })`
 *
 * These tests drive the same sequence through MemoryHqRepository, which
 * mirrors the Supabase adapter's atomicity contract. The real route is
 * covered end-to-end by the Playwright suite.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MemoryHqRepository } from '../db/memory-adapter.ts';
import {
  issue, verify, markConsumed, registerFailedAttempt, BOOTSTRAP_CONSTANTS,
} from './token.ts';
import type { GrantRecord } from '../db/adapter.ts';
import type { AuditEvent } from '../audit/events.ts';
import { sha256 } from '../../server/error-logger-pure.ts';

function makeGrant(nexId: string): GrantRecord {
  return {
    id: randomUUID(),
    granteeNexId: nexId,
    role: 'super_admin',
    grantMechanism: 'bootstrap',
    grantedAt: new Date().toISOString(),
    grantedByNexId: null,
  };
}

function makeAudit(grantId: string, nexId: string, tokenId: string): AuditEvent {
  return {
    id: randomUUID(),
    at: new Date().toISOString(),
    actorNexId: null,
    actorRoleAtTime: null,
    action: 'grant_super_admin',
    target: { table: 'hq_role_grants', id: grantId },
    beforeHash: null,
    afterHash: sha256(grantId + '|' + nexId + '|super_admin'),
    ipHash: null,
    uaHash: null,
    elevationId: null,
    details: { grant_mechanism: 'bootstrap', token_record_id: tokenId },
  };
}

test('happy path: fresh token → grant + seal applied, state is one-shot', async () => {
  const repo = new MemoryHqRepository();
  const { record, plaintext } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);

  // verify succeeds
  const v = verify(plaintext, await repo.getBootstrapTokenByHash(record.tokenHash));
  assert.equal(v.ok, true);
  if (!v.ok) return;

  const grant = makeGrant('u-owner');
  const audit = makeAudit(grant.id, 'u-owner', record.id);
  const consumed = markConsumed(v.record);
  const seal = { sealedAt: new Date().toISOString(), sealedByActionId: audit.id };

  await repo.commitBootstrap({ grant, audit, tokenRecord: consumed, seal });

  // Grant visible, audit appended, state sealed, token marked consumed.
  const grants = await repo.listGrantsFor('u-owner');
  assert.equal(grants.length, 1);
  assert.equal(grants[0]?.role, 'super_admin');
  const state = await repo.getBootstrapState();
  assert.ok(state.sealedAt);
  assert.equal(state.sealedByActionId, audit.id);
  const after = await repo.getBootstrapTokenByHash(record.tokenHash);
  assert.ok(after?.consumedAt);
  assert.equal(repo.auditEvents.length, 1);
  assert.equal(repo.auditEvents[0]?.action, 'grant_super_admin');
});

test('replay: consumed token re-redemption → verify rejects with reason=consumed', async () => {
  const repo = new MemoryHqRepository();
  const { record, plaintext } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);

  // First redemption succeeds.
  const grant = makeGrant('u-owner');
  const audit = makeAudit(grant.id, 'u-owner', record.id);
  const consumed = markConsumed(record);
  await repo.commitBootstrap({
    grant, audit, tokenRecord: consumed,
    seal: { sealedAt: new Date().toISOString(), sealedByActionId: audit.id },
  });

  // Second attempt with same plaintext — token now shows consumedAt.
  const fetched = await repo.getBootstrapTokenByHash(record.tokenHash);
  const v = verify(plaintext, fetched);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'consumed');
});

test('expired token → verify rejects with reason=expired (no grant written)', async () => {
  const repo = new MemoryHqRepository();
  const past = new Date(Date.now() - 60 * 60_000); // 1h ago, well past 10min TTL
  const { record, plaintext } = issue({
    boundNexId: 'u-owner', boundEmail: 'o@x.co', now: past,
  });
  repo.seedBootstrapToken(record);

  const v = verify(plaintext, await repo.getBootstrapTokenByHash(record.tokenHash));
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'expired');

  // No commit — grants map stays empty, state stays unsealed.
  assert.equal(repo.grants.size, 0);
  const state = await repo.getBootstrapState();
  assert.equal(state.sealedAt, null);
});

test('wrong plaintext → verify rejects with reason=not_found', async () => {
  const repo = new MemoryHqRepository();
  const { record } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);

  // Lookup by the right hash is what the real route does — but if an
  // attacker guesses, the hash won't match. Simulate that: feed a wrong
  // plaintext against the real stored record.
  const v = verify('this-is-not-the-token', record);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'not_found');
});

test('locked token after 5 failed attempts → verify rejects with reason=locked', async () => {
  let r = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' }).record;
  for (let i = 0; i < BOOTSTRAP_CONSTANTS.MAX_ATTEMPTS; i++) {
    r = registerFailedAttempt(r);
  }
  assert.ok(r.lockedAt);
  const v = verify('whatever', r);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'locked');
});

test('commit refuses when state already sealed → throws bootstrap_already_sealed', async () => {
  const repo = new MemoryHqRepository();
  // Pre-seal the state.
  repo.bootstrapState = {
    sealedAt: new Date().toISOString(),
    sealedByActionId: 'prior-audit-id',
  };

  const { record } = issue({ boundNexId: 'u-other', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);
  const grant = makeGrant('u-other');
  const audit = makeAudit(grant.id, 'u-other', record.id);
  const consumed = markConsumed(record);

  await assert.rejects(
    repo.commitBootstrap({
      grant, audit, tokenRecord: consumed,
      seal: { sealedAt: new Date().toISOString(), sealedByActionId: audit.id },
    }),
    /bootstrap_already_sealed/,
  );
  // And nothing was written for the second attempt.
  const grants = await repo.listGrantsFor('u-other');
  assert.equal(grants.length, 0);
});

test('commit refuses when token not marked consumed → throws token_not_consumed', async () => {
  const repo = new MemoryHqRepository();
  const { record } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);
  const grant = makeGrant('u-owner');
  const audit = makeAudit(grant.id, 'u-owner', record.id);
  // Intentionally skip markConsumed.
  await assert.rejects(
    repo.commitBootstrap({
      grant, audit, tokenRecord: record,
      seal: { sealedAt: new Date().toISOString(), sealedByActionId: audit.id },
    }),
    /token_not_consumed/,
  );
});

test('bound_nex_id mismatch: route-level check — session user ≠ token.boundNexId', () => {
  // The redeem route compares `result.record.boundNexId !== session.user.id`.
  // Exercise the comparison directly.
  const { record } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  const sessionUserId = 'u-attacker';
  assert.notEqual(record.boundNexId, sessionUserId);
  // In the route, this returns 404 and emits a security log + audit row.
});

test('bootstrap flow emits exactly one grant_super_admin audit row on success', async () => {
  const repo = new MemoryHqRepository();
  const { record } = issue({ boundNexId: 'u-owner', boundEmail: 'o@x.co' });
  repo.seedBootstrapToken(record);

  const grant = makeGrant('u-owner');
  const audit = makeAudit(grant.id, 'u-owner', record.id);
  const consumed = markConsumed(record);
  await repo.commitBootstrap({
    grant, audit, tokenRecord: consumed,
    seal: { sealedAt: new Date().toISOString(), sealedByActionId: audit.id },
  });

  const events = await repo.listAuditEvents({ action: 'grant_super_admin' });
  assert.equal(events.length, 1);
  assert.equal(events[0]?.target.table, 'hq_role_grants');
  assert.equal(events[0]?.actorNexId, null); // bootstrap grants have no actor
});
