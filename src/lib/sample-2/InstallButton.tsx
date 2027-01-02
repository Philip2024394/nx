/**
 * Sample 2 — "Install app" PWA button.
 *
 * On installable browsers (Chrome, Edge, Android Chrome, modern
 * Samsung Internet) the `beforeinstallprompt` event fires when the
 * page meets installability criteria. We stash the event, present a
 * branded button, and call `event.prompt()` on click.
 *
 * iOS Safari does not fire `beforeinstallprompt` and has no
 * programmatic install API. For iOS we render the same branded
 * button but tapping it opens an instructional overlay walking the
 * user through Share → "Add to Home Screen".
 *
 * Browsers that neither fire BIP nor match the iOS UA (desktop
 * Firefox, old Safari, embedded webviews) render nothing — showing
 * a dead button is worse than showing none.
 *
 * Attention micro-animation: the button wiggles once on first mount
 * per session so returning visitors are not pestered. Users with
 * `prefers-reduced-motion: reduce` get a static button. Sealed
 * 2026-12-31 as part of the share-sheet / install rollout.
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const WIGGLE_SESSION_KEY = 'sample2:install-wiggled-v1';

export function Sample2InstallButton({
  brandMark = 'X',
  brandLabel = 'X-Rated Boss',
  subtitle = 'Download to screen',
  /**
   * Placement hint.
   *   • `'inline'` lets the parent decide layout.
   *   • `'floating'` positions the button in the bottom-right of its
   *     nearest positioned ancestor — used inside the phone content.
   *   • `'desktop-brand'` renders via portal to document.body so it
   *     escapes the chassis layout's phone-scale transform, positioning
   *     fixed above the "X - RATED BOSS" brand signature in the desktop
   *     viewport. Hidden on mobile (`sm:` breakpoint and up). Sealed
   *     2026-12-31 — the mobile user is already inside the phone so
   *     promoting install from the desktop surround is clearer.
   */
  placement = 'inline',
  /**
   * When true, skips the one-time attention wiggle (translateY +
   * rotate keyframes). Used by the main NX chassis install button —
   * owner directive 2027-01-01: no jump-up-and-down movement on the
   * desktop surround. Sample-2 keeps the wiggle by default.
   */
  disableWiggle = false,
}: {
  brandMark?: string;
  brandLabel?: string;
  subtitle?: string;
  placement?: 'inline' | 'floating' | 'desktop-brand';
  disableWiggle?: boolean;
} = {}) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const [wiggling, setWiggling] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const mountedRef = useRef(false);

  // Portal target only available after mount (SSR has no document).
  useEffect(() => {
    setPortalReady(true);
  }, []);

  // ─── Detect environment + listen for beforeinstallprompt ──────────
  useEffect(() => {
    mountedRef.current = true;

    // Already installed? Hide.
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // iOS stores the standalone flag on navigator (non-standard).
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setInstalled(true);
      return;
    }

    // Rough iOS detection — we only need it to pick the UI path.
    const ua = navigator.userAgent || '';
    const iPad = ua.includes('iPad') || (ua.includes('Macintosh') && 'ontouchend' in document);
    const iPhone = /iPhone|iPod/.test(ua);
    setIsIOS(iPad || iPhone);

    function onBIP(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setDeferred(null);
    }

    window.addEventListener('beforeinstallprompt', onBIP);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBIP);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // ─── Once-per-session wiggle animation ────────────────────────────
  useEffect(() => {
    if (installed) return;
    if (!deferred && !isIOS) return;
    if (disableWiggle) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    try {
      if (sessionStorage.getItem(WIGGLE_SESSION_KEY) === '1') return;
    } catch {
      // Private-browsing mode: fall through and wiggle once per mount.
    }

    const start = setTimeout(() => {
      if (!mountedRef.current) return;
      setWiggling(true);
    }, 700);
    const stop = setTimeout(() => {
      if (!mountedRef.current) return;
      setWiggling(false);
      try {
        sessionStorage.setItem(WIGGLE_SESSION_KEY, '1');
      } catch {
        /* ignore */
      }
    }, 2100);

    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, [deferred, isIOS, installed, disableWiggle]);

  // ─── Hide when not installable and not iOS, or already installed ──
  if (installed) return null;
  if (!deferred && !isIOS) return null;

  async function handleInstall() {
    if (deferred) {
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
        }
      } catch {
        /* user cancelled or browser blocked — nothing to do */
      } finally {
        setDeferred(null);
      }
      return;
    }
    // iOS path — open the instruction overlay.
    setShowIOSHelp(true);
  }

  const positionClasses =
    placement === 'floating'
      ? 'absolute bottom-3 right-3 z-30'
      : placement === 'desktop-brand'
      ? // Fixed to viewport, bottom-left corner of the desktop surround
        // — mirrors the chassis brand signature which sits at bottom-6
        // right-8 on the opposite corner. Hidden on mobile where the
        // user is already inside the phone frame and the surround is
        // not shown.
        'fixed bottom-8 left-8 z-50 hidden sm:inline-flex'
      : 'inline-flex';

  const content = (
    <>
      <button
        type="button"
        onClick={() => void handleInstall()}
        aria-label={`${brandLabel} — ${subtitle}`}
        className={`${positionClasses} ${wiggling ? 'sample2-install-wiggle' : ''} group flex items-center gap-2.5 rounded-full px-3 py-1.5 text-left shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a1a] active:scale-[0.97]`}
        style={{
          backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
        }}
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white ring-1 ring-inset ring-white/25"
          style={{
            fontFamily: 'serif',
            fontStyle: 'italic',
            fontWeight: 900,
            fontSize: 18,
            letterSpacing: '-0.02em',
          }}
        >
          {brandMark}
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-[11.5px] font-bold text-white">{brandLabel}</span>
          <span className="text-[9px] font-medium uppercase tracking-wider text-white/85">
            {subtitle}
          </span>
        </span>
      </button>

      {showIOSHelp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install to home screen"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
          onClick={() => setShowIOSHelp(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-3xl bg-[#1a1512] p-5 ring-1 ring-inset ring-orange-300/20 shadow-[0_-12px_40px_rgba(0,0,0,0.6)] sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-300/90">
                Add to home screen
              </div>
              <button
                type="button"
                onClick={() => setShowIOSHelp(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/75 ring-1 ring-inset ring-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a1a]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <h2 className="text-[17px] font-bold text-white">Install {brandLabel}</h2>
            <p className="mt-1 text-[12px] leading-snug text-white/75">
              Save the shop to your home screen so it opens like an app — no browser bar.
            </p>

            <ol className="mt-4 flex flex-col gap-3 text-[12.5px] text-white/85">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-bold text-orange-300 ring-1 ring-inset ring-orange-400/40">
                  1
                </span>
                <span>
                  Tap the{' '}
                  <span className="inline-flex h-5 w-5 translate-y-0.5 items-center justify-center rounded bg-white/10 ring-1 ring-inset ring-white/20">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3v12" />
                      <path d="M7 8l5-5 5 5" />
                      <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
                    </svg>
                  </span>{' '}
                  Share icon in Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-bold text-orange-300 ring-1 ring-inset ring-orange-400/40">
                  2
                </span>
                <span>Scroll and tap <strong className="text-white">Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-bold text-orange-300 ring-1 ring-inset ring-orange-400/40">
                  3
                </span>
                <span>Tap <strong className="text-white">Add</strong> — the icon lands on your home screen.</span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSHelp(false)}
              className="mt-5 inline-flex w-full items-center justify-center rounded-full px-4 py-2.5 text-[12.5px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a1a]"
              style={{
                backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Keyframes for the attention wiggle — injected once so the
          component is self-contained and does not require tailwind
          config changes. Static CSS string, no user data interpolated. */}
      <style
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: `
@keyframes sample2-install-wiggle {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  15% { transform: translateY(-2px) rotate(-3deg); }
  30% { transform: translateY(0) rotate(3deg); }
  45% { transform: translateY(-2px) rotate(-2deg); }
  60% { transform: translateY(0) rotate(2deg); }
  75% { transform: translateY(-1px) rotate(-1deg); }
}
.sample2-install-wiggle {
  animation: sample2-install-wiggle 1.3s ease-in-out;
  transform-origin: center;
}
`,
        }}
      />
    </>
  );

  // Desktop-brand placement renders via portal to document.body so the
  // button escapes the chassis layout's `sm:scale-[0.88]` transform —
  // a `fixed`-positioned descendant of a transformed ancestor is scoped
  // to that ancestor, which would stick the button inside the phone
  // frame instead of in the desktop surround. The portal lifts it to
  // the document root where `fixed` behaves against the viewport.
  if (placement === 'desktop-brand') {
    if (!portalReady) return null;
    return createPortal(content, document.body);
  }
  return content;
}
