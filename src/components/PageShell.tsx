/**
 * PageShell — shared top-of-page branding.
 *
 * Gives every signed-in NEX surface (Home, Claim, Your Account, Inbox)
 * the same first impression. The shell has two presentations:
 *
 *   Legacy (no `identity` prop)  — original white sticky strip with an
 *                                  orange N tile, "NEX" wordmark and a
 *                                  one-line title/subtitle slot. Kept
 *                                  for every page that already uses
 *                                  PageShell without identity info.
 *
 *   Identity (identity prop set) — tinted-black translucent header,
 *                                  avatar on the left + displayName
 *                                  with state label and optional
 *                                  location underneath, and a round
 *                                  hamburger button on the right that
 *                                  opens the NEX Directory
 *                                  (`/nex-directory`).
 *
 * Optional `wallpaperSrc` paints the NEX wallpaper across the shell
 * (same asset NexWelcome uses) with a dark scrim so content stays
 * readable. The content column still sits inside the PhoneFrame.
 *
 * Deliberately unopinionated about background colour inside the
 * content area for the legacy branch — pages compose whatever they
 * need below. The identity branch paints a scrim so pages can place
 * dark-themed cards (HubLink / banner) directly on it.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { UserAvatar } from '@/lib/avatars';

interface IdentityProps {
  profileImage: string | null;
  displayName: string;
  /** e.g. "NEX Guest", "Claimed", "Deleted". Rendered under the name. */
  stateLabel: string;
  /** Optional "City, Region" location string. Omitted if location is
   *  disabled or not set. */
  location?: string | null;
}

interface PageShellProps {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  /** When true, the back-to-home link in the legacy header is suppressed. */
  hideHomeLink?: boolean;
  /** Retained for API stability — no longer controls any rendered
   *  element after the 2026-12-29 inbox-header removal directive. */
  hideInboxLink?: boolean;
  /** Owner directive 2026-12-29 — when supplied, PageShell renders the
   *  richer identity header (avatar + state + location + hamburger)
   *  instead of the legacy NEX-wordmark strip. */
  identity?: IdentityProps;
  /** Owner directive 2026-12-29 — paints the NEX wallpaper across the
   *  shell with a dark scrim for legibility. Use the phone asset
   *  (`/nex-wallpaper-phone.webp`) on chassis routes. */
  wallpaperSrc?: string;
  /** Owner directive 2026-12-30 — optional client-rendered node that
   *  replaces the default server-rendered displayName / location block
   *  inside the identity header. Used by /claim to mirror the live-
   *  typed name and selected country into the sticky header in real
   *  time. The avatar on the left and hamburger on the right still
   *  render; only the text column between them is swapped. */
  identityLiveSlot?: ReactNode;
}

