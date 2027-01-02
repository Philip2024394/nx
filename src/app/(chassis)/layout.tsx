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
 * Inner panel (owner directive 2026-12-31) is transparent and locked to
 * the real iPhone 14/15 Pro aspect ratio (9:19.5). Reasons:
 *   • "Remove the white shade on desktop" — the former
 *     `bg-white/60 backdrop-blur-sm` frosted wash inside the bezel was
 *     washing out the cinematic NEX wallpaper painted by home /
 *     Settings / Directory. Pages now paint through to their own
 *     background.
 *   • "Stop the phone from jumping on desktop" — PhoneFrame's default
 *     `sm:min-h-[760px]` growth behaviour made the bezel visually
 *     resize whenever navigation swapped a short page for a tall one.
 *     `lockDesktopAspect` pins the panel to 9:19.5 regardless of
 *     content length; children scroll INSIDE the panel instead of
 *     pushing the bezel taller. Mobile is unchanged (no bezel, natural
 *     flow).
 *   • The outer desktop/tablet backdrop is transparent so the NX home-
 *     page global wallpaper (`body` background in globals.css: the
 *     animated `/nex-wallpaper.png?v=2` + cloud overlays on `body::before`
 *     / `body::after`) shows through unchanged. This keeps every chassis
 *     route visually identical to the NX home page on desktop + tablet,
 *     per owner directive: the desktop/tablet background is a global NX
 *     setting, not a per-page choice. Mobile keeps the old light tint so
 *     PageShell-based surfaces that haven't been refreshed yet still
 *     read correctly on a phone.
 */
