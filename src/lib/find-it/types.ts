/**
 * NEX Find It — shared type model.
 *
 * Owner-sealed 2027-01-01 (Master Platform Implementation).
 * Single request model serves every Find It category. Per-kind details
 * are carried in a discriminated union so each category keeps type
 * safety without a giant bag of optional fields. Validation and
 * matching live in sibling files so this module stays pure types.
 *
 * Doctrine:
 *   • One request ↔ many matches ↔ many offers. Distinct concepts.
 *   • Accepted ≠ paid. Paid ≠ fulfilled. The state machine never
 *     collapses those points.
 *   • Offers always reference the real listing they came from. An
 *     offer without a listingRef is only valid when the seller has
 *     issued a quotation instead of a catalogue pull.
 *   • Attachments are URLs (data: URLs in the demo). Never a file
 *     blob inline in a record.
 */

// ─── Discriminator + status enums ──────────────────────────────────

/** Top-level request kind — drives which structured fields apply. */
export const FIND_IT_KINDS = [
  'product',
  'wholesale',
  'food',
  'service',
  'digital',
  'custom',
] as const;

export type FindItKind = (typeof FIND_IT_KINDS)[number];

export const FIND_IT_KIND_LABELS: Record<FindItKind, string> = {
  product: 'Physical product',
  wholesale: 'Wholesale / bulk',
  food: 'Restaurant / food',
  service: 'Service / trade',
  digital: 'Digital / ebook / course',
  custom: 'Custom / made-to-order',
};

/** Request life-cycle state. */
export const FIND_IT_REQUEST_STATUSES = [
  'draft',
  'submitted',
  'matched',
  'offers_received',
  'accepted',
  'closed',
  'expired',
  'cancelled',
] as const;

export type FindItRequestStatus = (typeof FIND_IT_REQUEST_STATUSES)[number];

/** Offer life-cycle state — decoupled from request status on purpose. */
export const FIND_IT_OFFER_STATUSES = [
  'draft',
  'sent',
  'withdrawn',
  'declined',
  'accepted',
  'superseded',
] as const;

export type FindItOfferStatus = (typeof FIND_IT_OFFER_STATUSES)[number];

/** Visibility preferences sealed by the customer at submit time. */
export interface FindItVisibility {
  /**
   * When true, NEX may extend the match beyond exact-attribute matches
   * to broadly-eligible suppliers. When false, exact attribute matches
   * only.
   */
  acceptBroaderMatches: boolean;
  /** When true, match only businesses in the customer's own country. */
  sameCountryOnly: boolean;
}

/** Small reference to an uploaded image or file. */
export interface FindItAttachment {
  id: string;
  /**
   * Opaque storage reference — in the demo this is a data URL. In
   * production this would be an object-store key.
   */
  url: string;
  mimeType: string;
  byteLength: number;
  /** Original filename, useful for the seller-facing UI. */
  name?: string;
}

// ─── Per-kind structured detail blocks ─────────────────────────────

export interface FindItProductDetail {
  kind: 'product';
  /** Free-text product noun, e.g. "walking shoes". */
  item: string;
  brand?: string;
  size?: string;
  colour?: string;
  model?: string;
  material?: string;
  /** Sample 2 department id, when the customer narrowed it. */
  departmentId?: string;
  /** Sample 2 sub-category id, when the customer narrowed it. */
  categoryId?: string;
  quantity: number;
  budgetMinor?: number;
  deliveryLocation?: string;
}

export interface FindItWholesaleDetail {
  kind: 'wholesale';
  item: string;
  quantity: number;
  /** Willingness to accept MOQ above the stated quantity. */
  acceptsHigherMoq: boolean;
  targetUnitPriceMinor?: number;
  /** Supplier country filter — ISO2, empty means any. */
  supplierCountries: string[];
  destinationCountry: string;
  freightTerms?: string;
  customBranding: boolean;
  departmentId?: string;
  categoryId?: string;
}

export interface FindItFoodDetail {
  kind: 'food';
  /**
   * Dish, cuisine, or "whatever works" — free-text. Matching uses the
   * existing food-delivery-restaurants spec for cuisine / dietary
   * attributes.
   */
  dish: string;
  cuisine?: string;
  dietary: string[];
  allergensToAvoid: string[];
  peopleCount: number;
  budgetMinor?: number;
  /** Earliest-by timestamp — optional; caterers need lead time. */
  neededBy?: string;
  fulfilment: 'pickup' | 'delivery' | 'either';
  deliveryLocation?: string;
}

export interface FindItServiceDetail {
  kind: 'service';
  service: string;
  description: string;
  serviceArea: string;
  /** Preferred appointment date ISO — never a booking. */
  preferredDate?: string;
  budgetMinor?: number;
  /**
   * Whether the customer wants a quotation only or is ready to book
   * once terms agree.
   */
  expected: 'quotation' | 'appointment' | 'quotation_or_appointment';
  categoryId?: string;
}

export interface FindItDigitalDetail {
  kind: 'digital';
  title: string;
  /** Subject or topic for ebooks / courses. */
  topic?: string;
  language?: string;
  format?: string;
  /** Learner level for courses — ignored for other digital kinds. */
  level?: 'beginner' | 'intermediate' | 'advanced' | 'any';
  budgetMinor?: number;
  categoryId?: string;
}

