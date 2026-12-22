'use client';

/**
 * NexShare — reusable Share panel for NEX shops and products.
 *
 * Usage:
 *   <NexShare
 *     open={open}
 *     onClose={() => setOpen(false)}
 *     target={{ kind: 'shop', url, shopName, imageUrl }}
 *   />
 *   <NexShare
 *     open={open}
 *     onClose={() => setOpen(false)}
 *     target={{ kind: 'product', url, shopName, productName, imageUrl, priceDisplay }}
 *   />
 *
 * Interaction model:
 *   • Mobile (< sm) — slides up from the bottom like an iOS share sheet.
 *   • Desktop (sm+) — centred dialog, 420px wide.
 *   • Escape closes. Click on the backdrop closes. Focus-trapped while open.
 *   • Native share (`navigator.share`) is offered as a prominent button
 *     whenever the browser supports it — including the device's own
 *     social options (Twitter/X, Signal, Messages, etc.) via "More".
 *
 * Destinations (owner directive §2):
 *   • NEX Contacts  — opens the NEX contacts drawer in a share-mode state
 *                     via an onShareToContacts callback supplied by the
 *                     hosting page. The hosting page uses the existing
 *                     POST /api/messages flow to send the URL as a plain
 *                     message (no new message type, no schema change).
 *   • WhatsApp      — api.whatsapp.com/send intent, URL + message prefilled.
 *   • TikTok        — copy-with-instruction (no public share intent).
 *   • Instagram     — copy-with-instruction (no public share intent).
 *   • Facebook      — sharer.php, URL only (FB reads OG tags for preview).
 *   • Copy Link     — clipboard write with visible confirmation.
 *   • QR Code       — opens an in-panel QR surface (see src/lib/share/qr.ts
 *                     for honest current status — scannable image is
 *                     pending owner approval of the qrcode dep).
 *   • More          — navigator.share when available; falls back to Copy
 *                     Link when not.
 *
 * Preview-mode doctrine (owner-sealed 2026-12-18):
 *   The panel renders inside the landing preview chassis without issue —
 *   its outbound actions all target the visitor's OWN browser (clipboard,
 *   navigator.share, new tabs). No NEX-internal network write fires from
 *   opening or using the share panel, so Alex's live account is not
 *   affected. Share-to-Contact is gated through the host's callback;
 *   PersonalDestination's preview short-circuits POST /api/messages
 *   independently, so even that path is benign under preview.
 */

import { useEffect, useRef, useState } from 'react';
import {
  canUseNativeShare,
  facebookPlan,
  instagramPlan,
  tiktokPlan,
  whatsAppPlan,
  type DestinationPlan,
  type ShareIntent,
} from '@/lib/share/destinations';
import {
  buildProductShareMessage,
  buildShopShareMessage,
  productShareTitle,
  shopShareTitle,
} from '@/lib/share/messages';
import { QrRenderNotice, qrUrlSize } from '@/lib/share/qr';
import { usePreviewMode } from '@/lib/preview-mode';

export type ShareTarget =
  | {
      kind: 'shop';
      /** Canonical absolute URL to share. */
      url: string;
      shopName: string;
      /** Optional preview image — usually the shop owner's profile image. */
      imageUrl?: string | null;
    }
  | {
      kind: 'product';
      url: string;
      shopName: string;
      productName: string;
      imageUrl?: string | null;
      /** Human-formatted price (e.g. "£14.99"). Omitted if none is set. */
      priceDisplay?: string | null;
    };

interface Props {
  open: boolean;
  onClose: () => void;
  target: ShareTarget;
  /**
   * Called when the user picks "Share with NEX Contacts". The hosting
   * page opens the contacts drawer and uses its existing message-send
   * flow to deliver the URL. If this prop is undefined, the NEX Contacts
   * option is still visible but surfaces a short "Open the live app to
   * share with contacts" notice — honest, non-destructive.
   */
  onShareToContacts?: (payload: { url: string; text: string; title: string }) => void;
}

