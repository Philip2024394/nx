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
 * Owner directive 2026-12-29 (visual language unification):
 *   Welcome destinations now use the same tile language as the NEX
 *   Directory — black gradient fill, orange brand-500 rim, orange
 *   glow shadow — in a landscape row layout (icon tile left, label +
 *   description, chevron right). The split between "featured" and
 *   "secondary" sections is kept only via a small FEATURED badge; the
 *   two Live / Link-Page rows are no longer brand-filled cards.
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
 * Seven destinations (every link lands on an existing route — no
 * dead ends, no fake functionality):
 *   1. NEX Live         → /live              (featured)
 *   2. NEX Link Page    → /me/link-page      (featured — guest-safe)
 *   3. Start chatting   → /alex?sample=1
 *   4. Explore shops    → /nex-city (NEX City home — sealed 2027-01-01)
 *   5. Create your NEX  → /claim
 *   6. Build your business → /packages
 *   7. New to NEX?      → /how-nex-works
 */

import Link from 'next/link';
import type { ReactNode } from 'react';

type Destination = {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  featured?: boolean;
};

const DESTINATIONS: Destination[] = [
  {
    href: '/live',
    title: 'NEX Live',
    description: 'Discover creators, watch videos and explore what\u2019s happening.',
    featured: true,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>
    ),
  },
  {
    href: '/me/link-page',
    title: 'NEX Link Page',
    description: 'Create your own page with links, socials, music and more.',
    featured: true,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    ),
  },
  {
    href: '/alex?sample=1',
    title: 'Start chatting',
    description: 'Discover conversations and connect with people.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    // Sealed 2027-01-01: NEX City home is the canonical discovery surface
    // for shops. From the hero the visitor reaches the seven Shopping
    // Districts, the aerial map, and the real-location map.
    href: '/nex-city',
    title: 'Explore shops',
    description: 'Enter NEX City — seven Shopping Districts, real businesses.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 7h18v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M3 12h18" />
      </svg>
    ),
  },
  {
    href: '/how-nex-works',
    title: 'New to NEX?',
    description: 'See how NEX works, discover the six steps and learn how everything connects.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
      </svg>
    ),
  },
];

export default function NexWelcome() {
  return (
    <div
      className="min-h-[760px] flex flex-col bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/nex-wallpaper-phone.png?v=2')" }}
      data-nex-welcome="root"
    >
      {/* NEX identity bar — owner directive 2026-12-29: drop the N logo
          tile and its surrounding container, leave just the headline +
          tagline text on the left and the Guest pill on the right. The
          greeting <h1> that lived in the body card has been removed per
          the same directive, so the headline here is promoted to <h1>
          to keep an accessible top-level heading on the page. */}
      <header
        className="flex items-center justify-between px-5 pt-6 pb-4"
        data-nex-welcome="identity"
      >
        <div className="leading-tight">
          <h1 className="text-ink-900 font-black text-base tracking-tight m-0">
            Welcome to NEX
          </h1>
          <div className="text-[11px] text-ink-500">
            The world is at your fingertips.
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-800 bg-gradient-to-b from-gray-100 via-gray-300 to-gray-400 border border-gray-400 rounded-full px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_1px_2px_rgba(0,0,0,0.15)]"
          aria-label="You are browsing as a guest"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </svg>
          Guest
        </span>
      </header>

      <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
        {/* Owner directive 2026-12-29: the "Welcome to NEX 👋 / Discover
            people…" greeting card is removed. The header now carries the
            welcome line, and the destination tiles below answer the
            "where would you like to go?" prompt by example. */}

        {/* All destinations rendered in the NEX Directory tile language:
            black gradient fill, orange brand-500 rim, orange glow shadow,
            landscape layout with icon tile left + chevron right. */}
        <nav
          aria-label="Destinations"
          data-nex-welcome="choices"
          className="flex flex-col gap-2"
        >
          {DESTINATIONS.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              data-nex-welcome-choice={d.title}
              className={
                'group w-full flex items-center gap-3 rounded-2xl border-2 border-brand-500/80 ' +
                'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
                'px-3.5 py-3 text-left transition active:translate-y-px ' +
                'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
                'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)]'
              }
            >
              <span
                className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
                aria-hidden="true"
              >
                {d.icon}
              </span>
              <span className="flex-1 min-w-0">
                {d.featured && (
                  <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-brand-500 mb-0.5">
                    Featured
                  </span>
                )}
                <span className="block text-sm font-semibold text-white leading-tight truncate">
                  {d.title}
                </span>
                <span className="mt-0.5 block text-[11px] text-ink-300 leading-snug">
                  {d.description}
                </span>
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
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
