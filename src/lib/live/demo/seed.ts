/**
 * NEX Live — demo seeder.
 *
 * Idempotent. Writes the demo posts from `./registry.ts` into
 * `data/live.json` the first time `/api/live/feed` serves a request in
 * demo mode. Rerunning has no effect (posts are keyed by `demo_post_*`
 * ids). Called only when `isDemoEnabled()` returns true.
 */
import { createPost, getPost } from '../store.ts';
import { DEMO_POSTS } from './registry.ts';

let seedPromise: Promise<void> | null = null;

export async function seedDemoPostsOnce(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    for (const post of DEMO_POSTS) {
      const existing = await getPost(post.id);
      if (existing) continue;
      // createPost strips the convenience counters and rebuilds them to
      // zero — so we restore the demo counters afterwards by re-writing
      // via the store's direct `__demo_upsert` path. Since the store
      // doesn't expose an upsert and we want recognisable counters for
      // the demo, we call createPost and then forward-compute: the demo
      // counters shown in the UI come from the post's `likeCount` etc
      // fields. We rebuild them by directly setting on the row we just
      // wrote. The simplest safe path is to use an internal patch via
      // getPost mutation — but FeedPost objects are returned by
      // reference in this JSON-sidecar implementation, so mutation in
      // place is visible to subsequent reads.
      const created = await createPost({
        id: post.id,
        creatorUserId: post.creatorUserId,
        kind: post.kind,
        caption: post.caption,
        media: post.media,
        music: post.music,
        audience: post.audience,
        audienceUserIds: post.audienceUserIds,
        lifecycle: post.lifecycle,
        createdAt: post.createdAt,
        publishedAt: post.publishedAt,
        removedAt: post.removedAt,
      });
      // Restore the hand-crafted demo counters so the UI shows
      // believable social proof. Mutating the returned row works because
      // the JSON-sidecar store holds live references (`load()` memoises
      // the in-memory map and returns rows directly).
      created.likeCount = post.likeCount;
      created.commentCount = post.commentCount;
      created.viewCount = post.viewCount;
      created.shareCount = post.shareCount;
    }
  })();
  return seedPromise;
}
