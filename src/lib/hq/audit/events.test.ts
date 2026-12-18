import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAuditEvent, safeParseAuditEvent } from './events.ts';

const VALID = {
  id: 'evt_01',
  at: '2026-12-18T10:00:00.000Z',
  actorNexId: 'NX-000001',
  actorRoleAtTime: 'super_admin' as const,
  action: 'grant_admin' as const,
  target: { table: 'admin_grants', id: 'grant_01' },
  beforeHash: null,
  afterHash: 'sha256:abcd',
  ipHash: 'sha256:ip',
  uaHash: 'sha256:ua',
  elevationId: 'e1',
  details: { note: 'promoted support → admin' },
};

test('valid event parses', () => {
  const e = parseAuditEvent(VALID);
  assert.equal(e.action, 'grant_admin');
});

test('bootstrap grant may have null actor', () => {
  const e = parseAuditEvent({
    ...VALID,
    actorNexId: null,
    actorRoleAtTime: null,
    action: 'grant_super_admin',
    elevationId: null,
    beforeHash: null,
  });
  assert.equal(e.actorNexId, null);
});

test('unknown action is rejected', () => {
  const r = safeParseAuditEvent({ ...VALID, action: 'drop_everything' });
  assert.equal(r.success, false);
});

test('missing timestamp is rejected', () => {
  const { at: _, ...rest } = VALID;
  const r = safeParseAuditEvent(rest);
  assert.equal(r.success, false);
});

test('non-ISO timestamp is rejected', () => {
  const r = safeParseAuditEvent({ ...VALID, at: 'yesterday' });
  assert.equal(r.success, false);
});

test('target.table and target.id are required', () => {
  const r = safeParseAuditEvent({ ...VALID, target: { table: 'x' } });
  assert.equal(r.success, false);
});

test('details defaults to empty object', () => {
  const { details: _, ...rest } = VALID;
  const e = parseAuditEvent(rest);
  assert.deepEqual(e.details, {});
});
