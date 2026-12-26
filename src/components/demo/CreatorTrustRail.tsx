'use client';

/**
 * Creator Trust & Performance right-side rail (owner directive
 * 2026-12-26).
 *
 * A vertical stack of small round buttons pinned to the right edge of
 * the full-screen creator feed post. The top button is Back (replaces
 * the former floating back button on `/creator/page.tsx`); the
 * remaining buttons each open the `CreatorTrustPanel` on a different
 * view.
 *
 * The rail is persistent while the user scrolls the creator's feed,
 * matching the owner directive: "Tapping one opens a compact popup
 * over the feed without navigating away."
 */
import Link from 'next/link';
import type { TrustView } from './CreatorTrustPanel';

interface Props {
  onOpen: (view: TrustView) => void;
}

interface RailButton {
  view: TrustView;
  label: string;
  icon: React.ReactNode;
}

const BUTTONS: RailButton[] = [
  {
    view: 'performance',
    label: 'Performance',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M3 13h2v8H3zm4-4h2v12H7zm4-6h2v18h-2zm4 9h2v9h-2zm4-5h2v14h-2z" />
      </svg>
    ),
  },
  {
    view: 'reviews',
    label: 'Reviews',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01z" />
      </svg>
    ),
  },
  {
    view: 'delivery',
    label: 'Delivery',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M12 6V3L8 7l4 4V8a5 5 0 0 1 5 5h2a7 7 0 0 0-7-7zm0 13a5 5 0 0 1-5-5H5a7 7 0 0 0 7 7v3l4-4-4-4v3z" />
      </svg>
    ),
  },
  {
    view: 'trust',
    label: 'Trust',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M12 2L3 6v6c0 5.25 3.84 10.02 9 11 5.16-.98 9-5.75 9-11V6l-9-4zm-1 15l-5-5 1.4-1.4L11 14.2l6.6-6.6L19 9l-8 8z" />
      </svg>
    ),
  },
  {
    view: 'projects',
    label: 'Projects',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M10 4H2v16h20V6H12l-2-2zm-6 4h16v10H4V8z" />
      </svg>
    ),
  },
  {
    view: 'about',
    label: 'About',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        <path d="M11 17h2v-6h-2v6zm1-8.5a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zM12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16z" />
      </svg>
    ),
  },
];

export function CreatorTrustRail({ onOpen }: Props) {
  return (
    <nav
      aria-label="Creator trust and performance"
      data-testid="creator-trust-rail"
      className="absolute right-2 z-20 flex flex-col items-center gap-2"
      style={{ top: 'calc(max(0.75rem, env(safe-area-inset-top)) + 50px)' }}
    >
      {/* Back button — replaces the former floating back on the page. */}
      <Link
        href="/"
        aria-label="Back"
        data-testid="creator-trust-back"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
          <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
        </svg>
      </Link>

      {BUTTONS.map((b) => (
        <button
          key={b.view}
          type="button"
          onClick={() => onOpen(b.view)}
          aria-label={b.label}
          data-testid={`creator-trust-btn-${b.view}`}
          className="group flex flex-col items-center gap-0.5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition group-hover:bg-black/75">
            {b.icon}
          </span>
          <span className="text-[9px] font-semibold uppercase tracking-wider text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
            {b.label}
          </span>
        </button>
      ))}
    </nav>
  );
}
