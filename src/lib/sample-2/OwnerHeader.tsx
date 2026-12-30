/**
 * Sample 2 — header for the owner-side demo surfaces.
 *
 * Surfaces: /owner, /owner/contacts, /owner/chat/[contactId].
 *
 * The bell shows a live unread-messages pill (orange gradient) and
 * routes to /owner/contacts so the owner can act on the notification.
 * The pill clears per-contact when the owner opens that conversation.
 * This is local to the current browser — real cross-device
 * notifications require the production messaging system.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2Icon } from './Icons';
import { subscribeChatChanges, totalUnread } from './chatStorage';
import { Sample2BurgerDrawer } from './BurgerDrawer';
import {
  loadOwnerAuth,
  subscribeOwnerAuth,
  type OwnerAuthState,
} from './ownerAuthState';

export function Sample2OwnerHeader({
  title,
  eyebrow,
  backHref = '/link-page/sample-2/owner',
  showBack = true,
  rightAction = 'bell',
}: {
  title: string;
  eyebrow?: string;
  backHref?: string;
  showBack?: boolean;
  /**
   * Which action icon to show in the top-right. `'bell'` (default)
   * routes to contacts and surfaces unread-count pill. `'home'` routes
   * back to the owner dashboard — used on settings pages where
   * notifications would be redundant. Sealed 2026-12-31.
   */
  rightAction?: 'bell' | 'home';
}) {
  const [unread, setUnread] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [auth, setAuth] = useState<OwnerAuthState>({ signedIn: false });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUnread(totalUnread());
    setAuth(loadOwnerAuth());
    const unsubChat = subscribeChatChanges(() => setUnread(totalUnread()));
    const unsubAuth = subscribeOwnerAuth(() => setAuth(loadOwnerAuth()));
    return () => {
      unsubChat();
      unsubAuth();
    };
  }, []);

  const pill = mounted && unread > 0 ? (unread > 9 ? '9+' : String(unread)) : '';
  const showBurger = mounted && auth.signedIn;

  return (
    <>
    {/* `sm:mt-6` reserves clearance for the iPhone dynamic island, which
        is only rendered on desktop (`sm:` breakpoint). Mobile has no
        island, so no top margin is applied there. Owner directive
        2026-12-30: header text (eyebrow + title) must sit below the
        earpiece on desktop. */}
    <header className="flex items-start justify-between gap-3 sm:mt-6">
      <div className="flex items-start gap-3">
        {showBack && (
          <Link
            href={backHref}
            prefetch={false}
            aria-label="Back"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="arrowLeft" />
            </span>
          </Link>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
              {eyebrow}
            </div>
          )}
          <h1 className="truncate text-[15.5px] font-semibold leading-tight text-white">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {rightAction === 'home' ? (
          <Link
            href="/link-page/sample-2"
            prefetch={false}
            aria-label="Home — shop homepage"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/75"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
        ) : (
          <Link
            href="/link-page/sample-2/owner/contacts"
            prefetch={false}
            aria-label={
              pill
                ? `${unread} unread message${unread === 1 ? '' : 's'} — open contacts`
                : 'Notifications — open contacts'
            }
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="bell" />
            </span>
            {pill && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow-[0_2px_6px_rgba(255,120,30,0.55)] ring-1 ring-black/60"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                {pill}
              </span>
            )}
          </Link>
        )}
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