export default function PageShell({
  title,
  subtitle,
  rightSlot,
  children,
  hideHomeLink,
  identity,
  wallpaperSrc,
  identityLiveSlot,
}: PageShellProps) {
  // Layout policy (owner directive 2026-12-29, Option A): the iPhone
  // chassis is now owned by the shared (chassis) route-group layout
  // and kept mounted across navigations. PageShell no longer wraps in
  // <PhoneFrame> nor renders an outer <main> — the chassis layout
  // already provides both. PageShell now just contributes the sticky
  // branded header + padded content area.
  if (identity) {
    return (
      <div
        // `min-h-full` alone does not fill the PhoneFrame inner panel on
        // desktop because that panel carries a min-height (not a fixed
        // height), so children can't inherit. Matching PhoneFrame's
        // `sm:min-h-[760px]` here makes the wallpaper always fill the
        // phone-frame preview, eliminating the white gap beneath short
        // pages like /nex-directory. Owner directive 2026-12-30.
        className="relative min-h-full sm:min-h-[760px]"
        style={
          wallpaperSrc
            ? {
                backgroundImage: `url('${wallpaperSrc}')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : undefined
        }
      >
        {wallpaperSrc && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80"
          />
        )}

        {/*
          Identity header — avatar + displayName / state + location on
          the left, round hamburger on the right. Owner directive
          2026-12-29: the shade (tinted-black panel / blur / orange
          rim) is removed so the elements sit directly on the wallpaper
          scrim, and the row is pushed below the device ear-piece via
          `pt-10` + iOS safe-area inset so the avatar never crowds the
          notch.
        */}
        <header
          className="sticky top-0 z-30 flex items-center gap-3 px-4 pb-3 pt-10"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2.5rem)' }}
          data-testid="page-shell-identity"
        >
          <Link href="/me" className="shrink-0 group" aria-label="Open your NEX account">
            {/*
              Owner directive 2026-12-29 — guest activity is signalled
              by a green heart-beat ring on the avatar (NEX Guest badge
              removed). The animation uses a double-pulse keyframe so
              it reads as a pulse rather than a steady glow; the inner
              ring stays solid emerald so the active state is legible
              even when the viewer's eye isn't on it mid-pulse.
            */}
            <span className="relative block rounded-full">
              <span
                aria-hidden
                className="absolute inset-0 rounded-full nex-heartbeat"
              />
              <span className="relative block rounded-full ring-2 ring-emerald-400 ring-offset-2 ring-offset-black/40 transition group-hover:ring-emerald-300">
                <UserAvatar
                  profileImage={identity.profileImage}
                  displayName={identity.displayName}
                  size={44}
                />
              </span>
            </span>
          </Link>
          {identityLiveSlot ?? (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-sm font-semibold text-white">
                  {identity.displayName || 'NEX Guest'}
                </span>
              </div>
              {identity.location && (
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-300">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span className="truncate">{identity.location}</span>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0">
            {rightSlot}
            {/* Round hamburger — owner directive 2026-12-29 (follow-up):
                this is now the global NEX Directory entry point on
                every PageShell caller. Routes to /nex-directory, which
                re-uses the same identity + wallpaper chrome below the
                sticky header. Kept as a plain Link so the shell stays
                server-safe (no client state required). */}
            <Link
              href="/nex-directory"
              aria-label="Open NEX Directory"
              data-testid="page-shell-menu"
              className="shrink-0 w-10 h-10 grid place-items-center rounded-full bg-black/55 ring-1 ring-brand-500/50 text-white hover:bg-black/75 hover:ring-brand-500 shadow-[0_3px_10px_rgba(255,114,0,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/80"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            </Link>
          </div>
        </header>

        {/* Double-pulse heart-beat keyframes used by the avatar's
            green active-ring. Short pair of expanding rings, pause,
            repeat — mirrors a real heartbeat rhythm. */}
        <style>{`@keyframes nex-heartbeat{
          0%   { box-shadow: 0 0 0 0 rgba(52,211,153,0.70); }
          8%   { box-shadow: 0 0 0 7px rgba(52,211,153,0); }
          16%  { box-shadow: 0 0 0 0 rgba(52,211,153,0.70); }
          24%  { box-shadow: 0 0 0 7px rgba(52,211,153,0); }
          100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); }
        }
        .nex-heartbeat{ animation: nex-heartbeat 1.6s ease-out infinite; }`}</style>

        {/* Page title strip — small caption on the scrimmed surface, so
            each PageShell caller still gets a visible page title under
            the identity row without re-adding chrome. */}
        {(title || subtitle) && (
          <div className="relative px-5 pt-4">
            <h1 className="m-0 text-[11px] font-semibold uppercase tracking-wide text-brand-400">{title}</h1>
            {subtitle && <p className="mt-1 text-xs text-ink-300">{subtitle}</p>}
          </div>
        )}
        <div className="relative px-5 py-5">{children}</div>
      </div>
    );
  }

  // Legacy branch — when `wallpaperSrc` is supplied the shell paints
  // the NEX wallpaper + scrim and swaps the sticky header to a dark
  // tinted-black variant with orange chrome so it reads as part of the
  // Directory / Settings / Call Centre visual family. Owner directive
  // 2026-12-31: every page the NEX Directory links to shares this
  // background + theme.
  //
  // When `wallpaperSrc` is NOT supplied the branch keeps its original
  // white sticky strip for pages that intentionally opt out
  // (dev / HQ / legacy surfaces) — preserves backward compatibility.
  if (wallpaperSrc) {
    return (
      <div
        className="relative min-h-full sm:min-h-[760px]"
        style={{
          backgroundImage: `url('${wallpaperSrc}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80"
        />

        <header className="sticky top-0 z-30 border-b border-brand-500/30 bg-black/55 backdrop-blur px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-3 group">
              <span className="w-9 h-9 rounded-xl bg-brand-500 text-white grid place-items-center text-lg font-black shadow-[0_4px_12px_rgba(255,114,0,0.45)] ring-1 ring-brand-400/40 transition group-hover:bg-brand-600">
                N
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-black tracking-wide text-white">NEX</span>
                <h1 className="text-[11px] font-semibold uppercase tracking-wide text-brand-400 m-0">{title}</h1>
              </span>
            </Link>
            <div className="flex items-center gap-3">
              {rightSlot}
              {!hideHomeLink && (
                <Link href="/" className="text-xs text-brand-400 font-semibold hover:text-brand-300">Home</Link>
              )}
            </div>
          </div>
          {subtitle && <p className="mt-2 text-xs text-ink-200">{subtitle}</p>}
        </header>
        <div className="relative px-5 py-5 text-white">{children}</div>
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-ink-100 px-5 py-3">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3 group">
            <span className="w-9 h-9 rounded-xl bg-brand-500 text-white grid place-items-center text-lg font-black shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition group-hover:bg-brand-600">
              N
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-black tracking-wide text-ink-700">NEX</span>
              {/* Promote the page-title span to h1 so the sticky header
                  doubles as the document's primary heading. Visual
                  styling unchanged. */}
              <h1 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 m-0">{title}</h1>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            {rightSlot}
            {/* Inbox header link removed 2026-12-29 per owner directive —
                inbox remains reachable via the Settings hub and the chat
                surfaces; the sticky header stays uncluttered. The
                `hideInboxLink` prop is retained for API stability but no
                longer controls any rendered element. */}
            {!hideHomeLink && (
              <Link href="/" className="text-xs text-brand-500 font-semibold">Home</Link>
            )}
          </div>
        </div>
        {subtitle && <p className="mt-2 text-xs text-ink-400">{subtitle}</p>}
      </header>
      <div className="px-5 py-5">{children}</div>
    </>
  );
}
