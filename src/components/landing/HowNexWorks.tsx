/**
 * NEX guest conversion explainer — "How NEX Works".
 *
 * Owner directive 2026-12-21 (follow-up to the NEX-first welcome):
 *   "I want to extend the NEX-first guest welcome experience with a
 *    prominent HOW NEX WORKS option. [...] Make it feel like an
 *    opportunity, not a technical instruction manual."
 *
 * Reached from the "How NEX Works" tile on `/welcome`. Rendered inside
 * the shared PhoneFrame chassis on desktop (bezel dropped on mobile)
 * exactly like /welcome itself, so the visitor stays inside the same
 * presentation and visual language the moment they arrive.
 *
 * Structure (in order):
 *   1. Compact identity bar — same N tile + wordmark used on the
 *      welcome surface, plus a back pill that returns to /welcome
 *      without the browser losing its guest cookie. The visitor must
 *      always be able to step back one tap.
 *   2. Hero card — the "NEX — Your conversation. Your world." pitch
 *      the directive calls out verbatim. Short, excited, not corporate.
 *   3. Six numbered journey steps — Chat / Shop / Claim / Install /
 *      Invite / Open shop. Each step is a self-contained line with a
 *      brand-tinted step index, title, and one-sentence benefit. The
 *      step for "Open your own shop" is encouraging, NOT promissory —
 *      no "guaranteed earnings" copy, no implication NEX handles
 *      off-platform payments.
 *   4. Two closing CTAs — primary "Claim your FREE NEX ID" → /claim
 *      (the owner's recommended lead), secondary "Continue exploring"
 *      → /welcome so the visitor can return to the four quick-reply
 *      tiles without committing.
 *
 * Deliberate non-goals:
 *   • No new app shell, no second navigation chrome, no parallel
 *     chat/shop surface. Everything routes back into existing flows.
 *   • No new account, payment or shop-opening entitlements are
 *     invented — "Open your own shop" is a forward-looking description
 *     of the existing shop path, not a new endpoint.
 *   • No new illustrations fetched from the network — the hero and
 *     step icons are small inline SVGs so the page renders fast on
 *     mobile with no extra asset weight.
 *   • No feature flags, no analytics side-effects, no fetch calls. The
 *     component is a pure presentation surface.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import { CTAPillLink, ShieldCheckGlyph } from '../ui/CTAPill';
import { RowIconBadge } from '../ui/RowIconBadge';

type JourneyStep = {
  title: string;
  description: string;
  icon: ReactNode;
  /**
   * The destination each step tap routes to. Every step resolves to
   * a dedicated NEX page — the journey card is navigational, not
   * decorative, and no two rows share a destination:
   *   - Chat          → /alex?sample=1   (seeded demo profile)
   *   - Shop          → /offers          (real offers page)
   *   - Claim         → /claim           (real claim flow)
   *   - Add to home   → /install         (platform-aware install guide)
   *   - Invite        → /invite          (NEX ID + share destinations)
   *   - Open shop     → /packages        (real packages page)
   */
  href: string;
};

const STEPS: JourneyStep[] = [
  {
    title: 'Chat and connect',
    description: 'Start conversations and connect with people.',
    href: '/alex?sample=1',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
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
    title: 'Shop and discover',
    description:
      'Enter NEX City — products and services from NEX members, organised into seven Shopping Districts.',
    // Sealed 2027-01-01: NEX City home replaces /offers as the canonical
    // discovery surface.
    href: '/nex-city',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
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
    title: 'Claim your NEX ID — FREE',
    description:
      'Create your own NEX identity and join the community.',
    href: '/claim',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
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
    title: 'Add NEX to your home screen',
    description:
      'Install NEX as an app so it is always one tap away.',
    href: '/install',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="6" y="2" width="12" height="20" rx="2" ry="2" />
        <path d="M11 18h2" />
      </svg>
    ),
  },
  {
    title: 'Invite your friends',
    description:
      'Share NEX and bring your friends into your network.',
    href: '/invite',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M17 11h4" />
        <path d="M19 9v4" />
        <path d="M14 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="8" cy="7" r="4" />
      </svg>
    ),
  },
  {
    title: 'Open your own shop',
    description:
      // Deliberately permissive — "optional", "if you have". Per the
      // directive: encouraging, not pushy; never promise sales or
      // earnings; never imply NEX processes off-platform payments.
      'Optional — if you have something to offer, create a shop so other NEX members can discover you.',
    href: '/packages',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9l1-5h16l1 5" />
        <path d="M5 9v11h14V9" />
        <path d="M9 14h6" />
      </svg>
    ),
  },
];

