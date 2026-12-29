'use client';

/**
 * CategoryContainer — body for the second level of the two-level nav.
 *
 * When a user taps a tile in NexDirectory, the host replaces the
 * directory grid with this component. It renders the category's
 * sub-section rows and routes taps back to the host via one of three
 * callbacks:
 *
 *   - onOpenRoute(href)   → the host navigates to that route (full
 *                           page). Callers may close the overlay or
 *                           keep it open; semantics decided by host.
 *   - onOpenOverlay(wh)   → the host opens the existing chassis
 *                           overlay (MenuPage) for that target.
 *   - onAction(action)    → the host handles translator / add-to-home
 *                           / copy-share inline.
 *
 * Styling matches the existing BurgerMenu row in PersonalDestination:
 *   40×40 tinted icon tile on the left, label + optional one-line
 *   description, chevron on the right.
 *
 * Deliberately contains no icons — icons are rendered by `iconFor()`
 * on NexDirectory for the tile view; here the rows use a shared
 * chevron and no per-row icon so the list reads quickly and matches
 * the existing hub-row visual density on /me pages.
 */
import type { ReactNode } from 'react';
import type {
  DirectoryCategory,
  DirectorySubTarget,
  DirectoryOverlayTarget,
} from '@/lib/navigation/directory';

interface Props {
  category: DirectoryCategory;
  onBack: () => void;
  onOpenRoute: (href: string) => void;
  onOpenOverlay: (which: DirectoryOverlayTarget) => void;
  onAction: (action: 'open-translator' | 'add-to-home' | 'copy-share') => void;
  /** Optional trailing slot per sub-section id (eg "On" badge for
   *  translator). The host supplies this so we don't need to know
   *  current translator state here. */
  trailingFor?: (subId: string) => ReactNode;
}

export default function CategoryContainer({
  category,
  onBack,
  onOpenRoute,
  onOpenOverlay,
  onAction,
  trailingFor,
}: Props) {
  return (
    <div
      className="px-3 py-4 bg-gradient-to-b from-ink-900 via-black to-ink-900 min-h-full"
      data-testid={`category-container-${category.id}`}
      aria-label={category.label}
    >
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to directory"
          data-testid="category-back"
          className="p-2 rounded-full border border-slate-400 text-slate-900 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:from-white hover:to-slate-400 active:translate-y-px transition"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black uppercase tracking-wider text-brand-500 truncate">{category.label}</p>
          <p className="text-[11px] text-ink-300 truncate">{category.description}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-2" role="list">
        {category.subsections.map((s) => (
          <li key={s.id}>
            <SubRow
              id={s.id}
              label={s.label}
              description={s.description}
              onClick={() => dispatch(s.target, onOpenRoute, onOpenOverlay, onAction)}
              trailing={trailingFor?.(s.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function dispatch(
  target: DirectorySubTarget,
  onOpenRoute: (href: string) => void,
  onOpenOverlay: (which: DirectoryOverlayTarget) => void,
  onAction: (action: 'open-translator' | 'add-to-home' | 'copy-share') => void,
) {
  switch (target.kind) {
    case 'route':   return onOpenRoute(target.href);
    case 'overlay': return onOpenOverlay(target.which);
    case 'action':  return onAction(target.action);
  }
}

function SubRow({
  id,
  label,
  description,
  onClick,
  trailing,
}: {
  id: string;
  label: string;
  description?: string;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`category-sub-${id}`}
      className={
        'w-full flex items-center gap-3 rounded-2xl border-2 border-brand-500/80 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
        'px-3.5 py-3 text-left transition active:translate-y-px ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
        'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)]'
      }
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white truncate">{label}</p>
        {description && (
          <p className="text-[11px] text-ink-300 truncate">{description}</p>
        )}
      </div>
      {trailing}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]">
        <path d="M9 18l6-6-6-6" />
      </svg>
    </button>
  );
}
