'use client';

/**
 * NEX Live — vertical scroll-snap feed viewer.
 *
 * Owner-sealed behaviour:
 *   - Full-height items; smooth swipe up/down (CSS scroll-snap).
 *   - Only one item is the "active" one (plays video, fires view ping).
 *   - Loading more pages via infinite scroll when within 2 items of end.
 *   - Tab switcher for For You / Subscribing / Creator Hire sits above the
 *     feed. Owner directive late 2026-12-26: the Creator Hire tab now
 *     navigates to the real `/creator` page (see FeedTabs). For You and
 *     Subscribing remain in-feed switches, so this viewer only handles
 *     those two tab values in its render paths.
 *
 * Principle #3: feed quality over gesture. We rely on native scroll-snap
 * so touch, trackpad and keyboard all behave correctly without custom
 * gesture code that fights the browser.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedPostView, FeedTab } from '@/lib/live/types';
import { FeedTabs } from './FeedTabs';
import { PostCard } from './PostCard';
import { CommentsDrawer } from './CommentsDrawer';
import { MoreMenu } from './MoreMenu';
import { FooterPlacementRail } from './footer/FooterPlacementRail';
import { SponsorConfirmedBanner } from './sponsorship/SponsorConfirmedBanner';
import NearbyOffersDropdown from '@/components/promo/NearbyOffersDropdown';

interface Props {
  initialTab?: FeedTab;
  isClaimed: boolean;
  viewerUserId: string | null;
}

export function FeedViewer({ initialTab = 'for_you', isClaimed, viewerUserId }: Props) {
  const [tab, setTab] = useState<FeedTab>(initialTab);
  const [items, setItems] = useState<FeedPostView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [end, setEnd] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const viewedSetRef = useRef<Set<string>>(new Set());

  const loadPage = useCallback(async (targetTab: FeedTab, before: string | null) => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams({ tab: targetTab, limit: '10' });
      if (before) params.set('before', before);
      const r = await fetch(`/api/live/feed?${params.toString()}`);
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error ?? 'feed_failed');
      setItems((prev) => before ? [...prev, ...j.items] : j.items);
      if ((j.items as FeedPostView[]).length < 10) setEnd(true);
    } catch (e) {
      setError(String((e as Error).message));
    } finally {
      setLoading(false);
    }
  }, []);

  // Reset + fetch on tab switch.
  useEffect(() => {
    setItems([]); setEnd(false); setActiveIdx(0);
    viewedSetRef.current.clear();
    void loadPage(tab, null);
  }, [tab, loadPage]);

  // Track active item via IntersectionObserver.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const sections = Array.from(scroller.querySelectorAll('[data-live-card]')) as HTMLElement[];
    if (sections.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > 0.7) {
            const idx = Number((entry.target as HTMLElement).dataset.liveIdx);
            if (Number.isFinite(idx)) setActiveIdx(idx);
          }
        }
      },
      { root: scroller, threshold: [0.7] },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [items.length]);

  // Fire view ping when active changes.
  useEffect(() => {
    const current = items[activeIdx];
    if (!current) return;
    const id = current.post.id;
    if (viewedSetRef.current.has(id)) return;
    viewedSetRef.current.add(id);
    void fetch(`/api/live/posts/${id}/view`, { method: 'POST' }).catch(() => undefined);
  }, [activeIdx, items]);

  // Infinite load when within 2 items of end.
  useEffect(() => {
    if (loading || end) return;
    if (activeIdx >= items.length - 2 && items.length > 0) {
      const last = items[items.length - 1];
      const cursor = last?.post.publishedAt ?? last?.post.createdAt ?? null;
      void loadPage(tab, cursor);
    }
  }, [activeIdx, items, tab, loading, end, loadPage]);

  function patchItem(postId: string, patch: Partial<FeedPostView['viewerState']>) {
    setItems((prev) => prev.map((it) => it.post.id === postId ? { ...it, viewerState: { ...it.viewerState, ...patch } } : it));
  }
  function bumpCommentCount(postId: string, delta: number) {
    setItems((prev) => prev.map((it) => it.post.id === postId ? { ...it, post: { ...it.post, commentCount: Math.max(0, it.post.commentCount + delta) } } : it));
  }

  // Layout policy (owner directive, sealed): the iPhone chassis is
  // now owned by the shared (chassis) route-group layout and is
  // kept mounted across navigations. This viewer renders INSIDE that
  // chassis on desktop. The snap-scroll feed scrolls inside the frame
  // (each PostCard sized to the frame's inner 760px via `--live-post-h`).
  // On mobile the chassis is dropped; the feed remains a fixed-inset
  // full-viewport overlay identical to the historical design. The
  // absolute-positioned header + footer rail and the scroll
  // container all live inside a common `relative` box so their
  // positioning context matches the frame on desktop AND the
  // viewport-sized overlay on mobile.
  return (
    // Owner directive 2026-12-29: the chassis is the canonical mobile
    // scale on desktop. The feed used to add `sm:min-h-screen` which
    // pushed the iPhone bezel past the viewport on short laptops. We
    // let the chassis own the vertical scale (760px inner panel) and
    // the feed fills that panel exactly via `sm:h-[760px]` below.
    <div className="bg-black text-white sm:bg-transparent sm:h-full">
      <div className="fixed inset-0 bg-black sm:static sm:bg-transparent sm:h-full">
          <div
            className="relative bg-black text-white h-[100dvh] sm:h-full [--live-post-h:100dvh] sm:[--live-post-h:100%] overflow-hidden"
          >
      <header className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/60 to-transparent">
        <FeedTabs active={tab} onChange={setTab} />
        {/* Nearby Offers — owner-authorised 2027-01-02 shared dropdown.
            Sits beneath the feed-tab header (decision: "dropdown
            beneath main header consistently in all three interfaces").
            When collapsed it's a slim centred chevron floating over
            the gradient; when expanded it paints its own white
            backdrop so the panel reads against the dark feed. The
            component does not pause or mute the active Live post —
            the user explicitly chose to open the panel. */}
        <div className="pointer-events-auto">
          <NearbyOffersDropdown defaultCountry={null} />
        </div>
      </header>

      {/* Sponsor DEMO confirmation banner — renders only when the page
          is loaded with the `?sponsorConfirmed=…` query the BookingFlow
          writes on the compound-confirmed branch. Dismissible; scoped
          to this feed screen only; renders no fabricated metrics. */}
      <SponsorConfirmedBanner />

      <div
        ref={scrollerRef}
        className="h-full w-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        aria-roledescription="carousel"
        aria-label={`NEX Live ${tab.replace('_', ' ')} feed`}
      >
        {items.map((it, i) => (
          <div key={it.post.id} data-live-card data-live-idx={i}>
            <PostCard
              item={it}
              active={i === activeIdx}
              isClaimed={isClaimed}
              onCommentClick={() => setCommentsFor(it.post.id)}
              onMoreClick={() => setMoreFor(it.post.id)}
            />
          </div>
        ))}
        {loading && (
          <div className="flex h-24 items-center justify-center text-sm text-white/70" aria-live="polite">Loading…</div>
        )}
        {end && items.length > 0 && (
          <div className="flex h-32 items-center justify-center text-sm text-white/60">You&apos;re all caught up.</div>
        )}
        {!loading && items.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
            <h2 className="text-xl font-semibold">Nothing to show yet</h2>
            <p className="max-w-sm text-sm text-white/70">
              {tab === 'subscribing'
                ? 'Follow some creators and their new posts will show up here.'
                : 'When creators publish, their posts will appear here.'}
            </p>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="absolute top-14 left-4 right-4 z-30 rounded-lg bg-red-500/90 px-4 py-2 text-sm">
          {error}
        </div>
      )}

      {/* Comments drawer */}
      {commentsFor && (() => {
        const target = items.find((it) => it.post.id === commentsFor);
        if (!target) return null;
        return (
          <CommentsDrawer
            postId={target.post.id}
            creatorUserId={target.creator.userId}
            isClaimed={isClaimed}
            viewerUserId={viewerUserId}
            open={true}
            onClose={() => setCommentsFor(null)}
            onCountChange={(delta) => bumpCommentCount(target.post.id, delta)}
          />
        );
      })()}

      {/* More menu */}
      {moreFor && (() => {
        const target = items.find((it) => it.post.id === moreFor);
        if (!target) return null;
        return (
          <MoreMenu
            item={target}
            open={true}
            isClaimed={isClaimed}
            onClose={() => setMoreFor(null)}
            onChange={(patch) => patchItem(target.post.id, patch)}
          />
        );
      })()}

      {/* Permanent footer rail — bound to the currently-active page per
          owner-sealed 2026-12-23: ONE product per feed page, stays fixed
          while the viewer is on that page, swaps only on swipe to the
          next page. Passing activeIdx + the active post's creator makes
          the rail re-assign on page change. Full page-binding wiring
          (category-exclusion, fair-exposure recency, impression schema =
          per-page-view) is the Batch E scope; this wires the signal.
          Positioned `absolute bottom-0` relative to the frame content
          box so on desktop it anchors to the bottom of the phone frame
          and on mobile to the bottom of the viewport overlay. */}
      <FooterPlacementRail
        pageKey={items[activeIdx]?.post.id ?? null}
        pageCreatorUserId={items[activeIdx]?.creator.userId ?? null}
      />
          </div>
      </div>
    </div>
  );
}
