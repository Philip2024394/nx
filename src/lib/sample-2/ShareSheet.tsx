/**
 * Sample 2 — shareable-link sheet.
 *
 * Renders a small share button that opens a popover with tappable
 * destinations (WhatsApp, Facebook, X, Telegram, Email, Instagram,
 * TikTok, Copy link). The destinations with public web-share endpoints
 * open a prefilled URL in a new tab; Instagram and TikTok have no web
 * share endpoint, so those tiles copy the link and surface a toast
 * telling the user to paste into the app.
 *
 * On mobile viewports where `navigator.share()` is available we skip
 * the popover entirely and defer to the OS share sheet, which is
 * faster and already lists the user's installed apps.
 *
 * The rich preview (image + title + description that unfurls when the
 * link is pasted into WhatsApp, Discord, iMessage, Slack, etc.) is
 * controlled by Open Graph tags on the target route — not by this
 * component. Sealed 2026-12-31.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

export interface Sample2ShareTarget {
  /** Absolute URL to share. Built with `window.location.origin` at open time if omitted. */
  url?: string;
  /** Short title used as prefilled message text. */
  title: string;
  /** Optional one-line description for mailto body / navigator.share text. */
  description?: string;
}

type Dest =
  | 'whatsapp'
  | 'facebook'
  | 'x'
  | 'telegram'
  | 'email'
  | 'instagram'
  | 'tiktok'
  | 'copy';

interface DestSpec {
  id: Dest;
  label: string;
  /** Tailwind background class for the tile icon chip. */
  tone: string;
  /** Inline SVG path(s). */
  icon: React.ReactNode;
  /**
   * Builder returns a URL to open in a new tab. Returning `null`
   * means "no web endpoint — copy link + toast" (Instagram, TikTok,
   * Copy link).
   */
  build: (t: { url: string; title: string; description: string }) => string | null;
  /** Toast shown after click when `build` returns `null`. */
  copyToast?: string;
}

