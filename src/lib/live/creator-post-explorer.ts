/**
 * NEX Live — pure helpers for the Creator Post Explorer.
 *
 * Isolated from the React component so the data-reduction logic can be
 * unit-tested under `node --test` (no DOM, no fetch).
 */
import type { FeedPost } from './types';

/**
 * Filter the raw creator-posts response down to what the explorer
 * should display:
 *   - exclude the currently-displayed post
 *   - preserve the server's publishedAt DESC order (the endpoint
 *     already orders this way; we do NOT re-sort)
 *
 * No invented placeholders, no fabricated count — if the creator has
 * only one post (the one being viewed), the result is an empty array
 * and the component renders the honest empty state.
 */
export function filterExplorerPosts(
  posts: readonly FeedPost[],
  excludePostId: string,
): FeedPost[] {
  const out: FeedPost[] = [];
  for (const p of posts) {
    if (p.id === excludePostId) continue;
    out.push(p);
  }
  return out;
}

