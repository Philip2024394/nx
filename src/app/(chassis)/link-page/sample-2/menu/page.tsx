/**
 * Sample 2 — full-page NX directory menu.
 *
 * Owner directive 2026-12-31: every burger icon across sample-2 routes
 * here instead of opening a side drawer. This gives every page the
 * same "feel from one directory page" — one brand header, one tile
 * grid, one close action. The chase-light edge from the old
 * BurgerDrawer is preserved as a frame around the central card.
 *
 * Auth-aware: signed-in owners see owner-nav items + sign out; signed-
 * out visitors see customer-nav items + sign in. State is read from
 * localStorage (sample-2 is a dev-only demo with no real auth).
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon, type Sample2IconKey } from '@/lib/sample-2/Icons';
import {
  loadOwnerAuth,
  signOutOwner,
  subscribeOwnerAuth,
  type OwnerAuthState,
} from '@/lib/sample-2/ownerAuthState';

interface Tile {
  label: string;
  sub: string;
  href: string;
  icon: Sample2IconKey;
}

const VISITOR_TILES: ReadonlyArray<Tile> = [
  {
    label: 'Back to link page',
    sub: 'Shop homepage',
    href: '/link-page/sample-2',
    icon: 'arrowLeft',
  },
  {
    label: 'View bag',
    sub: 'Your cart contents',
    href: '/link-page/sample-2/cart',
    icon: 'cart',
  },
  {
    label: 'Chat with the Boss',
    sub: 'Message the seller',
    href: '/link-page/sample-2/chat',
    icon: 'chat',
  },
  {
    label: 'Contacts',
    sub: 'Invites, pending & your network',
    href: '/link-page/sample-2/owner/contacts',
    icon: 'user',
  },
  {
    label: 'Chat settings',
    sub: 'Notifications & privacy',
    href: '/link-page/sample-2/chat/settings',
    icon: 'shield',
  },
  {
    label: 'Sign in',
    sub: 'Owner access',
    href: '/link-page/sample-2/signin',
    icon: 'user',
  },
];

const OWNER_TILES: ReadonlyArray<Tile> = [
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
    sub: 'Invites, pending & your network',
    href: '/link-page/sample-2/owner/contacts',
    icon: 'user',
  },
  {
    label: 'Settings',
    sub: 'Shop configuration',
    href: '/link-page/sample-2/owner/settings',
    icon: 'bolt',
  },
  {
    label: 'Shop homepage',
    sub: 'See what customers see',
    href: '/link-page/sample-2',
    icon: 'arrowLeft',
  },
];

export default function Sample2MenuPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<OwnerAuthState>({ signedIn: false });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setAuth(loadOwnerAuth());
    setHydrated(true);
    const unsub = subscribeOwnerAuth(() => setAuth(loadOwnerAuth()));
    return unsub;
  }, []);

  const signedIn = hydrated && auth.signedIn;
  const tiles = signedIn ? OWNER_TILES : VISITOR_TILES;

  function handleSignOut() {
    signOutOwner();
    router.push('/link-page/sample-2');
  }

  function handleClose() {
    // Prefer router.back so the menu feels modal; fall back to home
    // if there is no history entry (e.g. opened directly by URL).
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/link-page/sample-2');
    }
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      {/* Running-edge keyframes — same name/timing as the previous
          BurgerDrawer so visual identity is preserved. */}
      <style>{`
        @keyframes sample2DrawerChase {
          0%   { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>

      <div className="relative mx-auto flex min-h-screen w-full max-w-sm flex-col items-center justify-center gap-4 px-5 py-6">
        {/* Top-right close button — mirrors the burger's position
            so tapping burger → close feels like a single toggle. */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close menu"
          className="absolute right-5 top-5 z-30 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/75"
        >
          <span className="h-5 w-5">
            <Sample2Icon k="close" />
          </span>
        </button>

        {/* Brand wordmark. */}
        <header className="flex flex-col items-center gap-1 text-center">
          <div className="flex items-start gap-0.5">
            <span
              className="whitespace-nowrap bg-gradient-to-b from-[#ff9a3c] to-[#ff6a00] bg-clip-text text-[26px] font-black italic leading-none text-transparent"
              style={{ letterSpacing: '-0.01em' }}
            >
              X - RATED BOSS
            </span>
            <span className="mt-0.5 text-[11px] font-semibold text-[#ff9a3c]">™</span>
          </div>
          <p className="text-[11px] text-white/70">The Boss Dont Wear Ordinary</p>
          {signedIn && (
            <div className="mt-1 flex flex-col items-center">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                Signed in
              </div>
              <div className="truncate text-[12px] font-semibold text-white">
                {auth.signedIn ? auth.email : ''}
              </div>
            </div>
          )}
        </header>

        {/* Chase-light framed menu card. The rotating conic gradient
            paints 1.5px of orange light around the card; the inset
            dark layer covers the middle so only the edge glows. */}
        <section className="relative w-full overflow-hidden rounded-2xl">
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

          <div
            className="absolute inset-[1.5px] rounded-[calc(1rem-1.5px)] shadow-[inset_0_0_40px_rgba(255,120,30,0.08),0_12px_40px_rgba(0,0,0,0.6)]"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,10,14,0.96) 0%, rgba(14,10,8,0.97) 100%)',
            }}
          />

          <div className="relative z-10 flex flex-col gap-2 p-4">
            <div className="text-center text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
              NX directory
            </div>
            <div className="h-px w-full bg-gradient-to-r from-transparent via-orange-400/40 to-transparent" />

            <ul className="flex flex-col gap-1.5">
              {tiles.map((t) => (
                <li key={t.href + t.label}>
                  <Link
                    href={t.href}
                    prefetch={false}
                    className="group flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-inset ring-white/10 transition-colors hover:bg-orange-500/10 hover:ring-orange-400/40"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50 group-hover:bg-orange-500/25">
                      <span className="h-4 w-4">
                        <Sample2Icon k={t.icon} />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-white">
                        {t.label}
                      </div>
                      <div className="truncate text-[10.5px] text-white/55">{t.sub}</div>
                    </div>
                    <span className="h-3.5 w-3.5 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-300">
                      <Sample2Icon k="chevronRight" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {signedIn && (
              <>
                <div className="mt-1 h-px w-full bg-gradient-to-r from-transparent via-orange-400/30 to-transparent" />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[12px] font-semibold text-white shadow-[0_6px_22px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
                  style={{
                    backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                  }}
                >
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="arrowLeft" />
                  </span>
                  Sign out
                </button>
              </>
            )}
          </div>
        </section>

        <p className="text-center text-[9.5px] text-white/35">
          Demo menu — stored on this browser only.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}
