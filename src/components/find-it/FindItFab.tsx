/**
 * NEX Find It — floating action button.
 *
 * Sealed 2027-01-01. Fixed bottom-right inside PhoneFrame, orange→amber
 * gradient pill. Mounted by destination pages (NEX City, Shop Retail,
 * etc.) so customers can drop into a Find It request from anywhere on
 * the shopping surface without hunting through a menu.
 *
 * Honesty posture (§3): the FAB does not promise "we'll find anything".
 * It simply routes to `/find-it/new` where the category picker shows
 * honest status badges per kind (Live / Preview / Coming soon).
 */
'use client';

import Link from 'next/link';

export default function FindItFab() {
  return (
    <Link
      href="/find-it/new"
      aria-label="Find what you need"
      className="pointer-events-auto fixed bottom-24 right-4 z-40 grid h-14 w-14 place-items-center rounded-full text-white shadow-[0_10px_30px_rgba(255,120,30,0.55)] ring-1 ring-inset ring-orange-200/40 transition hover:brightness-110 active:scale-95"
      style={{
        backgroundImage:
          'linear-gradient(135deg, #ffb45a 0%, #ff5a00 100%)',
      }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-6"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.3-4.3" />
        <path d="M11 8v6M8 11h6" />
      </svg>
    </Link>
  );
}
