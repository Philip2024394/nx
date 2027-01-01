'use client';

/**
 * NEX Creator Footer Card — tinted-black overlay variant
 * (owner-authorised layout 2026-12-26, full-screen TikTok-style).
 *
 * Sits as a bottom overlay on the full-viewport video post. The card is
 * semi-transparent black with a subtle blur, so the video still reads
 * through it while the gig details remain legible on top.
 *
 * Owner directive late 2026-12-26: collapse the customer journey to a
 * SINGLE action. "Discuss my project" is the one CTA on this card and
 * it takes the customer directly into the shared NEX chat. The separate
 * "Hire creator" + "Discuss a different project" split is removed — all
 * scope and price negotiation happens in the conversation itself. Price
 * and availability remain visible on this card so customers can see
 * both before pressing the button.
 *
 * Contains ONLY:
 *   · Rating + Available chip (compact row) — preserved
 *   · Hire price (from-price) + "Discuss my project" button (orange
 *     pops on dark) — single CTA, opens chat with the gig context
 *     pre-pinned
 *   · "More from this creator" expand toggle + illustrative gig list
 *     with the required caveat *"Illustrative layout only — actual
 *     creator feed content comes from NEX."*
 *
 * Operational transaction journey is explicitly out of scope — the
 * button starts the journey; the actual Supabase/transactional wiring
 * is a separate outstanding task per owner note 2026-12-26.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type DemoCreatorService,
  formatDemoPriceFrom,
} from '@/lib/demo/creator-services';
import { buildAdvertisedIntakeFromService } from '@/lib/demo/hire-intake-builder';
import { makeDemoConversationId } from '@/lib/demo/conversation-id';
import {
  buildHireConversation,
  saveConversation,
} from '@/lib/demo/conversation-types';

interface Props {
  service: DemoCreatorService;
  /**
   * Controlled expansion state for the "More from this creator" panel.
   * Owned by the parent (`DemoFeedPost`) so the pull-up chevron that
   * drives it can live above the description text, outside this card
   * (owner directive 2026-12-26 pm).
   */
  expanded: boolean;
  /**
   * Called when the customer taps the "View" button on one of the
   * "More from this creator" list rows. The parent decides what to
   * do with the selection (in the demo: close the panel and bring
   * the current post back into view — the `otherGigs` entries are
   * illustrative strings, not real feed posts).
   */
  onSelectOtherGig?: (gigIndex: number) => void;
}

export function CreatorFooterCard({ service, expanded, onSelectOtherGig }: Props) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const { creator, packages, product, feedPost } = service;
  const fromPkg = packages[0]!;
  const fromPrice = formatDemoPriceFrom(fromPkg.priceMinor, 'GBP');
  const firstName = creator.displayName.split(' ')[0];

  function handleDiscuss() {
    setSubmitting(true);
    // Owner-directed late 2026-12-26: single CTA. Build an ADVERTISED
    // brief from the gig the customer tapped (so the chat opens with
    // shared context — this creator, this gig, this price) and navigate
    // straight into the shared NEX chat. Any scope changes happen in the
    // conversation itself.
    const conversationId = makeDemoConversationId();
    const intake = buildAdvertisedIntakeFromService(service, fromPkg.id);
    saveConversation(buildHireConversation(conversationId, intake));
    router.push(`/demo/chat/${conversationId}`);
  }

  return (
    <section
      // Owner directive 2027-01-01: no footer container — the video runs
      // straight through this area. The outer tinted-black surface,
      // white/10 border and backdrop-blur were removed so the card reads
      // as floating content over the feed, matching the live-feed rail.
      // `overflow-hidden rounded-2xl` is preserved so the expanded
      // "More from this creator" panel (which has its own bg-black/60
      // background) still reads as a unified rounded tile when it opens.
      className="overflow-hidden rounded-2xl text-white"
      aria-label={`${creator.displayName} — hire footer`}
      data-demo="creator-footer-card"
    >
      {/* Top row — stars only. Engagement counters moved to the bottom
          of the card per owner directive 2026-12-26 pm. */}
      <div className="flex items-center gap-2 px-4 pt-3 text-xs text-white/70">
        <span
          className="inline-flex items-center gap-1 font-semibold text-white"
          aria-label={`Rating ${creator.rating.toFixed(1)} out of 5`}
        >
          <span aria-hidden className="text-amber-400">★</span>
          {creator.rating.toFixed(1)}
        </span>
      </div>

      {/* Price + single CTA row — single "Chat" action on this card.
          Price column renders as two rows ("Hire price" label + the
          from-price value) with no wrap so the button cannot encroach
          on the text. Button kept compact for the same reason. */}
      <div className="mt-3 flex items-center justify-between gap-3 px-4 pb-4">
        <div className="min-w-0">
          <div className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-white/60">
            Hire price
          </div>
          <div
            className="whitespace-nowrap text-base font-semibold leading-tight text-white"
            data-testid="creator-footer-price"
          >
            {fromPrice}
          </div>
        </div>
        <button
          type="button"
          onClick={handleDiscuss}
          disabled={submitting}
          data-testid="discuss-my-project"
          aria-label={`Chat with ${creator.displayName}`}
          className="inline-flex flex-none items-center justify-center gap-1 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] transition hover:bg-brand-600 disabled:opacity-60"
        >
          <span>Chat</span>
          <span aria-hidden className="text-sm leading-none">→</span>
        </button>
      </div>

      {/* Orange expand strip removed per owner directive 2026-12-26 pm —
          the pull-up chevron now lives in `DemoFeedPost` above the
          description text and drives the `expanded` prop. */}

      {/* Expanded "MORE FROM THIS CREATOR" — tinted rows reusing the
          NEX feed row visual language (compact thumbnail + title). */}
      {expanded && (
        <div
          id={`creator-more-${product.id}`}
          className="border-t border-white/10 bg-black/60 px-4 pb-4 pt-3"
        >
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-white/60">
            More from {firstName}
          </div>
          <ul className="space-y-2" data-testid="creator-other-gigs">
            {creator.otherGigs.map((title, i) => (
              <li
                key={`${product.id}-gig-${i}`}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5"
              >
                {/* Thumbnail reuses the service hero image — same
                    visual vocabulary as a Live feed post row. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.images[0]}
                  alt=""
                  className="h-12 w-12 flex-none rounded-lg border border-white/10 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">
                    {title}
                  </div>
                  <div className="text-xs text-white/60">
                    Creator feed post
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectOtherGig?.(i)}
                  aria-label={`View ${title}`}
                  data-testid={`creator-other-gig-view-${i}`}
                  className="flex-none rounded-md bg-brand-500 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white shadow-[0_2px_6px_rgba(255,114,0,0.4)] transition hover:bg-brand-600"
                >
                  View
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-white/50">
            Illustrative layout only — actual creator feed content comes
            from NEX.
          </p>
        </div>
      )}

      {/* Engagement counters — bottom of the card (owner directive
          2026-12-26 pm). Plain text, no badges. */}
      <div
        className="flex items-center justify-center gap-2 border-t border-white/10 px-4 py-2 text-xs text-white/70"
        data-testid="creator-footer-stats"
      >
        <span>{feedPost.likeCount.toLocaleString('en-US')} likes</span>
        <span aria-hidden className="text-white/30">·</span>
        <span>{feedPost.commentCount.toLocaleString('en-US')} chat</span>
        <span aria-hidden className="text-white/30">·</span>
        <span>{feedPost.viewCount.toLocaleString('en-US')} seen</span>
      </div>
    </section>
  );
}
