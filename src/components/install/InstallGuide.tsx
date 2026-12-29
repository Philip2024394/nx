'use client';

/**
 * InstallGuide — "Add NEX to your home screen" surface at /install.
 *
 * Reached from the "Add NEX to your home screen" row on /how-nex-works.
 * The journey row's promise is: "Install NEX as an app so it is always
 * one tap away." The web platform cannot programmatically install a
 * PWA across iOS Safari, Android Chrome and desktop in a single call,
 * so the honest path is a short, visual guide for BOTH major phone
 * platforms shown side by side, plus a real install button for the
 * one platform where the browser lets us trigger the system prompt.
 *
 * What the "Add to home screen" button actually does:
 *   • Android Chrome / Edge: the browser fires `beforeinstallprompt`
 *     before rendering the native install mini-infobar. We capture
 *     the event, stop the mini-infobar, and fire `prompt()` from the
 *     button so the system install dialog appears on tap.
 *   • iOS Safari: no equivalent API exists. The only path is Share →
 *     Add to Home Screen. In that case the button is marked "Open
 *     the Share menu" and is disabled — the illustrated iOS steps
 *     above it are the real path.
 *   • Already installed: the button + guide collapse into a success
 *     card ("You're already in NEX.").
 *
 * Detection: `detectPlatform()` + `isStandalone()` from `@/lib/homescreen`.
 *
 * Visual language matches the rest of the NEX redesign (dark
 * ink-900 → black gradient, brand-500 orange titles, rounded-2xl
 * cards bordered in brand-500/80, silver-chrome back pill).
 */

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { detectPlatform, isStandalone, type Platform } from '@/lib/homescreen';
import { RowIconBadge } from '../ui/RowIconBadge';

