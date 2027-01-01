'use client';

/**
 * FindItOfferCardMessage — renderer for messages prefixed with
 * [FIND_IT_OFFER]. Mirrors ProductCardMessage.tsx.
 *
 * Payload shape (JSON on line 1, human-readable text on line 2+):
 *
 *   [FIND_IT_OFFER]{"offerId":"off_...","requestId":"req_...","businessRef":"sample-2","title":"Walking Shoes Classic","priceMinor":9999,"currency":"GBP","isQuotation":false,"listingRef":"walking-shoes-classic"}
 *   Here is our offer — available in size 9 brown.
 *
 * Design doctrine
 * ---------------
 *   • The card is **informational + deep-link**, not actionable.
 *   • Accept / Decline always happen inside `/find-it/[requestId]` so
 *     the find-it store remains the single authority for offer state.
 *     Split-state between chat message and store state would let stale
 *     carbon copies contradict the real offer record.
 *   • Honesty: when the offer is a quotation (listingRef === null)
 *     we render a distinct badge so the reader knows the price is
 *     seller-quoted rather than a catalogue pull.
 *   • Null priceMinor → "Price on enquiry", never a fabricated £0.
 */

export {
  FIND_IT_OFFER_PREFIX,
  isFindItOfferMessage,
  encodeFindItOfferPayload,
  decodeFindItOfferPayload,
} from './findItOfferCard';
export type { FindItOfferPayload } from './findItOfferCard';

import { decodeFindItOfferPayload } from './findItOfferCard';

function formatPrice(priceMinor: number, currency: string): string {
  const amount = priceMinor / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function FindItOfferCardMessage({
  body,
  onOpenRequest,
}: {
  body: string;
  /**
   * Host-controlled navigation. If omitted, the card renders a plain
   * anchor to `/find-it/<requestId>` so the deep-link still works
   * outside of an SPA context.
   */
  onOpenRequest?: (requestId: string) => void;
}) {
  const { payload, text } = decodeFindItOfferPayload(body);
  if (!payload) {
    return <div className="whitespace-pre-wrap">{body}</div>;
  }

  const priceLabel =
    typeof payload.priceMinor === 'number' && payload.priceMinor >= 0
      ? formatPrice(payload.priceMinor, payload.currency)
      : 'Price on enquiry';

  return (
    <div className="mt-1 w-full max-w-[300px] sm:max-w-[340px] rounded-lg border border-orange-200 bg-white overflow-hidden">
      <div className="flex items-stretch">
        <div
          aria-hidden="true"
          className="shrink-0 w-16 h-16 bg-gradient-to-br from-orange-500 to-amber-400 grid place-items-center text-white"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3-3" />
          </svg>
        </div>
        <div className="min-w-0 flex-1 p-2 flex flex-col gap-1">
          <div className="text-[11px] uppercase tracking-wide text-orange-700 font-semibold">
            Find It offer
          </div>
          <div className="text-sm font-semibold text-ink-900 truncate">
            {payload.title}
          </div>
          <div className="text-sm text-ink-700">{priceLabel}</div>
        </div>
      </div>

      {payload.isQuotation && (
        <div className="mx-2 mb-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] leading-snug text-amber-900 ring-1 ring-inset ring-amber-200">
          Quotation — not linked to a catalogue product.
        </div>
      )}

      {text && (
        <div className="px-2 pb-2 text-[13px] text-ink-700 whitespace-pre-wrap">
          {text}
        </div>
      )}

      <div className="px-2 pb-2">
        {onOpenRequest ? (
          <button
            type="button"
            onClick={() => onOpenRequest(payload.requestId)}
            className="text-xs px-2.5 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white font-semibold"
          >
            Open request
          </button>
        ) : (
          <a
            href={`/find-it/${encodeURIComponent(payload.requestId)}`}
            className="inline-block text-xs px-2.5 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white font-semibold"
          >
            Open request
          </a>
        )}
      </div>
    </div>
  );
}
