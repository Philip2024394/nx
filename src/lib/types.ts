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
  location: {
    city?: string;
    region?: string;
    enabled: boolean;
    /**
     * Optional city-centre coordinates. Added 2026-12-20 to power the
     * OpenStreetMap mini-embed under the Location tab. City granularity
     * ONLY — do not store street-level precision without an explicit
     * user opt-in (same spirit as `phone` being deliberately coarse).
     * Missing = no map rendered; the text block stands alone.
     */
    coords?: { lat: number; lng: number } | null;
  } | null;
  /**
   * Optional brand wordmark/logo — a small horizontal image rendered
   * above the About paragraphs on the user's Personal destination.
   * Only makers / shop owners who HAVE a mark will set this. When null
   * or absent the About tab shows only paragraphs — never an empty
   * placeholder. Stored as a URL or data: URI; the uploader (future
   * work) should enforce a minimum width and prefer transparent PNG
   * or SVG so the mark reads cleanly against the card background.
   */
  wordmark?: string | null;
  /**
   * Short profile tagline — one line, distinct from the longer `about`
   * paragraph. Rendered on the Profile tab under the address line so
   * visitors see "who this person is" at a glance without jumping to
   * the About tab. Null/absent → the tagline line is not rendered.
   * Soft cap: keep under ~60 chars; the UI truncates visually anyway.
   */
  tagline?: string | null;
  /**
   * Occupation line shown on the Profile tab — the user's job title,
   * studio/workshop name, or a short "role at company" concatenation.
   * Deliberately generic so the field can carry whichever one the
   * user considers most representative (e.g. "Ceramicist", "Davies
   * Ceramics Studio", or "Senior designer at Acme"). Freeform string,
   * soft cap ~60 chars. Null / absent → the row is not rendered.
   * Preceded in the UI by a small briefcase icon to distinguish it
   * from the address line above and the tagline below.
   */
  occupation?: string | null;
  /** Hidden online status. */
  hideOnline: boolean;
  /**
   * Account preferences — owner-controlled toggles surfaced in the
   * Account Settings control centre. All four are optional on the
   * TypeScript type so legacy records keep working; absent is treated
   * as the safe default by every call-site. The matching DB columns
   * land in migration 0009 (REVIEW ONLY until applied).
   *
   *   shopEnabled          Default true. When false, the public shop
   *                        page renders "This shop is currently
   *                        unavailable", listings are not discoverable
   *                        on directory surfaces, and new enquiries
   *                        are rejected. Existing conversations,
   *                        listings, and messages are preserved.
   *   statusEnabled        Default true. When false, new status
   *                        publishing is blocked and this user's
   *                        unexpired statuses are hidden from other
   *                        viewers immediately. Records are preserved;
   *                        the owner still sees their own hidden
   *                        statuses. Turning ON restores unexpired
   *                        statuses.
   *   acceptsEnquiries     Default true. When false, new enquiries
   *                        are rejected while the shop remains visible.
   *                        Existing conversations are preserved.
   *   profileVisibility    Default 'public'. Controls who can view the
   *                        profile page: 'public' (anyone), 'contacts'
   *                        (accepted contacts only), 'hidden' (404).
   */
  shopEnabled?: boolean;
  statusEnabled?: boolean;
  acceptsEnquiries?: boolean;
  profileVisibility?: ProfileVisibility;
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
  /**
   * sha256(lowercase-trimmed-email) — bound to the user row on first
   * successful OTP verify (Stage G P1, 2026-12-26). Matches migration
   * 0018 `users.email_hash`. Enforces one-email-per-account via a
   * unique index once the migration is applied. Optional today because
   * (a) migration 0018 is not applied, (b) legacy claimed rows were
   * written before this field existed.
   */
  emailHash?: string | null;
  /**
   * ISO timestamp of the first successful OTP proof of this email
   * (Stage G P1, 2026-12-26). Matches migration 0018
   * `users.email_verified_at`. Gate for operations that require
   * out-of-band proof of account ownership. Never cleared by ordinary
   * displayName / slug edits.
   */
  emailVerifiedAt?: string | null;
  /**
   * Monotonic session-invalidation counter (Stage F P1.5, 2026-12-26).
   *
   * Bumped by identity-critical mutations (claim, account recovery, and
   * future sensitive actions such as display-name change or email
   * rebind). Each Session row records the version at mint time; a
   * middleware-side `getOrCreateVisitor()` check rejects any session
   * whose stamped version is lower than the user's current one.
   *
   * Legacy rows (claimed before this field existed) treat `undefined`
   * as `0`; existing sessions whose row also lacks a stamp are allowed
   * through unchanged so we do not mass-log-out the existing claimed
   * user base when the field first ships.
   */
  sessionVersion?: number;
  /**
   * HQ-managed operational accounts (owner-sealed 2026-12-28).
   *
   * When `managedByHq === true`, this NexUser row is a NEX HQ operational
   * demo / seeded account — not a claimed-by-end-user account. HQ staff
   * with the appropriate permission may edit profile fields, upload
   * avatars, author Shop products, publish Live posts, and reply to
   * conversations AS this user via the HQ Accounts surface
   * (src/app/hq/accounts/*).
   *
   * All four fields are optional on the TypeScript type so legacy records
   * remain valid. The persistence shape is extended in migration
   * 0040_hq_managed_accounts.sql (REVIEW ONLY — not applied).
   *
   *   managedByHq        true when this row is an HQ operational account.
   *   accountOwner       'hq' for HQ-managed; 'user' for regular claimed
   *                      accounts. Treated as 'user' when absent.
   *   hqManagedAt        ISO timestamp of the first HQ marking.
   *   hqLastActorNexId   NexUser.id of the last HQ staff member to mutate
   *                      this row through an HQ Accounts action.
   *   hqSuspendedAt      ISO timestamp when HQ suspended operational use.
   *                      Suspended HQ accounts refuse all outbound actions
   *                      (reply-as, publish-as) until restored.
   *   hqSuspensionReason Short human-readable reason recorded at suspend
   *                      time. Cleared when restored.
   */
  managedByHq?: boolean;
  accountOwner?: 'hq' | 'user';
  hqManagedAt?: string;
  hqLastActorNexId?: string;
  hqSuspendedAt?: string;
  hqSuspensionReason?: string;
  /**
   * Shop-level basics (owner-sealed 2026-12-29). When null/absent the
   * ProductEditor falls back to empty defaults and asks on every listing.
   * See ShopProfile for shape semantics.
   */
  shopProfile?: ShopProfile | null;
  /**
   * Shop identity (owner-sealed 2027-01-02). Holds the NEX-City business
   * category slug and the optional owner-selected background override
   * used by the Sample 2 Shop-App template and by the NEX-City
   * storefront/billboard/card surfaces via `resolveShopBackground`.
   *
   * Deliberately NOT part of `ShopProfile`: ShopProfile is a strict
   * COMPLETE-PROFILE zod payload (delivery/pricing) — omitted fields
   * clear values on save. Identity changes must not interact with those
   * semantics, so they go through the dedicated
   * PATCH /api/shop/identity route against a separate schema.
   *
   * null / undefined means "shop has not yet chosen a category" — the
   * resolver returns the neutral fallback. See
   * `src/lib/shop/background-resolution.ts`.
   */
  shopIdentity?: ShopIdentity | null;
}

