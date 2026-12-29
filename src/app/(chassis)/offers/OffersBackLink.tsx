'use client';

/**
 * /offers Back control.
 *
 * Progressive-enhancement variant of a static `<Link href="/">`. The
 * server renders the safe default (an anchor to the home page). On
 * mount in the browser we inspect `document.referrer`:
 *
 *   • If the referrer is same-origin → use `history.back()` so the user
 *     returns to wherever they came from inside NEX (the chat carousel's
 *     "View all", a shop page, their inbox, etc.) and the browser's
 *     internal scroll/position restoration kicks in.
 *
 *   • Otherwise (empty referrer, direct deep-link, cross-origin social
 *     share) → the existing anchor to `/` is kept and the click is a
 *     normal navigation.
 *
 * The anchor is always a real `<a href="/">` so right-click / open-in-
 * new-tab and no-JS still work. We only intercept the left-click when
 * JS has confirmed the referrer is same-origin.
 */
import Link from 'next/link';
import { useEffect, useState, useRef, type MouseEvent } from 'react';

export default function OffersBackLink() {
  // `hasInternalReferrer` starts false so server + first client paint
  // match (avoids a hydration flicker). It flips to true only once we
  // can confirm same-origin referral.
  const [hasInternalReferrer, setHasInternalReferrer] = useState(false);
  // Keep a ref so the handler closure always sees the latest value
  // without re-binding the listener.
  const internalRef = useRef(false);

  useEffect(() => {
    const ref = document.referrer;
    if (!ref) return;
    try {
      const refOrigin = new URL(ref).origin;
      if (refOrigin === window.location.origin) {
        internalRef.current = true;
        setHasInternalReferrer(true);
      }
    } catch {
      // Malformed referrer — leave as safe fallback.
    }
  }, []);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Preserve open-in-new-tab / middle-click / modifier semantics.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!internalRef.current) return;
    e.preventDefault();
    window.history.back();
  };

  return (
    <Link
      href="/"
      aria-label={hasInternalReferrer ? 'Back to previous page' : 'Back to home'}
      onClick={onClick}
      className="w-9 h-9 grid place-items-center rounded-full hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
      </svg>
    </Link>
  );
}
