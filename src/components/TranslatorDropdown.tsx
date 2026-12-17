'use client';
/**
 * Translator — info modal + active-state modal + state hook.
 *
 * Previously this file rendered a compose-row pill. The pill moved into
 * the header kebab menu as a plain text link, so this module now
 * exports:
 *   - useTranslatorActive() — client-side on/off flag via localStorage
 *   - TranslatorPanel       — the info body, usable inline inside any
 *                             rounded container (e.g. the destination's
 *                             tab body, next to Chat / Profile / About)
 *   - TranslatorModal       — the floating dialog variant, kept for
 *                             pages that don't host an inline container
 *                             (e.g. /inbox); internally wraps the panel
 *
 * Why localStorage rather than the user record: we're deliberately not
 * widening the JSON persistence model for a dev-only feature flag. When
 * the real subscription flow lands, this moves to the user record on
 * the server and localStorage becomes a cache.
 *
 * Honesty: payment is not wired — pressing "Add translator" sends the
 * user to a dev stub that simulates a Stripe redirect and returns with
 * ?translator=on. The modal copy says so.
 */
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'nex:translator-active';

export function useTranslatorActive(): [boolean, (v: boolean) => void] {
  const [active, setActive] = useState(false);
  useEffect(() => {
    try { setActive(localStorage.getItem(STORAGE_KEY) === '1'); } catch { /* noop */ }
  }, []);
  function set(v: boolean) {
    setActive(v);
    try { localStorage.setItem(STORAGE_KEY, v ? '1' : '0'); } catch { /* noop */ }
  }
  return [active, set];
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Where to return after the checkout stub completes. */
  returnTo?: string;
}

/**
 * TranslatorPanel — the translator explainer / activator body, with no
 * fixed overlay chrome. Use this when you want the content to live
 * inside a container you already own (e.g. the destination tab area).
 *
 * `onClose` is optional: when omitted, the close button in the header
 * is not rendered (the enclosing surface is responsible for dismissal,
 * e.g. tab navigation).
 */
export function TranslatorPanel({
  onClose,
  returnTo = '/inbox',
}: {
  onClose?: () => void;
  returnTo?: string;
}) {
  const [active, setActive] = useTranslatorActive();

  function goToCheckout() {
    const url = `/checkout/translator?return=${encodeURIComponent(returnTo)}`;
    window.location.href = url;
  }

  function turnOff() {
    setActive(false);
    onClose?.();
  }

  return (
    <div className="w-full bg-white rounded-2xl p-5">
      <header className="flex items-start gap-3 mb-3">
        <span className="w-10 h-10 rounded-xl bg-brand-500 text-white grid place-items-center shadow-[0_4px_12px_rgba(255,114,0,0.35)]">
          <GlobeIcon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink-700 leading-tight">Auto translate</h2>
          <p className="text-[11px] text-ink-400 leading-tight mt-0.5">
            {active ? 'Translator is on for this device.' : 'Chat with anyone on NEX in your own language.'}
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

      {active ? (
        <ActiveBody onTurnOff={turnOff} />
      ) : (
        <InfoBody onActivate={goToCheckout} />
      )}
    </div>
  );
}

/**
 * Centred modal that wraps TranslatorPanel in a floating overlay. Used
 * by pages that don't have a built-in container to host inline content
 * (e.g. the global inbox header).
 */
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
/* Info body — shown to users who don't yet have the add-on            */
/* ------------------------------------------------------------------ */
function InfoBody({ onActivate }: { onActivate: () => void }) {
  return (
    <>
      <p className="text-[13px] text-ink-700 leading-relaxed">
        When auto-translate is on, every message is translated for you both ways:
      </p>
      <ul className="mt-2 flex flex-col gap-2 text-[13px] text-ink-700">
        <li className="flex gap-2">
          <ArrowDown />
          <span>
            <b>Incoming:</b> messages you receive are shown in your preferred language, with
            the original available on tap.
          </span>
        </li>
        <li className="flex gap-2">
          <ArrowUp />
          <span>
            <b>Outgoing:</b> messages you send are translated into the other person&apos;s
            language before they see them.
          </span>
        </li>
      </ul>

      <div className="mt-3 rounded-xl bg-brand-500/5 border border-brand-500/20 p-3 text-[12px] text-ink-700 leading-relaxed">
        <b className="text-brand-600 block mb-1">Benefits</b>
        <ul className="list-disc pl-4 flex flex-col gap-0.5">
          <li>Talk to any NEX seller or buyer without a language gap.</li>
          <li>No copy-paste into Google Translate — it just works in chat.</li>
          <li>Original wording stays available so nothing is lost in translation.</li>
          <li>One flat monthly price — unlimited translations across all your conversations.</li>
        </ul>
      </div>

      <button
        type="button"
        onClick={onActivate}
        className="mt-4 w-full rounded-xl bg-brand-500 text-white py-3 text-sm font-semibold hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
      >
        Add translator
      </button>
      <p className="mt-2 text-[10px] text-ink-400 leading-relaxed text-center">
        You&apos;ll be taken to a secure payment page. Payment is simulated in this dev build — no card is charged.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Active body — shown once the add-on is on                           */
/* ------------------------------------------------------------------ */
function ActiveBody({ onTurnOff }: { onTurnOff: () => void }) {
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

      <button
        type="button"
        onClick={onTurnOff}
        className="mt-4 w-full rounded-xl border border-ink-200 py-3 text-sm font-semibold text-ink-700 hover:bg-ink-50"
      >
        Turn off translator
      </button>
      <p className="mt-2 text-[10px] text-ink-400 leading-relaxed text-center">
        Turning it off here only affects this device. Your subscription is unchanged.
      </p>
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
function ArrowDown() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FF7200" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 mt-0.5">
      <path d="M12 5v14M5 12l7 7 7-7" />
    </svg>
  );
}
function ArrowUp() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FF7200" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 mt-0.5">
      <path d="M12 19V5M5 12l7-7 7 7" />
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
