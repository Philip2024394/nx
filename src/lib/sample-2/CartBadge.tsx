/**
 * Sample 2 — cart-button in the header. Client component so it can read
 * live cart count from context and animate the badge.
 */
'use client';

import Link from 'next/link';
import { Sample2Icon } from './Icons';
import { useSample2Cart } from './CartProvider';

export function Sample2CartBadge({ compact = false }: { compact?: boolean }) {
  const { count, hydrated } = useSample2Cart();
  const display = hydrated && count > 0 ? (count > 9 ? '9+' : String(count)) : '';
  return (
    <Link
      href="/link-page/sample-2/cart"
      prefetch={false}
      aria-label={`Open cart (${display || 'empty'})`}
      className={
        'relative flex items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/75 ' +
        (compact ? 'h-7 w-7' : 'h-8 w-8')
      }
    >
      <span className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}>
        <Sample2Icon k="cart" />
      </span>
      {display && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow-[0_2px_6px_rgba(255,120,30,0.55)] ring-1 ring-black/60"
          style={{
            backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        >
          {display}
        </span>
      )}
    </Link>
  );
}