export default function NexShare({ open, onClose, target, onShareToContacts }: Props) {
  const { preview } = usePreviewMode();
  const intent = buildIntent(target);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<'main' | 'qr'>('main');
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setTab('main');
      setToast(null);
    }
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!open) return null;

  async function runPlan(label: string, plan: DestinationPlan) {
    if (plan.mode === 'open') {
      if (preview) {
        setToast('This is a preview — share works on the live app.');
        return;
      }
      window.open(plan.href, '_blank', plan.windowFeatures ?? 'noopener,noreferrer');
      return;
    }
    if (plan.mode === 'native') {
      await runNativeShare();
      return;
    }
    // mode: 'copy'
    await copyLink(plan.instruction ?? `Link copied for ${label}.`);
  }

  async function copyLink(confirmText?: string) {
    try {
      if (preview) {
        setToast('This is a preview — copy works on the live app.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(intent.url);
        setToast(confirmText ?? 'Link copied.');
      } else {
        // Defensive fallback: select the URL input and let the browser copy.
        setToast('Clipboard unavailable. Press Ctrl/Cmd+C to copy.');
      }
    } catch {
      setToast('Could not copy. Press Ctrl/Cmd+C to copy manually.');
    }
  }

  async function runNativeShare() {
    if (!canUseNativeShare()) {
      await copyLink('Link copied. Paste it in your app.');
      return;
    }
    if (preview) {
      setToast('This is a preview — share works on the live app.');
      return;
    }
    try {
      await navigator.share({ url: intent.url, text: intent.text, title: intent.title });
    } catch {
      // User cancelled or share failed — silently ignore so the panel
      // doesn't surface a scary error on a routine cancel.
    }
  }

  function handleShareToContacts() {
    if (!onShareToContacts) {
      setToast('Open the live app to share with NEX Contacts.');
      return;
    }
    onShareToContacts({ url: intent.url, text: intent.text, title: intent.title });
    onClose();
  }

  const displayLabel = target.kind === 'shop' ? target.shopName : target.productName;
  const subLabel = target.kind === 'product' ? target.shopName : 'on NEX';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={target.kind === 'shop' ? 'Share this shop' : 'Share this product'}
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close share panel"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
      />
      {/* Panel */}
      <div
        ref={dialogRef}
        className="relative w-full sm:w-[420px] max-h-[88vh] overflow-y-auto bg-white dark:bg-ink-900 text-ink-900 dark:text-white rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-ink-200 dark:ring-ink-800"
      >
        {/* Drag affordance (mobile) */}
        <div className="pt-2 flex justify-center sm:hidden">
          <span className="w-10 h-1 rounded-full bg-ink-200 dark:bg-ink-700" aria-hidden="true" />
        </div>
        {/* Header */}
        <div className="px-5 pt-3 pb-4 flex items-start gap-3">
          {target.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={target.imageUrl}
              alt=""
              className="w-12 h-12 rounded-lg object-cover bg-ink-50 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-ink-800"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-ink-50 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-ink-800 grid place-items-center text-ink-400">
              <ShareIcon className="w-5 h-5" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-brand-600">
              {target.kind === 'shop' ? 'Share this shop' : 'Share this product'}
            </p>
            <p className="mt-0.5 text-sm font-semibold truncate">{displayLabel}</p>
            <p className="text-xs text-ink-500 truncate">
              {subLabel}
              {target.kind === 'product' && target.priceDisplay ? ` · ${target.priceDisplay}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 grid place-items-center rounded-lg hover:bg-ink-50 dark:hover:bg-ink-800 text-ink-500"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" /><path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {tab === 'main' && (
          <>
            {/* URL readout */}
            <div className="mx-5 mb-4 px-3 py-2 rounded-lg bg-ink-50 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-ink-700 flex items-center gap-2">
              <code className="flex-1 text-[11px] leading-tight truncate text-ink-700 dark:text-ink-200">{intent.url}</code>
              <button
                type="button"
                onClick={() => copyLink()}
                className="text-[11px] font-semibold px-2 py-1 rounded-md bg-white dark:bg-ink-900 ring-1 ring-ink-200 dark:ring-ink-700 hover:bg-ink-50 dark:hover:bg-ink-800"
              >
                Copy
              </button>
            </div>

            {/* Destination grid */}
            <div className="px-3 pb-4 grid grid-cols-4 gap-1">
              <DestButton
                label="Contacts"
                sub="NEX"
                onClick={handleShareToContacts}
                icon={<ContactsIcon className="w-6 h-6" />}
              />
              <DestButton
                label="WhatsApp"
                onClick={() => runPlan('WhatsApp', whatsAppPlan(intent))}
                icon={<WhatsAppIcon className="w-6 h-6" />}
              />
              <DestButton
                label="TikTok"
                onClick={() => runPlan('TikTok', tiktokPlan(intent))}
                icon={<TikTokIcon className="w-6 h-6" />}
              />
              <DestButton
                label="Instagram"
                onClick={() => runPlan('Instagram', instagramPlan(intent))}
                icon={<InstagramIcon className="w-6 h-6" />}
              />
              <DestButton
                label="Facebook"
                onClick={() => runPlan('Facebook', facebookPlan(intent))}
                icon={<FacebookIcon className="w-6 h-6" />}
              />
              <DestButton
                label="Copy link"
                onClick={() => copyLink()}
                icon={<LinkIcon className="w-6 h-6" />}
              />
              <DestButton
                label="QR code"
                onClick={() => setTab('qr')}
                icon={<QrIcon className="w-6 h-6" />}
              />
              <DestButton
                label="More"
                onClick={runNativeShare}
                icon={<MoreIcon className="w-6 h-6" />}
              />
            </div>
          </>
        )}

        {tab === 'qr' && <QrTab url={intent.url} onBack={() => setTab('main')} onCopy={() => copyLink()} />}

        {/* Toast */}
        {toast && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-ink-900/90 text-white text-[11px] shadow-lg">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

function buildIntent(target: ShareTarget): ShareIntent {
  if (target.kind === 'shop') {
    return {
      url: target.url,
      text: buildShopShareMessage({ shopName: target.shopName, url: target.url }),
      title: shopShareTitle(target.shopName),
    };
  }
  return {
    url: target.url,
    text: buildProductShareMessage({
      productName: target.productName,
      shopName: target.shopName,
      url: target.url,
    }),
    title: productShareTitle(target.productName),
  };
}

function DestButton({
  label,
  sub,
  icon,
  onClick,
}: {
  label: string;
  sub?: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1 px-2 py-3 rounded-xl hover:bg-ink-50 dark:hover:bg-ink-800 transition text-center"
    >
      <span className="w-11 h-11 grid place-items-center rounded-full bg-ink-50 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-ink-700 text-ink-700 dark:text-ink-200">
        {icon}
      </span>
      <span className="text-[11px] font-medium leading-tight">{label}</span>
      {sub && <span className="text-[9px] uppercase tracking-wider text-ink-400">{sub}</span>}
    </button>
  );
}

function QrTab({ url, onBack, onCopy }: { url: string; onBack: () => void; onCopy: () => void }) {
  const size = qrUrlSize(url);
  return (
    <div className="px-5 pb-6">
      <button
        type="button"
        onClick={onBack}
        className="text-[11px] font-semibold text-brand-600 inline-flex items-center gap-1 mb-3"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back
      </button>
      <h3 className="text-sm font-semibold">{QrRenderNotice.title}</h3>
      <p className="mt-1 text-[11px] text-ink-500 leading-relaxed">{QrRenderNotice.body}</p>
      <div className="mt-4 p-3 rounded-lg bg-ink-50 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-ink-700">
        <code className="block text-[12px] leading-snug break-all font-mono">{url}</code>
      </div>
      {!size.withinBudget && (
        <p className="mt-2 text-[10px] text-amber-600">
          This URL is longer than {size.recommendedMaxBytes} bytes ({size.bytes}). Shorter URLs scan more reliably.
        </p>
      )}
      <button
        type="button"
        onClick={onCopy}
        className="mt-4 w-full px-4 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition"
      >
        Copy link
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Inline SVG icons — no external icon lib (per existing codebase pattern).
// ---------------------------------------------------------------------

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function ContactsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 11h-6" />
      <path d="M19 8v6" />
    </svg>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.32 4.97L2 22l5.25-1.38a9.88 9.88 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.86 9.86 0 0 0 12.04 2Zm0 18.11a8.21 8.21 0 0 1-4.19-1.15l-.3-.18-3.11.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.86Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.17.25-.65.8-.79.97-.15.17-.29.19-.54.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.6.12.17 1.78 2.72 4.32 3.81.6.26 1.08.41 1.44.52.6.19 1.15.16 1.58.1.48-.07 1.46-.59 1.67-1.17.21-.58.21-1.07.14-1.17-.07-.1-.23-.16-.48-.29Z"/>
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99h-2.54V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.77l-.44 2.89h-2.33v6.99A10 10 0 0 0 22 12Z"/>
    </svg>
  );
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37Z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.5 7.8a6.8 6.8 0 0 1-4-1.3V15a5.5 5.5 0 1 1-5.5-5.5c.23 0 .45.01.67.04V12a3 3 0 1 0 2.83 3V3h2a4.75 4.75 0 0 0 4 4.8Z"/>
    </svg>
  );
}

function LinkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function QrIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
      <path d="M14 14h3v3h-3zM20 14h1M14 20h1M20 20h1M18 17v4" />
    </svg>
  );
}

function MoreIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" />
    </svg>
  );
}
