// NEX domain types. One coherent identity architecture across three states.

/**
 * Identity lifecycle:
 *   guest    → just-minted browser cookie, no persistent identity
 *   claimed  → chose a handle, has a slug and displayName they own
 *   deleted  → user removed their account. Row is retained in an
 *              anonymised form so other people's conversation history
 *              continues to render. PII fields cleared; slug released.
 */
export type IdentityState = 'guest' | 'claimed' | 'deleted';

/** Core user — covers all three states. A claimed user may own a shop. */
export interface NexUser {
  /** Internal secure id. Never exposed in URLs. */
  id: string;
  /** Public NEX ID — human-visible. Guests: NG-######. Claimed: NX-###### or claimed slug. */
  nexId: string;
  /** URL slug — changeable, controlled. For guests: null. */
  slug: string | null;
  state: IdentityState;
  displayName: string;
  /** ISO 3166-1 alpha-2, e.g. 'GB', 'ID'. */
  country: string | null;
  /**
   * Phone number as the user entered it, WITHOUT the country dial code.
   * The dial code is derived at render time from `country`. Storing the
   * raw digits lets the dial prefix change when the user changes country
   * without ever mutating what they typed. Optional on legacy records
   * from before the field was introduced.
   */
  phone?: string | null;
  /** Display currency preference, independent of country. */
  currencyPref: Currency;
  profileImage: string | null;
  about: string | null;
  /** Owner must enable location; never automatic. */
  location: { city?: string; region?: string; enabled: boolean } | null;
  /** Hidden online status. */
  hideOnline: boolean;
  createdAt: string;
  lastSeenAt: string;
  /** Present only when the guest claims — remembers original NG-id. */
  guestLineageNexId?: string;
  /**
   * Last-used customer details for quote requests. Prefilled on the
   * Request-a-Quote form when a claimed user returns. Never surfaced
   * publicly. Null for guests / first-time submitters.
   */
  savedQuoteDetails?: SavedQuoteDetails | null;
  /**
   * Saved contacts — other NEX users this user has deliberately added.
   * Stored as a simple list of refs + timestamps, not an invitation/graph
   * system. Guests can own contacts too (ephemeral until they claim).
   */
  contacts?: ContactLink[];
  /**
   * Optional external social links the user chooses to display on their
   * public profile tab. Each field stores a full URL (http/https); empty
   * or missing means "don't render that icon". We never fetch, prefetch
   * or iframe these URLs — they are click-out targets only.
   */
  socials?: NexSocials | null;
  /**
   * Terms-of-Service + Privacy-Policy acceptance snapshot recorded at
   * claim time. All four fields are set together by the /api/claim
   * handler using server-controlled values — they are never written
   * from client-supplied strings. Absent on guests and on claimed
   * rows that pre-date the acceptance flow.
   *
   *   acceptedTermsVersion   — exact version constant from
   *                            `src/lib/legal/versions.ts` at claim time.
   *   acceptedPrivacyVersion — same, for the privacy policy.
   *   acceptedAt             — server-generated ISO timestamp.
   *   acceptedFromVisitorId  — the internal user id read from the trusted
   *                            session cookie. Equals the guestId being
   *                            claimed; stored explicitly so the audit
   *                            trail does not rely on "the caller must be
   *                            the subject" being inferred.
   */
  acceptedTermsVersion?: string;
  acceptedPrivacyVersion?: string;
  acceptedAt?: string;
  acceptedFromVisitorId?: string;
}

/**
 * Social link URLs shown on the public profile. Each is optional; a
 * missing/null value means the icon is not rendered. Strings are full
 * URLs — we do not try to guess a user from a handle, to keep the open
 * surface honest.
 */
export interface NexSocials {
  instagram?: string | null;
  tiktok?: string | null;
  x?: string | null;
  facebook?: string | null;
  youtube?: string | null;
}

