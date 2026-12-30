/**
 * Sample 2 — interior page header with back button, title, cart
 * badge, and auth control (Sign In button when signed out / burger
 * drawer when signed in). Used by /products, /products/[slug],
 * /cart, /chat.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2Icon } from './Icons';
import { Sample2CartBadge } from './CartBadge';
import {
  loadOwnerAuth,
  subscribeOwnerAuth,
  type OwnerAuthState,
} from './ownerAuthState';
import { Sample2BurgerDrawer } from './BurgerDrawer';
import { Sample2ShareSheet, type Sample2ShareTarget } from './ShareSheet';

export function Sample2InteriorHeader({
  title,
  eyebrow,
  backHref = '/link-page/sample-2',
  showCart = true,
  share,
}: {
  title: string;
  eyebrow?: string;
  backHref?: string;
  showCart?: boolean;
  /** When provided, a share button appears in the top-right action row. */
  share?: Sample2ShareTarget;
}) {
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
      {/* `sm:mt-6` clears the iPhone dynamic island, rendered on
          desktop only. Mobile has no island, so no top margin. */}
      <header className="flex items-start justify-between gap-3 sm:mt-6">
        <div className="flex items-start gap-3">
          <Link
            href={backHref}
            prefetch={false}
            aria-label="Back"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="arrowLeft" />
            </span>
          </Link>
          <div>
            {eyebrow && (
              <div className="text-[10px] font-semibold uppercase tracking-wider text-orange-300/90">
                {eyebrow}
              </div>
            )}
            <h1 className="text-[15px] font-semibold leading-tight text-white">
              {title}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {share && <Sample2ShareSheet target={share} />}
          {showCart && <Sample2CartBadge />}
          {showBurger && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <span className="h-4 w-4">
                <Sample2Icon k="menu" />
              </span>
            </button>
          )}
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
