// NEX domain types. One coherent identity architecture across three states.

/** Three identity states — one coherent system, not three unrelated accounts. */
export type IdentityState = 'guest' | 'claimed' | 'business';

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
  priceMinor: number;      // smallest unit of currency
  currency: Currency;
  images: string[];        // URLs or blob-store keys
  published: boolean;
  createdAt: string;
  updatedAt: string;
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