/**
 * Chrome / Edge fire this custom event before rendering the install
 * mini-infobar. Not in lib.dom yet — define the minimal shape we use.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Step = {
  title: string;
  description: string;
  icon: ReactNode;
};

const IOS_STEPS: Step[] = [
  {
    title: 'Tap the Share icon',
    description: 'In Safari, tap the square-with-arrow at the bottom of the screen.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
        <path d="M16 6l-4-4-4 4" />
        <path d="M12 2v14" />
      </svg>
    ),
  },
  {
    title: 'Scroll down to "Add to Home Screen"',
    description: 'The icon is a plus-in-a-square. Tap it.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="M12 8v8M8 12h8" />
      </svg>
    ),
  },
  {
    title: 'Tap "Add" in the top-right',
    description: 'NEX will appear on your home screen with the N icon.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
];

const ANDROID_STEPS: Step[] = [
  {
    title: 'Tap "Add to home screen" below',
    description: 'If the button is active, Chrome will show the install prompt. Otherwise follow the steps below.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12" />
        <path d="M7 10l5 5 5-5" />
        <path d="M5 21h14" />
      </svg>
    ),
  },
  {
    title: 'Open the Chrome menu',
    description: 'Tap the three-dot icon in the top-right of Chrome.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="5" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="12" cy="19" r="2" />
      </svg>
    ),
  },
  {
    title: 'Tap "Install app" or "Add to Home screen"',
    description: 'Confirm. NEX will appear with the other apps in your drawer.',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
];

export default function InstallGuide() {
  const [platform, setPlatform] = useState<Platform>('other');
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [status, setStatus] = useState<null | 'accepted' | 'dismissed'>(null);

  useEffect(() => {
    setInstalled(isStandalone());
    setPlatform(detectPlatform());

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', handler as EventListener);
    window.addEventListener('appinstalled', installedHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler as EventListener);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  async function handleInstall() {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      setStatus(choice.outcome);
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      // Prompt failed (user already saw it, or dismissed via browser UI).
    } finally {
      setDeferred(null);
    }
  }

  // The install button's state. We never lie: if the browser hasn't
  // fired `beforeinstallprompt`, tapping would do nothing, so we
  // disable and relabel ("Follow the iPhone steps" / "Follow the
  // Android steps" depending on platform).
  const canInstallNow = !!deferred && !installed;
  const buttonLabel = installed
    ? 'Already installed'
    : canInstallNow
      ? 'Add to home screen'
      : platform === 'ios'
        ? 'Use the iPhone steps above'
        : 'Use the Android steps above';

  return (
    <div
      className="px-3 py-4 bg-gradient-to-b from-ink-900 via-black to-ink-900 min-h-[760px]"
      data-testid="install-guide-root"
    >
      {/* Silver-chrome back pill — same palette as the Settings
          identity "NEX Guest" state pill and the CategoryContainer
          back button so the back action reads identically wherever it
          appears in NEX. */}
      <div className="mb-3 flex items-center gap-2">
        <Link
          href="/welcome"
          aria-label="Back to the welcome screen"
          data-testid="install-back"
          className="p-2 rounded-full border border-slate-400 text-slate-900 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:from-white hover:to-slate-400 active:translate-y-px transition"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </Link>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black uppercase tracking-wider text-brand-500 truncate">
            Add NEX to your home screen
          </p>
          <p className="text-[11px] text-ink-300 truncate">
            Install NEX as an app so it is always one tap away.
          </p>
        </div>
      </div>

      {installed ? (
        <section
          className="rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white px-4 py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(255,114,0,0.25)]"
          data-testid="install-standalone"
        >
          <div className="flex items-start gap-3">
            <div
              className="shrink-0 grid place-items-center w-10 h-10 rounded-full bg-gradient-to-b from-amber-300 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_3px_rgba(255,114,0,0.4)]"
              aria-hidden="true"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-black text-white leading-snug">
                You&apos;re already in NEX.
              </h2>
              <p className="mt-1 text-sm text-ink-300 leading-relaxed">
                NEX is installed on this device. Tap the N icon on your home
                screen any time to come straight back in.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* iPhone section */}
          <PlatformSection
            id="ios"
            label="iPhone"
            subtitle="Safari — the only way to install on iOS."
            steps={IOS_STEPS}
            emphasised={platform === 'ios'}
            glyph={
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="6" y="2" width="12" height="20" rx="3" />
                <path d="M11 18h2" />
              </svg>
            }
          />

          {/* Android section */}
          <div className="mt-3">
            <PlatformSection
              id="android"
              label="Android"
              subtitle="Chrome — tap the install button below or use the menu."
              steps={ANDROID_STEPS}
              emphasised={platform === 'android' || platform === 'other'}
              glyph={
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="5" y="3" width="14" height="18" rx="3" />
                  <path d="M9 7h6" />
                </svg>
              }
            />
          </div>

          {/* The real install button. Enabled only when the browser has
              handed us a `beforeinstallprompt` event (Android Chrome /
              Edge, some desktop Chromium). Otherwise relabelled to
              point the visitor at the steps above — never pretends it
              works when it doesn't. */}
          <div className="mt-4" data-testid="install-cta-block">
            <button
              type="button"
              onClick={handleInstall}
              disabled={!canInstallNow}
              data-testid="install-cta"
              aria-disabled={!canInstallNow}
              className={
                'w-full inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-black uppercase tracking-wider transition ' +
                (canInstallNow
                  ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_12px_rgba(255,114,0,0.4)] hover:from-brand-400 hover:to-brand-500 active:translate-y-px'
                  : 'bg-ink-800 text-ink-400 border border-ink-700 cursor-not-allowed')
              }
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12" />
                <path d="M7 10l5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
              {buttonLabel}
            </button>
            {status === 'dismissed' && (
              <p className="mt-2 text-[11px] text-ink-400 text-center">
                No problem — you can install NEX any time from the browser menu.
              </p>
            )}
          </div>

          {/* Honesty footer. */}
          <p className="mt-3 text-[11px] text-ink-400 leading-relaxed text-center">
            NEX can&apos;t install itself — your browser does it in two or
            three taps. You can always come back and open NEX in a tab.
          </p>
        </>
      )}
    </div>
  );
}

function PlatformSection({
  id,
  label,
  subtitle,
  steps,
  emphasised,
  glyph,
}: {
  id: string;
  label: string;
  subtitle: string;
  steps: Step[];
  emphasised: boolean;
  glyph: ReactNode;
}) {
  return (
    <section
      className={
        'rounded-2xl border-2 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white p-3 ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
        (emphasised ? 'border-brand-500' : 'border-brand-500/60')
      }
      aria-labelledby={`install-heading-${id}`}
      data-testid={`install-section-${id}`}
    >
      <div className="flex items-center gap-2 px-1">
        <span
          className="shrink-0 grid place-items-center w-7 h-7 rounded-full bg-gradient-to-b from-amber-300 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(255,114,0,0.4)]"
          aria-hidden="true"
        >
          {glyph}
        </span>
        <div className="flex-1 min-w-0">
          <h2
            id={`install-heading-${id}`}
            className="text-[11px] font-black uppercase tracking-wider text-brand-500"
          >
            {label}
          </h2>
          <p className="text-[11px] text-ink-300 truncate">{subtitle}</p>
        </div>
      </div>
      <ol className="mt-2.5 flex flex-col gap-2" data-testid={`install-steps-${id}`}>
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="flex items-start gap-3 rounded-xl border border-brand-500/30 bg-black/30 px-3 py-2.5"
            data-testid={`install-step-${id}-${i + 1}`}
          >
            <RowIconBadge size="sm">{step.icon}</RowIconBadge>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-white leading-tight">
                <span className="mr-1 text-brand-500 font-black">{i + 1}.</span>
                {step.title}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-300 leading-snug">
                {step.description}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
