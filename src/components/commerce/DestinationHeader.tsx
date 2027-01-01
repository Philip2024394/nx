/**
 * DestinationHeader — shared top chrome for the four NEX commercial
 * destination pages (Shop Retail / Find Local / Wholesale & Bulk /
 * Source & Dropship).
 *
 * Owner-sealed 2027-01-01: every destination shares the same NX identity
 * bar so visitors never lose their bearings while hopping between the
 * four commercial lenses. Back arrow routes to `/nex-city`.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

export interface DestinationHeaderProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
}

export default function DestinationHeader({
  title,
  subtitle,
  icon,
}: DestinationHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <Link
        href="/nex-city"
        aria-label="Back to NEX City"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      </Link>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white shadow-[0_4px_14px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
          style={{
            backgroundImage:
              'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
          }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight text-white">
            {title}
          </div>
          <div className="truncate text-[10.5px] leading-tight text-white/60">
            {subtitle}
          </div>
        </div>
      </div>

      <Link
        href="/nex-directory"
        aria-label="Search NEX directory"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
      </Link>
    </header>
  );
}
