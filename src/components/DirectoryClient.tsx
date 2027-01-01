'use client';

/**
 * DirectoryClient — redesigned NEX Directory matching the "NEX
 * Directory: Sunset Construction Dashboard" owner reference
 * (2026-12-31).
 *
 * Layout, top to bottom:
 *   • Brand header         — orange N tile + NEX wordmark + tagline,
 *                            bell button (→ /inbox), gear button
 *                            (→ /me) on the right.
 *   • Title block          — "Your NEX Directory" headline + tagline
 *                            "Everything connected. Everything in one
 *                            place."
 *   • Welcome-back card    — avatar + "Welcome back / Your NEX
 *                            workspace" blurb + Online pill.
 *   • 10-tile 2-col grid   — Chat / Profile / Shop / Status / NEX Live
 *                            / Link Page / Translate / Packages /
 *                            Settings / Help. Every tile routes to a
 *                            real existing surface.
 *   • Bottom tab bar       — Chat / Status / Live / Directory, with
 *                            Directory active.
 *
 * The page paints the "Stormy Sunset Over the Construction Skyline"
 * wallpaper (`/nex-wallpaper-stormy.png`) with a dark scrim so the
 * glossy-orange cards stay legible over the city silhouette.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';

interface Props {
  displayName: string;
  profileImage: string | null;
}

export default function DirectoryClient({ displayName, profileImage }: Props) {
  const name = displayName || 'NEX member';

  return (
    <div className="relative min-h-full sm:min-h-[760px] w-full overflow-hidden text-white">
      {/* ─── Wallpaper + dark scrim ──────────────────────────────── *
       * IMPORTANT: no `-z-10` here. The DirectoryClient root is
       * `position: relative` with `z-index: auto`, so it does NOT
       * create its own stacking context. A negative z-index on a
       * descendant would then escape to the nearest real stacking
       * context (the chassis layout's `sm:scale-[0.88]` wrapper)
       * and paint BEHIND PhoneFrame's opaque `sm:bg-ink-900` outer
       * chassis bezel — i.e. invisible. `pointer-events-none` +
       * plain `absolute inset-0` paints the wallpaper under the
       * content flex column while staying inside PhoneFrame's
       * innerRound panel (clipped by the parent's
       * `sm:overflow-hidden`). Matches the NotificationsCentreClient
       * pattern (src/components/NotificationsCentreClient.tsx). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-stormy.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-black/35 to-black/70"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5">
        {/* ─── Brand header ──────────────────────────────────────── */}
        <header className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[20px] font-black text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
            }}
          >
            N
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-[18px] font-black tracking-wide text-white">
              NEX
            </div>
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/70">
              Chat. Connect. Share.
            </div>
          </div>
          <Link
            href="/inbox"
            aria-label="Open notifications"
            className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/90 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75"
          >
            <BellIcon />
          </Link>
          <Link
            href="/me"
            aria-label="Open settings"
            className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/90 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75"
          >
            <GearIcon />
          </Link>
        </header>

        {/* ─── Title block ───────────────────────────────────────── */}
        <div className="mt-1">
          <h1 className="m-0 text-[30px] font-black leading-[1.05] tracking-tight text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.6)]">
            Your NEX<br />Directory
          </h1>
          <p className="mt-1.5 text-[12px] text-white/75">
            Everything connected. Everything in one place.
          </p>
        </div>

        {/* ─── Welcome-back card ─────────────────────────────────── */}
        <section className="flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
          <span className="shrink-0">
            <span className="block h-14 w-14 overflow-hidden rounded-full bg-black/60 ring-2 ring-orange-400/70 ring-offset-2 ring-offset-black/40">
              {profileImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={profileImage}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="grid h-full w-full place-items-center text-[18px] font-bold text-white/85">
                  {initialsFor(name)}
                </span>
              )}
            </span>
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate text-[14.5px] font-bold text-white">
                Welcome back
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-[2px] text-[10px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
                Online
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11.5px] font-semibold text-orange-300/95">
              Your NEX workspace
            </div>
            <div className="mt-0.5 truncate text-[10.5px] text-white/60">
              Your communication, business and connections.
            </div>
          </div>
        </section>

        {/* ─── 10-tile grid ──────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2.5">
          <Tile
            href="/"
            icon={<ChatTileIcon />}
            title="Chat"
            subtitle={'Messages and\nconnections'}
          />
          <Tile
            href="/me/account"
            icon={<UserTileIcon />}
            title="Profile"
            subtitle={'Your identity\nand account'}
          />
          <Tile
            href="/me/shop"
            icon={<ShopTileIcon />}
            title="Shop"
            subtitle={'Buy and sell'}
          />
          <Tile
            href="/me/status"
            icon={<StatusTileIcon />}
            title="Status"
            subtitle={'Share your\nupdates'}
          />
          <Tile
            href="/live"
            icon={<LiveTileIcon />}
            title="NEX Live"
            subtitle={'Live connections\nand streaming'}
          />
          <Tile
            href="/me/link-page"
            icon={<LinkTileIcon />}
            title="Link Page"
            subtitle={'Your personal\nbusiness links'}
          />
          <Tile
            href="/settings/chat"
            icon={<TranslateTileIcon />}
            title="Translate"
            subtitle={'Language\ntranslation'}
          />
          <Tile
            href="/packages"
            icon={<PackagesTileIcon />}
            title="Packages"
            subtitle={'Plans and\nsubscriptions'}
          />
          <Tile
            href="/me"
            icon={<SettingsTileIcon />}
            title="Settings"
            subtitle={'Manage your NEX'}
          />
          <Tile
            href="/support"
            icon={<HelpTileIcon />}
            title="Help"
            subtitle={'Support and\nassistance'}
          />
        </div>
      </div>

      {/* ─── Bottom tab bar ──────────────────────────────────────── *
          The shared GlobalFooter is now owned by the (chassis) layout
          and rendered exactly once across every signed-in page per
          `footerVisibility` (sealed 2027-01-01). Directory lives under
          the More tab's menu drawer so More lights up on
          /nex-directory. */}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Sub-components                                                     *
 * ────────────────────────────────────────────────────────────────── */

