'use client';

/**
 * GlobalFooter — the shared NEX bottom tab bar.
 *
 * Owner directive 2026-12-31: the bottom bar painted on the home
 * screen (MobileSplash) is the global footer; every signed-in screen
 * in the app wears the same four tabs, with no visual drift. The
 * active-tab highlight auto-detects from the current URL so pages
 * never have to think about it.
 *
 * Tabs:
 *   • Chat          → `/`             (home launcher)
 *   • Notifications → `/inbox`
 *   • Profile       → `/me`           (the user's Settings/Profile hub,
 *                                      matching the home footer; any
 *                                      `/me*` URL reads as Profile)
 *   • More          → opens the NEX menu drawer (modal), with links to
 *                     Sign In, Claim, Continue as Guest, Packages,
 *                     Directory, Support
 *
 * The drawer is self-contained here, so swapping in this footer is a
 * one-liner on every page. Honesty posture preserved from MobileSplash:
 * Sign In does not fake credential auth — it opens the SignInNotice
 * that offers Claim as the real identity path.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import NexMenuDrawer, { SignInNotice } from '@/components/NexMenuDrawer';
import NotificationsUnreadPill from '@/components/NotificationsUnreadPill';

type TabKey = 'chat' | 'notifications' | 'profile' | 'more';

function activeTabFor(pathname: string | null): TabKey {
  if (!pathname || pathname === '/') return 'chat';
  if (pathname.startsWith('/inbox')) return 'notifications';
  // The Profile tab on home routes to /me (Settings landing), per owner
  // directive: /me IS the Profile hub. Activate it on any /me* URL so
  // sub-pages like /me/account, /me/vault, /me/security also read as
  // Profile instead of falling through to More.
  if (pathname.startsWith('/me')) return 'profile';
  return 'more';
}

export default function GlobalFooter() {
  const pathname = usePathname();
  const active = activeTabFor(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signInNotice, setSignInNotice] = useState(false);

  return (
    <>
      <nav
        aria-label="Primary"
        // Mobile: `fixed inset-x-0 bottom-0` resolves to the viewport
        // (= the phone area, no bezel). Desktop (sm+): switch to
        // `sm:absolute` so the footer positions against PhoneFrame's
        // `sm:relative` innerRound panel (the 406px bezel-clamped
        // rectangle). Using `fixed` on desktop resolves to the
        // chassis layout's `sm:scale-[0.88]` wrapper (transform =
        // containing block) whose height includes PhoneFrame's
        // `sm:my-10` margin-box, so `bottom:*` lands ~40px below the
        // outer chassis. `sm:absolute sm:inset-x-0 sm:bottom-0`
        // clamps the footer exactly to the inner screen.
        className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-md px-4 pb-3 pt-2 sm:absolute sm:inset-x-0 sm:bottom-0 sm:max-w-none"
      >
        {/* Owner directive 2027-01-01: no container behind the footer —
            the feed / wallpaper image runs full-height to the bottom
            edge of the screen. The previous tinted-black pill
            (bg-black/60 + orange ring + drop shadow) has been removed,
            and the active-tab `bg-black/40` fill has also been removed.
            Tabs now sit directly over the underlying surface; the only
            selected-state affordance is the orange-gradient underline
            (painted inside each TabItem's `inner`) plus the orange
            icon / label colour swap. */}
        <ul className="flex items-center rounded-full p-1">
          <TabItem
            href="/"
            icon={<ChatBubbleTabIcon />}
            label="Chat"
            active={active === 'chat'}
          />
          <TabItem
            href="/inbox"
            icon={<BellIcon />}
            label="Notifications"
            active={active === 'notifications'}
            // Red unread pill — hides at count 0, shows number
            // (99+ cap) otherwise. Single authoritative source:
            // /api/notifications/summary. Positioned over the bell
            // icon by the TabItem badge slot below.
            badge={<NotificationsUnreadPill variant="footer" />}
          />
          <TabItem
            href="/me"
            icon={<UserIcon />}
            label="Profile"
            active={active === 'profile'}
          />
          <TabItem
            onClick={() => setMenuOpen(true)}
            icon={<GridIcon />}
            label="More"
            active={active === 'more'}
          />
        </ul>
      </nav>

      {menuOpen && (
        <NexMenuDrawer
          onClose={() => setMenuOpen(false)}
          onSignIn={() => {
            setMenuOpen(false);
            setSignInNotice(true);
          }}
        />
      )}
      {signInNotice && <SignInNotice onClose={() => setSignInNotice(false)} />}
    </>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * TabItem — identical to MobileSplash's internal tab (lifted here so *
 * MobileSplash can import this footer and delete its local copy).   *
 * ────────────────────────────────────────────────────────────────── */

function TabItem({
  icon,
  label,
  active = false,
  href,
  onClick,
  badge,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  /**
   * Optional overlay painted at the top-right of the icon slot — used
   * by the Notifications tab for the red unread pill. Rendered outside
   * the aria-hidden icon so its own aria-label reaches screen readers.
   */
  badge?: ReactNode;
}) {
  const inner = (
    <span className="relative flex w-full flex-col items-center justify-center gap-0.5 py-2">
      <span className="relative inline-grid h-5 w-5 place-items-center">
        <span
          aria-hidden="true"
          className={
            'grid h-5 w-5 place-items-center ' +
            (active ? 'text-orange-300' : 'text-white/75')
          }
        >
          {icon}
        </span>
        {badge}
      </span>
      <span
        className={
          'text-[10px] font-semibold leading-none ' +
          (active ? 'text-orange-200' : 'text-white/80')
        }
      >
        {label}
      </span>
      {active && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 h-0.5 w-6 rounded-full"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        />
      )}
    </span>
  );
  // Owner directive 2027-01-01: no container behind the footer, even on
  // the active tab — the app image runs to the footer area. The active
  // state relies on the orange-gradient underline (painted inside
  // `inner`) and the orange icon/label colour swap. No dark pill fill.
  const baseClass = 'flex flex-1 items-stretch rounded-full';
  if (href) {
    return (
      <li className={baseClass}>
        <Link href={href} className="flex flex-1" aria-label={label}>
          {inner}
        </Link>
      </li>
    );
  }
  return (
    <li className={baseClass}>
      <button
        type="button"
        onClick={onClick}
        className="flex flex-1"
        aria-current={active ? 'page' : undefined}
        aria-label={label}
      >
        {inner}
      </button>
    </li>
  );
}

/* MenuDrawer + SignInNotice moved to `@/components/NexMenuDrawer` so
 * every surface (GlobalFooter + MobileSplash header/composer) shares
 * the owner-sealed "beautifully NEX menu" design with world clock. */

/* ────────────────────────────────────────────────────────────────── *
 * Tab icons — identical SVGs to MobileSplash's original set.        *
 * ────────────────────────────────────────────────────────────────── */

function ChatBubbleTabIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="M21 12a7 7 0 0 1-7 7H9l-4 3v-4.5A7 7 0 0 1 14 5h0a7 7 0 0 1 7 7Z" />
      <circle cx="9.5" cy="12" r="0.8" fill="currentColor" />
      <circle cx="13" cy="12" r="0.8" fill="currentColor" />
      <circle cx="16.5" cy="12" r="0.8" fill="currentColor" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}
