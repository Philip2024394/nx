import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryHqRepository } from './memory-adapter.ts';
import { issue, markConsumed } from '../bootstrap/token.ts';
import type { AuditEvent } from '../audit/events.ts';
import type { GrantRecord } from './adapter.ts';

function buildValidBootstrapInput(repo: MemoryHqRepository) {
  // Seed a user that will be elevated
  repo.seedUser({ nexId: 'NX-000042', role: 'visitor', createdAt: '2026-12-18T09:00:00.000Z' });

  const { record } = issue({
    boundNexId: 'NX-000042',
    boundEmail: 'alice@example.com',
    now: new Date('2026-12-18T10:00:00.000Z'),
  });
  const consumedToken = markConsumed(record, new Date('2026-12-18T10:05:00.000Z'));

  const grant: GrantRecord = {
    id: 'grant_01',
    granteeNexId: 'NX-000042',
    role: 'super_admin',
    grantMechanism: 'bootstrap',
    grantedAt: '2026-12-18T10:05:00.000Z',
    grantedByNexId: null,
  };

  const audit: AuditEvent = {
    id: 'evt_01',
    at: '2026-12-18T10:05:00.000Z',
    actorNexId: null,
    actorRoleAtTime: null,
    action: 'grant_super_admin',
    target: { table: 'admin_grants', id: 'grant_01' },
    beforeHash: null,
    afterHash: 'sha256:aaa',
    ipHash: 'sha256:ip',
    uaHash: 'sha256:ua',
    elevationId: null,
    details: {},
  };

  const seal = { sealedAt: '2026-12-18T10:05:00.000Z', sealedByActionId: 'evt_01' };

  return { consumedToken, grant, audit, seal };
}

test('commitBootstrap applies all four writes atomically', async () => {
  const repo = new MemoryHqRepository();
  const input = buildValidBootstrapInput(repo);
  await repo.commitBootstrap({
    grant: input.grant,
    audit: input.audit,
    tokenRecord: input.consumedToken,
    seal: input.seal,
  });
  assert.equal((await repo.listGrantsFor('NX-000042')).length, 1);
  assert.equal((await repo.listAuditEvents()).length, 1);
  assert.equal((await repo.getBootstrapState()).sealedAt, '2026-12-18T10:05:00.000Z');
  assert.ok(repo.bootstrapTokens.get(input.consumedToken.tokenHash)?.consumedAt);
});

test('commitBootstrap refuses second bootstrap after seal', async () => {
  const repo = new MemoryHqRepository();
  const a = buildValidBootstrapInput(repo);
  await repo.commitBootstrap({ grant: a.grant, audit: a.audit, tokenRecord: a.consumedToken, seal: a.seal });
  const b = buildValidBootstrapInput(repo);
  await assert.rejects(() => repo.commitBootstrap({
    grant: { ...b.grant, id: 'grant_02' },
    audit: { ...b.audit, id: 'evt_02' },
    tokenRecord: b.consumedToken,
    seal: { sealedAt: '2026-12-18T11:00:00.000Z', sealedByActionId: 'evt_02' },
  }), /bootstrap_already_sealed/);
});

test('commitBootstrap refuses if token not consumed', async () => {
  const repo = new MemoryHqRepository();
  const input = buildValidBootstrapInput(repo);
  const unconsumed = { ...input.consumedToken, consumedAt: undefined };
  await assert.rejects(() => repo.commitBootstrap({
    grant: input.grant, audit: input.audit, tokenRecord: unconsumed, seal: input.seal,
  }), /token_not_consumed/);
  assert.equal((await repo.listAuditEvents()).length, 0, 'no partial write');
});

test('commitBootstrap refuses malformed audit and writes nothing', async () => {
  const repo = new MemoryHqRepository();
  const input = buildValidBootstrapInput(repo);
  const badAudit = { ...input.audit, action: 'not_a_real_action' } as unknown as AuditEvent;
  await assert.rejects(() => repo.commitBootstrap({
    grant: input.grant, audit: badAudit, tokenRecord: input.consumedToken, seal: input.seal,
  }));
  assert.equal(repo.grants.size, 0);
  assert.equal(repo.auditEvents.length, 0);
  assert.equal(repo.bootstrapState.sealedAt, null);
});

test('appendAuditEvent rejects malformed shape', async () => {
  const repo = new MemoryHqRepository();
  const bad = { id: '1', action: 'nope' } as unknown as AuditEvent;
  await assert.rejects(() => repo.appendAuditEvent(bad));
});

test('listAuditEvents filters by action and since', async () => {
  const repo = new MemoryHqRepository();
  const base = {
    actorNexId: 'NX-1', actorRoleAtTime: 'admin' as const,
    target: { table: 't', id: 'x' },
    beforeHash: null, afterHash: null, ipHash: null, uaHash: null, elevationId: null,
    details: {},
  };
  await repo.appendAuditEvent({ ...base, id: '1', at: '2026-12-18T10:00:00.000Z', action: 'suspend_user' });
  await repo.appendAuditEvent({ ...base, id: '2', at: '2026-12-18T11:00:00.000Z', action: 'restore_user' });
  await repo.appendAuditEvent({ ...base, id: '3', at: '2026-12-18T12:00:00.000Z', action: 'suspend_user' });
  assert.equal((await repo.listAuditEvents({ action: 'suspend_user' })).length, 2);
  assert.equal((await repo.listAuditEvents({ since: '2026-12-18T10:30:00.000Z' })).length, 2);
});
