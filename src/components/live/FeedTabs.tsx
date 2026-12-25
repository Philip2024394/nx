'use client';

/**
 * NEX Live — tab switcher. For You · Subscribing · Creator Hire.
 *
 * Owner-sealed 2026-12-23: the third tab is Creator Hire, replacing the
 * previous "Matches" header. `creator_hire` is rendered dimmed +
 * non-interactive when the backend reports `supported: false` on the feed
 * endpoint. The owner-sealed "do NOT fake Matches" rule carries over —
 * do NOT fake Creator Hire either; dim it until a real NEX Hire backend
 * exists.
 */
import { memo } from 'react';
import type { FeedTab } from '@/lib/live/types';

interface Props {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
  creatorHireSupported: boolean;
}

const TABS: Array<{ id: FeedTab; label: string }> = [
  { id: 'for_you', label: 'For You' },
  { id: 'subscribing', label: 'Subscribing' },
  { id: 'creator_hire', label: 'Creator Hire' },
];

function FeedTabsImpl({ active, onChange, creatorHireSupported }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Live feed tabs"
      className="flex items-center justify-center gap-6 px-4 py-3"
    >
      {TABS.map((t) => {
        const disabled = t.id === 'creator_hire' && !creatorHireSupported;
        const isActive = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`feed-panel-${t.id}`}
            aria-disabled={disabled}
            disabled={disabled}
            onClick={() => !disabled && onChange(t.id)}
            className={[
              'relative px-1 pb-1 text-base font-medium transition-colors',
              isActive ? 'text-white' : 'text-white/60 hover:text-white/90',
              disabled ? 'opacity-40 cursor-not-allowed' : '',
            ].join(' ')}
          >
            {t.label}
            {isActive && (
              <span className="absolute left-1/2 -bottom-0.5 h-0.5 w-6 -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export const FeedTabs = memo(FeedTabsImpl);
