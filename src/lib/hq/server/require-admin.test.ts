/**
 * Admin gate access matrix.
 *
 * Tests the PURE decision core (no Next, no Supabase, no server-only).
 * The thin wrapper that produces a NextResponse is a one-liner on top.
 *
 * Covers the four owner-required levels:
 *   • Anonymous
 *   • Ordinary authenticated user (no grant)
 *   • Elevated / permission-restricted
 *   • Authorised admin
 *
 * Plus: revoked grant ignored, internal errors collapse to denial.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryHqRepository } from './../db/memory-adapter.ts';
import { decideAdmin, resolveRoleFromGrants } from './require-admin-pure.ts';

test('anon → denied with reason=anon', async () => {
  const repo = new MemoryHqRepository();
  const d = await decideAdmin({ user: null, repository: repo });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'anon');
});

test('authenticated visitor without grant → denied with reason=visitor', async () => {
  const repo = new MemoryHqRepository();
  const d = await decideAdmin({ user: { id: 'u-ordinary' }, repository: repo });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'visitor');
});

test('support role resolves', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g1', {
    id: 'g1',
    granteeNexId: 'u-support',
    role: 'support',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-support', new Set(['g1']));
  const role = await resolveRoleFromGrants(repo, 'u-support');
  assert.equal(role, 'support');
});

test('support lacks hq:users:suspend → denied', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g1', {
    id: 'g1',
    granteeNexId: 'u-support',
    role: 'support',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-support', new Set(['g1']));

  const d = await decideAdmin({
    user: { id: 'u-support' },
    repository: repo,
    permission: 'hq:users:suspend',
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'permission');
});

test('support with hq:dashboard:view → ok', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g2', {
    id: 'g2',
    granteeNexId: 'u-support',
    role: 'support',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-support', new Set(['g2']));

  const d = await decideAdmin({
    user: { id: 'u-support' },
    repository: repo,
    permission: 'hq:dashboard:view',
  });
  assert.equal(d.ok, true);
  if (d.ok) assert.equal(d.role, 'support');
});

test('admin role has hq:users:suspend and hq:dashboard:view', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('ga1', {
    id: 'ga1',
    granteeNexId: 'u-admin',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-admin', new Set(['ga1']));

  for (const perm of ['hq:dashboard:view', 'hq:users:suspend'] as const) {
    const d = await decideAdmin({
      user: { id: 'u-admin' },
      repository: repo,
      permission: perm,
    });
    assert.equal(d.ok, true, `admin should have ${perm}`);
    if (d.ok) assert.equal(d.role, 'admin');
  }
});

test('admin role LACKS hq:grants:issue (super_admin-only permission)', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('ga2', {
    id: 'ga2',
    granteeNexId: 'u-admin',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-admin', new Set(['ga2']));

  const d = await decideAdmin({
    user: { id: 'u-admin' },
    repository: repo,
    permission: 'hq:grants:issue',
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'permission');
});

test('super_admin has every permission', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g3', {
    id: 'g3',
    granteeNexId: 'u-super',
    role: 'super_admin',
    grantMechanism: 'bootstrap',
    grantedAt: new Date().toISOString(),
    grantedByNexId: null,
  });
  repo.grantsByUser.set('u-super', new Set(['g3']));

  for (const perm of ['hq:dashboard:view', 'hq:users:suspend', 'hq:grants:issue', 'hq:fx:refresh'] as const) {
    const d = await decideAdmin({
      user: { id: 'u-super' },
      repository: repo,
      permission: perm,
    });
    assert.equal(d.ok, true, `super_admin should have ${perm}`);
  }
});

test('revoked grant is ignored', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g4', {
    id: 'g4',
    granteeNexId: 'u-revoked',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date(Date.now() - 86400000).toISOString(),
    grantedByNexId: 'owner',
    revokedAt: new Date().toISOString(),
    revokedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-revoked', new Set(['g4']));

  const d = await decideAdmin({ user: { id: 'u-revoked' }, repository: repo });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'visitor');
});

test('requireElevation without elevation id → denied', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g5', {
    id: 'g5',
    granteeNexId: 'u-elev',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-elev', new Set(['g5']));

  const d = await decideAdmin({
    user: { id: 'u-elev' },
    repository: repo,
    requireElevation: true,
    elevationId: null,
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'no_elevation');
});

test('requireElevation with expired elevation → denied', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g6', {
    id: 'g6',
    granteeNexId: 'u-expired',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-expired', new Set(['g6']));
  const nineHoursAgo = new Date(Date.now() - 9 * 3600_000).toISOString();
  repo.elevations.set('e1', {
    id: 'e1',
    nexId: 'u-expired',
    elevatedAt: nineHoursAgo,
    lastUsedAt: nineHoursAgo,
  });

  const d = await decideAdmin({
    user: { id: 'u-expired' },
    repository: repo,
    requireElevation: true,
    elevationId: 'e1',
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'elevation_invalid');
});

test('requireElevation with foreign user-id → denied', async () => {
  const repo = new MemoryHqRepository();
  repo.grants.set('g7', {
    id: 'g7',
    granteeNexId: 'u-a',
    role: 'admin',
    grantMechanism: 'admin_grant',
    grantedAt: new Date().toISOString(),
    grantedByNexId: 'owner',
  });
  repo.grantsByUser.set('u-a', new Set(['g7']));
  const now = new Date().toISOString();
  // Elevation belongs to a DIFFERENT user.
  repo.elevations.set('e2', {
    id: 'e2',
    nexId: 'u-b',
    elevatedAt: now,
    lastUsedAt: now,
  });

  const d = await decideAdmin({
    user: { id: 'u-a' },
    repository: repo,
    requireElevation: true,
    elevationId: 'e2',
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'elevation_invalid');
});

test('repository exception collapses to reason=internal (never leaks)', async () => {
  const broken = {
    listGrantsFor: async () => {
      throw new Error('boom');
    },
    getElevation: async () => null,
    saveElevation: async () => undefined,
    getUser: async () => null,
    getBootstrapTokenByHash: async () => null,
    getBootstrapState: async () => ({ sealedAt: null, sealedByActionId: null }),
    appendAuditEvent: async () => undefined,
    listAuditEvents: async () => [],
    commitBootstrap: async () => undefined,
  };
  const d = await decideAdmin({
    user: { id: 'u-x' },
    repository: broken as unknown as Parameters<typeof decideAdmin>[0]['repository'],
  });
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.reason, 'internal');
});