/**
 * Shop identity (owner-sealed 2027-01-02).
 *
 * LIVE-DEFAULT RULE: `businessCategorySlug` is the only category-linked
 * value persisted on the user. The HQ-published per-category background
 * is resolved at render time from
 * `CityStorefrontTemplate.backgroundAssetId` — never copied here. That
 * means an HQ category-background update is automatically reflected
 * for every shop on the default.
 *
 * `backgroundOverride` is how a shop opts OUT of the live default: if
 * present and valid it wins over the HQ default. Removing the
 * override ("restore default") is a simple null assignment; the next
 * render sees whatever the HQ default currently is.
 */
export interface ShopIdentity {
  /**
   * The NEX-City business-category slug chosen at shop setup. Must
   * match a `CityStorefrontTemplate.category` or `compatibleCategories`
   * entry that is `isPublished: true` — the resolver treats an unknown
   * slug as "no default" and falls back to the neutral asset.
   */
  businessCategorySlug: string | null;
  /**
   * Optional shop-owner custom background override. When non-null the
   * resolver returns this instead of the HQ category default. Value is
   * a `CityAsset.id` (moderated, deduplicated, sized) — NOT a raw URL.
   */
  backgroundOverride?: ShopBackgroundOverride | null;
}

/**
 * Shop-owner custom background override (owner-sealed 2027-01-02).
 * Storing a `CityAsset.id` rather than a URL lets HQ invalidate or
 * re-moderate the asset globally without visiting every shop.
 */