export default function HowNexWorks() {
  return (
    <div
      className="min-h-[760px] flex flex-col bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/nex-wallpaper-phone.png?v=2')" }}
      data-nex-how="root"
    >
      {/* Identity bar + back pill. The identity half matches the
          /welcome surface exactly (N tile + wordmark + tagline) so the
          visitor's visual anchor is unchanged — only the destination
          card below has moved. The back pill is a real Link to the
          welcome route, NOT a browser-history pop, so the step works
          whether the visitor arrived via tile tap, direct URL, or a
          shared link. */}
      <header
        className="flex items-center justify-between px-5 pt-6 pb-4"
        data-nex-how="identity"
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
        <Link
          href="/welcome"
          data-nex-how-back="true"
          aria-label="Back to the welcome screen"
          className="inline-flex items-center gap-1 text-[11px] font-semibold rounded-full px-2.5 py-1 border border-slate-400 text-slate-900 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:from-white hover:to-slate-400 active:translate-y-px transition"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="12"
            height="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back
        </Link>
      </header>

      <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
        {/* Hero pitch. The directive supplies this copy verbatim —
            keep it tight, exciting, not corporate. */}
        <section
          className="rounded-2xl bg-white/90 backdrop-blur-sm border border-ink-100 shadow-sm p-4"
          aria-labelledby="nex-how-heading"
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
                id="nex-how-heading"
                className="mt-0.5 text-lg font-black text-ink-900 leading-snug"
              >
                NEX — Your conversation.
                <br />
                Your world.
              </h1>
              <p className="mt-1.5 text-sm text-ink-600 leading-relaxed">
                NEX brings chatting, shopping, selling and ordering
                together in one place. Connect with people, discover
                businesses, explore products and build your own place
                in the NEX community.
              </p>
            </div>
          </div>
        </section>

        {/* Journey card. Each row is a glossy orange RowIconBadge
            (same primitive used in Settings) + title + one-line
            benefit. Owner directive 2026-12-29: drop the numeric step
            prefixes — the icons themselves now carry the sequence.
            The ordered list semantics (<ol> + data-nex-how-step) stay
            so e2e tests and assistive tech still read the journey as
            an ordered walkthrough. */}
        <section
          className="rounded-2xl border-2 border-brand-500/80 bg-stone-50 p-4 shadow-[0_2px_10px_rgba(255,114,0,0.08)]"
          aria-labelledby="nex-how-journey"
          data-nex-how="journey"
        >
          <h2
            id="nex-how-journey"
            className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-brand-600"
          >
            <span
              aria-hidden
              className="shrink-0 grid place-items-center w-5 h-5 rounded-full bg-gradient-to-b from-amber-300 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_3px_rgba(255,114,0,0.4)]"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M3 12h4M17 12h4M12 3v4M12 17v4" />
              </svg>
            </span>
            <span>The NEX journey</span>
          </h2>
          <ol className="mt-3 flex flex-col gap-2.5" data-nex-how-steps="true">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                data-nex-how-step={String(i + 1)}
              >
                <Link
                  href={step.href}
                  data-nex-how-step-link={step.title}
                  className="group w-full flex items-center gap-3 rounded-xl px-1 py-1 -mx-1 transition hover:bg-brand-50/60 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
                >
                  <RowIconBadge>
                    {step.icon}
                  </RowIconBadge>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-bold text-ink-900 leading-tight">
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-ink-500 leading-snug">
                      {step.description}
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
                    className="shrink-0 text-brand-500/70 group-hover:text-brand-600 transition-colors"
                  >
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {/* Closing CTAs. Primary = "Claim your FREE NEX ID" per owner
            recommendation (strongest conversion message), rendered via
            the shared Settings-page CTAPill primitive so this page uses
            the exact same glossy orange pill as the rest of NEX.
            Secondary = "Continue exploring" back to /welcome — styled
            as an outline-pill companion so it sits in the same shape
            language without competing with the primary. */}
        {/* Two-line intro above the final CTA pair. Owner directive
            2026-12-29: a short, warm invitation that sets up the Claim
            button without duplicating the hero pitch. Centred, no icon,
            no decorative chrome — the pill below is the focal point. */}
        <div
          className="mt-1 text-center"
          data-nex-how="cta-intro"
        >
          <p className="text-base font-black text-ink-900 leading-tight">
            Your world starts here.
          </p>
          <p className="mt-0.5 text-sm text-ink-600 leading-snug">
            Join NEX and make your own connections.
          </p>
        </div>
        <nav
          className="flex flex-col gap-2"
          aria-label="Ready to join NEX?"
          data-nex-how="ctas"
        >
          <CTAPillLink
            href="/claim"
            icon={<ShieldCheckGlyph />}
            data-nex-how-cta="Claim your FREE NEX ID"
          >
            Claim your FREE NEX ID
          </CTAPillLink>
          <Link
            href="/welcome"
            data-nex-how-cta="Continue exploring NEX"
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-brand-600 bg-white border-2 border-brand-500/80 shadow-[0_2px_8px_rgba(255,114,0,0.15)] hover:bg-brand-50 active:translate-y-px transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2"
          >
            Continue exploring NEX
          </Link>
        </nav>
      </main>

      {/* Subtle footer row. Owner directive 2026-12-29: exactly four
          small text links to existing NEX pages — no About, no Contact
          (those pages do not exist). Separated by middots, muted
          colour, no icons, no additional chrome — these are supporting
          links, not CTAs. */}
      <footer
        className="px-5 pb-4 pt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-ink-400"
        aria-label="NEX how-it-works footer"
        data-nex-how="footer-links"
      >
        <Link
          href="/hire"
          className="hover:text-brand-600 transition-colors focus:outline-none focus-visible:underline"
          data-nex-how-footer-link="Creator Hire"
        >
          Creator Hire
        </Link>
        <span aria-hidden="true" className="text-ink-300">·</span>
        <Link
          href="/support"
          className="hover:text-brand-600 transition-colors focus:outline-none focus-visible:underline"
          data-nex-how-footer-link="Help & Support"
        >
          Help &amp; Support
        </Link>
        <span aria-hidden="true" className="text-ink-300">·</span>
        <Link
          href="/privacy"
          className="hover:text-brand-600 transition-colors focus:outline-none focus-visible:underline"
          data-nex-how-footer-link="Privacy Policy"
        >
          Privacy Policy
        </Link>
        <span aria-hidden="true" className="text-ink-300">·</span>
        <Link
          href="/terms"
          className="hover:text-brand-600 transition-colors focus:outline-none focus-visible:underline"
          data-nex-how-footer-link="Terms of Service"
        >
          Terms of Service
        </Link>
      </footer>
    </div>
  );
}
