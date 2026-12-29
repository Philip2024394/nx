'use client';

/**
 * DemoFeedPost — a single feed card for the Creator Services demo.
 *
 * Owner-authorised layout late 2026-12-26: full-viewport, TikTok-style.
 *   - The video (or image) fills the entire viewport — full height AND
 *     width, no card border, no aspect-ratio box.
 *   - Identity overlays the TOP of the video, padded clear of the
 *     iPhone/Android earpiece via `env(safe-area-inset-top)`.
 *   - Service description overlays over the video, immediately above
 *     the gig container.
 *   - Gig container (`CreatorFooterCard`, tinted-black variant) sits
 *     as a bottom overlay on the SAME post — ★ rating · Available ·
 *     Hire price · Hire button · "More from this creator" expand.
 *
 * Auto-play: starts the video (muted, looped) the first time the post
 * enters the viewport; pauses when it leaves. Each post snaps to full
 * viewport so only one plays at a time.
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { DemoCreatorService } from '@/lib/demo/creator-services';
import { CreatorFooterCard } from './CreatorFooterCard';
import { CreatorTrustRail } from './CreatorTrustRail';
import { CreatorTrustPanel, type TrustView } from './CreatorTrustPanel';

interface Props {
  service: DemoCreatorService;
}

const TRUST_RAIL_AUTO_COLLAPSE_MS = 10_000;

export function DemoFeedPost({ service }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [trustView, setTrustView] = useState<TrustView | null>(null);
  const [footerExpanded, setFooterExpanded] = useState(false);
  const [trustRailOpen, setTrustRailOpen] = useState(false);
  const trustRailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearTrustRailTimer() {
    if (trustRailTimerRef.current !== null) {
      clearTimeout(trustRailTimerRef.current);
      trustRailTimerRef.current = null;
    }
  }

  function toggleTrustRail() {
    setTrustRailOpen((v) => {
      const next = !v;
      clearTrustRailTimer();
      if (next) {
        trustRailTimerRef.current = setTimeout(
          () => setTrustRailOpen(false),
          TRUST_RAIL_AUTO_COLLAPSE_MS,
        );
      }
      return next;
    });
  }

  function handleTrustSelect(view: TrustView) {
    clearTrustRailTimer();
    setTrustRailOpen(false);
    setTrustView(view);
  }

  useEffect(() => {
    const el = sectionRef.current;
    const v = videoRef.current;
    if (!el || !v) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio > 0.5) {
            void v.play().catch(() => undefined);
          } else {
            v.pause();
          }
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Clean up the auto-collapse timer on unmount.
  useEffect(() => clearTrustRailTimer, []);

  const { creator, feedPost, product } = service;

  return (
    <section
      ref={sectionRef}
      data-testid="demo-feed-post"
      className="relative w-full snap-start overflow-hidden bg-black text-white"
      // Post height is driven by `--feed-post-h` so an ancestor scroll
      // container can size posts to its own box (used by /creator on
      // desktop when the feed is framed inside PhoneFrame). Default
      // fallback is `100dvh` so existing full-viewport callers
      // (e.g. /demo/creator-services) stay unchanged.
      style={{ backgroundColor: feedPost.backgroundColor, height: 'var(--feed-post-h, 100dvh)' }}
      aria-label={`${creator.displayName} — ${product.name}`}
    >
      {/* Media — full-bleed, behind everything */}
      <video
        ref={videoRef}
        src={feedPost.videoSrc}
        poster={feedPost.posterSrc}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        autoPlay
        loop
        preload="auto"
        aria-label={feedPost.caption}
      />

      {/* TOP OVERLAY — header: identity on the left, Back on the right
          (owner directive 2026-12-26 pm). Earpiece-safe via the
          safe-area top padding. */}
      <div
        data-testid="creator-identity-overlay"
        className="absolute inset-x-0 top-0 z-10 flex items-start gap-3 bg-gradient-to-b from-black/60 via-black/30 to-transparent px-4 pb-6"
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        }}
      >
        {/* Square profile w/ online rim-pulse (green heartbeat) */}
        <div
          className={[
            'flex-none rounded-md p-[2px]',
            creator.online ? 'bg-emerald-500 rim-pulse' : 'bg-white/30',
          ].join(' ')}
          aria-label={creator.online ? 'Online' : 'Offline'}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={creator.profileImage}
            alt=""
            className="h-11 w-11 rounded-[4px] object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
            {creator.displayName}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            {/* Dark-red map-pin heartbeat */}
            <span
              className="map-pin-pulse inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-red-700 text-white"
              aria-hidden
            >
              <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current">
                <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
              </svg>
            </span>
            <span className="truncate text-xs font-medium text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
              {creator.country}
            </span>
          </div>
        </div>

        {/* Back button — right side of the header, orange so it reads
            as the primary nav escape on dark video. */}
        <Link
          href="/"
          aria-label="Back"
          data-testid="creator-header-back"
          className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-brand-500 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] transition hover:bg-brand-600"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
            <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
          </svg>
        </Link>
      </div>

      {/* RIGHT-SIDE TRUST RAIL — 6-button drawer (Performance / Reviews
          / Delivery / Trust / Projects / About). Only mounted when the
          3-dots trigger has opened it AND the footer "More from this
          creator" panel is closed, so the rail doesn't fight the
          expanded gig list for the same screen. Auto-collapse timer
          lives on the parent (see `toggleTrustRail`). */}
      {!footerExpanded && trustRailOpen && (
        <CreatorTrustRail onSelect={handleTrustSelect} />
      )}

      {/* 3-DOTS TRUST-RAIL TRIGGER — owner directive 2026-12-26 pm:
          moved from the header to the LOWER RIGHT edge of the post,
          sitting just above the description overlay. Dances while
          collapsed to draw attention; tapping opens the 6-button
          drawer above it. Hidden when the footer "More from this
          creator" panel is expanded so the rail doesn't fight the
          gig list. */}
      {!footerExpanded && (
        <button
          type="button"
          onClick={toggleTrustRail}
          aria-expanded={trustRailOpen}
          aria-label={
            trustRailOpen ? 'Hide trust options' : 'Show trust options'
          }
          data-testid="creator-trust-rail-toggle"
          className="absolute right-3 bottom-[199px] z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75"
        >
          <span className="flex items-end gap-1" aria-hidden>
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className={`block h-1.5 w-1.5 rounded-full bg-white ${
                  trustRailOpen ? '' : 'dot-dance'
                }`}
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
        </button>
      )}

      {/* Mid-overlay social counter pills removed per owner directive
          2026-12-26 pm — the same likes · chat · seen info now lives
          as plain text at the bottom of the footer card, so the
          floating badges over the description text were redundant. */}

      {/* BOTTOM STACK — description overlay + tinted-black gig
          container, pinned to the bottom of the post. */}
      <div
        className="absolute inset-x-0 bottom-0 z-10"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Description overlay sits immediately above the tinted
            container, so both read as one visual stack on top of the
            video. The pull-up chevron sits above the description text
            (owner directive 2026-12-26 pm) — it was moved out of the
            footer card so the arrow reads as a direct affordance over
            the service description. */}
        <div
          data-testid="creator-description-overlay"
          className="bg-gradient-to-t from-black/70 via-black/35 to-transparent px-4 pb-3 pt-10"
        >
          <button
            type="button"
            onClick={() => setFooterExpanded((v) => !v)}
            aria-expanded={footerExpanded}
            aria-controls={`creator-more-${service.product.id}`}
            aria-label={
              footerExpanded ? 'Hide more from this creator' : 'More from this creator'
            }
            data-testid="creator-footer-expand"
            className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] transition hover:bg-brand-600"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 fill-current transition-transform ${
                footerExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden
            >
              <path d="M12 8l-6 6 1.4 1.4L12 10.8l4.6 4.6L18 14z" />
            </svg>
          </button>
          <p className="line-clamp-2 text-sm font-medium leading-snug text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
            {product.description}
          </p>
        </div>

        {/* Tinted-black gig container — inset from screen edges and the
            bottom safe-area so the card floats rather than hugging. */}
        <div className="px-3 pb-3">
          <CreatorFooterCard
            service={service}
            expanded={footerExpanded}
            onSelectOtherGig={() => {
              // The `otherGigs` entries are illustrative strings, not
              // real feed items — each demo creator has exactly one
              // feed post. Honest demo behaviour: close the "More from
              // this creator" panel and smoothly bring this creator's
              // post back into the viewport. In production this would
              // navigate to the selected feed post.
              setFooterExpanded(false);
              sectionRef.current?.scrollIntoView({
                block: 'start',
                behavior: 'smooth',
              });
            }}
          />
        </div>
      </div>

      {/* Trust & performance popup — opens over the feed, closes back
          to the feed. No navigation. */}
      {trustView && (
        <CreatorTrustPanel
          creator={creator}
          view={trustView}
          onClose={() => setTrustView(null)}
        />
      )}
    </section>
  );
}
