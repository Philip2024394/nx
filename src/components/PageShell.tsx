/**
 * PageShell — shared top-of-page branding.
 *
 * Gives every signed-in NEX surface (Home, Claim, Your Account, Inbox)
 * the same first impression: the orange N tile, "NEX" wordmark, and a
 * one-line title/subtitle slot. Pages still own their own body content
 * — the shell is just the top strip and the max-w-md container.
 *
 * Why a component instead of a layout.tsx:
 *   - layout.tsx is global and unconditional; we want some pages (the
 *     destination /slug flow, the full-bleed inbox) to keep their own
 *     chrome.
 *   - A component lets each page opt in and pass a title + rightSlot.
 *
 * Deliberately unopinionated about background colour inside the
 * content area — pages compose whatever they need below.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import PhoneFrame from './PhoneFrame';

interface PageShellProps {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  /** When true, the back-to-home link in the header is suppressed. */
  hideHomeLink?: boolean;
  /** When true, the Inbox shortcut in the header is suppressed. */
  hideInboxLink?: boolean;
}

export default function PageShell({ title, subtitle, rightSlot, children, hideHomeLink, hideInboxLink }: PageShellProps) {
  // Layout policy (owner directive, sealed): on desktop every NX
  // surface renders inside the iPhone chassis via <PhoneFrame/>. On
  // mobile the chassis is dropped (phone visitors are already inside
  // a phone). PhoneFrame's inner panel carries the `bg-white/60
  // backdrop-blur-sm` treatment that used to live on this shell's
  // max-w-md mx-auto wrapper, so the mobile look is preserved.
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel={`${title} — mobile preview`}>
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-ink-100 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-3 group">
              <span className="w-9 h-9 rounded-xl bg-brand-500 text-white grid place-items-center text-lg font-black shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition group-hover:bg-brand-600">
                N
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-black tracking-wide text-ink-700">NEX</span>
                {/* Promote the page-title span to h1 so the sticky header
                    doubles as the document's primary heading. Visual
                    styling unchanged. */}
                <h1 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 m-0">{title}</h1>
              </span>
            </Link>
            <div className="flex items-center gap-3">
              {rightSlot}
              {!hideInboxLink && (
                <Link href="/inbox" className="text-xs text-brand-500 font-semibold">Inbox</Link>
              )}
              {!hideHomeLink && (
                <Link href="/" className="text-xs text-brand-500 font-semibold">Home</Link>
              )}
            </div>
          </div>
          {subtitle && <p className="mt-2 text-xs text-ink-400">{subtitle}</p>}
        </header>
        <div className="px-5 py-5">{children}</div>
      </PhoneFrame>
    </main>
  );
}
