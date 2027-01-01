/**
 * Sample 2 — Owner settings hub.
 *
 * Owner directive 2026-12-31 (supersedes 2026-12-30 no-scroll seal):
 * the hub now uses proper settings-surface sizing — each link card
 * fills the phone screen width with generous padding, title/subtitle
 * are no longer truncated, and the page is allowed to scroll if the
 * Reset card pushes the layout past the fold. Readability over fold
 * dogma.
 *
 * The hub uses `Sample2OwnerHeader` so the burger drawer is reachable
 * from here, same as every other owner surface.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon, type Sample2IconKey } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  clearSample2Owner,
  loadSample2Owner,
  subscribeSample2OwnerChanges,
  type Sample2OwnerProfile,
} from '@/lib/sample-2/ownerStorage';

interface SettingsLink {
  key: 'shop' | 'url' | 'contact';
  label: string;
  sub: string;
  href: string;
  icon: Sample2IconKey;
}

const LINKS: ReadonlyArray<SettingsLink> = [
  {
    key: 'shop',
    label: 'Shop setup',
    sub: 'Business, owner, address.',
    href: '/link-page/sample-2/owner/settings/shop',
    icon: 'package',
  },
  {
    key: 'url',
    label: 'App URL',
    sub: 'Public shop slug.',
    href: '/link-page/sample-2/owner/settings/url',
    icon: 'globe',
  },
  {
    key: 'contact',
    label: 'Contact',
    sub: 'Demo email and phone.',
    href: '/link-page/sample-2/owner/settings/contact',
    icon: 'mail',
  },
];

export default function Sample2OwnerSettingsHubPage() {
  const [owner, setOwner] = useState<Sample2OwnerProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setOwner(loadSample2Owner());
    setHydrated(true);
    const unsub = subscribeSample2OwnerChanges(() => setOwner(loadSample2Owner()));
    return unsub;
  }, []);

  function handleClear() {
    clearSample2Owner();
    setConfirmClear(false);
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex w-full max-w-sm flex-col gap-3 px-5 pb-8 pt-5">
        <Sample2OwnerHeader eyebrow="Owner demo" title="Settings" rightAction="home" />

        {/* ─── Link cards — full-width, proper settings sizing ───── */}
        <ul className="flex w-full flex-col gap-2.5">
          {LINKS.map((link) => {
            const unlocked = !!owner || link.key === 'shop';
            const highlight = !owner && link.key === 'shop';
            return (
              <li key={link.key} className="w-full">
                <Link
                  href={unlocked ? link.href : '/link-page/sample-2/owner/settings/shop'}
                  prefetch={false}
                  className={
                    'group flex w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 ring-1 ring-inset transition-colors ' +
                    (highlight
                      ? 'bg-orange-500/10 ring-orange-400/50 hover:bg-orange-500/15'
                      : unlocked
                        ? 'bg-black/60 ring-orange-400/30 hover:bg-black/75 hover:ring-orange-400/60'
                        : 'bg-black/40 ring-white/10 hover:bg-black/55')
                  }
                >
                  <span
                    className={
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ' +
                      (unlocked
                        ? 'bg-orange-500/15 text-orange-300 ring-orange-400/50'
                        : 'bg-white/5 text-white/40 ring-white/10')
                    }
                  >
                    <span className="h-5 w-5">
                      <Sample2Icon k={link.icon} />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div
                        className={
                          'text-[14.5px] font-semibold leading-tight ' +
                          (unlocked ? 'text-white' : 'text-white/60')
                        }
                      >
                        {link.label}
                      </div>
                      {!unlocked && (
                        <span className="rounded-full bg-white/10 px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wider text-white/55">
                          Locked
                        </span>
                      )}
                      {highlight && (
                        <span className="rounded-full bg-orange-500/30 px-2 py-[2px] text-[9px] font-semibold uppercase tracking-wider text-orange-100">
                          Start here
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-white/60">
                      {link.sub}
                    </div>
                  </div>
                  <span
                    className={
                      'h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ' +
                      (unlocked ? 'text-orange-300' : 'text-white/35')
                    }
                  >
                    <Sample2Icon k="chevronRight" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* ─── Danger zone ───────────────────────────────────────── */}
        {hydrated && owner && (
          <section className="mt-1 rounded-2xl bg-black/55 px-3 py-2.5 ring-1 ring-inset ring-rose-400/30">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-rose-200/90">
                  Reset demo
                </div>
                <p className="truncate text-[10px] text-white/60">
                  Delete this browser's owner profile.
                </p>
              </div>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40 hover:text-rose-100"
                >
                  <span className="h-3 w-3">
                    <Sample2Icon k="trash" />
                  </span>
                  Clear
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-[10px] font-semibold text-rose-100 ring-1 ring-inset ring-rose-400/60 hover:bg-rose-500/30"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white/80 ring-1 ring-inset ring-white/15 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}
