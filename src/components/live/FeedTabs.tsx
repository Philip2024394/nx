'use client';

/**
 * NEX Live — tab switcher. For You · Subscribing · Creator Hire.
 *
 * Owner-sealed 2026-12-23: the third tab is Creator Hire, replacing the
 * previous "Matches" header.
 *
 * Owner directive late 2026-12-26: "Creator Hire" now navigates to the
 * real `/creator` destination rather than switching an in-feed panel.
 * `/creator` is the owner-authorised Creator Services page (full-bleed
 * TikTok-style feed, each post ending in the single "Discuss my
 * project" CTA → shared NEX chat). This satisfies the earlier
 * "do NOT fake Creator Hire — dim until a real backend exists" seal:
 * the real destination now exists, so the tab links to it instead of
 * faking an in-feed panel. For You and Subscribing remain in-feed
 * switches.
 */
import { memo } from 'react';
import Link from 'next/link';
import type { FeedTab } from '@/lib/live/types';

interface Props {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

const SWITCH_TABS: Array<{ id: Exclude<FeedTab, 'creator_hire'>; label: string }> = [
  { id: 'for_you', label: 'For You' },
  { id: 'subscribing', label: 'Subscribing' },
];

function FeedTabsImpl({ active, onChange }: Props) {
  const baseClasses =
    'relative px-1 pb-1 text-base font-medium transition-colors';

  return (
    <div
      role="tablist"
      aria-label="Live feed tabs"
      className="flex items-center justify-center gap-6 px-4 py-3"
    >
      {SWITCH_TABS.map((t) => {
        const isActive = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`feed-panel-${t.id}`}
            onClick={() => onChange(t.id)}
            className={[
              baseClasses,
              isActive ? 'text-white' : 'text-white/60 hover:text-white/90',
            ].join(' ')}
          >
            {t.label}
            {isActive && (
              <span className="absolute left-1/2 -bottom-0.5 h-0.5 w-6 -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
        );
      })}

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
        className={[baseClasses, 'text-white/60 hover:text-white/90'].join(' ')}
      >
        Creator Hire
      </Link>
    </div>
  );
}

export const FeedTabs = memo(FeedTabsImpl);
