'use client';

/**
 * ProductCardMessage — renderer for messages prefixed with [PRODUCT_CARD].
 *
 * Payload shape (JSON on line 1, human-readable text on line 2+):
 *
 *   [PRODUCT_CARD]{"id":"prod_...", "title":"Walnut side table", "priceMinor":12500,
 *                  "currency":"GBP", "image":"/images/...", "shopUserId":"..."}
 *   I'm interested in this.
 *
 * Mirrors the [QUOTE_REQUEST] message convention in PersonalDestination.tsx
 * so the Shop-in-chat integration does not require a new message type
 * primitive, a new column, or a schema change.
 *
 * The card is small and self-contained; it renders inside the existing
 * BubbleShell row. Tapping "Open product" dispatches `onOpenProduct` so
 * the host decides whether to navigate or open a modal preview.
 */

export { PRODUCT_CARD_PREFIX, parseProductCard, serializeProductCard } from './productCard';
export type { ProductCardPayload } from './productCard';
import { parseProductCard, type ProductCardPayload } from './productCard';

function formatPrice(priceMinor: number, currency: string): string {
  const amount = priceMinor / 100;
  // Intl.NumberFormat gives a currency-aware render. Fall back to a
  // plain-fixed representation when the currency code is unknown.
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

export default function ProductCardMessage({
  body,
  onOpenProduct,
}: {
  body: string;
  onOpenProduct?: (id: string) => void;
}) {
  const { payload, text } = parseProductCard(body);
  if (!payload) {
    // Defensive fallback — if the payload is malformed we show the raw
    // text so the message is still readable and the bug is visible.
    return <div className="whitespace-pre-wrap">{body}</div>;
  }
  const image = payload.image;
  return (
    <div className="mt-1 w-full max-w-[280px] sm:max-w-[320px] rounded-lg border border-ink-200 bg-white overflow-hidden">
      <div className="flex items-stretch">
        {image && (
          <div className="shrink-0 w-20 h-20 bg-ink-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1 p-2 flex flex-col gap-1">
          <div className="text-[11px] uppercase tracking-wide text-brand-700 font-semibold">Product</div>
          <div className="text-sm font-semibold text-ink-900 truncate">{payload.title}</div>
          <div className="text-sm text-ink-700">{formatPrice(payload.priceMinor, payload.currency)}</div>
        </div>
      </div>
      {text && <div className="px-2 pb-2 text-[13px] text-ink-700 whitespace-pre-wrap">{text}</div>}
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => onOpenProduct?.(payload.id)}
          className="text-xs px-2.5 py-1 rounded-md bg-brand-500 hover:bg-brand-600 text-white"
        >
          Open product
        </button>
      </div>
    </div>
  );
}
