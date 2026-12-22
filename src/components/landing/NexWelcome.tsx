'use client';

/**
 * NEX guest first-entry welcome screen.
 *
 * Owner directive 2026-12-21 (verbatim intent):
 *   "A guest entering NEX must meet NEX first, not Alex. I do not
 *    want the visitor landing inside somebody else's profile without
 *    understanding why they are there."
 *
 * Shown ONLY to visitors who tapped "Continue as Guest" on the
 * MobileSplash (or who navigate directly to /welcome). Signed-in
 * users bypass this surface entirely — the root `page.tsx` redirects
 * them straight into their own NEX slug (or /alex as a fallback demo)
 * before this component ever renders.
 *
 * Design conditions binding on this surface (§1–§4 of the directive):
 *   §1  NEX is the first identity — large N tile + "NEX" header +
 *       visible "Guest" pill so the visitor is never confused about
 *       whose space they're in.
 *   §2  Four genuine navigation actions into existing destinations
 *       (not placeholder cards):
 *         Start chatting    → /alex?sample=1  (Alex labelled as a
 *                              sample NEX profile — the chat surface
 *                              itself prepends the NEX greeter card)
 *         Explore shops     → /offers        (existing cross-shop
 *                              marketplace listing — no duplicate)
 *         How NEX Works     → /how-nex-works (in-PhoneFrame six-step
 *                              explanation; prominent but secondary,
 *                              per owner recommendation the strongest
 *                              conversion CTA stays "Create your NEX")
 *         Create your NEX   → /claim         (existing claim flow)
 *   §3  The visitor can select an action directly, no questionnaire —
 *       rendered as NEX-styled chat bubble + four quick-reply tiles.
 *   §4  Alex remains available as a clearly labelled sample profile;
 *       this screen never presents Alex as NEX itself.
 *
 * Visual language: reuses the same NEX chat aesthetic the rest of
 * the app uses (brand-500 N tile, light surface card, ink typography)
 * so the guest immediately recognises this as the NEX product and
 * not a third-party wrapper. No new design primitives — deliberate.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';

type Choice = {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  /** Primary = CTA-weight styling; the four tiles are peers, but
   *  "Start chatting" is the directive's lead verb so it gets the
   *  filled brand background and the other three get the surface
   *  treatment. This keeps the visual hierarchy honest without
   *  demoting any of the other three to placeholder status. */
  primary?: boolean;
};

const CHOICES: Choice[] = [
  {
    href: '/alex?sample=1',
    title: 'Start chatting',
    description: 'Discover conversations and connect with people.',
    primary: true,
    icon: (
      <svg
        width="20"
        height="20"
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
        width="20"
        height="20"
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
    // Owner directive 2026-12-21 (follow-up): the former "Discover NEX"
    // tile anchored to the landing-page `/#how` hash is replaced by a
    // dedicated in-PhoneFrame "How NEX Works" surface. The directive
    // makes this a prominent-but-secondary option on the welcome card
    // — kept in the same visual row (surface treatment, not primary),
    // positioned before "Create your NEX" so a curious visitor can
    // understand the full NEX proposition before deciding to claim.
    href: '/how-nex-works',
    title: 'How NEX Works',
    description: 'See the six steps of the NEX journey.',
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
      </svg>
    ),
  },
  {
    href: '/claim',
    title: 'Create your NEX',
    description: 'Get your own NEX identity and profile.',
    icon: (
      <svg
        width="20"
        height="20"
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
];

export default function NexWelcome() {
  return (
    <div
      className="min-h-[760px] flex flex-col bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))" }}
      data-nex-welcome="root"
    >
      {/* NEX identity bar — §1 of the directive. The N tile and
          wordmark establish the platform immediately; the "Guest"
          pill tells the visitor they are not logged in but are
          genuinely inside NEX. */}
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
          {/* Owner directive 2026-12-21 follow-up: small human icon
              on the Guest pill so the badge reads as a person, not
              just a word. Compact 10px glyph (head + shoulders),
              paired with aria-hidden since the text label is the
              accessible content. */}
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

      {/* Welcome card — the §3 "friendly welcome inside the NEX chat
          window" is rendered here as a NEX-styled greeting bubble
          followed by the four quick-reply tiles. One surface does
          both jobs: establishes identity (§1) AND offers the direct
          selection the directive asks for (§3), with no bot-style
          questionnaire. */}
      <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
        <section
          className="rounded-2xl bg-white/90 backdrop-blur-sm border border-ink-100 shadow-sm p-4"
          aria-labelledby="nex-welcome-greeting"
        >
          <div className="flex items-start gap-3">
            {/* Small N avatar re-anchors the bubble to NEX as the
                sender — same brand tile, smaller size. Keeps the
                "this is a NEX message" reading crisp. */}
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
                Discover people, have conversations and explore shops.
                Where would you like to go?
              </p>
            </div>
          </div>
        </section>

        {/* Quick-reply tiles — the four genuine navigation actions.
            Each tile is a real <Link> into an existing route; nothing
            here is a dead end. Keyboard focus order follows the
            directive's listed order (Chat → Shops → Discover → Create). */}
        <nav
          className="flex flex-col gap-2"
          aria-label="Where would you like to go?"
          data-nex-welcome="choices"
        >
          {CHOICES.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              data-nex-welcome-choice={c.title}
              className={
                c.primary
                  ? 'group flex items-start gap-3 rounded-2xl bg-brand-500 text-white px-4 py-3 shadow-sm hover:bg-brand-600 active:scale-[0.99] transition'
                  : 'group flex items-start gap-3 rounded-2xl bg-white/90 backdrop-blur-sm border border-ink-100 text-ink-900 px-4 py-3 shadow-sm hover:border-brand-400 active:scale-[0.99] transition'
              }
            >
              <span
                className={
                  c.primary
                    ? 'mt-0.5 w-8 h-8 rounded-xl bg-white/15 grid place-items-center shrink-0'
                    : 'mt-0.5 w-8 h-8 rounded-xl bg-brand-50 text-brand-600 grid place-items-center shrink-0'
                }
                aria-hidden="true"
              >
                {c.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span
                  className={
                    c.primary
                      ? 'block text-sm font-bold leading-tight'
                      : 'block text-sm font-bold text-ink-900 leading-tight'
                  }
                >
                  {c.title}
                </span>
                <span
                  className={
                    c.primary
                      ? 'mt-0.5 block text-[12px] text-white/85 leading-snug'
                      : 'mt-0.5 block text-[12px] text-ink-500 leading-snug'
                  }
                >
                  {c.description}
                </span>
              </span>
              <span
                className={
                  c.primary
                    ? 'self-center text-white/70 text-lg leading-none'
                    : 'self-center text-ink-300 text-lg leading-none group-hover:text-brand-500 transition-colors'
                }
                aria-hidden="true"
              >
                ›
              </span>
            </Link>
          ))}
        </nav>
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
