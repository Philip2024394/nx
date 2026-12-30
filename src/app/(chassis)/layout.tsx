/**
 * (chassis) — persistent iPhone-frame layout for internal NX screens.
 *
 * Owner directive 2026-12-29 (Option A, approved): one PhoneFrame, owned
 * by this shared Next.js layout, rendered ONCE and kept mounted across
 * every internal mobile-app screen. Previously each page imported
 * PhoneFrame independently, so navigation tore down and remounted the
 * chassis — visible as "jumping to another desktop screen" on 1440×900.
 *
 * Scope — what lives in this group:
 *   • Every internal mobile-app screen (Welcome, Live, Creator, [slug],
 *     packages, billing, checkout, claim, inbox, chat, me/* settings,
 *     link-page editor target, shop management, etc).
 *
 * Scope — what stays OUTSIDE:
 *   • Public landing `/` and `/door-knocker` (have their own full-width
 *     presentation).
 *   • Public share link `/link/[slug]` (consumed externally; keeps its
 *     own PhoneFrame for the mobile preview).
 *   • HQ admin workspaces (`/hq/*`) — intentionally full-width.
 *   • Developer surfaces (`/dev/chat-playground`, `/dev/status-manager`,
 *     `/dev/frame-mask-test`).
 *   • Demo flows (`/demo/*`).
 *
 * Mobile vs desktop:
 *   PhoneFrame drops its bezel on < sm breakpoints — the mobile user is
 *   already inside a phone. On desktop (>= sm) the bezel paints once
 *   here and stays mounted while children swap.
 *
 * Inner panel uses PhoneFrame's default (`bg-white/60 backdrop-blur-sm`)
 * so PageShell routes and similar surfaces that relied on that backdrop
 * keep looking the same. Pages with their own wallpaper / full-bleed
 * background (NexWelcome, FeedViewer, DemoShell) paint their own fill
 * inside the panel so the backdrop is covered where it should be.
 */
'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import PhoneFrame from '@/components/PhoneFrame';

const SAMPLE_2_DESKTOP_BG = '/link-page/decor/sample-2-desktop-skyline.png';

export default function ChassisLayout({ children }: { children: ReactNode }) {
  // Sample-2 surfaces get a bespoke desktop presentation — the sample-2
  // phone mock sits inside the normal iPhone bezel, but the surrounding
  // desktop wallpaper is the Stormlit Construction Skyline image and a
  // bottom-right brand signature. On mobile the bezel is already hidden
  // (default PhoneFrame behaviour) and the skyline + signature are
  // suppressed, so the phone content fills the screen edge-to-edge.
  const pathname = usePathname() ?? '';
  const isSample2 = pathname.startsWith('/link-page/sample-2');

  if (isSample2) {
    return (
      <main className="relative min-h-screen bg-black sm:flex sm:h-screen sm:min-h-0 sm:items-center sm:justify-center sm:overflow-hidden">
        {/* Desktop/tablet-only skyline surround — the image covers the
            full viewport at sm+ (tablet and desktop) via background-size:
            cover + center, with a subtle top-to-bottom darkening gradient
            so the brand signature and phone remain legible. Hidden on
            mobile (phone takes the whole screen edge-to-edge already). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 hidden sm:block"
          style={{
            backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.35), rgba(0,0,0,0.55)), url('${SAMPLE_2_DESKTOP_BG}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />

        {/* Phone wrapper: on desktop/tablet (sm+) scale the whole device
            down to ~78% and remove PhoneFrame's default `my-10` vertical
            margin (negated with `-my-10`) so the shrunken phone sits
            flush in the vertical centre of the viewport with no empty
            header/footer bands above or below showing the skyline. On
            mobile the wrapper is a no-op and the phone content fills the
            screen edge-to-edge as before. */}
        <div className="relative z-10 sm:-my-10 sm:scale-[0.88] sm:origin-center">
          <PhoneFrame transparentInner hideLeftButtons>{children}</PhoneFrame>
        </div>

        {/* Desktop/tablet-only brand signature, bottom-right of the
            surround. Hidden on mobile where the phone content fills the
            screen and there is no surround to label. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-6 right-8 z-20 hidden flex-col items-end text-right drop-shadow-[0_6px_20px_rgba(0,0,0,0.7)] sm:flex"
        >
          <div className="flex items-start gap-1">
            <span
              className="whitespace-nowrap bg-gradient-to-b from-[#ffb45a] to-[#ff5a00] bg-clip-text text-[46px] font-black italic leading-none text-transparent"
              style={{ letterSpacing: '-0.015em' }}
            >
              X - RATED BOSS
            </span>
            <span className="mt-1 text-[14px] font-semibold text-[#ff9a3c]">™</span>
          </div>
          <p className="mt-2 text-[14px] font-medium uppercase tracking-[0.18em] text-white/85">
            The Boss Dont Wear Ordinary
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame>{children}</PhoneFrame>
    </main>
  );
}
