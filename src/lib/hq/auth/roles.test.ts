import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLES, PERMISSIONS, ROLE_PERMISSIONS,
  hasPermission, assertPermission, isRole,
} from './roles.ts';

test('visitor has no HQ permissions', () => {
  assert.equal(ROLE_PERMISSIONS.visitor.length, 0);
  for (const p of PERMISSIONS) {
    assert.equal(hasPermission('visitor', p), false);
  }
});

test('support has only read + alert-ack permissions', () => {
  assert.ok(hasPermission('support', 'hq:dashboard:view'));
  assert.ok(hasPermission('support', 'hq:users:read'));
  assert.ok(hasPermission('support', 'hq:alerts:acknowledge'));
  assert.equal(hasPermission('support', 'hq:users:suspend'), false);
  assert.equal(hasPermission('support', 'hq:grants:issue'), false);
  assert.equal(hasPermission('support', 'hq:messages:redact'), false);
});

test('admin cannot issue or revoke grants', () => {
  assert.equal(hasPermission('admin', 'hq:grants:issue'), false);
  assert.equal(hasPermission('admin', 'hq:grants:revoke'), false);
});

test('admin can moderate content', () => {
  assert.ok(hasPermission('admin', 'hq:users:suspend'));
  assert.ok(hasPermission('admin', 'hq:users:restore'));
  assert.ok(hasPermission('admin', 'hq:messages:redact'));
});

test('super_admin has every permission', () => {
  for (const p of PERMISSIONS) {
    assert.ok(hasPermission('super_admin', p), `super_admin missing ${p}`);
  }
});

test('assertPermission throws generic error on denial', () => {
  assert.throws(() => assertPermission('support', 'hq:grants:issue'), /hq_permission_denied/);
});

test('assertPermission passes on allowed', () => {
  assertPermission('admin', 'hq:users:suspend');
});

test('isRole accepts known roles, rejects others', () => {
  for (const r of ROLES) assert.ok(isRole(r));
  assert.equal(isRole('owner'), false);
  assert.equal(isRole(''), false);
  assert.equal(isRole(undefined), false);
  assert.equal(isRole(42), false);
});
