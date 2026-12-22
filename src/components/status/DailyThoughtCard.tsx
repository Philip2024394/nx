'use client';

/**
 * NEX Daily Thought™ — featured-contact tile for the Status strip.
 *
 * Owner directive 2026-12-20 ("NEX DAILY THOUGHT"):
 *   "Design it as a recognisable special profile:
 *      - A strong NEX orange rounded-square profile container.
 *      - A clean white icon centred inside the orange container.
 *      - Premium, polished styling that fits the existing NEX app design.
 *    The orange profile container and white icon must make it visually
 *    different from ordinary contact profile pictures."
 *
 *   "My design recommendation: keep the orange profile icon consistent
 *    every day. Let the thought artwork change daily, but keep the
 *    little orange NEX identity fixed."
 *
 * This component is the FIXED orange identity. The thought content is
 * presented in `DailyThoughtViewer` when the user taps the card.
 *
 * Size: matches ActiveTile dimensions (40px avatar equivalent) so the
 * card fits naturally into the horizontally-scrolling strip. The
 * surrounding padding and label sit inside the same vertical grid as
 * the rest of the tiles — owner directive: "Do not make the card
 * oversized."
 *
 * Visual states:
 *   - Unopened today: subtle gradient-ring halo + animated pulse on a
 *     small gold indicator at the top-right. "Something waiting."
 *   - Opened today: ring + pulse removed; the orange tile itself stays
 *     identical so the card remains the obvious daily destination for
 *     the next return visit. (Owner: "show a subtle viewed state
 *     without removing the card or making it look broken.")
 *   - Loading: a skeleton placeholder with identical geometry so the
 *     strip doesn't reflow while the fetch is in flight.
 */

import { useId } from 'react';

type Props = {
  /**
   * Whether the viewer has already OPENED today's thought (i.e. tapped
   * the card at least once today). Loading state when null.
   */
  opened: boolean | null;
  onOpen: () => void;
};

export function DailyThoughtCard({ opened, onOpen }: Props) {
  const isLoading = opened === null;
  const unread = opened === false;
  const labelId = useId();

  return (
    // Wrap in a div with role="listitem" because axe's
    // aria-allowed-role forbids `role="listitem"` on a <button>. The
    // parent `role="list"` (in StatusStrip) still sees a valid listitem
    // child this way.
    <div role="listitem" className="flex-none">
    <button
      type="button"
      onClick={onOpen}
      disabled={isLoading}
      aria-labelledby={labelId}
      aria-label="Open NEX Daily Thought"
      className="flex flex-col items-center gap-1.5 flex-none focus:outline-none disabled:opacity-60 group"
    >
      <span className="relative">
        {/* Unread halo — same thickness/geometry as the brand ring on
            unread contact tiles so the Daily Thought reads as part of
            the same visual family, but with a distinct orange-only
            gradient to signal it is not a contact. */}
        <span
          aria-hidden
          className={
            'relative block rounded-xl p-[2px] transition active:scale-[0.97] ' +
            (unread
              ? 'bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700'
              : 'bg-ink-200')
          }
        >
          {/* The fixed orange identity tile. 40px matches Avatar size
              used by ActiveTile for a flush row. Rounded-xl keeps the
              rounded-SQUARE motif the owner specified, distinguishing
              it from the rounded-square-but-avatar contacts tiles. */}
          <span
            className="grid place-items-center w-10 h-10 rounded-[10px] bg-brand-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_1px_2px_rgba(102,48,10,0.25)]"
            style={{ backgroundImage: 'linear-gradient(135deg,#FF8A2E 0%, #FF7200 55%, #E66300 100%)' }}
          >
            <LightbulbIcon className="w-5 h-5" />
          </span>
        </span>

        {/* Small "waiting" indicator — a soft gold pulsing dot so the
            user notices a daily thought is available without feeling
            interrupted. Suppressed once opened; the card remains
            visible but calmer. */}
        {unread && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 inline-block w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_0_2px_rgba(255,255,255,0.9)] animate-pulse"
          />
        )}
      </span>

      <span
        id={labelId}
        className={
          'text-[11px] max-w-[64px] truncate font-semibold ' +
          (unread ? 'text-brand-700' : 'text-ink-700')
        }
      >
        Daily
      </span>
    </button>
    </div>
  );
}

/**
 * Lightbulb glyph. Inline SVG keeps the asset self-contained and lets
 * the icon colour follow currentColor (pure white here). Deliberately
 * simple — the glyph is small and must read instantly at 20px.
 */
function LightbulbIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.8c.6.5 1 1.2 1 2V18h6v-1.2c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z" />
    </svg>
  );
}
