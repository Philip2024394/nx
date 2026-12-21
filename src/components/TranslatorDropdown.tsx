'use client';
/**
 * Translator — info modal + active-state panel + entitlement hook.
 *
 * Exports:
 *   - useTranslatorActive() — reads the server authoritative
 *     entitlement via GET /api/translator/status. localStorage is
 *     ONLY a last-known cache used to avoid a flash while the server
 *     response is in flight. The cache cannot grant access — the
 *     hook re-hydrates from the server on every mount and whenever
 *     `refresh()` is called (e.g. after returning from checkout).
 *   - TranslatorPanel — inline info body.
 *   - TranslatorModal — floating dialog variant wrapping the panel.
 *
 * Checkout: pressing "Add Auto Translate" routes through the NEX
 * universal Stripe checkout at /checkout/translator_monthly — the
 * same route every other paid NEX package uses. There is no
 * dev-simulation path; the module cannot flip the entitlement
 * locally. The entitlement only becomes `active` after the
 * signature-verified webhook writes an `entitlement_grants` row.
 */
import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'nex:translator-cache';

type TranslatorState = 'loading' | 'active' | 'grace' | 'inactive';

interface TranslatorHookValue {
  /** True only when the server reports state === 'active'. */
  active: boolean;
  /** Full state value for UI that needs to distinguish grace / loading. */
  state: TranslatorState;
  /** Re-hydrate from the server (call after returning from checkout). */
  refresh: () => Promise<void>;
}

/**
 * Hook returns a tuple-compatible object for backwards-compatible
 * destructuring in call sites that previously used
 * `const [active, setActive] = useTranslatorActive()`. The setter is
 * intentionally removed — client code cannot grant translator access.
 * Any existing `setActive(true)` call becomes a no-op refresh; it
 * does NOT flip the UI to active without a server grant.
 */
export function useTranslatorActive(): [
  boolean,
  (_v: boolean) => void,
  TranslatorHookValue,
] {
  const [state, setState] = useState<TranslatorState>('loading');

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/translator/status', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        setState('inactive');
        return;
      }
      const body = (await res.json()) as { state?: string };
      const next: TranslatorState =
        body.state === 'active' ? 'active'
          : body.state === 'grace' ? 'grace'
          : 'inactive';
      setState(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch { /* noop */ }
    } catch {
      // Network error: keep whatever the last-known cache says but
      // never upgrade to 'active' from a cache miss.
      setState((prev) => (prev === 'loading' ? 'inactive' : prev));
    }
  }, []);

  useEffect(() => {
    // Seed from last-known cache so the UI doesn't flash to 'inactive'
    // for a user whose entitlement is still active. The cached value
    // is strictly a display hint — the server call below is the one
    // that authorises any state transition.
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      if (cached === 'active' || cached === 'grace' || cached === 'inactive') {
        setState(cached);
      }
    } catch { /* noop */ }
    void fetchState();
  }, [fetchState]);

  // Legacy setter: callers that previously flipped the flag
  // optimistically now just trigger a server re-check. The server is
  // the source of truth; this cannot grant access.
  function legacySetter(_v: boolean) {
    void fetchState();
  }

  return [
    state === 'active',
    legacySetter,
    { active: state === 'active', state, refresh: fetchState },
  ];
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Where to return after the checkout flow completes. */
  returnTo?: string;
}

/**
 * TranslatorPanel — the translator explainer / activator body, with no
 * fixed overlay chrome. `onClose` is optional: when omitted the close
 * button in the header is not rendered.
 */
