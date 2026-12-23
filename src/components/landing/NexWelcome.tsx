'use client';

/**
 * NEX Welcome & Discovery Hub.
 *
 * Owner directive 2026-12-22 (expand into the Discovery Hub):
 *   The welcome surface is NEX's product discovery hub, not a 4-tile
 *   splash. It must communicate that NEX is more than a messaging app
 *   or an online shop — it's a place to discover people, build an
 *   audience and create a presence.
 *
 * Original directive 2026-12-21 (preserved):
 *   "A guest entering NEX must meet NEX first, not Alex. I do not want
 *    the visitor landing inside somebody else's profile without
 *    understanding why they are there."
 *
 * Shown ONLY to visitors who tapped "Continue as Guest" on the
 * MobileSplash (or who navigate directly to /welcome). Signed-in
 * users bypass this surface entirely.
 *
 * Six destination cards (every link lands on an existing route — no
 * dead ends, no fake functionality):
 *   1. NEX Live         → /live              (featured)
 *   2. NEX Link Page    → /me/link-page      (featured — guest-safe:
 *                          the editor redirects to /claim for guests)
 *   3. Start chatting   → /alex?sample=1
 *   4. Explore shops    → /offers
 *   5. Create your NEX  → /claim
 *   6. Build your business → /packages       (shop + business hub)
 *
 * Secondary section: "New to NEX?" → /how-nex-works
 *
 * Visual language: preserves the chat-bubble + N-tile identity from
 * the original §1–§3 directive. The two featured cards get the brand
 * fill treatment to make the newer NEX Live and Link Page surfaces
 * prominent. The remaining four are compact secondary tiles so the
 * card still fits comfortably inside the PhoneFrame chassis without
 * scrolling on a mid-size viewport.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';

type Destination = {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
};

/* Featured destinations — NEX Live + Link Page. Rendered as larger,
 * brand-weighted cards so the new ecosystem surfaces lead. */
const FEATURED: Destination[] = [
  {
    href: '/live',
    title: 'NEX Live',
    description: 'Discover creators, watch videos and explore what\u2019s happening.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>
    ),
  },
  {
    href: '/me/link-page',
    title: 'NEX Link Page',
    description: 'Create your own page with links, socials, music and more.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    ),
  },
];

/* Secondary destinations — the four existing entry points. Rendered
 * as compact tiles beneath the featured cards. */
