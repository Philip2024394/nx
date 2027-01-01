'use client';

/**
 * NEX Live — tab switcher. For You · (Subscribing, icon-only) · Creator Hire.
 *
 * Owner-sealed 2026-12-23: the third tab is Creator Hire, replacing the
 * previous "Matches" header.
 *
 * Owner directive late 2026-12-26: "Creator Hire" now navigates to the
 * real `/creator` destination rather than switching an in-feed panel.
 * `/creator` is the owner-authorised Creator Services page. For You and
 * Subscribing remain in-feed switches.
 *
 * Owner directive 2027-01-01: stronger toggle affordance for the
 * For You / Subscribing pair. They now live inside a single pill with a
 * sliding white-filled indicator that translates between the two on
 * selection. The Subscribing tab is icon-only (a heart) — the text label
 * was dropped on owner instruction. Creator Hire stays outside the pill
 * because it is a navigation, not a toggle state.
 */
import { memo } from 'react';
import Link from 'next/link';
import type { FeedTab } from '@/lib/live/types';

interface Props {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

// Tiny inline heart — filled white when active, outline at 70% opacity when
// inactive. Kept inline so the tab bar has no extra import hop.
function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function FeedTabsImpl({ active, onChange }: Props) {
  const isForYou = active === 'for_you';
  const isSubscribing = active === 'subscribing';

  return (
    <div
      role="tablist"
      aria-label="Live feed tabs"
      className="flex items-center justify-center gap-5 px-4 py-3"
    >
      {/* For You / Subscribing pill — one container with a sliding white
          indicator that translates between the two halves. */}
      <div
        className="relative inline-flex rounded-full bg-white/10 p-1 ring-1 ring-inset ring-white/15 backdrop-blur-sm"
      >
        {/* Sliding indicator — translates on active state change. */}
        <span
          aria-hidden="true"
          className={[
            'pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-[0_4px_12px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-out',
            isSubscribing ? 'translate-x-full' : 'translate-x-0',
          ].join(' ')}
        />
        <button
          type="button"
          role="tab"
          aria-selected={isForYou}
          aria-controls="feed-panel-for_you"
          onClick={() => onChange('for_you')}
          className={[
            'relative z-10 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors',
            isForYou ? 'text-black' : 'text-white/75 hover:text-white',
          ].join(' ')}
        >
          For You
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isSubscribing}
          aria-label="Subscribing"
          aria-controls="feed-panel-subscribing"
          onClick={() => onChange('subscribing')}
          className={[
            'relative z-10 flex items-center justify-center rounded-full px-4 py-1.5 transition-colors',
            isSubscribing ? 'text-black' : 'text-white/75 hover:text-white',
          ].join(' ')}
        >
          <HeartIcon filled={isSubscribing} />
        </button>
      </div>

      {/* Creator Hire — navigates to the real /creator page. Rendered
          as a Link so native browser navigation handles prefetch,
          middle-click, right-click, etc. Never carries an active state
          here because it leaves the live feed. */}
      <Link
        key="creator_hire"
        href="/creator"
        role="tab"
        aria-controls="feed-panel-creator_hire"
        data-testid="feed-tab-creator-hire"
        className="relative px-1 pb-1 text-sm font-medium text-white/70 transition-colors hover:text-white"
      >
        Creator Hire
      </Link>
    </div>
  );
}

export const FeedTabs = memo(FeedTabsImpl);