/**
 * Legacy Stage-1 saved pointer. Retained on the user record only for
 * forward-compatible JSON loading — new code reads/writes through the
 * top-level ContactInvitation collection and treats this field as
 * read-only history.
 */
export interface ContactLink {
  userId: string;
  addedAt: string;
}

/**
 * A mutual-consent contact relationship between two NEX users.
 *
 * Model:
 *  - requester adds recipient → record created with status 'pending'
 *  - recipient accepts → status flips to 'accepted', acceptedAt set
 *  - recipient declines → record deleted (allows later re-send)
 *  - either party removes an accepted contact → record deleted
 *
 * Direction is preserved so the UI can distinguish "awaiting their reply"
 * from "they want to connect". `cancel` by the requester is just a delete
 * of a pending record.
 */
/**
 * Contact invitation lifecycle.
 *
 *   pending  → initial state when a user sends a request
 *   accepted → recipient accepted; both users are now contacts
 *   rejected → recipient rejected; record is kept as a tombstone so the
 *              sender can be shown "your request was declined" in their
 *              outgoing list and the chat thread. A rejected record does
 *              NOT grant contact visibility and does NOT prevent a future
 *              re-send — addContact() clears a rejected record before
 *              creating a new pending one.
 *   expired  → the 24-hour TTL elapsed without a recipient decision. Same
 *              semantics as rejected for follow-up: sender is informed,
 *              re-send is allowed.
 */
export type ContactInvitationStatus = 'pending' | 'accepted' | 'rejected' | 'expired';

export interface ContactInvitation {
  id: string;
  requesterUserId: string;
  recipientUserId: string;
  status: ContactInvitationStatus;
  createdAt: string;
  acceptedAt?: string | null;
  rejectedAt?: string | null;
  /** ISO timestamp — pending invitations expire 24 hours after creation. */
  expiresAt?: string;
  /** Conversation id seeded for the request so the special bubble can live in chat. */
  conversationId?: string;
}

/** Customer contact snapshot persisted on the user record for prefill only. */
export interface SavedQuoteDetails {
  fullName: string;
  email: string;
  phone: string;
  address: QuoteAddress;
}

export interface QuoteAddress {
  street: string;
  city: string;
  region: string | null;
  postcode: string | null;
  country: string;
}

export type Currency = 'GBP' | 'USD' | 'IDR' | 'EUR';

/** Billing market — determines shop plan pricing. */
export type BillingMarket = 'UK' | 'ASIA';

/** Shop entitlements. Centrally configurable. */
export interface ShopPlan {
  id: 'free' | 'uk_monthly' | 'asia_monthly';
  market: BillingMarket | null; // null for free
  priceMinor: number | null;    // pence or sen; null for free
  currency: Currency | null;
  productAllowance: number;     // 5 for free; higher for paid
  billingPeriod: 'none' | 'monthly';
}

export interface ShopSubscription {
  userId: string;
  planId: ShopPlan['id'];
  market: BillingMarket | null;
  status: 'active' | 'none' | 'expired' | 'cancelled';
  renewedAt?: string;
  expiresAt?: string;
  /** Owner-approved claim required before live billing. False in dev. */
  billingActive: boolean;
}

