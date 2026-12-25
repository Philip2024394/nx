import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterExplorerPosts } from './creator-post-explorer.ts';
import type { FeedPost } from './types.ts';

function makePost(id: string, overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id,
    creatorUserId: 'c1',
    kind: 'image',
    caption: null,
    media: {
      kind: 'image',
      src: `https://cdn/${id}.jpg`,
      mimeType: 'image/jpeg',
      width: 1080,
      height: 1920,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#111',
    },
    music: null,
    audience: 'public',
    audienceUserIds: [],
    lifecycle: 'published',
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    shareCount: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    publishedAt: '2026-12-01T00:00:00.000Z',
    removedAt: null,
    ...overrides,
  } as FeedPost;
}

test('filterExplorerPosts excludes the current post by id', () => {
  const posts = [makePost('a'), makePost('b'), makePost('c')];
  const out = filterExplorerPosts(posts, 'b');
  assert.deepEqual(out.map((p) => p.id), ['a', 'c']);
});

test('filterExplorerPosts preserves server order (no re-sort)', () => {
  // The API orders by publishedAt DESC. The helper MUST NOT re-sort.
  const posts = [
    makePost('x', { publishedAt: '2026-12-10T00:00:00.000Z' }),
    makePost('y', { publishedAt: '2026-12-08T00:00:00.000Z' }),
    makePost('z', { publishedAt: '2026-12-05T00:00:00.000Z' }),
  ];
  const out = filterExplorerPosts(posts, 'y');
  assert.deepEqual(out.map((p) => p.id), ['x', 'z']);
});

test('filterExplorerPosts returns empty array when creator only has the current post', () => {
  const posts = [makePost('only')];
  const out = filterExplorerPosts(posts, 'only');
  assert.deepEqual(out, []);
});

test('filterExplorerPosts returns empty array for empty input', () => {
  assert.deepEqual(filterExplorerPosts([], 'any'), []);
});

test('filterExplorerPosts does NOT inject placeholders or synthetic entries', () => {
  // Honest-zero rule: if the server returns 0 posts, the helper returns
  // 0 posts. The component renders the empty state from that.
  const posts: FeedPost[] = [];
  const out = filterExplorerPosts(posts, 'current');
  assert.equal(out.length, 0);
});

