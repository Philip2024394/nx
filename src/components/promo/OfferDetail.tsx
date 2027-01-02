'use client';
/**
 * OfferDetail — shared first-click target for a promotional offer.
 *
 * Owner-authorised 2027-01-02 (decisions A–E). This is the
 * second-of-two stages in the two-stage experience:
 *
 *   Stage 1 (this component): user sees the full offer, reads a
 *   prefilled enquiry draft, and optionally edits it.
 *
 *   Stage 2 (user-initiated): user taps "Send enquiry". We POST
 *   `{ ownerUserId: offer.shopUserId, body: draftBody }` to the
 *   existing /api/messages endpoint — the same endpoint used by
 *   every other NX chat surface — which creates or reuses the
 *   conversation and inserts the message. On success we navigate
 *   to /chat/<conversationId> so the user is dropped directly
 *   into the real conversation they just opened. No new engine,
 *   no duplicate chat system.
 *
 * Privacy (owner decision A):
 *   • No latitude / longitude / device id is placed in the draft.
 *   • No coord fields are POSTed.
 *   • The business sees only: sender identity + the message body
 *     the user explicitly reviewed and sent. Same as any other
 *     NX chat.
 *
 * Non-interference with existing systems (owner condition):
 *   • No sponsorship rail wiring. No creator-hire coupling. No
 *     product-catalogue write. Reads Offer data already emitted
 *     by /api/promotions.
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatPrice } from '@/lib/plans';
import { buildOfferEnquiryDraft } from '@/lib/promo/enquiry';
import type { PromoListEntry } from '@/app/api/promotions/route';

interface Props {
  offer: PromoListEntry | null;
  onClose: () => void;
}

export default function OfferDetail({ offer, onClose }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Repopulate the draft whenever a new offer is opened. Closing
  // sets offer=null — we leave the draft untouched in that case so
  // a momentary unmount doesn't lose work. When the user explicitly
  // opens a different offer we overwrite.
  useEffect(() => {
    if (offer) {
      setDraft(buildOfferEnquiryDraft(offer));
      setError(null);
      setSending(false);
    }
  }, [offer?.productId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!offer) return null;

  const validityLabel = offer.discountEndsAt
    ? `Ends ${new Date(offer.discountEndsAt).toLocaleDateString()}`
    : 'Open-ended';

  async function sendEnquiry() {
    if (sending || !offer || !draft.trim()) return;
    setSending(true);
    setError(null);
    try {
      const r = await fetch('/api/messages', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ownerUserId: offer.shopUserId,
          body: draft,
        }),
      });
      if (!r.ok) {
        const reason = r.status === 429 ? 'rate_limited' : `send_${r.status}`;
        throw new Error(reason);
      }
      const data = (await r.json()) as {
        conversationId?: string;
        conversation?: { id?: string };
      };
      const conversationId =
        data.conversationId ?? data.conversation?.id ?? null;
      onClose();
      if (conversationId) {
        router.push(`/chat/${encodeURIComponent(conversationId)}`);
      } else {
        // Fallback: if the server didn't return an id shape we know,
        // send the user to their inbox so they can find the thread.
        router.push('/inbox');
      }
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'rate_limited'
          ? 'Too many enquiries in a short time — please try again shortly.'
          : 'Could not send. Please try again.',
      );
      setSending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Offer details for ${offer.name}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-900/40 backdrop-blur-sm"
      onClick={(e) => {
        // Click on backdrop closes, click on the sheet doesn't.
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100">
          <h2 className="text-sm font-semibold text-ink-700">Offer details</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label="Close offer details"
            className="w-8 h-8 grid place-items-center rounded-full text-ink-400 hover:text-ink-700 hover:bg-ink-50 disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">
          <div className="relative aspect-[16/9] bg-ink-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={offer.image}
              alt={offer.name}
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-2 left-2 text-xs font-bold text-ink-900 bg-[#d4a84a] rounded-full px-2 py-0.5 shadow-sm leading-none">
              -{offer.discountPct}%
            </span>
          </div>

          <div className="px-4 py-3 space-y-2">
            <div className="text-[11px] text-ink-400 uppercase tracking-wide">
              {offer.category}
            </div>
            <div className="text-base font-semibold text-ink-700">
              {offer.name}
            </div>
            <div className="text-xs text-ink-500">{offer.shopName}</div>

            <div className="flex items-baseline gap-2 pt-1">
              <span className="text-lg font-bold text-ink-700">
                {formatPrice(offer.promoPriceMinor, offer.currency)}
              </span>
              <span className="text-sm text-ink-400 line-through">
                {formatPrice(offer.originalPriceMinor, offer.currency)}
              </span>
              <span className="text-[11px] text-emerald-600 font-semibold">
                Save {formatPrice(offer.savedMinor, offer.currency)}
              </span>
            </div>

            <div className="text-[11px] text-ink-400">{validityLabel}</div>
          </div>

          <div className="px-4 pt-2 pb-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-500 mb-1">
              Review your enquiry
            </label>
            <p className="text-[11px] text-ink-400 mb-1">
              This is a draft. Edit anything you like, then tap Send.
              Your location is not included.
            </p>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={7}
              disabled={sending}
              aria-label="Enquiry draft"
              className="w-full rounded-xl border border-ink-100 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 disabled:opacity-60 font-sans"
            />
            {error && (
              <p className="mt-1 text-[11px] text-red-600" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 border-t border-ink-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="px-4 py-2 text-sm text-ink-700 rounded-xl hover:bg-ink-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void sendEnquiry()}
            disabled={sending || !draft.trim()}
            className="px-4 py-2 text-sm font-semibold text-white bg-brand-500 rounded-xl hover:bg-brand-600 disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send enquiry'}
          </button>
        </div>
      </div>
    </div>
  );
}