const DESTINATIONS: ReadonlyArray<DestSpec> = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    tone: 'bg-[#25D366]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white" aria-hidden="true">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.3c-.2.6-1.3 1.2-1.8 1.3-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.5-1.2-2.9 0-1.3.7-2 1-2.3.2-.3.5-.4.8-.4h.5c.2 0 .5-.1.7.5l1 2.4c.1.2.1.4 0 .6l-.3.5c-.1.2-.2.3-.4.5l-.3.4c-.1.1-.2.3-.1.5.1.3.6 1.1 1.3 1.8 1 .9 1.8 1.2 2 1.3.3.1.4.1.6-.1l.7-.9c.2-.2.4-.2.6-.1l2 .9c.2.1.4.2.5.3.1.2 0 1-.2 1.4z" />
      </svg>
    ),
    build: ({ url, title }) =>
      `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    tone: 'bg-[#1877F2]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white" aria-hidden="true">
        <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V9c0-.9.3-1.5 1.6-1.5h1.7V4.7c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.2H7.7V14h2.7v8h3.1z" />
      </svg>
    ),
    build: ({ url }) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    id: 'x',
    label: 'X',
    tone: 'bg-black ring-1 ring-inset ring-white/20',
    icon: (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-white" aria-hidden="true">
        <path d="M18 2h3l-7 8 8 12h-7l-5-7-6 7H1l8-9L1 2h7l4 6 6-6z" />
      </svg>
    ),
    build: ({ url, title }) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'telegram',
    label: 'Telegram',
    tone: 'bg-[#229ED9]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white" aria-hidden="true">
        <path d="M21.5 3.5 2.6 10.6c-.8.3-.8 1.4 0 1.7l4.1 1.4 1.6 5.1c.2.6 1 .7 1.4.2l2.3-2.6 4.4 3.2c.6.4 1.3.1 1.5-.6l3-13.5c.2-.9-.7-1.6-1.5-1.3zm-3.3 4.1-7.2 6.6-.3 3.2-1.4-4.4 8.9-5.4z" />
      </svg>
    ),
    build: ({ url, title }) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    id: 'email',
    label: 'Email',
    tone: 'bg-slate-700',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    ),
    build: ({ url, title, description }) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${description ? description + '\n\n' : ''}${url}`)}`,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    tone: 'bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.8" fill="white" stroke="none" />
      </svg>
    ),
    build: () => null,
    copyToast: 'Link copied — paste into Instagram',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    tone: 'bg-black ring-1 ring-inset ring-white/20',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white" aria-hidden="true">
        <path d="M16 3v3.2a5.3 5.3 0 0 0 4 1.8v3.2a8.5 8.5 0 0 1-4-1V15a6 6 0 1 1-6-6v3.2a2.8 2.8 0 1 0 2.8 2.8V3H16z" />
      </svg>
    ),
    build: () => null,
    copyToast: 'Link copied — paste into TikTok',
  },
  {
    id: 'copy',
    label: 'Copy link',
    tone: 'bg-white/10 ring-1 ring-inset ring-white/25',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V5a2 2 0 0 1 2-2h10" />
      </svg>
    ),
    build: () => null,
    copyToast: 'Link copied',
  },
];

export function Sample2ShareSheet({
  target,
  size = 'sm',
}: {
  target: Sample2ShareTarget;
  /**
   * Button size. `'sm'` matches the 28/32-px icon buttons used by
   * PublicHeader / InteriorHeader. `'md'` is for free-standing
   * placement.
   */
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  // Close popover on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (
        popoverRef.current && !popoverRef.current.contains(t) &&
        buttonRef.current && !buttonRef.current.contains(t)
      ) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Auto-dismiss toast.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  function resolvedUrl(): string {
    if (target.url) return target.url;
    if (typeof window !== 'undefined') return window.location.href;
    return '';
  }

  async function handleOpen() {
    const url = resolvedUrl();
    // Mobile fast-path: use the OS share sheet when available.
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      // Match a coarse "touch primary" heuristic so desktop browsers that
      // report navigator.share (Chrome 91+) still fall through to the
      // branded popover.
      matchMedia?.('(pointer: coarse)').matches
    ) {
      try {
        await navigator.share({
          title: target.title,
          text: target.description,
          url,
        });
        return;
      } catch {
        /* user cancelled or share failed — fall through to popover */
      }
    }
    setOpen((v) => !v);
  }

  async function handlePick(spec: DestSpec) {
    const url = resolvedUrl();
    const built = spec.build({
      url,
      title: target.title,
      description: target.description ?? '',
    });
    if (built) {
      window.open(built, '_blank', 'noopener,noreferrer');
      setOpen(false);
      return;
    }
    // No web endpoint — copy to clipboard and toast.
    try {
      await navigator.clipboard.writeText(url);
      setToast(spec.copyToast ?? 'Link copied');
    } catch {
      setToast('Could not copy link');
    }
    // Keep popover open briefly so the toast is anchored to the picker.
    setTimeout(() => setOpen(false), 350);
  }

  const btnSize = size === 'md' ? 'h-10 w-10' : 'h-8 w-8';
  const iconSize = size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => void handleOpen()}
        aria-label="Share"
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex ${btnSize} items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/75`}
      >
        <svg viewBox="0 0 24 24" className={`${iconSize} fill-none stroke-current`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" />
        </svg>
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Share destinations"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[232px] rounded-2xl bg-black/90 p-3 ring-1 ring-inset ring-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.6)] backdrop-blur-md"
        >
          <div className="mb-2 text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
            Share
          </div>
          <ul className="grid grid-cols-4 gap-2">
            {DESTINATIONS.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handlePick(d)}
                  className="flex w-full flex-col items-center gap-1 rounded-lg p-1.5 text-white/85 transition hover:bg-white/5"
                >
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full ${d.tone}`}>
                    {d.icon}
                  </span>
                  <span className="text-[9px] font-medium leading-none">{d.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {toast && (
            <div
              role="status"
              className="mt-2 rounded-lg bg-white/10 px-2 py-1.5 text-center text-[10px] font-medium text-white/90 ring-1 ring-inset ring-white/15"
            >
              {toast}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
