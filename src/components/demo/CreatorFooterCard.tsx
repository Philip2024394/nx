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
   * Fires whenever the "More from this creator" panel opens or closes
   * so the parent can hide sibling chrome (e.g. the right-side trust
   * rail) while the panel covers the lower half of the post.
   */
  onExpandedChange?: (expanded: boolean) => void;
}

export function CreatorFooterCard({ service, onExpandedChange }: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { creator, packages, product } = service;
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
      className="overflow-hidden rounded-2xl border border-white/10 bg-black/70 text-white backdrop-blur-md"
      aria-label={`${creator.displayName} — hire footer`}
      data-demo="creator-footer-card"
    >
      {/* Compact chip row — rating + Available */}
      <div className="flex items-center gap-2 px-4 pt-3">
        <span
          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white"
          aria-label={`Rating ${creator.rating.toFixed(1)} out of 5`}
        >
          <span aria-hidden className="text-amber-400">★</span>
          {creator.rating.toFixed(1)}
        </span>
        {creator.online && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Available
          </span>
        )}
      </div>

      {/* Price + single CTA row — "Discuss my project" is now the one
          action on this card. Price + availability remain visible so
          the customer sees both before pressing. */}
      <div className="mt-3 flex items-center justify-between gap-3 px-4 pb-4">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-white/60">
            Hire price
          </div>
          <div
            className="text-lg font-semibold leading-none text-white"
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
          aria-label={`Discuss my project with ${creator.displayName}`}
          className="inline-flex flex-none items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.45)] transition hover:bg-brand-600 disabled:opacity-60"
        >
          <span>Discuss my project</span>
          <span aria-hidden className="text-base leading-none">→</span>
        </button>
      </div>

      {/* Expand toggle */}
      <button
        type="button"
        onClick={() =>
          setExpanded((v) => {
            const next = !v;
            onExpandedChange?.(next);
            return next;
          })
        }
        aria-expanded={expanded}
        aria-controls={`creator-more-${product.id}`}
        data-testid="creator-footer-expand"
        className="flex w-full items-center justify-center gap-1 border-t border-white/10 bg-black/40 py-2 text-[11px] font-semibold uppercase tracking-wider text-white/80 hover:bg-black/60"
      >
        <span>{expanded ? 'Hide' : 'More from this creator'}</span>
        <svg
          viewBox="0 0 24 24"
          className={`h-3.5 w-3.5 fill-current transition-transform ${expanded ? 'rotate-180' : ''}`}
          aria-hidden
        >
          <path d="M12 8l-6 6 1.4 1.4L12 10.8l4.6 4.6L18 14z" />
        </svg>
      </button>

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
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-white/50">
            Illustrative layout only — actual creator feed content comes
            from NEX.
          </p>
        </div>
      )}
    </section>
  );
}