export interface FindItCustomDetail {
  kind: 'custom';
  item: string;
  description: string;
  quantity: number;
  /** Comma-free materials list — sanitised on save. */
  materials: string[];
  dimensions?: string;
  customBranding: boolean;
  /** Production deadline — ISO date, optional. */
  productionDeadline?: string;
  targetBudgetMinor?: number;
  destinationCountry: string;
}

export type FindItDetail =
  | FindItProductDetail
  | FindItWholesaleDetail
  | FindItFoodDetail
  | FindItServiceDetail
  | FindItDigitalDetail
  | FindItCustomDetail;

// ─── The Request record ────────────────────────────────────────────

/**
 * A Find It request as persisted.
 *
 * Fields:
 *   • `id`          — opaque stable identifier.
 *   • `customerRef` — identity hint (demo: browser-scoped owner tag).
 *   • `title`       — short headline the seller sees.
 *   • `description` — longer prose; never the only signal.
 *   • `detail`      — discriminated union — the structured part.
 *   • `attachments` — references only (no file blobs inline).
 *   • `currency`    — ISO 4217. Budgets are minor units of this.
 *   • `country`     — customer's country ISO2, drives eligibility.
 *   • `visibility`  — customer-side match controls.
 *   • `status`      — request life-cycle.
 *   • `createdAt`/`updatedAt` — ISO instants.
 *   • `expiresAt`   — ISO instant. Null ⇒ default 14-day expiry is
 *                      computed at submit time; never fabricated here.
 */
export interface FindItRequest {
  id: string;
  customerRef: string;
  title: string;
  description: string;
  detail: FindItDetail;
  attachments: FindItAttachment[];
  currency: string;
  country: string;
  visibility: FindItVisibility;
  status: FindItRequestStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
}

/** Shape the customer actually submits — `status`/ids filled server-side. */
export type FindItRequestInput = Omit<
  FindItRequest,
  'id' | 'status' | 'createdAt' | 'updatedAt' | 'expiresAt' | 'customerRef'
>;

// ─── Match + Offer records ─────────────────────────────────────────

/**
 * An eligible match between a request and a business. Matches are
 * NEVER offers — the business has not responded yet. A match exists
 * only to tell the business "you may want to respond".
 */
export interface FindItMatch {
  id: string;
  requestId: string;
  businessRef: string;
  /**
   * Human-readable matching reason — preserved for audit + for the
   * customer's "why did this seller get my request" disclosure.
   */
  reason: string;
  /** Match score 0..1 — higher is stronger. Tie-broken by createdAt. */
  score: number;
  /** When the match was created (request submission time normally). */
  createdAt: string;
  /** Match kind for grouping — 'exact' vs 'alternative'. */
  kind: 'exact' | 'alternative';
}

/**
 * Structured seller response. An offer is always (a) a catalogue pull
 * from the seller's real listings, or (b) an explicit quotation when
 * the seller cannot link a listing (the `isQuotation` flag is then
 * true and `listingRef` may be null).
 */
export interface FindItOffer {
  id: string;
  requestId: string;
  businessRef: string;
  /**
   * Reference to the seller's catalogue entry — Sample 2 product slug
   * today, adapter-specific identifiers when other content types wire
   * in. Null ⇒ quotation-only offer.
   */
  listingRef: string | null;
  /** Discriminator of the listing's content source for routing. */
  listingSource: 'sample2_product' | 'quotation' | 'menu_item' | 'service_listing' | 'digital_listing';
  title: string;
  note: string;
  priceMinor: number | null;
  currency: string;
  quantityAvailable: number | null;
  /** Is this an estimate/quotation vs a confirmed catalogue price? */
  isQuotation: boolean;
  leadTime: string | null;
  deliveryTerms: string | null;
  attachments: FindItAttachment[];
  status: FindItOfferStatus;
  /** Expiry specific to the offer — never invented. Null ⇒ no expiry. */
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FindItOfferInput = Omit<
  FindItOffer,
  'id' | 'status' | 'createdAt' | 'updatedAt'
>;

// ─── Notification events ───────────────────────────────────────────

/**
 * Notification kinds Find It emits. Kept as a discriminated union so
 * the delivery layer can switch on kind to pick copy.
 */
export const FIND_IT_NOTIFICATION_KINDS = [
  // Customer-directed
  'request_submitted',
  'offer_received',
  'offer_updated',
  'offer_withdrawn',
  'request_expiring',
  // Seller-directed
  'request_matched',
  'offer_accepted',
  'offer_declined',
  'request_cancelled',
] as const;

export type FindItNotificationKind =
  (typeof FIND_IT_NOTIFICATION_KINDS)[number];

export interface FindItNotification {
  id: string;
  /** Recipient — customer tag or business tag. */
  recipient: string;
  kind: FindItNotificationKind;
  requestId: string;
  offerId?: string;
  /** Copy prepared at emit time so the feed stays consistent. */
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

// ─── Type guards ───────────────────────────────────────────────────

export function isFindItKind(v: unknown): v is FindItKind {
  return typeof v === 'string' && (FIND_IT_KINDS as readonly string[]).includes(v);
}

export function isFindItRequestStatus(v: unknown): v is FindItRequestStatus {
  return (
    typeof v === 'string' &&
    (FIND_IT_REQUEST_STATUSES as readonly string[]).includes(v)
  );
}

export function isFindItOfferStatus(v: unknown): v is FindItOfferStatus {
  return (
    typeof v === 'string' &&
    (FIND_IT_OFFER_STATUSES as readonly string[]).includes(v)
  );
}
