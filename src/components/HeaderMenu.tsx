'use client';
/**
 * HeaderMenu — the kebab (three-dot) menu that sits at the end of a
 * page header. Opens a right-aligned dropdown of plain text links.
 *
 * Current items:
 *   - Auto translate — opens the TranslatorModal explainer / activate
 *     container. Shows a small brand dot when translator is on.
 *
 * Intentionally kept small: no settings page, no deep tree. When more
 * items arrive, extend the local `items` array and add handlers at the
 * call site via props.
 */
import { useEffect, useRef, useState } from 'react';
import { TranslatorModal, useTranslatorActive } from './TranslatorDropdown';

interface Props {
  /** Pathname to return to after the translator checkout stub. */
  returnTo?: string;
  /**
   * Optional: when provided, the "Auto translate" item defers to the
   * host instead of opening the floating modal. Lets a page (e.g. a
   * personal destination) render the translator panel inline inside
   * its own container.
   */
  onOpenTranslator?: () => void;
  /**
   * Phase 2 (2026-12-21): optional "Banner Studio" shortcut.
   *
   * The Banner Studio lives inside StatusCreator (mode='banner'). The
   * header menu has no direct access to that creator shell — the host
   * page is responsible for opening it. When this prop is absent the
   * menuitem is NOT rendered, so pages that don't host a creator
   * never show a dead link. This matches the owner condition
   * "do not represent the placeholder as a completed Banner Studio".
   */
  onOpenBannerStudio?: () => void;
}

export default function HeaderMenu({ returnTo = '/inbox', onOpenTranslator, onOpenBannerStudio }: Props) {
  const [open, setOpen] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [active] = useTranslatorActive();
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Click-outside close.
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open menu"
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative w-9 h-9 grid place-items-center rounded-full text-ink-700 hover:bg-ink-50"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
        {active && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-500 ring-2 ring-white"
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Page menu"
          className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-ink-100 bg-white shadow-xl py-1.5 z-40"
        >
          <div className="relative flex items-center justify-center px-3 py-2 border-b border-ink-100">
            <span className="text-sm font-semibold text-ink-900">Menu</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-0.5 text-[11px] font-medium text-ink-600 rounded-full border border-ink-200 hover:bg-ink-50"
            >
              Close
            </button>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              if (onOpenTranslator) onOpenTranslator();
              else setTranslatorOpen(true);
            }}
            className="w-full text-left px-4 py-2 text-sm text-ink-700 hover:bg-ink-50 flex items-center justify-between gap-3"
          >
            <span>Auto translate</span>
            {active && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600 bg-brand-500/10 border border-brand-500/20 rounded-full px-1.5 py-0.5">
                On
              </span>
            )}
          </button>

          {/* Phase 2 (2026-12-21): Banner Studio shortcut.
              Only rendered when the host page provides a handler —
              see onOpenBannerStudio docstring. The pill reads
              "In development" to avoid implying completion. */}
          {onOpenBannerStudio && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenBannerStudio();
              }}
              className="w-full text-left px-4 py-2 text-sm text-ink-700 hover:bg-ink-50 flex items-center justify-between gap-3"
            >
              <span>Banner Studio</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-full px-1.5 py-0.5">
                In development
              </span>
            </button>
          )}
        </div>
      )}

      <TranslatorModal
        open={translatorOpen}
        onClose={() => setTranslatorOpen(false)}
        returnTo={returnTo}
      />
    </div>
  );
}
