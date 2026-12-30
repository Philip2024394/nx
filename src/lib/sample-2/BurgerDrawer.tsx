/**
 * Sample 2 — owner-nav drawer.
 *
 * Opens from the burger icon on any public page when the owner is
 * signed in. Provides quick links to the owner surfaces and a
 * sign-out action. Closes on backdrop click, Escape, or after any
 * link activation.
 *
 * Owner directive 2026-12-30: drawer must stay INSIDE the phone
 * screen (never cover the skyline surround on desktop), paint a
 * tinted-black background, and run a soft orange "chase light" around
 * the edge for a professional app feel. To keep the drawer bounded by
 * the phone we position it `absolute` to `Sample2BackgroundLayer`
 * (the `relative` root of every sample-2 page). On mobile the
 * background layer already fills the viewport, so behaviour there is
 * unchanged.
 */
'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sample2Icon, type Sample2IconKey } from './Icons';
import { signOutOwner } from './ownerAuthState';

const MENU: ReadonlyArray<{
  label: string;
  sub: string;
  href: string;
  icon: Sample2IconKey;
}> = [
  {
    label: 'Dashboard',
    sub: 'Owner overview',
    href: '/link-page/sample-2/owner',
    icon: 'crown',
  },
  {
    label: 'Products',
    sub: 'Manage catalogue',
    href: '/link-page/sample-2/owner/products',
    icon: 'package',
  },
  {
    label: 'Add product',
    sub: 'Upload a new item',
    href: '/link-page/sample-2/owner/products/new',
    icon: 'plus',
  },
  {
    label: 'Contacts',
    sub: 'Chats & messages',
    href: '/link-page/sample-2/owner/contacts',
    icon: 'user',
  },
  {
    label: 'Settings',
    sub: 'Shop configuration',
    href: '/link-page/sample-2/owner/settings',
    icon: 'bolt',
  },
];

export function Sample2BurgerDrawer({
  open,
  onClose,
  ownerEmail,
}: {
  open: boolean;
  onClose: () => void;
  ownerEmail: string | null;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  function handleSignOut() {
    signOutOwner();
    onClose();
    router.push('/link-page/sample-2');
  }

  return (
    <div
      aria-hidden={!open}
      className={
        'absolute inset-0 z-50 transition-opacity duration-200 ' +
        (open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0')
      }
    >
      {/* Inline keyframes for the orange running-edge chase. Scoped
          by animation name so it does not collide with other surfaces. */}
      <style>{`
        @keyframes sample2DrawerChase {
          0%   { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>

      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
      />

      {/* Drawer shell. The outer <aside> is the animated edge; its
          rotating conic gradient paints 1.5px of light around the
          whole rectangle, and an inset dark panel covers the middle
          so only the edge shows. */}
      <aside
        role="dialog"
        aria-label="Owner navigation"
        className={
          'absolute right-0 top-0 h-full w-[min(84%,320px)] overflow-hidden rounded-l-2xl transition-transform duration-200 ' +
          (open ? 'translate-x-0' : 'translate-x-full')
        }
      >
        {/* Running-light edge: a conic gradient spinning behind the
            panel, visible only where the inset dark layer doesn't
            cover it (1.5px around the perimeter). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[50%]"
          style={{
            background:
              'conic-gradient(from 0deg, rgba(255,138,42,0) 0deg, rgba(255,138,42,0.9) 40deg, rgba(255,90,0,0.6) 80deg, rgba(255,138,42,0) 160deg, rgba(255,138,42,0) 200deg, rgba(255,180,90,0.75) 240deg, rgba(255,138,42,0) 320deg)',
            animation: 'sample2DrawerChase 6s linear infinite',
            filter: 'blur(0.5px)',
          }}
        />

        {/* Inset dark panel — covers everything except the 1.5px edge. */}
        <div
          className="absolute inset-[1.5px] rounded-l-[calc(1rem-1.5px)] shadow-[inset_0_0_40px_rgba(255,120,30,0.08),-12px_0_40px_rgba(0,0,0,0.65)]"
          style={{
            background:
              'linear-gradient(180deg, rgba(10,10,14,0.96) 0%, rgba(14,10,8,0.97) 100%)',
          }}
        />

        {/* Content layer. */}
        <div className="relative z-10 flex h-full flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                Signed in
              </div>
              <div className="truncate text-[13px] font-semibold text-white">
                {ownerEmail ?? '—'}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <span className="h-4 w-4">
                <Sample2Icon k="close" />
              </span>
            </button>
          </div>

          {/* Subtle divider under the account block. */}
          <div className="h-px w-full bg-gradient-to-r from-transparent via-orange-400/40 to-transparent" />

          <ul className="flex flex-col gap-1.5 overflow-y-auto">
            {MENU.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  prefetch={false}
                  onClick={onClose}
                  className="group flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-inset ring-white/10 transition-colors hover:bg-orange-500/10 hover:ring-orange-400/40"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50 group-hover:bg-orange-500/25">
                    <span className="h-4 w-4">
                      <Sample2Icon k={m.icon} />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-white">
                      {m.label}
                    </div>
                    <div className="truncate text-[10.5px] text-white/55">{m.sub}</div>
                  </div>
                  <span className="h-3.5 w-3.5 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-300">
                    <Sample2Icon k="chevronRight" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex flex-col gap-2">
            <div className="h-px w-full bg-gradient-to-r from-transparent via-orange-400/30 to-transparent" />
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[12px] font-semibold text-white shadow-[0_6px_22px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="arrowLeft" />
              </span>
              Sign out
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