function Tile({
  href,
  icon,
  title,
  subtitle,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-2.5 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
    >
      <span
        aria-hidden="true"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/50 text-orange-300 ring-1 ring-inset ring-orange-400/40"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13.5px] font-bold text-white">
          {title}
        </div>
        <div className="mt-0.5 whitespace-pre-line text-[10.5px] leading-tight text-white/65">
          {subtitle}
        </div>
      </div>
      <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
        <ChevronRight />
      </span>
    </Link>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Helpers                                                            *
 * ────────────────────────────────────────────────────────────────── */

function initialsFor(name: string): string {
  return name
    .replace(/^@nx-/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
}

/* ────────────────────────────────────────────────────────────────── *
 * Icons                                                              *
 * ────────────────────────────────────────────────────────────────── */

function BellIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function ChatTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function UserTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function ShopTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 2 3 6v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M19 10v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V10" />
    </svg>
  );
}

function StatusTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" strokeDasharray="4 2" />
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LiveTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
      <path d="M8 16a6 6 0 0 1 0-8" />
      <path d="M16 8a6 6 0 0 1 0 8" />
      <path d="M5 19a10 10 0 0 1 0-14" />
      <path d="M19 5a10 10 0 0 1 0 14" />
    </svg>
  );
}

function LinkTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.07 0l3.54-3.54a5 5 0 1 0-7.07-7.07L12 3.76" />
      <path d="M14 11a5 5 0 0 0-7.07 0L3.39 14.54a5 5 0 1 0 7.07 7.07L12 20.24" />
    </svg>
  );
}

function TranslateTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h7" />
      <path d="M9 3v2c0 5-3.6 9-7 9" />
      <path d="M4 9c0 3 3 5 7 5" />
      <path d="M14 20l4-10 4 10" />
      <path d="M15.5 17h5" />
    </svg>
  );
}

function PackagesTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

function SettingsTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function HelpTileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

