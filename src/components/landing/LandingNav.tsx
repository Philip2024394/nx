'use client';

/**
 * LandingNav — premium top nav for the public landing page.
 *
 * Translucent on initial scroll position, solidifies with a subtle
 * backdrop blur once the user scrolls past the hero. Mobile hamburger
 * collapses the link set behind an accessible toggle.
 *
 * Only exposes destinations that lead to real, working routes:
 *   Explore       → /alex    (seed demo destination)
 *   Live          → /live    (NEX Live feed — guest discoverable)
 *   Promo         → /promo   (current NEX promotions landing)
 *   Creator       → /creator (Creator Services feed + hire journey)
 *   How it works  → #how     (in-page anchor)
 *   Inbox         → /inbox   (visitor inbox)
 *   Sign in       → /claim   (guest → claimed)
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 24);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={
        'fixed top-0 inset-x-0 z-40 transition-all duration-300 ' +
        (scrolled
          ? 'backdrop-blur-xl bg-white/80 border-b border-ink-100/70'
          : 'bg-transparent')
      }
    >
      <nav className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-brand-500 text-white grid place-items-center text-base font-black shadow-[0_4px_12px_rgba(255,114,0,0.35)]">
            N
          </span>
          <span className="font-black tracking-tight text-ink-900 text-lg">NEX</span>
        </Link>

        <div className="hidden md:flex items-center gap-1 text-[13px] font-medium text-ink-600">
          <Link href="/nex-city" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            Explore
          </Link>
          <Link href="/live" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            Live
          </Link>
          <Link href="/promo" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            Promo
          </Link>
          <Link href="/creator" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            Creator
          </Link>
          <a href="#how" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            How it works
          </a>
          <Link href="/inbox" className="px-3 py-2 rounded-lg hover:text-ink-900 hover:bg-ink-50 transition">
            Inbox
          </Link>
          <Link
            href="/claim"
            className="ml-2 px-4 py-2 rounded-lg bg-ink-900 text-white hover:bg-ink-800 transition text-[13px] font-semibold"
          >
            Sign in
          </Link>
        </div>

        <button
          type="button"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden w-10 h-10 grid place-items-center rounded-lg hover:bg-ink-50 transition"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {mobileOpen ? (
              <>
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </>
            ) : (
              <>
                <path d="M3 6h18" />
                <path d="M3 12h18" />
                <path d="M3 18h18" />
              </>
            )}
          </svg>
        </button>
      </nav>

      {mobileOpen && (
        <div className="md:hidden bg-white/95 backdrop-blur-xl border-t border-ink-100">
          <div className="px-5 py-3 flex flex-col gap-1 text-sm font-medium text-ink-700">
            <Link href="/nex-city" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              Explore NEX City
            </Link>
            <Link href="/live" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              Live
            </Link>
            <Link href="/promo" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              Promo
            </Link>
            <Link href="/creator" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              Creator
            </Link>
            <a href="#how" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              How NEX works
            </a>
            <Link href="/inbox" onClick={() => setMobileOpen(false)} className="px-3 py-3 rounded-lg hover:bg-ink-50">
              Your inbox
            </Link>
            <Link
              href="/claim"
              onClick={() => setMobileOpen(false)}
              className="mt-1 mx-0 px-4 py-3 rounded-lg bg-ink-900 text-white text-center font-semibold"
            >
              Sign in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
