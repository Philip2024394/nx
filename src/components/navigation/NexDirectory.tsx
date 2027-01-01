'use client';

/**
 * NexDirectory — compact icon grid for the two-level navigation.
 *
 * Shown as the body of the hamburger overlay. Tapping a tile does NOT
 * navigate to a route; it asks the host to open that category's
 * container (`onOpenCategory`). This keeps the user inside the NEX
 * chassis — no full-page reloads at the directory level.
 *
 * Icons are chosen here (not in the data module) so this stays the
 * single visual contract for the directory. Each icon is a 20×20 SVG
 * matching the existing MenuRow stroke style in PersonalDestination.
 *
 * Mobile-first: a 3-column grid with phone-friendly hit areas; at
 * ≥380px viewports it stays 3 columns (we never go wider than the
 * iPhone chassis). No desktop-wide layout — the whole NEX experience
 * renders inside the mobile frame on desktop.
 */
import type { ReactNode } from 'react';
import {
  type DirectoryCategory,
  type DirectoryCategoryId,
  type HasCapabilityPredicate,
  visibleCategoriesFor,
} from '@/lib/navigation/directory';

interface Props {
  /** Entitlement predicate — supplied by the host so this module stays
   *  server-dependency-free. */
  has: HasCapabilityPredicate;
  onOpenCategory: (id: DirectoryCategoryId) => void;
  /** Optional title override (defaults to "NEX directory"). */
  title?: string;
}

export default function NexDirectory({ has, onOpenCategory, title = 'NEX Directory' }: Props) {
  const categories = visibleCategoriesFor(has);
  return (
    <div
      className="px-3 pt-1 pb-4"
      data-testid="nex-directory"
      aria-label={title}
    >
      <div className="mb-3 text-center">
        <p className="text-lg font-black uppercase tracking-wider text-brand-500">{title}</p>
        <p className="mt-0.5 text-[12px] text-ink-300">Your NEX world, organised in one place.</p>
      </div>
      <ul
        className="grid grid-cols-3 gap-2.5"
        role="list"
        data-testid="nex-directory-grid"
      >
        {categories.map((c) => (
          <li key={c.id}>
            <DirectoryTile
              category={c}
              onClick={() => onOpenCategory(c.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function DirectoryTile({
  category,
  onClick,
}: {
  category: DirectoryCategory;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`nex-directory-tile-${category.id}`}
      aria-label={category.label}
      className={
        'group w-full flex flex-col items-center justify-center gap-2 ' +
        'rounded-2xl border-2 border-brand-500/80 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black ' +
        'px-2 py-4 text-white ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(255,114,0,0.25)] ' +
        'transition active:translate-y-px active:scale-[0.98] ' +
        'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(255,114,0,0.4)]'
      }
    >
      <span
        aria-hidden="true"
        className="grid place-items-center w-10 h-10 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.5)]"
      >
        {iconFor(category.id)}
      </span>
      <span className="text-[11px] font-semibold leading-tight truncate max-w-full text-white">
        {category.label}
      </span>
    </button>
  );
}

/**
 * Icon for each category — kept inline to avoid pulling a 3rd-party
 * icon library. Stroke style + stroke-width:2 matches the existing
 * MenuRow SVGs in PersonalDestination.tsx.
 */
function iconFor(id: DirectoryCategoryId): ReactNode {
  const common = {
    width: 28,
    height: 28,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (id) {
    case 'chat':
      return (
        <svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
      );
    case 'contacts':
      return (
        <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
      );
    case 'shop':
      return (
        <svg {...common}><path d="M3 9h18l-2 11H5z" /><path d="M8 9V6a4 4 0 1 1 8 0v3" /></svg>
      );
    case 'marketplace':
      return (
        <svg {...common}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V4a4 4 0 0 1 8 0v3" /></svg>
      );
    case 'status':
      return (
        <svg {...common}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></svg>
      );
    case 'live':
      // Broadcast tower / play glyph — "Live is public & streaming".
      return (
        <svg {...common}><polygon points="10 8 16 12 10 16 10 8" /><circle cx="12" cy="12" r="10" /></svg>
      );
    case 'link-page':
      // Chain link glyph — mirrors the BurgerMenu NEX Link Page row.
      return (
        <svg {...common}><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1" /><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" /></svg>
      );
    case 'nex-city':
      // Skyline glyph — a row of buildings to evoke the city.
      return (
        <svg {...common}><path d="M3 21h18" /><path d="M5 21V9l5-4 5 4v12" /><path d="M15 21V11l4-2v12" /><path d="M8 13h1M8 16h1M12 13h1M12 16h1M17 14h1M17 17h1" /></svg>
      );
    case 'vault':
      return (
        <svg {...common}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /><rect x="10" y="12" width="4" height="4" rx="0.5" /><path d="M12 9v3" /></svg>
      );
    case 'profile':
      return (
        <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
      );
    case 'translate':
      return (
        <svg {...common}><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>
      );
    case 'packages':
      return (
        <svg {...common}><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4V11" /><path d="M21 7v10l-9 4" /></svg>
      );
    case 'settings':
      return (
        <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
      );
    case 'help':
      return (
        <svg {...common}><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
      );
  }
}