const SECONDARY: Destination[] = [
  {
    href: '/alex?sample=1',
    title: 'Start chatting',
    description: 'Discover conversations and connect with people.',
    icon: (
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
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    href: '/offers',
    title: 'Explore shops',
    description: 'Browse products and discover businesses.',
    icon: (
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
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
  },
  {
    href: '/claim',
    title: 'Create your NEX',
    description: 'Claim your NEX identity and build your profile.',
    icon: (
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
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    href: '/packages',
    title: 'Build your business',
    description: 'Create your business presence and bring products and services to NEX.',
    icon: (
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
        <path d="M3 7h18v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M3 12h18" />
      </svg>
    ),
  },
];

export default function NexWelcome() {
  return (
    <div
      className="min-h-[760px] flex flex-col bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))" }}
      data-nex-welcome="root"
    >
      {/* NEX identity bar — preserved from original §1 of the directive.
          Establishes NEX as the host surface and makes the guest
          status unambiguous. */}
      <header
        className="flex items-center justify-between px-5 pt-6 pb-4"
        data-nex-welcome="identity"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-brand-500 grid place-items-center text-white font-black text-xl shadow-sm">
            N
          </div>
          <div className="leading-tight">
            <div className="text-ink-900 font-black text-base tracking-tight">
              NEX
            </div>
            <div className="text-[11px] text-ink-500">
              Your conversation. Your world.
            </div>
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-700 bg-white/80 border border-ink-200 rounded-full px-2.5 py-1"
          aria-label="You are browsing as a guest"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="10"
            height="10"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </svg>
          Guest
        </span>
      </header>

      <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
        {/* Welcome greeting — directive copy verbatim. */}
        <section
          className="rounded-2xl bg-white/90 backdrop-blur-sm border border-ink-100 shadow-sm p-4"
          aria-labelledby="nex-welcome-greeting"
        >
          <div className="flex items-start gap-3">
            <div
              className="w-8 h-8 rounded-xl bg-brand-500 grid place-items-center text-white font-black text-sm shadow-sm shrink-0"
              aria-hidden="true"
            >
              N
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-ink-500">
                NEX
              </div>
              <h1
                id="nex-welcome-greeting"
                className="mt-0.5 text-lg font-black text-ink-900 leading-snug"
              >
                Welcome to NEX <span aria-hidden="true">👋</span>
              </h1>
              <p className="mt-1 text-sm text-ink-600 leading-relaxed">
                Discover people, watch what&rsquo;s happening, create your own
                space and explore businesses. Where would you like to go?
              </p>
            </div>
          </div>
        </section>

        {/* Featured destinations — NEX Live + NEX Link Page.
            Two-column on sm+ viewports, stacked on the narrowest
            phones. Brand-filled to make the newer ecosystem
            surfaces prominent per the directive. */}
        <nav
          aria-label="Featured destinations"
          data-nex-welcome="featured"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          {FEATURED.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              data-nex-welcome-choice={d.title}
              className="group relative overflow-hidden flex flex-col gap-2 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 text-white px-4 py-3.5 shadow-sm hover:from-brand-600 hover:to-brand-700 active:scale-[0.99] transition"
            >
              <span
                className="inline-flex items-center gap-2"
                aria-hidden="true"
              >
                <span className="w-9 h-9 rounded-xl bg-white/15 grid place-items-center">
                  {d.icon}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/80">
                  Featured
                </span>
              </span>
              <span className="block text-base font-black leading-tight">
                {d.title}
              </span>
              <span className="block text-[12px] text-white/85 leading-snug">
                {d.description}
              </span>
              <span
                className="absolute top-3 right-3 text-white/70 text-lg leading-none"
                aria-hidden="true"
              >
                ›
              </span>
            </Link>
          ))}
        </nav>

        {/* Secondary destinations — the four existing entry points.
            Rendered as compact tiles so they stay accessible without
            competing with the featured row. */}
        <nav
          aria-label="More destinations"
          data-nex-welcome="choices"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          {SECONDARY.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              data-nex-welcome-choice={d.title}
              className="group flex items-start gap-3 rounded-2xl bg-white/90 backdrop-blur-sm border border-ink-100 text-ink-900 px-3.5 py-3 shadow-sm hover:border-brand-400 active:scale-[0.99] transition"
            >
              <span
                className="mt-0.5 w-8 h-8 rounded-xl bg-brand-50 text-brand-600 grid place-items-center shrink-0"
                aria-hidden="true"
              >
                {d.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-ink-900 leading-tight">
                  {d.title}
                </span>
                <span className="mt-0.5 block text-[12px] text-ink-500 leading-snug">
                  {d.description}
                </span>
              </span>
              <span
                className="self-center text-ink-300 text-base leading-none group-hover:text-brand-500 transition-colors"
                aria-hidden="true"
              >
                ›
              </span>
            </Link>
          ))}
        </nav>

        {/* Secondary "New to NEX?" card — points at the existing
            /how-nex-works surface (six-step explanation). Styled as a
            subtle tertiary row so it doesn't compete with the six
            destinations above. */}
        <Link
          href="/how-nex-works"
          data-nex-welcome-choice="How NEX Works"
          className="group flex items-center gap-3 rounded-2xl bg-ink-900/85 backdrop-blur-sm text-white px-4 py-3 shadow-sm hover:bg-ink-900 active:scale-[0.99] transition"
        >
          <span
            className="w-8 h-8 rounded-xl bg-white/10 grid place-items-center shrink-0"
            aria-hidden="true"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <path d="M12 17h.01" />
            </svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold leading-tight">
              New to NEX?
            </span>
            <span className="mt-0.5 block text-[12px] text-white/70 leading-snug">
              See how NEX works, discover the six steps and learn how
              everything connects.
            </span>
          </span>
          <span
            className="self-center text-white/70 text-base leading-none group-hover:text-white transition-colors"
            aria-hidden="true"
          >
            ›
          </span>
        </Link>
      </main>

      <footer
        className="px-5 pb-4 pt-2 text-center text-[11px] text-ink-400"
        aria-label="NEX welcome footer"
      >
        You can explore before creating an account.
      </footer>
    </div>
  );
}
