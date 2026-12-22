'use client';

/**
 * ShareButton — the recognisable Share icon affordance that opens
 * the <NexShare> panel for a shop or product.
 *
 * Deliberately thin: the hosting page controls what gets shared
 * (its `target`), decides the visual weight (icon-only vs iconed
 * pill), and optionally supplies `onShareToContacts` for the NEX
 * Contacts destination.
 */

import { useState } from 'react';
import NexShare, { type ShareTarget } from './NexShare';

interface Props {
  target: ShareTarget;
  /**
   * Hosting-page callback invoked when the user picks "NEX Contacts".
   * The page should open its ContactsDrawer and route the chosen
   * contact through the existing POST /api/messages flow.
   * When omitted, the Contacts option renders but surfaces an honest
   * "open the live app" notice — no fake success state.
   */
  onShareToContacts?: (payload: { url: string; text: string; title: string }) => void;
  /**
   * Visual variant.
   *   • 'icon'  — square icon-only button (default; good for headers).
   *   • 'pill'  — icon + "Share" label (good for product-detail CTA rows).
   *   • 'ghost' — transparent icon-only; inherits parent's colour.
   */
  variant?: 'icon' | 'pill' | 'ghost';
  /** Accessible label — defaults to "Share this shop" / "Share this product". */
  ariaLabel?: string;
  className?: string;
}

export default function ShareButton({ target, onShareToContacts, variant = 'icon', ariaLabel, className }: Props) {
  const [open, setOpen] = useState(false);
  const label =
    ariaLabel ?? (target.kind === 'shop' ? 'Share this shop' : 'Share this product');

  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        className={buttonClass(variant, className)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
          <polyline points="16 6 12 2 8 6" />
          <line x1="12" y1="2" x2="12" y2="15" />
        </svg>
        {variant === 'pill' && <span className="text-sm font-semibold">Share</span>}
      </button>
      <NexShare open={open} onClose={() => setOpen(false)} target={target} onShareToContacts={onShareToContacts} />
    </>
  );
}

function buttonClass(variant: 'icon' | 'pill' | 'ghost', extra?: string): string {
  const base = 'inline-flex items-center gap-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1';
  if (variant === 'pill') {
    return [
      base,
      'px-3 py-2 rounded-xl bg-white dark:bg-ink-900 text-ink-900 dark:text-white ring-1 ring-ink-200 dark:ring-ink-700 hover:bg-ink-50 dark:hover:bg-ink-800',
      extra ?? '',
    ].join(' ');
  }
  if (variant === 'ghost') {
    return [
      base,
      'w-9 h-9 rounded-full grid place-items-center text-current hover:bg-white/10',
      extra ?? '',
    ].join(' ');
  }
  return [
    base,
    'w-9 h-9 rounded-full grid place-items-center bg-white dark:bg-ink-900 text-ink-700 dark:text-ink-200 ring-1 ring-ink-200 dark:ring-ink-700 hover:bg-ink-50 dark:hover:bg-ink-800',
    extra ?? '',
  ].join(' ');
}
