/**
 * Share-message builders — plain-text templates used on every destination
 * that accepts an accompanying message (WhatsApp, NEX contact chat,
 * copy-to-clipboard-with-text). Platforms that only accept a bare URL
 * (QR code, Facebook sharer which composes its own) use `canonical*Url`
 * directly from `./urls`.
 *
 * The templates are deliberately short and read like something a human
 * would send. No emoji unless the platform normalises them — kept text-only
 * so the message renders identically on every surface.
 */

export interface ShopShareInput {
  shopName: string;
  url: string;
}

export interface ProductShareInput {
  productName: string;
  shopName: string;
  url: string;
}

/**
 * "Take a look at {Shop Name} on NEX: {url}"
 * Matches the owner's exact wording from the directive (§3).
 */
export function buildShopShareMessage({ shopName, url }: ShopShareInput): string {
  return `Take a look at ${shopName} on NEX: ${url}`;
}

/**
 * "I found this on {Shop Name} on NEX: {Product Name} — {url}"
 * Matches the owner's exact wording from the directive (§4).
 */
export function buildProductShareMessage({ productName, shopName, url }: ProductShareInput): string {
  return `I found this on ${shopName} on NEX: ${productName} \u2014 ${url}`;
}

/**
 * Short title used for the native share sheet's `title` field + as the
 * fallback copy-to-clipboard title. Separate from the message body so
 * platforms that render a distinct title/body don't duplicate wording.
 */
export function shopShareTitle(shopName: string): string {
  return `${shopName} on NEX`;
}

export function productShareTitle(productName: string): string {
  return `${productName} on NEX`;
}
