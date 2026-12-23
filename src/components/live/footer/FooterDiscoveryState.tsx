'use client';

/**
 * NEX Live footer — purposeful discovery state.
 *
 * Shown when there are ZERO paid campaigns AND ZERO eligible organic
 * products. Must NEVER be blank (owner-binding rule 7). Uses the SAME
 * landscape dimensions as the real cards so the chassis is stable.
 *
 * Owner default D4: route to NEX Shop discovery. We use `/me/shop` so
 * the acquisition prompt reaches the people who can actually publish a
 * product (the shop owners); guests landing here will see the standard
 * claim flow on that route.
 */
import Link from 'next/link';

interface Props {
  readonly testId?: string;
}

export function FooterDiscoveryState({ testId }: Props) {
  return (
    <div
      data-testid={testId ?? 'footer-discovery-state'}
      className="flex min-h-[72px] flex-1 items-center justify-between rounded-lg bg-white/5 p-3 text-white backdrop-blur-sm"
    >
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wide text-white/60">
          NEX Shop
        </div>
        <div className="truncate text-sm font-semibold">
          Your Shop could be here.
        </div>
        <div className="truncate text-xs text-white/70">
          NEX Live surfaces eligible Shop products in this area.
        </div>
      </div>
      <Link
        href="/me/shop"
        data-testid="footer-discovery-cta"
        className="ml-3 flex-shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-white/90 focus:outline-none focus:ring-2 focus:ring-white/40"
      >
        Open my Shop
      </Link>
    </div>
  );
}
