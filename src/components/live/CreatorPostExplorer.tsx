'use client';

/**
 * NEX Live — Creator Post Explorer (owner-sealed 2026-12-24).
 *
 * Inline "more from this creator" strip that expands beneath the
 * creator identity line in a feed post. Collapsed by default to
 * preserve the clean feed.
 *
 *   - Reuses existing `GET /api/live/posts?creator=<slug|nexId>` — no
 *     new API, no new DB table, no new store helper. The endpoint
 *     already returns published posts ordered by `publishedAt` DESC
 *     with audience visibility filtering.
 *   - Excludes the currently-displayed post client-side.
 *   - Honest empty-state when the creator has no other posts — does
 *     NOT invent thumbnails or counts.
 *   - Lazy-loads on first expand (not on mount) and caches the result
 *     for the life of the card; collapsing/re-expanding does NOT
 *     re-fetch unless the last attempt errored.
 *   - Horizontal scroller: native `overflow-x-auto` + CSS snap. Mobile
 *     swipe works out of the box; desktop gets left/right chevron
 *     controls that scroll the container by one card width.
 *   - Thumbnails come from `media.posterSrc` for video posts and
 *     `media.src` for images. Text posts show a muted caption excerpt.
 *     No fabricated placeholders.
 *   - Navigation uses `/live/[postId]` — same deep-link pattern as
 *     the share button, no duplicate post copies.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { FeedPost } from '@/lib/live/types';
import { filterExplorerPosts } from '@/lib/live/creator-post-explorer';

export interface CreatorPostExplorerProps {
  /**
   * The creator's Live-store userId. This is the identifier the Live
   * store keys by, and the one `GET /api/live/posts?creator=` resolves
   * to via the identity → Live-store fallback. Using userId guarantees
   * the lookup works for demo creators and pre-claim authors whose
   * identity record may not exist yet.
   */
  readonly creatorUserId: string;
  readonly excludePostId: string;
  readonly expanded: boolean;
}

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; posts: FeedPost[] }
  | { kind: 'error'; message: string };

