/**
 * Pure parse/serialize logic for the [FIND_IT_OFFER] message convention.
 * Mirrors `productCard.ts`, kept as a .ts module so node --test can
 * import it without the JSX transform.
 *
 * A Find It offer chat card is a single message whose body begins with
 * `[FIND_IT_OFFER]` followed by a compact JSON payload, optionally
 * followed by a blank line and the usual free-text note. A renderer
 * component (not in this file) can pick these out for rich display.
 *
 * Doctrine:
 *   • The payload is INFORMATIONAL — tapping the card deep-links back
 *     to the real offer on the Find It detail page. The chat message
 *     never carries privileged state (accepted/declined) which always
 *     lives in the find-it store.
 *   • `isQuotation` is copied verbatim so the renderer can show the
 *     "Quotation — not linked to a catalogue product" honesty badge
 *     without re-reading the store.
 */

export interface FindItOfferPayload {
  offerId: string;
  requestId: string;
  businessRef: string;
  title: string;
  priceMinor: number | null;
  currency: string;
  isQuotation: boolean;
  /** Catalogue entry id when the offer is a pull; null for quotations. */
  listingRef: string | null;
}

export const FIND_IT_OFFER_PREFIX = '[FIND_IT_OFFER]';

export function isFindItOfferMessage(text: string): boolean {
  return typeof text === 'string' && text.startsWith(FIND_IT_OFFER_PREFIX);
}

export function encodeFindItOfferPayload(
  payload: FindItOfferPayload,
  trailingText = '',
): string {
  return `${FIND_IT_OFFER_PREFIX}${JSON.stringify(payload)}\n${trailingText}`;
}

export function decodeFindItOfferPayload(text: string): {
  payload: FindItOfferPayload | null;
  text: string;
} {
  if (!isFindItOfferMessage(text)) return { payload: null, text };
  const newlineIdx = text.indexOf('\n');
  const header = newlineIdx === -1 ? text : text.slice(0, newlineIdx);
  const rest = newlineIdx === -1 ? '' : text.slice(newlineIdx + 1);
  const jsonPart = header.slice(FIND_IT_OFFER_PREFIX.length).trim();
  try {
    const parsed = JSON.parse(jsonPart) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return { payload: null, text };
    const p = parsed as Partial<FindItOfferPayload>;
    if (
      typeof p.offerId !== 'string' ||
      typeof p.requestId !== 'string' ||
      typeof p.businessRef !== 'string' ||
      typeof p.title !== 'string' ||
      typeof p.currency !== 'string' ||
      typeof p.isQuotation !== 'boolean'
    ) {
      return { payload: null, text };
    }
    const priceMinor =
      typeof p.priceMinor === 'number'
        ? Math.max(0, Math.floor(p.priceMinor))
        : p.priceMinor === null
          ? null
          : null;
    const listingRef =
      typeof p.listingRef === 'string'
        ? p.listingRef
        : p.listingRef === null
          ? null
          : null;
    return {
      payload: {
        offerId: p.offerId,
        requestId: p.requestId,
        businessRef: p.businessRef,
        title: p.title.slice(0, 200),
        priceMinor,
        currency: p.currency.toUpperCase().slice(0, 4),
        isQuotation: p.isQuotation,
        listingRef,
      },
      text: rest,
    };
  } catch {
    return { payload: null, text };
  }
}
