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

export default function MobileSplash() {
  const [signInNotice, setSignInNotice] = useState(false);

  return (
    <div
      className="min-h-screen flex flex-col px-6 py-10 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/nex-wallpaper-phone.png')" }}
    >
      {/* Brand mark. Kept compact — the splash is one screen, not a
          hero scroll. The wordmark alone is enough to anchor the
          page. */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-brand-500 grid place-items-center text-white font-black text-lg shadow-sm">
            N
          </div>
          <span className="text-ink-900 font-black text-lg tracking-tight">NEX</span>
        </div>
      </header>

      {/* Welcome message — concise, as directed. One line of lead, one
          line of context. No marketing copy. */}
      <main className="flex-1 flex flex-col justify-center">
        <div className="rounded-3xl bg-white/90 backdrop-blur-sm border border-ink-100 shadow-xl p-6">
          <h1 className="text-3xl font-black text-ink-900 leading-tight">
            Welcome to NEX
          </h1>
          <p className="mt-2 text-sm text-ink-500 leading-relaxed">
            Your personal NEX destination — one link for everything about you.
            Chat, Shop, About and Location in one place.
          </p>

          <div className="mt-6 flex flex-col gap-3">
            {/* 1. Sign In — honest about the current credential-auth
                 dependency. See module header. */}
            <button
              type="button"
              onClick={() => setSignInNotice(true)}
              className="w-full h-12 rounded-xl bg-ink-900 text-white font-semibold text-sm hover:bg-ink-800 active:scale-[0.99] transition"
            >
              Sign In
            </button>

            {/* 2. Claim your NEX ID — existing flow. */}
            <Link
              href="/claim"
              className="w-full h-12 rounded-xl bg-brand-500 text-white font-semibold text-sm hover:bg-brand-600 active:scale-[0.99] transition flex items-center justify-center"
            >
              Claim your NEX ID
            </Link>

            {/* 3. Continue as Guest — preserve existing guest-first
                 onboarding by entering the seeded demo NEX. The
                 visitor's guest cookie was minted upstream in
                 app/page.tsx by getOrCreateVisitor() before this
                 component ever renders. */}
            <Link
              href="/alex"
              className="w-full h-12 rounded-xl border border-ink-200 bg-white text-ink-900 font-semibold text-sm hover:bg-ink-50 active:scale-[0.99] transition flex items-center justify-center"
            >
              Continue as Guest
            </Link>
          </div>

          <p className="mt-4 text-[11px] text-ink-400 leading-relaxed">
            Guests browse without an account. Claim a NEX ID anytime to
            keep your conversations and contacts across devices.
          </p>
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
              <Link
                href="/claim"
                className="w-full h-11 rounded-xl bg-brand-500 text-white font-semibold text-sm flex items-center justify-center"
              >
                Claim your NEX ID
              </Link>
              <button
                type="button"
                onClick={() => setSignInNotice(false)}
                className="w-full h-11 rounded-xl border border-ink-200 bg-white text-ink-700 font-semibold text-sm"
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