'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import PhoneFrame from '@/components/PhoneFrame';
import GlobalFooter from '@/components/GlobalFooter';
import { shouldShowFooter } from '@/lib/navigation/footerVisibility';
import { Sample2InstallButton } from '@/lib/sample-2/InstallButton';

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
  // Sealed 2026-12-31 rule — the sample-2 HOME page must be statically
  // fitted inside the 9:19.5 panel with no inner scroll ("the phone can
  // not scrolling home page must be static"). That rule applies ONLY to
  // the home path. Every subpath (product detail, cart, chat, signin,
  // social) is a normal scrollable experience. Narrowing the
  // `sm:overflow-hidden` wrapper to the exact home path restored scroll
  // on `/link-page/sample-2/products/<slug>` after the NX City divert
  // (owner report 2027-01-01).
  const isSample2Home = pathname === '/link-page/sample-2';

  // Single source of truth for the shared NX chrome footer — see
  // `src/lib/navigation/footerVisibility.ts`. Rendered exactly once
  // per persistent chassis layout so child-route swaps never produce
  // a transient duplicate. When hidden, the inner-scroll wrapper also
  // drops its bottom padding so full-height experiences (Live feed,
  // call stages, checkout) aren't given phantom clearance.
  const showFooter = shouldShowFooter(pathname);
  const innerScrollPb = showFooter ? ' pb-28' : '';

  if (isSample2) {
    return (
      <main className="relative min-h-screen bg-black sm:flex sm:h-screen sm:min-h-0 sm:items-center sm:justify-center sm:overflow-hidden">
        {/* Desktop/tablet-only skyline surround — the image covers the
            full viewport at sm+ (tablet and desktop) via background-size:
            cover + center, with a subtle top-to-bottom darkening gradient
            so the brand signature and phone remain legible. Hidden on
            mobile (phone takes the whole screen edge-to-edge already).
            The whole backdrop is slightly oversized (scale 1.06) and
            drifts a hair left-and-right on a slow eased loop so the
            clouds in the photograph read as gently moving — same idea
            as the mobile backdrop, just quieter so it doesn't compete
            with the phone content. */}
        <div
          aria-hidden="true"
          className="sample2-desktop-sky-drift pointer-events-none absolute inset-0 z-0 hidden sm:block"
          style={{
            backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.35), rgba(0,0,0,0.55)), url('${SAMPLE_2_DESKTOP_BG}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        <style
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: `
@keyframes sample2-desktop-sky-drift {
  0%   { transform: scale(1.06) translate3d(-0.9%, 0, 0); }
  50%  { transform: scale(1.06) translate3d( 0.9%, 0, 0); }
  100% { transform: scale(1.06) translate3d(-0.9%, 0, 0); }
}
.sample2-desktop-sky-drift {
  will-change: transform;
  transform: scale(1.06);
  animation: sample2-desktop-sky-drift 120s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .sample2-desktop-sky-drift { animation: none; }
}
`,
          }}
        />

        {/* Phone wrapper: on desktop/tablet (sm+) scale the whole device
            down to ~78% and remove PhoneFrame's default `my-10` vertical
            margin (negated with `-my-10`) so the shrunken phone sits
            flush in the vertical centre of the viewport with no empty
            header/footer bands above or below showing the skyline. On
            mobile the wrapper is a no-op and the phone content fills the
            screen edge-to-edge as before.

            Locked aspect + static home (2026-12-31) —
            `lockDesktopAspect` swaps PhoneFrame's default
            `sm:min-h-[760px]` growth behaviour for a hard
            `sm:aspect-[9/19.5]` lock so the bezel always presents at
            authentic iPhone 14/15 Pro proportions regardless of content
            length. `desktopWidthClass="sm:w-[420px]"` bumps the phone
            a notch wider than the default 380 so the proportional
            height (~910px at 9:19.5) has enough vertical room for the
            sample-2 home page to render WITHOUT scrolling. Owner
            directive: "the phone can not scrolling home page must be
            static so increase little height and width so all phone
            screen fitting no scrolling". The inner wrapper is
            `relative` on mobile (natural flow, no bezel) and
            `sm:absolute sm:inset-0 sm:overflow-hidden` on desktop so
            page content fills the locked panel exactly. The wrapper
            also acts as the `relative` anchor for any
            `sm:absolute inset-0` descendant (welcome modal). */}
        <div className="relative z-10 sm:-my-10 sm:scale-[0.88] sm:origin-center">
          <PhoneFrame transparentInner hideLeftButtons lockDesktopAspect desktopWidthClass="sm:w-[420px]">
            <div
              className={
                isSample2Home
                  ? `relative flex w-full flex-col sm:absolute sm:inset-0 sm:overflow-hidden${innerScrollPb}`
                  : `no-scrollbar relative flex w-full flex-col sm:absolute sm:inset-0 sm:overflow-y-auto${innerScrollPb}`
              }
            >
              {children}
            </div>
            {/* Sample-2 carve-outs (chat/settings, menu) are the only
                sample-2 routes that render the NX chrome footer — see
                footerVisibility overrides. Everything else under
                sample-2 is sample-isolated and showFooter = false. */}
            {showFooter && <GlobalFooter />}
          </PhoneFrame>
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
    <main className="relative min-h-screen bg-ink-50/50 sm:flex sm:min-h-screen sm:items-center sm:justify-center sm:overflow-hidden sm:bg-transparent">
      {/* Desktop presentation (sm+): shrink the bezel to ~88% and negate
          PhoneFrame's default `sm:my-10` vertical margin so the phone
          sits flush-centred on the backdrop with no header/footer
          bands showing. Mobile is a no-op — the phone fills the screen
          edge-to-edge and the bezel is already hidden by PhoneFrame.
          `lockDesktopAspect` + `transparentInner` together make the
          panel a static 9:19.5 rectangle with no white wash; children
          scroll inside via `sm:absolute sm:inset-0 sm:overflow-y-auto`
          so the bezel stops "jumping" when navigation swaps pages of
          different content lengths. The `no-scrollbar` utility hides
          the visual scrollbar chrome — owner directive 2026-12-31 "we
          never show scrolling bars on side". `desktopWidthClass="sm:w-[420px]"`
          gives the locked panel ~910px of interior height (plenty for
          Settings / Directory). */}
      <div className="relative z-10 sm:-my-10 sm:scale-[0.88] sm:origin-center">
        <PhoneFrame transparentInner lockDesktopAspect desktopWidthClass="sm:w-[420px]">
          <div className={`no-scrollbar relative flex w-full flex-col sm:absolute sm:inset-0 sm:overflow-y-auto${innerScrollPb}`}>
            {children}
          </div>
          {/* Single layout-owned GlobalFooter — the shared NX chrome
              bottom bar. Visibility is governed entirely by
              footerVisibility so pages never re-render their own
              copy. The scaled wrapper above creates the containing
              block for `position: fixed` on desktop, so the footer
              anchors to the phone panel rather than the viewport. */}
          {showFooter && <GlobalFooter />}
        </PhoneFrame>
      </div>

      {/* Desktop/tablet-only bottom-LEFT "Download to screen" install
          badge-button — same treatment sample-2 uses at
          `/link-page/sample-2`. Previously paired with a static
          always-visible badge in the same slot, but the two stacked
          and read as a duplicate "nexapp.id" on desktop; owner
          directive 2027-01-02 kept only the interactive install
          affordance. `placement="desktop-brand"` portals to
          document.body so the fixed positioning escapes the chassis
          wrapper's `sm:scale-[0.88]` transform. Hidden on mobile
          where the user is already inside the phone. Component
          handles `beforeinstallprompt` for Chrome/Edge/Android and
          opens an iOS instructional overlay on Safari; on browsers
          that cannot install (desktop Firefox, old Safari, embedded
          webviews) it renders nothing. */}
      <Sample2InstallButton
        brandMark="N"
        brandLabel="nexapp.id"
        subtitle="Download to screen"
        placement="desktop-brand"
        disableWiggle
      />

      {/* Desktop/tablet-only brand signature, bottom-right of the
          surround. Owner directive 2027-01-01 (revised): place the
          "N" monogram and "nexapp.id" wordmark on the SAME horizontal
          row so the wordmark aligns with the "Add to home screen"
          install button on the opposite corner (both sit on the
          `bottom-8` baseline). Previously the monogram stacked ABOVE
          the wordmark which pushed the wordmark lower than the
          install button. Hidden on mobile (`hidden sm:flex`) where the
          phone fills the screen edge-to-edge and no surround is
          visible. `pointer-events-none` so it never intercepts clicks
          on the phone. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-8 right-8 z-20 hidden items-center gap-3 drop-shadow-[0_6px_20px_rgba(0,0,0,0.7)] sm:flex"
      >
        <span
          className="flex h-12 w-12 items-center justify-center rounded-2xl text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
          style={{
            backgroundImage: 'linear-gradient(135deg, #ff8a2a 0%, #ff5a00 100%)',
            fontFamily: 'serif',
            fontStyle: 'italic',
            fontWeight: 900,
            fontSize: 26,
            letterSpacing: '-0.02em',
          }}
        >
          N
        </span>
        <span
          className="whitespace-nowrap bg-gradient-to-b from-[#ffb45a] to-[#ff5a00] bg-clip-text text-[36px] font-black italic leading-none text-transparent"
          style={{ letterSpacing: '-0.015em' }}
        >
          nexapp.id
        </span>
      </div>
    </main>
  );
}