export function TranslatorPanel({
  onClose,
  returnTo = '/inbox',
}: {
  onClose?: () => void;
  returnTo?: string;
}) {
  const [, , hook] = useTranslatorActive();

  function goToCheckout() {
    // Universal NEX Stripe checkout for the translator package. The
    // package code is a stable catalogue identifier. The confirmation
    // route is the universal /checkout/success page which re-reads
    // entitlement from the server, so when the user returns here the
    // next `refresh()` will reflect the active grant (never flipped
    // client-side).
    const url = `/checkout/translator_monthly?return=${encodeURIComponent(returnTo)}`;
    window.location.href = url;
  }

  const isActive = hook.state === 'active';
  const inGrace = hook.state === 'grace';

  return (
    <div className="w-full bg-white rounded-2xl p-5">
      <header className="flex items-start gap-3 mb-3">
        <span className="w-10 h-10 rounded-xl bg-brand-500 text-white grid place-items-center shadow-[0_4px_12px_rgba(255,114,0,0.35)]">
          <GlobeIcon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink-700 leading-tight">Auto Translate</h2>
          <p className="text-[11px] text-ink-400 leading-tight mt-0.5">
            {hook.state === 'loading'
              ? 'Checking your subscription…'
              : isActive
              ? 'Translator is active on your NEX account.'
              : inGrace
              ? 'Translator is in the read-only grace period.'
              : 'Speak your language. Connect with everyone.'}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-xs font-semibold text-ink-400 hover:text-ink-700"
          >
            Close
          </button>
        )}
      </header>

      {hook.state === 'loading' ? (
        <LoadingBody />
      ) : isActive ? (
        <ActiveBody />
      ) : inGrace ? (
        <GraceBody onReactivate={goToCheckout} />
      ) : (
        <InfoBody onActivate={goToCheckout} />
      )}
    </div>
  );
}

export function TranslatorModal({ open, onClose, returnTo = '/inbox' }: Props) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto translate"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="max-w-sm w-full shadow-xl">
        <TranslatorPanel onClose={onClose} returnTo={returnTo} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bodies                                                              */
/* ------------------------------------------------------------------ */
function LoadingBody() {
  return (
    <div className="rounded-xl bg-ink-50 p-3 text-[12px] text-ink-400 leading-relaxed">
      Checking your subscription…
    </div>
  );
}

function InfoBody({ onActivate }: { onActivate: () => void }) {
  return (
    <>
      <p className="text-[13px] font-semibold text-ink-700 leading-relaxed">
        Speak your language. Connect with everyone.
      </p>
      <p className="mt-2 text-[13px] text-ink-700 leading-relaxed">
        Messages are automatically translated both ways in every NEX chat. Tap any message to
        see its original wording.
      </p>
      <p className="mt-3 text-[13px] text-ink-700 leading-relaxed">
        🌍 Chat without language barriers.
      </p>

      <button
        type="button"
        onClick={onActivate}
        className="mt-4 w-full rounded-xl bg-brand-500 text-white py-3 text-sm font-semibold hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
      >
        Add Auto Translate
      </button>

      <p className="mt-3 text-[12px] text-ink-700 leading-relaxed text-center">
        One flat monthly price. Unlimited translations.
      </p>
      <p className="mt-1 text-[10px] text-ink-400 italic leading-relaxed text-center">
        Secure payment via the NEX universal Stripe checkout.
      </p>
    </>
  );
}

function ActiveBody() {
  return (
    <>
      <div className="rounded-xl bg-ok/10 border border-ok/30 p-3 text-[12px] text-ink-700 leading-relaxed flex items-start gap-2">
        <span className="w-6 h-6 rounded-full bg-ok text-white grid place-items-center shrink-0 mt-0.5">
          <CheckIcon />
        </span>
        <span>
          <b>Translator is active.</b> Incoming messages are rendered in your language
          and your replies are translated into the recipient&apos;s language. The original
          text is always available on tap.
        </span>
      </div>
      <p className="mt-3 text-[11px] text-ink-400 leading-relaxed text-center">
        Manage your subscription from the Billing page.
      </p>
    </>
  );
}

function GraceBody({ onReactivate }: { onReactivate: () => void }) {
  return (
    <>
      <div className="rounded-xl bg-warn/10 border border-warn/30 p-3 text-[12px] text-ink-700 leading-relaxed">
        <b>Grace period.</b> Your last payment failed. Translation remains visible for a
        short grace window; reactivate to restore ongoing use.
      </div>
      <button
        type="button"
        onClick={onReactivate}
        className="mt-4 w-full rounded-xl bg-brand-500 text-white py-3 text-sm font-semibold hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
      >
        Reactivate subscription
      </button>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Icons                                                                */
/* ------------------------------------------------------------------ */
function GlobeIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}
