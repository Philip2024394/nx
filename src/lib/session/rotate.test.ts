import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { rotateSession, revokeSession, COOKIE_OPTS } from './rotate.ts';
import { __unsafe_loadStore } from '../data/store.ts';

function expectedMac(sid: string): string {
  const secret = process.env.NEX_SESSION_SECRET || 'dev-insecure-secret-change-me';
  return createHmac('sha256', secret).update(sid).digest('base64url');
}

test('rotateSession writes a new session row bound to userId', async () => {
  const r = await rotateSession('user-A', null);
  const store = await __unsafe_loadStore();
  assert.ok(store.sessions[r.sid]);
  assert.equal(store.sessions[r.sid]!.userId, 'user-A');
});

test('rotateSession signs the new sid with the HMAC secret', async () => {
  const r = await rotateSession('user-B', null);
  const dot = r.signedCookie.lastIndexOf('.');
  const sid = r.signedCookie.slice(0, dot);
  const mac = r.signedCookie.slice(dot + 1);
  assert.equal(sid, r.sid);
  assert.equal(mac, expectedMac(r.sid));
});

test('rotateSession deletes the previous sid if it exists', async () => {
  const first = await rotateSession('user-C', null);
  const second = await rotateSession('user-C', first.sid);
  const store = await __unsafe_loadStore();
  assert.equal(store.sessions[first.sid], undefined, 'previous sid should be gone');
  assert.ok(store.sessions[second.sid], 'new sid should exist');
  assert.equal(second.previousSid, first.sid);
});

test('rotateSession tolerates an unknown previousSid', async () => {
  const r = await rotateSession('user-D', 'sid-that-never-existed');
  assert.ok(r.sid);
  assert.equal(r.previousSid, 'sid-that-never-existed');
});

test('rotateSession rejects an empty userId', async () => {
  await assert.rejects(() => rotateSession('', null));
});

test('rotateSession produces distinct sids on each call for the same user', async () => {
  const a = await rotateSession('user-E', null);
  const b = await rotateSession('user-E', null);
  assert.notEqual(a.sid, b.sid);
  assert.notEqual(a.signedCookie, b.signedCookie);
});

test('revokeSession removes a known sid', async () => {
  const r = await rotateSession('user-F', null);
  await revokeSession(r.sid);
  const store = await __unsafe_loadStore();
  assert.equal(store.sessions[r.sid], undefined);
});

test('revokeSession is a no-op on an unknown sid', async () => {
  await revokeSession('sid-unknown-xyz'); // should not throw
  assert.ok(true);
});

test('COOKIE_OPTS carries the shared cookie name + flags', () => {
  assert.equal(COOKIE_OPTS.name, 'nex_sid');
  assert.equal(COOKIE_OPTS.httpOnly, true);
  assert.equal(COOKIE_OPTS.sameSite, 'lax');
  assert.equal(COOKIE_OPTS.path, '/');
});
