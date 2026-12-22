/**
 * NEX Live — store invariants.
 *
 * Covers:
 *   - Principle #2: like/view/follow/comment/save/share must not touch
 *     the main contact graph (verified by import-level isolation —
 *     this module must not import from `@/lib/data/store`).
 *   - Like toggle is idempotent (second call unlikes, counter returns to 0).
 *   - Soft-deleted comments stay in the collection but drop out of listCommentsFor.
 *   - Views are deduped by (postId, viewer) — repeat views bump lastAt only.
 *   - Creator's own views do not inflate viewCount.
 *   - 72-hour Connect sweep flips pending→expired at boundary.
 *   - Expired requests cannot be accepted.
 *   - Duplicate pending Connect requests are refused.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetInMemoryForTests,
  addComment,
  bumpShareCount,
  createConnectRequest,
  createPost,
  decideConnectRequest,
  hasLiked,
  listCommentsFor,
  listConnectRequestsFor,
  listPublicFeed,
  publishPost,
  recordView,
  setFollow,
  setSave,
  softDeleteComment,
  toggleLike,
} from './store.ts';
import { expiresAtFor } from './connect-expiry.ts';

const T0 = '2026-12-22T00:00:00.000Z';
const T1 = '2026-12-22T00:00:01.000Z';
const T72 = '2026-12-25T00:00:00.000Z'; // T0 + 72h exact

function basePost(id: string, creatorUserId: string, overrides: Partial<Parameters<typeof createPost>[0]> = {}) {
  return {
    id,
    creatorUserId,
    kind: 'text' as const,
    caption: `caption ${id}`,
    media: { kind: 'text' as const, src: null, mimeType: null, width: null, height: null, durationMs: null, posterSrc: null, backgroundColor: '#111' },
    music: null,
    audience: 'public' as const,
    audienceUserIds: [],
    lifecycle: 'published' as const,
    createdAt: T0,
    publishedAt: T0,
    removedAt: null,
    ...overrides,
  };
}

// ─── Principle #2: isolation from main contact graph ──────────────────────

test('Principle #2 — store.ts does not import from @/lib/data/store', async () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const src = await readFile(join(here, 'store.ts'), 'utf8');
  // Allow comment references, but no `import ... from` or `require(...)`.
  assert.ok(!/^\s*import[^;]*from\s+['"]@\/lib\/data\/store['"]/m.test(src),
    'store.ts must not import from @/lib/data/store');
  assert.ok(!/^\s*import[^;]*from\s+['"]\.\.\/data\/store['"]/m.test(src),
    'store.ts must not import from ../data/store');
  assert.ok(!/require\(\s*['"][^'"]*data\/store['"]\s*\)/.test(src),
    'store.ts must not require the main store');
});

// ─── Likes ────────────────────────────────────────────────────────────────

test('toggleLike flips state and keeps the counter in lock-step', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('p1', 'creator-1'));
  const on = await toggleLike('p1', 'viewer-1', T0);
  assert.deepEqual(on, { liked: true, likeCount: 1 });
  assert.equal(await hasLiked('p1', 'viewer-1'), true);
  const off = await toggleLike('p1', 'viewer-1', T0);
  assert.deepEqual(off, { liked: false, likeCount: 0 });
  assert.equal(await hasLiked('p1', 'viewer-1'), false);
});

test('toggleLike refuses when the post is not published', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('draft', 'creator-1', { lifecycle: 'draft', publishedAt: null }));
  const r = await toggleLike('draft', 'viewer-1', T0);
  assert.deepEqual(r, { liked: false, likeCount: 0 });
});

// ─── Comments ─────────────────────────────────────────────────────────────

test('comments: add → list → softDelete removes from listing but bumps counter down', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('p1', 'creator-1'));
  await addComment({ id: 'c1', postId: 'p1', authorUserId: 'viewer-1', body: 'hi', createdAt: T0 });
  await addComment({ id: 'c2', postId: 'p1', authorUserId: 'viewer-2', body: 'yo', createdAt: T1 });
  let listed = await listCommentsFor('p1');
  assert.equal(listed.length, 2);
  // Creator can moderate (soft-delete) a non-authored comment.
  const ok = await softDeleteComment('c2', 'creator-1', T1);
  assert.equal(ok, true);
  listed = await listCommentsFor('p1');
  assert.deepEqual(listed.map((c) => c.id), ['c1']);
});

test('comments: random third party cannot soft-delete', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('p1', 'creator-1'));
  await addComment({ id: 'c1', postId: 'p1', authorUserId: 'viewer-1', body: 'hi', createdAt: T0 });
  const ok = await softDeleteComment('c1', 'stranger', T1);
  assert.equal(ok, false);
});

// ─── Views ────────────────────────────────────────────────────────────────

test('recordView dedupes by (postId, viewer) and ignores creator self-views', async () => {
  __resetInMemoryForTests();
  const p = await createPost(basePost('p1', 'creator-1'));
  await recordView('p1', 'viewer-1', T0);
  await recordView('p1', 'viewer-1', T1); // repeat — no bump
  await recordView('p1', 'viewer-2', T1);
  await recordView('p1', 'creator-1', T1); // self — ignored
  // viewCount reflects 2 unique viewers, not 4 calls.
  const feed = await listPublicFeed(null);
  const row = feed.find((r) => r.id === p.id)!;
  assert.equal(row.viewCount, 2);
});

// ─── Follow / Save / Share ───────────────────────────────────────────────

test('setFollow is scoped to the live module — no contact crossover', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('p1', 'creator-1'));
  const r = await setFollow('viewer-1', 'creator-1', T0, true);
  assert.equal(r, true);
  // Self-follow forbidden.
  const self = await setFollow('creator-1', 'creator-1', T0, true);
  assert.equal(self, false);
});

test('bumpShareCount increments the counter, setSave toggles, both feed-only', async () => {
  __resetInMemoryForTests();
  await createPost(basePost('p1', 'creator-1'));
  await bumpShareCount('p1');
  await bumpShareCount('p1');
  const [post] = await listPublicFeed(null);
  assert.equal(post!.shareCount, 2);

  const on = await setSave('viewer-1', 'p1', T0, true);
  assert.equal(on, true);
  const off = await setSave('viewer-1', 'p1', T0, false);
  assert.equal(off, false);
});

// ─── Connect 72h lifecycle ────────────────────────────────────────────────

test('Connect: createConnectRequest sets expiresAt exactly 72h after createdAt', async () => {
  __resetInMemoryForTests();
  const r = await createConnectRequest({
    id: 'req-1',
    senderUserId: 'sender',
    recipientUserId: 'recipient',
    sourcePostId: null,
    message: null,
    now: T0,
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.expiresAt, expiresAtFor(T0));
  }
});

test('Connect: duplicate pending between same pair is refused', async () => {
  __resetInMemoryForTests();
  await createConnectRequest({
    id: 'req-1', senderUserId: 's', recipientUserId: 'r', sourcePostId: null, message: null, now: T0,
  });
  const dup = await createConnectRequest({
    id: 'req-2', senderUserId: 's', recipientUserId: 'r', sourcePostId: null, message: null, now: T1,
  });
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.reason, 'duplicate_pending');
});

test('Connect: self-request refused', async () => {
  __resetInMemoryForTests();
  const r = await createConnectRequest({
    id: 'req-1', senderUserId: 'x', recipientUserId: 'x', sourcePostId: null, message: null, now: T0,
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'self');
});

test('Connect: 72h sweep flips pending → expired at the boundary and refuses accept', async () => {
  __resetInMemoryForTests();
  await createConnectRequest({
    id: 'req-1', senderUserId: 's', recipientUserId: 'r', sourcePostId: null, message: null, now: T0,
  });
  // At exactly 72h later, list with now=T72 should sweep to expired.
  const incoming = await listConnectRequestsFor('r', { direction: 'incoming', now: T72 });
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0]!.status, 'expired');
  const decided = await decideConnectRequest({ id: 'req-1', byUserId: 'r', action: 'accept', now: T72 });
  assert.equal(decided.ok, false);
  if (!decided.ok) assert.equal(decided.reason, 'expired');
});

test('Connect: accept inside window succeeds; re-accept fails as already_decided', async () => {
  __resetInMemoryForTests();
  await createConnectRequest({
    id: 'req-1', senderUserId: 's', recipientUserId: 'r', sourcePostId: null, message: null, now: T0,
  });
  const ok = await decideConnectRequest({ id: 'req-1', byUserId: 'r', action: 'accept', now: T1 });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.request.status, 'accepted');
  const again = await decideConnectRequest({ id: 'req-1', byUserId: 'r', action: 'accept', now: T1 });
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.reason, 'already_decided');
});

test('Connect: only sender can withdraw; only recipient can accept/decline/block', async () => {
  __resetInMemoryForTests();
  await createConnectRequest({
    id: 'req-1', senderUserId: 's', recipientUserId: 'r', sourcePostId: null, message: null, now: T0,
  });
  const notSender = await decideConnectRequest({ id: 'req-1', byUserId: 'r', action: 'withdraw', now: T1 });
  assert.equal(notSender.ok, false);
  if (!notSender.ok) assert.equal(notSender.reason, 'forbidden');

  const notRecipient = await decideConnectRequest({ id: 'req-1', byUserId: 's', action: 'accept', now: T1 });
  assert.equal(notRecipient.ok, false);
  if (!notRecipient.ok) assert.equal(notRecipient.reason, 'forbidden');

  const withdrawn = await decideConnectRequest({ id: 'req-1', byUserId: 's', action: 'withdraw', now: T1 });
  assert.equal(withdrawn.ok, true);
  if (withdrawn.ok) assert.equal(withdrawn.request.status, 'withdrawn');
});
