/**
 * RowIconBadge — glossy orange rounded-square badge that carries a row
 * icon on hub-style link lists (see /me Settings rows).
 *
 * Owner-approved pattern first landed on the Settings page (/me)
 * 2026-12-29. Use for leading icons on list rows across customer
 * surfaces so every orange row-glyph looks identical.
 *
 * Visual spec:
 *   - 40x40
 *   - rounded-xl
 *   - bg-gradient-to-b from-amber-200 to-brand-500
 *   - white glyph (currentColor passes through to the child <svg>)
 *   - inner top highlight + orange drop shadow for gloss
 */
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Appended class string. */
  className?: string;
  /** Smaller 32x32 variant for dense rows. */
  size?: 'md' | 'sm';
}

export function RowIconBadge({ children, className, size = 'md' }: Props) {
  const dims = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const base =
    `shrink-0 grid place-items-center ${dims} ` +
    'bg-gradient-to-b from-amber-200 to-brand-500 text-white ' +
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_6px_rgba(255,114,0,0.35)]';
  const final = className ? `${base} ${className}` : base;
  return <span className={final}>{children}</span>;
}
