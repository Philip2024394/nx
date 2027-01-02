/**
 * buildOfferEnquiryDraft — pure helper that turns a promotional Offer
 * into a reviewable message-draft body string. The user sees this in
 * a textarea inside the OfferDetail drawer and can edit before
 * sending; the POST to /api/messages is a separate step, initiated
 * by the user's explicit "Send" tap (owner decision E, sealed
 * 2027-01-02: "keep two-stage experience, user reviews and sends
 * themselves").
 *
 * Privacy (owner decision A, sealed 2027-01-02):
 *   "never leak coordinates to businesses".
 * This builder takes ONLY fields that are already visible to the
 * user in the offer detail — product name, discount %, original /
 * promo prices, shop name. It does NOT accept or emit latitude,
 * longitude, device id, or any derived location hash.
 *
 * The result is a plain string. The existing /api/messages POST
 * schema accepts `body: string` — no new endpoint, no new schema.
 */
import { formatPrice } from '../plans.ts';

/**
 * Minimal shape the draft builder needs. Deliberately local — kept
 * decoupled from the full PromoListEntry so that the zero-LLM
 * node:test runner (which cannot resolve `@/` path aliases used
 * transitively through the promotions route module) can strip-run
 * this file standalone. PromoListEntry is structurally assignable
 * to OfferLike, so every existing caller continues to type-check.
 */
export interface OfferLike {
  shopName: string;
  name: string;
  currency: string;
  promoPriceMinor: number;
  originalPriceMinor: number;
  discountPct: number;
}

export function buildOfferEnquiryDraft(offer: OfferLike): string {
  const promo = formatPrice(offer.promoPriceMinor, offer.currency);
  const original = formatPrice(offer.originalPriceMinor, offer.currency);

  // Minimal, plain-English, no emojis, no links. The user can edit
  // every word before the message is sent — this is only a starting
  // point. Keep it under ~320 chars so it fits comfortably inside
  // the /api/messages 4000-char ceiling with room for the user's
  // own additions.
  const lines = [
    `Hi ${offer.shopName} — I saw your offer on NEX and I'd like to ask about it.`,
    ``,
    `  • Item: ${offer.name}`,
    `  • Offer price: ${promo} (was ${original}, -${offer.discountPct}%)`,
    ``,
    `Is it still available? Thanks.`,
  ];
  return lines.join('\n');
}
