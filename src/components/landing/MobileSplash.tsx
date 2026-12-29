'use client';

/**
 * Mobile single-splash entry page (owner directive 2026-12-19).
 *
 * Shown ONLY to unsigned users on mobile viewports. Signed-in mobile
 * users are redirected to their Chat before this component renders
 * (see `src/app/page.tsx` server-side `getSignedInSession()` check).
 * Desktop users never see this component — the parent wrapper hides
 * it with `sm:hidden` and renders the full existing marketing website
 * instead.
 *
 * Three actions, in the order sealed by the owner directive:
 *   1. Sign In — credential auth entry point. NOT YET IMPLEMENTED in
 *      the product. Per directive §3 the honest behaviour is to
 *      preserve the "credential auth not ready" state — not fake a
 *      sign-in. The button opens an in-splash honest card that
 *      explains the dependency and offers Claim your NEX ID as the
 *      current path to a persistent identity.
 *   2. Claim your NEX ID — routes to the existing `/claim` flow.
 *   3. Continue as Guest — preserves the existing guest-first
 *      onboarding by routing to the seeded demo NEX (`/alex`). The
 *      visitor already holds a guest cookie by the time they reach
 *      the splash (`getOrCreateVisitor()` in `src/app/page.tsx`
 *      minted it on first touch), so no identity work is needed here
 *      — the route transition is enough.
 *
 * Design: mobile-first, no outer bezel/chrome, no reproduced
 * marketing sections. The splash IS the entry — the user picks a
 * path and moves into the app.
 */

import Link from 'next/link';
import { useState } from 'react';
import { CTAPillLink, ShieldCheckGlyph } from '@/components/ui/CTAPill';

export default function MobileSplash() {
  const [signInNotice, setSignInNotice] = useState(false);

  return (
    <div
      className="min-h-screen flex flex-col px-6 py-10 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))" }}
    >
      {/* Brand mark. Owner directive 2026-12-21: the black "NEX"
          wordmark is removed and the "N" logo tile is centred. Owner
          follow-up 2026-12-21: tile dropped 50px below the top edge
          and enlarged 50% (56px → 84px square, text-2xl → text-4xl)
          so the logo carries more visual weight on the splash. */}
      <header className="flex items-center justify-center mt-[50px]">
        <div className="w-[84px] h-[84px] rounded-3xl bg-brand-500 grid place-items-center text-white font-black text-4xl shadow-sm">
          N
        </div>
      </header>

      {/* Welcome message — concise, as directed. One line of lead, one
          line of context. No marketing copy. */}
      <main className="flex-1 flex flex-col justify-center">
        <div className="rounded-3xl bg-white/90 backdrop-blur-sm border border-ink-100 shadow-xl p-6">
          <h1 className="text-3xl font-black text-ink-900 leading-tight">
            Welcome to NEX
          </h1>
          {/* Owner directive 2026-12-21: the long "Your personal NEX
              destination…" sub-headline is removed. The heading alone
              anchors the card; the action buttons speak for the rest. */}

          <div className="mt-6 flex flex-col gap-3">
            {/* 1. Sign In — honest about the current credential-auth
                 dependency. See module header. Secondary styling: it
                 is not the primary action on this splash — Claim is. */}
            <button
              type="button"
              onClick={() => setSignInNotice(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-brand-600 font-semibold bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 w-full"
            >
              Sign In
            </button>

            {/* 2. Claim your NEX ID — primary action. */}
            <CTAPillLink href="/claim" icon={<ShieldCheckGlyph />} className="w-full">
              Claim your NEX ID
            </CTAPillLink>

            {/* 3. Continue as Guest — owner directive 2026-12-21:
                 guests must meet NEX first, not Alex. Route now
                 targets the NEX welcome surface (/welcome) which
                 establishes the platform identity and offers four
                 genuine navigation actions (Chat / Shops / Discover
                 / Create). Alex remains reachable from inside that
                 surface as a clearly labelled sample profile. The
                 visitor's guest cookie was minted upstream in
                 app/page.tsx by getOrCreateVisitor() before this
                 component ever renders, and /welcome re-mints it
                 defensively. */}
            <Link
              href="/welcome"
              className="w-full h-12 rounded-xl border border-ink-200 bg-white text-ink-900 font-semibold text-sm hover:bg-ink-50 active:scale-[0.99] transition flex items-center justify-center"
            >
              Continue as Guest
            </Link>
          </div>

          {/* Owner directive 2026-12-21: footnote shortened to a
              punchier three-word tag; follow-up adds a small
              overlapping avatar stack on the right as social proof
              that people have joined. Avatars reuse the existing
              `/public/avatar-presets/av{1..3}.png` tiles — no new
              assets, no network calls. The "+2k" pill is a plain
              text badge (not a live count — static social-proof
              copy, same as competitor landing pages). `aria-hidden`
              because the proof is visual-only; the preceding text
              is the accessible content. */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[11px] text-ink-400 leading-relaxed">
              Guests Browse Free.
            </p>
            <div className="flex items-center" aria-hidden="true">
              <div className="flex -space-x-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/avatar-presets/av1.png"
                  alt=""
                  draggable={false}
                  className="w-6 h-6 rounded-full border-2 border-white object-cover shadow-sm"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/avatar-presets/av2.png"
                  alt=""
                  draggable={false}
                  className="w-6 h-6 rounded-full border-2 border-white object-cover shadow-sm"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/avatar-presets/av3.png"
                  alt=""
                  draggable={false}
                  className="w-6 h-6 rounded-full border-2 border-white object-cover shadow-sm"
                />
              </div>
              <span className="ml-2 text-[10px] font-semibold text-ink-500">
                +2k joined
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="pt-6 pb-2 text-center text-[11px] text-ink-400">
        NEX — your world, one link.
      </footer>

      {/* Sign-in honest notice. Opens inside the splash — no OS
          dialog, no fake auth screen. Matches the sign-out
          placeholder pattern already used in PersonalDestination. */}
      {signInNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign in is being finalised"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 px-6"
          onClick={() => setSignInNotice(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-ink-900">
              Sign in is being finalised
            </h2>
            <p className="mt-2 text-sm text-ink-600 leading-relaxed">
              Credential sign-in isn&rsquo;t ready yet. Until it is, the way to
              secure a persistent identity on NEX is to{' '}
              <span className="font-semibold text-ink-900">
                Claim your NEX ID
              </span>
              . Claiming keeps your conversations and contacts across
              devices. You can still continue as a guest to look
              around.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <CTAPillLink href="/claim" icon={<ShieldCheckGlyph />} className="w-full">
                Claim your NEX ID
              </CTAPillLink>
              <button
                type="button"
                onClick={() => setSignInNotice(false)}
                className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-brand-600 font-semibold bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 w-full"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