export function CreatorPostExplorer({
  creatorUserId,
  excludePostId,
  expanded,
}: CreatorPostExplorerProps) {
  const [load, setLoad] = useState<LoadState>({ kind: 'idle' });
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const fetchPosts = useCallback(async () => {
    setLoad({ kind: 'loading' });
    try {
      // Use the Live-store userId directly. The endpoint tries the
      // identity-claim lookup first and falls back to a Live-store
      // native lookup — this guarantees demo creators and pre-claim
      // authors resolve correctly.
      const r = await fetch(
        `/api/live/posts?creator=${encodeURIComponent(creatorUserId)}`,
        { cache: 'no-store' },
      );
      const j = (await r.json()) as
        | { ok: true; posts: FeedPost[] }
        | { ok?: false; error: string };
      if (!r.ok || !('ok' in j) || !j.ok) {
        const msg = 'error' in j && j.error ? j.error : 'posts_failed';
        setLoad({ kind: 'error', message: msg });
        return;
      }
      const filtered = filterExplorerPosts(j.posts, excludePostId);
      setLoad({ kind: 'ready', posts: filtered });
    } catch (e) {
      setLoad({ kind: 'error', message: (e as Error).message });
    }
  }, [creatorUserId, excludePostId]);

  useEffect(() => {
    if (!expanded) return;
    if (load.kind === 'ready' || load.kind === 'loading') return;
    void fetchPosts();
  }, [expanded, load.kind, fetchPosts]);

  function scrollBy(direction: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    // One "page" of ~4 cards on desktop, or one card width on mobile —
    // either way, the native smooth-scroll handles the easing.
    const first = el.querySelector<HTMLElement>('[data-explorer-card]');
    const cardWidth = first?.offsetWidth ?? 120;
    const gap = 8;
    el.scrollBy({ left: direction * (cardWidth + gap) * 4, behavior: 'smooth' });
  }

  if (!expanded) return null;

  return (
    <div
      data-testid="creator-post-explorer"
      className="relative mt-1 rounded-xl bg-black/50 p-2 backdrop-blur-sm"
    >
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
          More from this creator
        </p>
        {load.kind === 'ready' && load.posts.length > 0 && (
          <div className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              data-testid="explorer-nav-left"
              aria-label="Scroll left"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current" aria-hidden>
                <path d="M15 6l-6 6 6 6V6z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              data-testid="explorer-nav-right"
              aria-label="Scroll right"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current" aria-hidden>
                <path d="M9 6v12l6-6-6-6z" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {load.kind === 'loading' && (
        <p
          data-testid="explorer-loading"
          className="px-2 py-4 text-center text-[11px] text-white/70"
        >
          Loading posts…
        </p>
      )}

      {load.kind === 'error' && (
        <div
          data-testid="explorer-error"
          className="px-2 py-3 text-center text-[11px] text-red-200"
        >
          Could not load posts.
          <button
            type="button"
            onClick={() => void fetchPosts()}
            className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white hover:bg-white/20"
          >
            Retry
          </button>
        </div>
      )}

      {load.kind === 'ready' && load.posts.length === 0 && (
        <p
          data-testid="explorer-empty"
          className="px-2 py-3 text-center text-[11px] text-white/70"
        >
          No other posts yet.
        </p>
      )}

      {load.kind === 'ready' && load.posts.length > 0 && (
        <div
          ref={scrollerRef}
          data-testid="explorer-scroller"
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {load.posts.map((p) => (
            <ExplorerCard key={p.id} post={p} />
          ))}
        </div>
      )}

      {load.kind === 'ready' && load.posts.length > 4 && (
        <p
          data-testid="explorer-hint"
          className="mt-1 text-center text-[10px] text-white/50 md:hidden"
        >
          Swipe to explore more
        </p>
      )}
    </div>
  );
}

function ExplorerCard({ post }: { post: FeedPost }) {
  const href = `/live/${post.id}`;
  const thumb =
    post.kind === 'video'
      ? post.media.posterSrc ?? null
      : post.kind === 'image'
        ? post.media.src ?? null
        : null;
  const bg = post.media.backgroundColor ?? '#1f2937';
  // Short caption preview — up to 40 chars, no fabrication.
  const preview = post.caption ? post.caption.slice(0, 40) : null;

  return (
    <Link
      href={href}
      prefetch={false}
      data-explorer-card
      data-testid={`explorer-card-${post.id}`}
      className="group block w-24 flex-shrink-0 snap-start overflow-hidden rounded-lg border border-white/10 bg-black/60 text-left text-white focus:outline-none focus:ring-2 focus:ring-white/70 sm:w-28 md:w-[calc((100%-1.5rem)/4)]"
      aria-label={`Open ${post.kind} post${post.caption ? `: ${preview}` : ''}`}
    >
      <div
        className="relative aspect-[9/14] w-full"
        style={{ backgroundColor: bg }}
      >
        {thumb ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={thumb}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:opacity-90"
          />
        ) : post.kind === 'text' && post.caption ? (
          <div className="flex h-full w-full items-center justify-center p-1.5">
            <p className="line-clamp-4 text-center text-[10px] font-medium leading-tight">
              {post.caption}
            </p>
          </div>
        ) : (
          <div
            aria-hidden
            className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-wide text-white/40"
          >
            {post.kind}
          </div>
        )}
        {/* Type indicator — top-left badge. */}
        <span
          data-testid={`explorer-card-kind-${post.id}`}
          className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
        >
          {post.kind === 'video' ? '▶' : post.kind === 'image' ? '📷' : 'T'}
        </span>
      </div>
      {preview && post.kind !== 'text' && (
        <p className="truncate px-1.5 py-1 text-[10px] leading-tight text-white/90">
          {preview}
        </p>
      )}
    </Link>
  );
}