export interface ShopBackgroundOverride {
  assetId: string;
  /** ISO-8601; when the owner chose this override. */
  selectedAt: string;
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

/**
 * Profile visibility ladder — governs who can view the public profile
 * page at /[slug] and who can see the owner on directory surfaces.
 *   'public'    anyone can view the profile
 *   'contacts'  only accepted contacts can view; others get 404
 *   'hidden'    no one but the owner can view; others get 404
 * Absent on a user record is treated as 'public' by every call-site.
 */
export type ProfileVisibility = 'public' | 'contacts' | 'hidden';

export const PROFILE_VISIBILITY_VALUES = ['public', 'contacts', 'hidden'] as const;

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

/**
 * Shop-level basics (owner-sealed 2026-12-29, revised 2026-12-29).
 *
 * One record per shop that governs every NEW product listing uploaded
 * under it. Captured once by the owner (or by HQ on their behalf).
 *
 * Design rules (locked by owner on 2026-12-29):
 *   1. Pickup, local delivery and international shipping are INDEPENDENT.
 *      A shop may offer any subset; none of them exclude any other.
 *   2. Disabling a delivery method MUST NOT delete its saved settings.
 *      The editor hides inactive sections; explicit removal only happens
 *      when the owner clicks "×" on a row or empties a field. This is
 *      why the normaliser does not cross-prune enabled/disabled sections.
 *   3. Currency defaults from the home country (via a suggestion helper)
 *      but, once the owner deliberately picks a currency, subsequent
 *      country changes do not overwrite it. The `baseCurrencyIsExplicit`
 *      flag is the durable record of that choice.
 *   4. Existing products never load shop defaults. ProductEditor only
 *      seeds from this record for GENUINELY NEW drafts, and only inside
 *      its initial useState — see ProductEditor.tsx for the full contract.
 *
 * Prices are stored as MAJOR units (strings so the UI doesn't fight
 * floating point on entry). Delivery estimates are integer day counts
 * (min + max). For back-compat with records that carried free-text day
 * strings, each *DeliveryDaysRaw sibling optionally preserves the raw
 * legacy value until the owner re-enters valid min/max numbers.
 */
export type ShopLocalScope = 'all_country' | 'cities';

export interface ShopCityZone {
  /** Human-visible city name. Cap: 80 chars. */
  city: string;
  /** Price in the shop's baseCurrency, MAJOR units (e.g. "4.50"). Null
   *  while the row is being filled in and the owner hasn't typed a
   *  price yet. The schema rejects null priceMajor only when a city
   *  row is submitted — editor rows can carry null during editing. */
  priceMajor: string | null;
  /** Minimum estimated delivery (days). Null = not set. */
  deliveryDaysMin: number | null;
  /** Maximum estimated delivery (days). Null = not set. */
  deliveryDaysMax: number | null;
  /**
   * Legacy preservation: when migrating a record that carried a
   * freeform day string we could not parse, the raw text is preserved
   * here so nothing is silently erased. Dropped on save once the owner
   * has supplied valid min/max numbers.
   */
  deliveryDaysRaw?: string;
}

export interface ShopExportZone {
  /** ISO 3166-1 alpha-2 country code. */
  iso: string;
  /** Price in the shop's baseCurrency, MAJOR units. Null while
   *  the owner is filling in the row — see ShopCityZone.priceMajor. */
  priceMajor: string | null;
  /** Minimum estimated delivery (days). Null = not set. */
  deliveryDaysMin: number | null;
  /** Maximum estimated delivery (days). Null = not set. */
  deliveryDaysMax: number | null;
  /** See ShopCityZone.deliveryDaysRaw — same legacy preservation rule. */
  deliveryDaysRaw?: string;
}

export interface ShopProfile {
  /** The shop's base currency — ProductEditor prefills from this. */
  baseCurrency: Currency;
  /**
   * True once the owner has deliberately selected a currency from the
   * dropdown (or the record has been loaded as an existing persisted
   * profile). While false, a home-country change re-suggests the
   * currency. Once true, country changes never overwrite the currency.
   */
  baseCurrencyIsExplicit: boolean;
  /** ISO 3166-1 alpha-2. Null until the owner selects one. */
  homeCountry: string | null;
  /** Independent delivery-method flags. See rule 1 above. */
  offersLocalDelivery: boolean;
  offersInternationalShipping: boolean;
  offersPickup: boolean;
  /**
   * Only meaningful when offersLocalDelivery is true. 'all_country' uses
   * the flat price/day fields below; 'cities' uses cityZones. Both are
   * preserved across disable/enable toggles.
   */
  localScope: ShopLocalScope | null;
  localFlatPriceMajor: string | null;
  localFlatDeliveryDaysMin: number | null;
  localFlatDeliveryDaysMax: number | null;
  /** See ShopCityZone.deliveryDaysRaw — same legacy preservation rule. */
  localFlatDeliveryDaysRaw?: string;
  /** Per-city zone list — ordered; preserved across enable toggles. */
  cityZones: ShopCityZone[];
  /** Per-country export rows — preserved across enable toggles. */
  exportCountries: ShopExportZone[];
  /** True → pickup is free; false → pickupFeeMajor applies. */
  pickupIsFree: boolean;
  /** Pickup fee in baseCurrency MAJOR units when !pickupIsFree. */
  pickupFeeMajor: string | null;
  /** Freeform pickup instructions (hours, address hint). Cap: 500. */
  pickupNotes: string | null;
  /** ISO timestamp of the last save — used by the UI to show freshness. */
  updatedAt: string;
  /**
   * Any top-level keys present on an incoming legacy record that are
   * not recognised by the current schema are preserved here during
   * migration (correction 3, 2026-12-29). Never surfaced in the UI; the
   * seller save path leaves this bucket intact.
   */
  _legacy?: Record<string, unknown>;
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

/**
 * Product specification substrate — typed JSONB shape.
 *
 * - Unprefixed keys are vertical-specific fields driven by the department's
 *   CategorySpec (see `src/lib/products/catalogue/specs/*`).
 * - Prefixed `__*` keys are reserved substrates with dedicated Zod schemas in
 *   `src/lib/products/catalogue/*-spec.ts`:
 *     __market, __delivery, __identity, __wholesale, __returns, __colors,
 *     __cover_video.
 *   Validation is applied at the API boundary. Public responses run the
 *   four scrubbers in `src/lib/products/spec-scrubbers.ts` to strip
 *   __wholesale and the three HQ-only admin keys before the payload
 *   leaves the server.
 */
export interface ProductSpecJSON {
  readonly [key: string]: unknown;
}

/** 10 typed variant attribute axes — matches nexapp's variant model. */
export type VariantAttributeAxis =
  | 'size' | 'colour' | 'material' | 'package' | 'duration'
  | 'style' | 'finish' | 'fit' | 'pack_size' | 'other';

/** Four-state product + variant stock status. */
export type StockStatus =
  | 'in_stock' | 'low_stock' | 'made_to_order' | 'sold_out';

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
  /**
   * Department id (e.g. `electronics_technology`). Required for new products
   * after the product-system port; optional on historical records.
   */
  departmentId?: string | null;
  /** Category id within the department (e.g. `headphones`). */
  categoryId?: string | null;
  /**
   * Typed spec substrate. Supersedes `specifications` for all new products.
   * Public responses run through the four scrubbers before serialisation.
   */
  spec?: ProductSpecJSON | null;
  /** In-stock / low-stock / made-to-order / sold-out. */
  stockStatus?: StockStatus | null;
  /** Seller-set dispatch time copy (e.g. "1–2 business days"). */
  dispatchTime?: string | null;
  /** Seller-set sample request lead time (B2B context). */
  sampleRequestTime?: string | null;
  /** Up to 20 free-text tags for discovery. Cap enforced server-side. */
  tags?: string[] | null;
  /**
   * Two-stage reversible delete (Stage-1 owner decision Q5 · 2026-12-22).
   * `softDeletedAt` marks the record for recovery during the Undo window;
   * the record remains in the store but is treated as unpublished and
   * excluded from public surfaces. `purgedAt` records when the record was
   * permanently removed; once set, the row is no longer restorable.
   */
  softDeletedAt?: string | null;
  purgedAt?: string | null;
  /**
   * Free-form legacy spec rows. Preserved for backwards-compat with
   * products written before the typed `spec` substrate. New products use
   * `spec` instead. Public page renders whichever is present.
   */
  specifications?: ProductSpec[];
  /** Variants (colour/size/material/model/style/etc). Empty/absent → no picker. */
  variants?: ProductVariant[];
  /**
   * Discriminates goods from creator-service listings (migration 0014).
   * `undefined` is treated as `'good'` for backwards-compat. Services
   * render the Creator Services container in the feed; goods do not.
   */
  productKind?: 'good' | 'creator_service';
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
  /**
   * Optional size chart (owner-sealed 2026-12-29). Structured as a
   * table of size rows × measurement columns so it renders cleanly on
   * clothing, footwear, hats, lingerie, and other sized categories
   * without baking category-specific layout into the editor. Absence
   * means no chart — the product page simply omits the section.
   */
  sizeChart?: ProductSizeChart | null;
  /**
   * Target audience (owner-sealed 2026-12-29). Universal across every
   * category — a shop may list a mens watch next to a children's toy
   * next to a unisex tool belt, so this lives at the product level
   * rather than in a category-specific spec.
   */
  audience?: ProductAudience | null;
  /**
   * Packaged dimensions as free-text (e.g. "40 × 30 × 10 cm").
   * Carriers need the packed size, not just the product size.
   */
  packageSize?: string | null;
  /** Packaged weight in kilograms. Carriers use this for rate class. */
  packageWeightKg?: number | null;
  /**
   * Buyer-facing FAQ list. Each entry is a {question, answer} pair.
   * Rendered on the product page below the spec table. Sellers may
   * leave this absent; the section is omitted in that case.
   */
  faqs?: ProductFAQ[] | null;
  /**
   * Commercial modes — seller declares which destinations this product
   * is offered through (retail / wholesale / dropship / reseller /
   * private-label). Optional for backwards-compat with historical
   * records. When absent, readers apply DEFAULT_COMMERCIAL_MODES
   * (retail-enabled-only), which is the safe default for pre-Phase-2
   * records. Persisted column added in migration 0056 (authored,
   * unapplied at time of writing) — server reads tolerate absence.
   *
   * Imported as a structural `unknown`-ish shape here to avoid a
   * cross-module circular type ref; the eligibility library owns the
   * canonical shape and re-narrows on read.
   */
  commercialModes?: import('./commerce/commercial-modes').CommercialModes | null;
  createdAt: string;
  updatedAt: string;
}

/** Target audience for a product. */
export type ProductAudience = 'mens' | 'womens' | 'children' | 'unisex';

/** A single product FAQ entry. */
export interface ProductFAQ {
  question: string;
  answer: string;
}

/**
 * Structured size chart. `columns` are the measurement names shown as
 * table headers (e.g. "Chest", "Waist", "Length"). Each `rows` entry
 * is a labelled row (e.g. "S", "M", "L") whose `values` align
 * positionally with `columns`. `unit` is a display hint only — the
 * seller may mix units in-value (e.g. "90 cm / 35 in") and leave
 * `unit` empty.
 */
export interface ProductSizeChart {
  unit?: 'cm' | 'in' | '';
  columns: string[];
  rows: Array<{ label: string; values: string[] }>;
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
  /**
   * Legacy multi-attribute descriptor. Kept for back-compat with products
   * written before the ported product system. New products emit an empty
   * array and populate `axis` + `value` instead.
   */
  attributes: VariantAttribute[];
  priceMinor?: number | null;
  sku?: string | null;
  image?: string | null;
  // ─── Ported typed-variant fields (Stage-1 decision D6 · 2026-12-22) ───
  // Adapt the existing ProductVariant rather than replace. These fields
  // are optional so historical variants (which only used
  // `attributes[]`) remain valid.
  axis?: VariantAttributeAxis;
  value?: string;
  priceMinorOverride?: number | null;
  stockOverride?: number | null;
  stockStatusOverride?: StockStatus | null;
  sortOrder?: number;
  /**
   * Per-variant blurb (migration 0014). Used by creator-service packages
   * to describe what's included in a given tier. Optional on goods.
   */
  description?: string;
  /**
   * Turnaround / delivery copy for creator-service packages
   * (e.g. "5 business days"). Optional on goods.
   */
  turnaround?: string;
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

/**
 * Payment Cards — seller-saved bank account record (owner directive
 * sealed 2026-12-30; migration 0051_payment_cards.sql). One row per
 * saved account the seller may send into a conversation. Multi-currency
 * and multi-country: `accountDetails` is a free-form record sized to
 * accept per-country field sets (UK sort/account, EU IBAN/BIC, US
 * routing/account, IDR bank/branch/account, …) without proliferating
 * nullable columns.
 */
export interface PaymentAccount {
  id: string;
  ownerUserId: string;
  /** Short user-chosen nickname — e.g. "Monzo GBP", "BCA Giro IDR". */
  label: string;
  /** 3-letter uppercase ISO 4217 currency, e.g. 'GBP', 'EUR', 'USD', 'IDR'. */
  currency: string;
  /** 2-letter uppercase ISO 3166-1 alpha-2 country code. */
  countryIso: string;
  holderName: string;
  bankName: string;
  /** Free-form per-country details. Keys and shape are country-specific;
   *  the editor and renderer resolve field sets from a country-currency
   *  mapping. Never includes server-only secrets. */
  accountDetails: Record<string, string>;
  /** Optional reference to an uploaded QR asset (store key or null). */
  qrAssetId?: string | null;
  /** When true, this account is the seller's default for its currency.
   *  At most one row per (ownerUserId, currency) may hold this flag;
   *  enforced by a partial unique index in 0051. */
  isDefaultForCurrency: boolean;
  createdAt: string;
  updatedAt: string;
  /** Soft-delete. The row is hidden from the seller's list and new
   *  chat sends but the snapshot inside any already-sent message is
   *  untouched (see snapshot discipline below). */
  softDeletedAt?: string | null;
}

/**
 * Payment Card snapshot — frozen at send-time inside a
 * `Message.kind='payment_card_v1'`. Editing or soft-deleting the
 * underlying PaymentAccount later MUST NOT mutate this payload; the
 * message is the authoritative record for the customer. See
 * `src/lib/payment-accounts/snapshot.ts` for the one authorised
 * constructor and the unit tests that guard this invariant.
 */
export interface PaymentCardPayload {
  /** Opaque reference to the source account at send time. The value is
   *  informational only — the renderer MUST read every displayed field
   *  from the snapshot, never re-dereference the PaymentAccount. */
  sourcePaymentAccountId: string;
  label: string;
  currency: string;
  countryIso: string;
  holderName: string;
  bankName: string;
  accountDetails: Record<string, string>;
  /** Snapshot of the QR asset reference. May be a storage key or null. */
  qrAssetId: string | null;
  /** Wall-clock at which the snapshot was taken. The server-enforced
   *  expiry lives on the Message as `cardExpiresAt` (72h policy). */
  snapshotAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  /**
   * Discriminator introduced in migration 0014 (SQL) and extended in
   * 0051 to add 'payment_card_v1'. Optional on the TypeScript surface
   * so legacy rows load as text by default. A missing or absent value
   * is treated as 'text' by all callers.
   */
  kind?: 'text' | 'hire_enquiry_opener' | 'work_order_opener' | 'payment_card_v1';
  /**
   * Payment-card snapshot — present ONLY when `kind === 'payment_card_v1'`.
   * Enforced at the DB layer by a CHECK constraint in 0051; callers
   * MUST use `sendPaymentCardMessage()` to create these rows so the
   * snapshot is produced atomically with the expiry stamp.
   */
  paymentCardPayload?: PaymentCardPayload | null;
  /**
   * Server-enforced expiry of the sensitive snapshot payload. After this
   * instant the payload is masked by the reader (see Workstream A.5).
   * Owner-sealed 2026-12-30 policy: 72 hours from send.
   */
  cardExpiresAt?: string | null;
  /**
   * Convenience back-pointer to the source account. `set null` on account
   * hard-delete so chat history survives. The snapshot in
   * `paymentCardPayload` remains the authoritative record regardless.
   */
  paymentAccountId?: string | null;
  /**
   * Client-minted idempotency token. When present, server-side dedup
   * returns the previously-stored message rather than creating a
   * duplicate — covers retries from the offline queue, in-flight
   * network timeouts, and double-taps on Send. Optional so legacy
   * records and server-synthesised messages (e.g. HQ send-as) load
   * unchanged. Owner-authorised Phase B 2026-12-28.
   */
  clientMessageId?: string | null;
  /**
   * When present, this message is a reply addressed to a specific Status
   * item the recipient owns. The viewer surfaces a small quoted-context
   * header ("Re: your status at HH:MM") so the status owner can tell
   * which post the reply refers to. Added for NEX Status 2026-12-20 per
   * Section-10 D15 of the approved assessment — the field is nullable and
   * absent on every message written before Status shipped.
   */
  replyToStatusId?: string | null;
  /**
   * In-conversation reply pointer. When present this message is a reply
   * to another Message in the SAME conversation. The reply preview is
   * denormalized (first ~140 chars of the referenced body, author, time)
   * so the viewer can still render the quote strip when the referenced
   * message has been soft-deleted for everyone. Both fields are optional
   * so pre-2026-12-22 messages load unchanged.
   */
  replyToMessageId?: string | null;
  replyToPreview?: {
    senderUserId: string;
    bodyPreview: string;
    createdAt: string;
  } | null;
  /**
   * Message reactions. Shape: `{ "👍": [userIdA, userIdB], "❤️": [userIdC] }`.
   * Toggle semantics on `/api/messages/[id]/react` — adding the same emoji
   * twice from the same user removes it. Omitted entirely when no one has
   * reacted (keeps the in-memory JSON dump tidy).
   */
  reactions?: Record<string, string[]>;
  /**
   * Sender-only soft delete. When `deletedForEveryoneAt` is set, the
   * viewer renders a tombstone row ("Message deleted") in place of the
   * body. The sender is recorded in `deletedBy` so the authorization
   * check can be re-verified by audit. Device-local "delete for me"
   * lives in the device/messages layer and does not touch the server
   * record — see src/lib/device/messages.ts.
   */
  deletedForEveryoneAt?: string | null;
  deletedBy?: string | null;
  /**
   * HQ support-identity marker (owner-sealed 2026-12-29).
   *
   * Set to `true` on messages produced by the `hq_send_as_managed`
   * RPC (HQ writing on behalf of a managed account). The chat UI
   * renders a visible "NEX Support" badge beside the sender name
   * on both the HQ side and the recipient side. Never silently
   * impersonates — the message still carries the managed account's
   * sender identity so the recipient's thread history is preserved,
   * but the badge discloses that an HQ operator pressed Send.
   *
   * Absent/false on every normal user message. On the Supabase side
   * this maps to a dedicated `sent_by_hq` column (migration
   * authored but not applied — flagged for owner approval).
   */
  sentByHq?: boolean;
}

/**
 * Abuse report — persisted in-memory on the existing JSON store today.
 * A future schema (blocked by Supabase migration freeze) will promote
 * this to a queryable moderation surface. Context is captured as a
 * free-form string with a bounded length so it is safe to log.
 */
export interface AbuseReport {
  id: string;
  reporterUserId: string;
  subjectUserId: string;
  /** Short category tag — e.g. 'spam' | 'harassment' | 'other'. */
  reason: string;
  /** Up-to-500-char description. */
  context: string;
  /** Optional conversationId for traceability. */
  conversationId?: string | null;
  createdAt: string;
}

/** A device/session binding — never trust a public id. */
export interface Session {
  sid: string;        // opaque, HMAC-signed in cookie
  userId: string;
  createdAt: string;
  lastSeenAt: string;
  /**
   * Per-session persistent daily write-op counter (v5.2 §5). Guards
   * against a single compromised guest session burning through the
   * process-local in-memory rate limit by rotating request shape.
   * `date` is a YYYY-MM-DD string in the server's UTC day; `count` is
   * the number of mutating Link Page ops recorded that day. Reset
   * lazily when `date` rolls over. Absent on legacy rows.
   */
  writeOpsBucket?: { date: string; count: number };
  /**
   * Session-version stamp at mint time (Stage F P1.5, 2026-12-26).
   *
   * The reader (`getOrCreateVisitor()`) compares this to the user's
   * current `NexUser.sessionVersion`. If the user's version is higher,
   * the session has been invalidated by a sensitive mutation (claim,
   * recovery, future rebind) and the request MUST be treated as if
   * the cookie had expired. Absent on legacy rows minted before this
   * field existed — treated as `0` for the compare, same default as
   * a legacy user with no stamped version.
   */
  sessionVersion?: number;
}

// ---------------------------------------------------------------------------
// NEX Status
//
// A short-lived first-class post with per-item 24h expiry, audience-scoped
// access, owner-only viewer list, optional contact mentions, and optional
// owner-approved contributions. Media handling is a Batch-8 concern (gated
// on the Supabase/storage decision in `src/lib/data/store.ts:4-10`); for
// this batch the media payload is described structurally but content lives
// in whatever destination the storage-boundary policy already accepts.
//
// Owner-approval items still pending (Section 10 of the 2026-12-20
// assessment): D1 audience mutability after publish, D2 mention removal
// after publish, D13 reaction model. Those feature paths are isolated so
// the rest of Status can ship.
// ---------------------------------------------------------------------------

/** Owner-chosen visibility. No `public`/`followers` mode — directive is
 *  explicit about the three options. */
export type StatusAudience =
  | 'private'   // owner only — useful for drafts and self-notes
  | 'contacts'  // every accepted contact
  | 'selected'; // subset of contacts explicitly listed in `audienceUserIds`

export type StatusMediaKind = 'image' | 'video' | 'text';

/**
 * Structural media descriptor. For `text` kind the `src` is null and the
 * caption/background colour carry the content. For `image`/`video` the
 * `src` is a store-local reference today and will become a signed-URL
 * key when Supabase Storage lands (Batch 8). We keep `width`/`height`
 * on every media item because the viewer sizes the chassis from them
 * before the asset loads to avoid layout shift.
 */
export interface StatusMedia {
  kind: StatusMediaKind;
  /** Null for `text` kind. Opaque identifier otherwise. */
  src: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  /** Duration in milliseconds for video; null otherwise. */
  durationMs: number | null;
  /** Dominant background used by the text kind and by the chassis
   *  placeholder before image/video decode. Hex string. */
  backgroundColor: string | null;
}

/**
 * A single text/sticker/image overlay anchored on top of the base media.
 * Position is normalised 0-1 relative to media dimensions so the viewer
 * renders consistently across viewports. Rotation is in degrees, scale
 * is a multiplier. `href` makes the overlay clickable — null means
 * inert. The editor caps `href` to the social/media allowlist before
 * writing; the server re-checks on POST.
 */
export interface StatusOverlay {
  id: string;
  kind: 'text' | 'sticker' | 'image';
  /** For `text`: the rendered string (<=140 chars). For `sticker`/`image`:
   *  null. */
  text: string | null;
  /** For `sticker`/`image`: store key. For `text`: null. */
  src: string | null;
  /** Normalised position/scale/rotation. */
  x: number;         // 0..1
  y: number;         // 0..1
  scale: number;     // >0
  rotationDeg: number;
  /** z-order; higher draws on top. */
  layer: number;
  /** Text styling fields; ignored for non-text overlays. */
  fontFamily: string | null;
  fontSizePx: number | null;
  color: string | null;
  backgroundColor: string | null;
  /** Clickable link; must pass the social/media allowlist on write. */
  href: string | null;
}

export type StatusLifecycle = 'draft' | 'published' | 'expired' | 'deleted';

export type ContributionPolicy = 'nobody' | 'contacts' | 'selected';

export type MentionPolicy = 'nobody' | 'contacts' | 'everybody';

/** A single Status item. Contributions are modelled as their own row with
 *  `contributorUserId` set and `parentStatusId` pointing at the Status
 *  they attach to — this keeps the home-strip separation "own vs
 *  contributed" honest (directive 2.H). */
export interface Status {
  id: string;
  /** Status owner. For contributions this is still the owner — see
   *  `contributorUserId` for the author. */
  ownerUserId: string;
  /** Null for own-status. Set for contributed status rows. */
  contributorUserId: string | null;
  /** Null for a top-level status. Set for contributions attaching to
   *  another status; never set for own-feed items. */
  parentStatusId: string | null;
  lifecycle: StatusLifecycle;
  audience: StatusAudience;
  /** When audience=='selected', the whitelist of allowed viewer userIds.
   *  Empty when audience is 'private' or 'contacts'. */
  audienceUserIds: string[];
  media: StatusMedia;
  /** Optional caption shown underneath media; separate from overlays. */
  caption: string | null;
  overlays: StatusOverlay[];
  /** External link attached to the whole Status (click-through in viewer).
   *  Must be on the social/media allowlist; null otherwise. */
  link: string | null;
  /** Contribution policy for THIS status — owner may enable/disable
   *  on a per-status basis (directive 2.H). */
  contributionPolicy: ContributionPolicy;
  /** When `contributionPolicy==='selected'`, the whitelist of allowed
   *  contributor userIds. */
  contributionAllowlist: string[];
  /** Count maintained by the store; owner-only reads bypass the audience
   *  check. Contributor identity lives in StatusView rows, this is a
   *  convenience counter. */
  viewerCount: number;
  createdAt: string;
  publishedAt: string | null;
  /** Exactly 24h after createdAt per directive. Server authoritative. */
  expiresAt: string;
  /** Null until the sweep or a delete handler marks it. */
  deletedAt: string | null;
}

/** One view by one viewer on one status. One row per viewer per status —
 *  subsequent views update `lastViewedAt`, they do NOT append. */
export interface StatusView {
  id: string;
  statusId: string;
  viewerUserId: string;
  /** `guest` when the viewer is unclaimed — Section 10 D14 resolved to
   *  include guests in the viewer list with a `NG-XXXX` label. */
  viewerState: IdentityState;
  firstViewedAt: string;
  lastViewedAt: string;
}

/** A user tagged in a status caption/overlay. One row per mention. */
export interface StatusMention {
  id: string;
  statusId: string;
  mentionedUserId: string;
  /** The user who authored the mention — usually the status owner but
   *  for contributions this is the contributor. */
  byUserId: string;
  createdAt: string;
}
