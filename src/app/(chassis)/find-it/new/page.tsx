/**
 * NEX Find It — category picker.
 *
 * Sealed 2027-01-01. Six FindItKind tiles. Only `product` is actually
 * reachable today — `wholesale`/`custom` share the Sample 2 catalogue
 * and are surfaced as "preview" (seller workflow not tested end-to-end);
 * `food`/`service`/`digital` are greyed out because no adapter is wired
 * and we MUST NOT expose a customer form that has no seller inbox.
 *
 * Doctrine:
 *   • Status copy is a hardcoded release-state map in this file, not
 *     inferred from adapterIsLive alone — adapterIsLive returns true for
 *     `sample2_product` which maps to three kinds; only one of those
 *     (`product`) has been seller-flow verified.
 *   • Disabled tiles render as <div>, not <Link>, so routes for unwired
 *     kinds never get accidentally hit.
 */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { FIND_IT_KIND_LABELS, type FindItKind } from '@/lib/find-it/types';

type ReleaseStatus = 'live' | 'preview' | 'coming_soon';

interface KindRow {
  kind: FindItKind;
  href: string | null;
  status: ReleaseStatus;
  /** Honest release description — shown below the label. */
  note: string;
  icon: ReactNode;
}

const ROWS: readonly KindRow[] = [
  {
    kind: 'product',
    href: '/find-it/new/product',
    status: 'live',
    note: 'Live — matches the NEX Shop catalogue today.',
    icon: <BagIcon />,
  },
  {
    kind: 'wholesale',
    href: null,
    status: 'preview',
    note: 'Preview — seller workflow not yet tested end-to-end.',
    icon: <PackagesIcon />,
  },
  {
    kind: 'custom',
    href: null,
    status: 'preview',
    note: 'Preview — seller workflow not yet tested end-to-end.',
    icon: <HammerIcon />,
  },
  {
    kind: 'food',
    href: null,
    status: 'coming_soon',
    note: 'Coming soon — no seller workflow connected yet.',
    icon: <BowlIcon />,
  },
  {
    kind: 'service',
    href: null,
    status: 'coming_soon',
    note: 'Coming soon — no seller workflow connected yet.',
    icon: <WrenchIcon />,
  },
  {
    kind: 'digital',
    href: null,
    status: 'coming_soon',
    note: 'Coming soon — no seller workflow connected yet.',
    icon: <BookIcon />,
  },
];

export default function FindItNewCategoryPage() {
  return (
    <div className="flex min-h-full w-full flex-col bg-neutral-950 text-white">
      <header className="px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link
          href="/find-it"
          className="inline-flex items-center gap-1 text-[11px] text-white/60 hover:text-white"
        >
          <span aria-hidden="true">←</span> My requests
        </Link>
        <h1 className="mt-2 text-[20px] font-black leading-tight">
          What are you looking for?
        </h1>
        <p className="mt-1 text-[11px] leading-snug text-white/65">
          Pick a category. We only notify sellers who can honestly match
          your request — never blanket spam.
        </p>
      </header>

      <ul className="flex-1 space-y-2 px-4 pb-10">
        {ROWS.map((row) => (
          <li key={row.kind}>
            {row.href ? (
              <Link
                href={row.href}
                className="flex w-full items-center gap-3 rounded-2xl bg-neutral-900/80 p-4 ring-1 ring-inset ring-white/10 transition hover:ring-orange-400/40"
              >
                <TileBody row={row} />
                <span className="shrink-0 text-white/40">›</span>
              </Link>
            ) : (
              <div
                aria-disabled="true"
                className={`flex w-full items-center gap-3 rounded-2xl p-4 ring-1 ring-inset ${
                  row.status === 'preview'
                    ? 'bg-neutral-900/60 ring-amber-400/20'
                    : 'bg-neutral-900/40 ring-white/5 opacity-60'
                }`}
              >
                <TileBody row={row} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TileBody({ row }: { row: KindRow }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${
          row.status === 'live'
            ? 'bg-orange-500/15 text-orange-300 ring-orange-400/40'
            : row.status === 'preview'
              ? 'bg-amber-500/10 text-amber-300 ring-amber-400/30'
              : 'bg-white/5 text-white/40 ring-white/10'
        }`}
      >
        {row.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[14px] font-semibold">
            {FIND_IT_KIND_LABELS[row.kind]}
          </span>
          <StatusBadge status={row.status} />
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-white/60">
          {row.note}
        </p>
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: ReleaseStatus }) {
  if (status === 'live') {
    return (
      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
        Live
      </span>
    );
  }
  if (status === 'preview') {
    return (
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-inset ring-amber-400/40">
        Preview
      </span>
    );
  }
  return (
    <span className="rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/40 ring-1 ring-inset ring-white/10">
      Soon
    </span>
  );
}

/* ─── Icons ─────────────────────────────────────────────────────── */

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

function PackagesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M16 16l-4 2-4-2V8l4-2 4 2z" />
      <path d="M8 8l4 2 4-2" />
      <path d="M12 10v8" />
    </svg>
  );
}

function HammerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M15 12 3 24" />
      <path d="M18 6 9 15l3 3 9-9-3-3z" />
      <path d="M13 3l8 8" />
    </svg>
  );
}

function BowlIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M3 11h18a9 9 0 0 1-18 0z" />
      <path d="M8 6a2 2 0 0 1 4 0c0 1-1 1-1 2" />
    </svg>
  );
}

function WrenchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-2.1z" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z" />
      <path d="M4 16a4 4 0 0 1 4-4h12" />
    </svg>
  );
}
