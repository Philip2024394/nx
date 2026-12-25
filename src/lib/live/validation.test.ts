/**
 * NEX Live — validation + media-shape invariants.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPTION_MAX,
  COMMENT_MAX,
  CONNECT_MESSAGE_MAX,
  addCommentSchema,
  createConnectSchema,
  createPostSchema,
  decideConnectSchema,
  feedTabSchema,
  notInterestedSchema,
  reportPostSchema,
  validateMediaShape,
} from './validation.ts';

test('createPostSchema accepts a minimal public text post', () => {
  const r = createPostSchema.parse({
    kind: 'text',
    caption: 'hello',
    media: { backgroundColor: '#111111' },
    audience: 'public',
  });
  assert.equal(r.kind, 'text');
  assert.equal(r.media.src, null);
  assert.equal(r.media.backgroundColor, '#111111');
  assert.deepEqual(r.audienceUserIds, []);
});

test('createPostSchema rejects captions over CAPTION_MAX', () => {
  const oversize = 'x'.repeat(CAPTION_MAX + 1);
  assert.throws(() =>
    createPostSchema.parse({
      kind: 'text', caption: oversize, media: {}, audience: 'public',
    }),
  );
});

test('createPostSchema rejects malformed backgroundColor', () => {
  assert.throws(() =>
    createPostSchema.parse({
      kind: 'text', caption: 'hi', media: { backgroundColor: 'red' }, audience: 'public',
    }),
  );
});

test('validateMediaShape — text posts cannot carry a media src', () => {
  const r = validateMediaShape({
    kind: 'text',
    caption: 'hi',
    media: { src: 'x', mimeType: null, width: null, height: null, durationMs: null, posterSrc: null, backgroundColor: '#111111' },
    music: null,
    audience: 'public',
    audienceUserIds: [],
  } as never);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'text_posts_cannot_have_media_src');
});

test('validateMediaShape — text posts require a caption', () => {
  const r = validateMediaShape({
    kind: 'text', caption: '   ',
    media: { src: null, mimeType: null, width: null, height: null, durationMs: null, posterSrc: null, backgroundColor: '#111111' },
    music: null, audience: 'public', audienceUserIds: [],
  } as never);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'text_posts_require_caption');
});

test('validateMediaShape — video posts require src', () => {
  const r = validateMediaShape({
    kind: 'video', caption: null,
    media: { src: null, mimeType: null, width: null, height: null, durationMs: null, posterSrc: null, backgroundColor: null },
    music: null, audience: 'public', audienceUserIds: [],
  } as never);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'media_src_required');
});

test('validateMediaShape — selected audience requires at least one userId', () => {
  const r = validateMediaShape({
    kind: 'text', caption: 'hi',
    media: { src: null, mimeType: null, width: null, height: null, durationMs: null, posterSrc: null, backgroundColor: '#111111' },
    music: null, audience: 'selected', audienceUserIds: [],
  } as never);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'selected_audience_requires_user_ids');
});

test('addCommentSchema rejects empty and overlong', () => {
  assert.throws(() => addCommentSchema.parse({ body: '' }));
  assert.throws(() => addCommentSchema.parse({ body: 'x'.repeat(COMMENT_MAX + 1) }));
});

test('createConnectSchema caps message to CONNECT_MESSAGE_MAX', () => {
  assert.throws(() =>
    createConnectSchema.parse({ recipientUserId: 'u', message: 'x'.repeat(CONNECT_MESSAGE_MAX + 1) }),
  );
  const r = createConnectSchema.parse({ recipientUserId: 'u' });
  assert.equal(r.sourcePostId, null);
  assert.equal(r.message, null);
});

test('decideConnectSchema restricts action to the four allowed verbs', () => {
  for (const action of ['accept', 'decline', 'withdraw', 'block'] as const) {
    assert.doesNotThrow(() => decideConnectSchema.parse({ action }));
  }
  assert.throws(() => decideConnectSchema.parse({ action: 'delete' }));
});

test('reportPostSchema requires a canonical reason', () => {
  assert.doesNotThrow(() => reportPostSchema.parse({ reason: 'spam' }));
  assert.throws(() => reportPostSchema.parse({ reason: 'whatever' }));
});

test('notInterestedSchema requires either targetUserId or postId', () => {
  assert.doesNotThrow(() => notInterestedSchema.parse({ postId: 'p1' }));
  assert.doesNotThrow(() => notInterestedSchema.parse({ targetUserId: 'u1' }));
  assert.throws(() => notInterestedSchema.parse({}));
});

test('feedTabSchema restricts to the three defined tabs', () => {
  for (const tab of ['for_you', 'subscribing', 'creator_hire'] as const) {
    assert.doesNotThrow(() => feedTabSchema.parse(tab));
  }
  assert.throws(() => feedTabSchema.parse('trending'));
});