export interface Product {
  id: string;
  shopUserId: string;
  name: string;
  description: string;
  priceMinor: number;      // smallest unit of currency; variants may override
  currency: Currency;
  images: string[];        // URLs or blob-store keys; variants may override images[0]
  published: boolean;
  /**
   * Seller-workspace lifecycle. Optional for backwards-compat with records
   * written before this field existed. Invariant maintained by the store:
   *   status==='published'  ⇔  published===true
   *   status==='draft'      → published===false (never shown publicly)
   *   status==='paused'     → published===false (hidden, keeps all content)
   * `published` remains the authoritative flag for the public shop filter.
   */
  status?: 'draft' | 'published' | 'paused';
  /** Seller SKU / product reference. Optional. */
  sku?: string | null;
  /** Product condition. Only shown when supplied. */
  condition?: 'new' | 'used' | 'refurbished' | null;
  /** Free-form spec rows — only displayed when the business configures them. */
  specifications?: ProductSpec[];
  /** Variants (colour/size/material/model/style/etc). Empty/absent → no picker. */
  variants?: ProductVariant[];
  /**
   * Whole-percent discount from the WHITELIST (`DISCOUNT_OPTIONS` in
   * `@/lib/promo/pricing`). Zero or absent means "no promotion".
   * The promotional price is NEVER stored — it is always derived
   * from `priceMinor` + `discountPct` on read, so changing the
   * original price recalculates the promo cleanly.
   */
  discountPct?: number | null;
  /**
   * Optional ISO timestamp at which the promotion expires. Absent
   * or null means open-ended. An expired promotion must not surface
   * in the promotional carousel — see `isPromoActive`.
   */
  discountEndsAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

/**
 * Product variant — owner-defined option row. attributes are the
 * dimensions (e.g. [{name:'Colour',value:'Oak'},{name:'Size',value:'L'}]).
 * Optional priceMinor/sku/image override the parent product values when
 * present. No invented availability/stock.
 */
export interface ProductVariant {
  id: string;
  label: string;
  attributes: VariantAttribute[];
  priceMinor?: number | null;
  sku?: string | null;
  image?: string | null;
}

export interface VariantAttribute {
  name: string;
  value: string;
}

// ---------------------------------------------------------------------------
// Basket — per (ownerUserId, visitorUserId). Server-authoritative.
// ---------------------------------------------------------------------------
export interface Basket {
  ownerUserId: string;    // business
  visitorUserId: string;  // customer
  items: BasketItem[];
  updatedAt: string;
}

export interface BasketItem {
  /** Stable row id — enables qty edits/removal by id. */
  id: string;
  productId: string;
  variantId: string | null;
  qty: number;
}

// ---------------------------------------------------------------------------
// Quote request — persistent, snapshot-bearing enquiry delivered through chat.
// ---------------------------------------------------------------------------
export type QuoteRequestStatus = 'submitted' | 'viewed' | 'responded' | 'closed';

export interface QuoteRequest {
  id: string;
  /** Human-visible reference like QR-A1B2C3. Unique per record. */
  reference: string;
  ownerUserId: string;
  visitorUserId: string;
  /** Conversation the quote was delivered into. */
  conversationId: string;
  /** The structured chat message carrying the quote on the business side. */
  messageId: string;
  status: QuoteRequestStatus;
  customer: QuoteCustomer;
  items: QuoteItemSnapshot[];
  /** Sum of line subtotals, in minor units of `currency`. */
  subtotalMinor: number;
  currency: Currency;
  /** Optional free-text message from customer. Length-capped. */
  customerMessage: string | null;
  /** Idempotency key supplied by client; dedupes accidental double-submits. */
  idempotencyKey: string;
  createdAt: string;
}

export interface QuoteCustomer {
  fullName: string;
  email: string;
  phone: string;
  address: QuoteAddress;
}

/**
 * Immutable snapshot of a basket line at submission time. Never re-reads
 * the current product — survives later product edits/removals.
 */
export interface QuoteItemSnapshot {
  productId: string;
  variantId: string | null;
  name: string;
  sku: string | null;
  variantLabel: string | null;
  variantAttributes: VariantAttribute[];
  qty: number;
  unitPriceMinor: number;
  currency: Currency;
  image: string | null;
}

export interface Conversation {
  id: string;
  /** Owner of the NEX destination — the person receiving the message. */
  ownerUserId: string;
  /** The guest or claimed user who initiated. */
  visitorUserId: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  firstMessagePreview: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
}

/** A device/session binding — never trust a public id. */
export interface Session {
  sid: string;        // opaque, HMAC-signed in cookie
  userId: string;
  createdAt: string;
  lastSeenAt: string;
}
