/**
 * Sample 2 — shared public header (home + interior customer pages).
 *
 * Right side toggles on owner auth state:
 *   signed out → small "Sign In" link to /link-page/sample-2/signin
 *   signed in  → burger icon that opens the owner nav drawer
 *
 * SSR renders the signed-out shape; after client hydration we read
 * localStorage and may swap to the burger. The initial render matches
 * between server and client so there is no hydration mismatch — only
 * a possible post-hydration swap on signed-in owners.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2Icon } from './Icons';
import {
  loadOwnerAuth,
  subscribeOwnerAuth,
  type OwnerAuthState,
} from './ownerAuthState';
import { Sample2BurgerDrawer } from './BurgerDrawer';
import { Sample2ShareSheet, type Sample2ShareTarget } from './ShareSheet';

export function Sample2PublicHeader({
  share,
}: {
  /**
   * When provided, a share button appears in the top-right action row.
   * Omit to hide — used on surfaces where sharing is not meaningful.
   */
  share?: Sample2ShareTarget;
} = {}) {
  const [auth, setAuth] = useState<OwnerAuthState>({ signedIn: false });
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setAuth(loadOwnerAuth());
    setHydrated(true);
    const unsub = subscribeOwnerAuth(() => setAuth(loadOwnerAuth()));
    return unsub;
  }, []);

  const showBurger = hydrated && auth.signedIn;

  return (
    <>
      {/* Top-of-frame controls — sit flush to the top-right of the
          Link-Page content area, which on desktop renders inside the
          iPhone chassis directly to the right of the earpiece. */}
      {/* Owner directive 2026-12-31: on the home header the share +
          burger sit 25% larger than the standard icon button and are
          nudged 10px in from the right / 19px down from the top so they
          clear the brand text and line up with the top of the hero. */}
      <div className="absolute right-[10px] top-[19px] z-40 flex items-center gap-2">
        {share && <Sample2ShareSheet target={share} size="md" />}
        {showBurger ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-5 w-5">
              <Sample2Icon k="menu" />
            </span>
          </button>
        ) : (
          <Link
            href="/link-page/sample-2/signin"
            prefetch={false}
            className="inline-flex h-10 items-center rounded-full bg-black/60 px-3 text-[12px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/75"
          >
            Sign In
          </Link>
        )}
      </div>
      <header className="flex items-start justify-between">
        <div>
          <div className="flex items-start gap-0.5">
            <span
              className="whitespace-nowrap bg-gradient-to-b from-[#ff9a3c] to-[#ff6a00] bg-clip-text text-[22px] font-black italic leading-none text-transparent"
              style={{ letterSpacing: '-0.01em' }}
            >
              X - RATED BOSS
            </span>
            <span className="mt-0.5 text-[10px] font-semibold text-[#ff9a3c]">™</span>
          </div>
          <p className="mt-1 text-[11px] text-white/75">The Boss Dont Wear Ordinary</p>
        </div>
      </header>
      <Sample2BurgerDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        ownerEmail={auth.signedIn ? auth.email : null}
      />
    </>
  );
}
