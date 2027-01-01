/**
 * NEX Link Page — core domain types.
 *
 * A Link Page is a public, lightweight landing surface owned by a
 * single NEX user. It renders at `/link/[slug]` and is composed of:
 *   - a profile header (display name, intro, photo)
 *   - an ordered list of link buttons
 *   - a selected theme
 *
 * Deliberate design rules:
 *   - Owner identity is `ownerUserId`, which maps to `NexUser.id`
 *     (the internal secure id). Public URL uses `slug` resolved
 *     through the existing identity record — never a phone number.
 *   - Only `published === true` pages are publicly rendered. The
 *     editor stores draft state locally on the same record; publish
 *     is an atomic flip plus a `publishedAt` stamp.
 *   - Theme id is a string from the sealed theme catalogue. Unknown
 *     ids fall back to the default theme on render.
 *   - Analytics events (pageview + click) are stored in a sibling
 *     collection, keyed off `pageId`.
 */

import type { LinkPageBackground } from './backgrounds/types.ts';
import type { LinkPageButtonColor, LinkPageButtonEffect, LinkPageButtonAnimation } from './button-palette.ts';

/** Re-export so existing import sites don't have to reach into backgrounds/. */
export type { LinkPageBackground, LinkPageBackgroundKind } from './backgrounds/types.ts';
/** Re-export so existing import sites don't have to reach into button-palette.ts. */
export type { LinkPageButtonColor, LinkPageButtonEffect, LinkPageButtonAnimation } from './button-palette.ts';

/**
 * Owner-chosen media kind for the profile logo. Absent / 'image' = the
 * existing behaviour where `avatarOverride` is treated as an image URL
 * / data-URL. 'video' = `avatarOverride` is a small video data-URL / URL
 * (mp4 or webm) rendered inside a muted-autoplay-loop <video> element.
 * Owner directive 2026-12-30.
 */
export type LinkPageLogoKind = 'image' | 'video';

/**
 * Optional top-of-page hero (owner directive 2026-12-30). When present and
 * `kind !== 'none'`, a full-width band renders above the identity header
 * and link list. The owner's displayName overlays the hero when
 * `showName` is true. Absent / kind = 'none' falls back to the existing
 * identity-only layout.
 *
 * Deliberately a flat record so adding it to an existing LinkPage is a
 * pure additive write — no schema migration.
 */
export interface LinkPageHero {
  kind: 'none' | 'image' | 'video';
  /** URL (https://…) or data-URL for the hero media. Required when kind
   *  is 'image' or 'video'; ignored when 'none'. */
  src: string | null;
  /** When true the owner's displayName is overlaid on the hero so the
   *  header strip is collapsed into the hero band. */
  showName: boolean;
}

/** Which preset category a link belongs to — drives icon selection. */
export type LinkCategoryId =
  | 'website'
  | 'social'
  | 'music'
  | 'video'
  | 'shop'
  | 'contact'
  | 'booking'
  | 'other';

/** Button visual style — chosen from a short preset list. */
export type LinkButtonStyle =
  | 'filled'
  | 'outlined'
  | 'soft'
  | 'glass';

/**
 * Owner-chosen *presentation* for the entire link list. Separate from a
 * single `LinkEntry.style` (which is the per-button fill/outline/soft/glass)
 * and completely independent of the link data itself: changing the layout
 * NEVER modifies, reorders or removes a single link entry.
 *
 * Owner directive 2026-12-26 — introduce a Link Button Style system:
 *   - 'stack'      → full-width stacked buttons (free tier default).
 *   - 'pill'       → rounded horizontal buttons in a single column.
 *   - 'compact'    → two-column compact icon+text cards.
 *   - 'icon-grid'  → three-column round icon tiles, label below.
 *   - 'card-grid'  → two-column square link tiles.
 *
 * Grid layouts fill automatically from the enabled link list — the owner
 * cannot hand-position tiles, so the grid can never be broken.
 */
export type LinkLayout =
  | 'stack'
  | 'pill'
  | 'compact'
  | 'icon-grid'
  | 'card-grid'
  | 'living-glass';

export interface LinkEntry {
  /** Stable id, unique within a Link Page. */
  id: string;
  /** User-chosen button label. 1..80 chars after trim. */
  title: string;
  /** Destination URL. Must pass validation (https-only by default). */
  url: string;
  /** Preset category — drives icon rendering. */
  category: LinkCategoryId;
  /** Button visual style. Falls back to theme default when absent. */
  style?: LinkButtonStyle;
  /**
   * Per-link solid colour token. Owner directive 2026-12-26 (Option A):
   * each link button can pick its own colour from the sealed catalogue in
   * src/lib/link-page/button-palette.ts. All tokens are free — colour
   * has NO entitlement gate. Absent / null = inherit the page's
   * `buttonColor` (if set) or the theme palette (if not). Cascade order
   * at render time:
   *     link.color  >  page.buttonColor  >  theme palette.
   */
  color?: LinkPageButtonColor | null;
  /** When false, the row is hidden on the public page but kept on the record. */
  enabled: boolean;
  /** Owner-set sort key; smaller = higher. We renumber on reorder. */
  order: number;
  /** ISO timestamps for audit. */
  createdAt: string;
  updatedAt: string;
}

/** Allowed values for `LinkPage.fontFamily` — small, sealed set so the
 *  renderer can map each to a Tailwind font-family utility without having
 *  to trust arbitrary input. */
export type LinkPageFontFamily = 'sans' | 'serif' | 'mono' | 'display';

/** Allowed values for `LinkPage.fontScale` — relative type-scale buckets
 *  the renderer maps to text-size utility sets. */
export type LinkPageFontScale = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface LinkPageTheme {
  /** Sealed catalogue id — see src/lib/link-page/themes.ts. */
  id: string;
  /** Flagged premium themes require a Link Page paid capability. */
  tierRequired: 'free' | 'creator' | 'business' | 'pro';
}

export interface LinkPage {
  /** Internal id — never exposed in URLs. */
  id: string;
  /** Owner — maps to NexUser.id. */
  ownerUserId: string;
  /** Public slug snapshot at last publish time. Resolved from the
   *  owner's NexUser.slug at publish moment so a slug rename does
   *  not break shared URLs mid-session. Null when never published. */
  publishedSlug: string | null;
  /** Owner-facing display name on the page header. Defaults to the
   *  owner's NexUser.displayName at page create. */
  displayName: string;
  /** Short introduction (optional, <= 160 chars). */
  intro: string | null;
  /** Longer description (optional, <= 800 chars). */
  description: string | null;
  /** Optional city label shown on header. */
  locationLabel: string | null;
  /** Optional avatar override. When null, UI renders NexUser.profileImage. */
  avatarOverride: string | null;
  /** Theme selection. */
  theme: LinkPageTheme;
  /** Background subsystem — see src/lib/link-page/backgrounds/. Stored
   *  separately from the theme palette by design: background, palette
   *  and content are three independent concerns. Absent on legacy rows
   *  — the renderer treats missing as kind='none'. */
  background?: LinkPageBackground;
  /** Owner-chosen typography override. When present it overrides the
   *  theme's `fontBody` / `fontHeader` tokens at render time on both the
   *  editor preview AND the public page. Owner directive 2026-12-26 —
   *  "user has the option to select font and size". Null / absent means
   *  the theme's own font tokens win. */
  fontFamily?: LinkPageFontFamily | null;
  /** Owner-chosen type-scale override. When present, the renderer applies
   *  a size multiplier to the header/body text. Null / absent means the
   *  theme's own size tokens win. */
  fontScale?: LinkPageFontScale | null;
  /**
   * Owner-chosen link button layout. Absent = 'stack' (the free-tier
   * default). Separate from palette + typography so changing the
   * layout cannot mutate colour, fonts or any link's URL / title /
   * category / order. Paid-only layouts render through
   * `resolveLinkLayout()` which falls back to 'stack' for owners
   * below the required tier, so a lapsed page never leaks a paid
   * layout on the public URL.
   */
  linkLayout?: LinkLayout | null;
  /**
   * Owner-chosen link-button colour token. Absent = use the active
   * theme's own palette. All colour tokens are free per owner
   * directive 2026-12-26 — only the 3D effect is tier-gated. See
   * src/lib/link-page/button-palette.ts for the sealed catalogue.
   */
  buttonColor?: LinkPageButtonColor | null;
  /**
   * Owner-chosen 3D depth treatment for every link button on this
   * page. Absent / 'flat' = free default; 'raised' / 'deep' / 'glow'
   * require Creator+ tier. `resolveButtonEffect(stored, tier)`
   * downgrades to 'flat' for lapsed owners so a public page never
   * leaks a paid effect.
   */
  buttonEffect?: LinkPageButtonEffect | null;
  /**
   * Owner-chosen brightness adjustment applied to the link buttons as a
   * CSS `filter: brightness()` on top of the resolved chrome. Stored as
   * a signed integer in [-50, +50]; 0 = no change, negative = darker,
   * positive = lighter. Absent / null = 0. Free on every tier so
   * tweaking lightness never implies a paid upgrade. Owner directive
   * 2026-12-30.
   */
  buttonColorShade?: number | null;
  /**
   * Owner-chosen motion treatment for the link buttons. 'none' = no
   * animation (free default). Fancy animations ('dance', 'wiggle',
   * 'shake') require Creator+ tier; subtle ones ('float', 'pulse',
   * 'bounce') are free. `resolveButtonAnimation(stored, tier)` downgrades
   * to 'none' for lapsed owners. See `src/lib/link-page/button-palette.ts`.
   * Owner directive 2026-12-30.
   */
  buttonAnimation?: LinkPageButtonAnimation | null;
  /**
   * Logo media kind. Absent / 'image' = `avatarOverride` is treated as
   * an image (current behaviour). 'video' = render `avatarOverride` as
   * a muted-autoplay-loop <video>. The owner must still write a valid
   * src into `avatarOverride`; this discriminator only tells the
   * renderer which element to mount. Owner directive 2026-12-30.
   */
  logoKind?: LinkPageLogoKind | null;
  /**
   * Optional top-of-page hero media + display-name overlay toggle.
   * Owner directive 2026-12-30. See `LinkPageHero` for shape. Absent =
   * no hero (legacy behaviour).
   */
  hero?: LinkPageHero | null;
  /**
   * Optional single primary business location (2026-12-26 directive).
   * When present AND `enabled === true` AND the page is published AND
   * the owner's tier is Business+, the public page shows a "Visit us"
   * pin on the main view that transitions to a dedicated Location view
   * with map, address and directions. See
   * `src/lib/link-page/location.ts` for the public resolver.
   */
  primaryLocation?: LinkPageLocation | null;
  /** The ordered link list. */
  links: LinkEntry[];
  /**
   * Owner-chosen featured link — a reference to exactly one entry in
   * `links` by id. When set AND the referenced link is enabled, the
   * public renderer lifts that link out of the main list and displays it
   * as a prominent card above the list. When null/absent, no featured
   * surface renders — there is no empty featured state.
   *
   * Deliberate shape:
   *   - Reference-by-id, not duplicated data. The owner edits one link
   *     entry; featuring it is purely a presentation flag.
   *   - Nullable singleton — at most one link can be featured. Multi-
   *     featured would compete with the normal list visually and
   *     requires a different UI pattern (a future enhancement).
   *   - Auto-clears on `deleteLink` of the referenced id (store.ts).
   *     Disabled featured link is preserved but hidden — turning the
   *     link back on restores the featured surface.
   *   - No entitlement gate (owner directive: free for every tier).
   *
   * 2026-12-28.
   */
  featuredLinkId?: string | null;
  /**
   * Contact action chips (Wave 1 — 2026-12-28). Free on every tier.
   * Each field is optional. The public page renders up to four small
   * chips above the link list; absent / empty fields are not rendered.
   * Values are user-typed; the page builds the right URI scheme at
   * render time (`tel:`, `mailto:`, `https://wa.me/<digits>`,
   * `sms:`). No PII is stored beyond what the owner enters.
   */
  contactActions?: LinkPageContactActions | null;
  /**
   * Booking availability (Wave 1 scheduling — 2026-12-28). When
   * `enabled`, the public page renders a small "Book an appointment"
   * surface above the link list with a CTA pointing at
   * `bookingUrl` (an external scheduler like Calendly) and a short
   * `note` describing availability. Free on every tier; not a
   * replacement for a real reservation system.
   */
  bookingAvailability?: LinkPageBookingAvailability | null;
  /**
   * Testimonials (Wave 2 — 2026-12-28). Short quotes shown below the
   * link list. Ordered by `order`. Max 10 entries enforced at
   * validation. All fields are owner-authored; no third-party fetch.
   */
  testimonials?: readonly LinkPageTestimonial[] | null;
  /**
   * Gallery (Wave 2 — 2026-12-28). Owner-curated image row. Each
   * entry points at an image URL (uploads land via the existing
   * background-upload path or any third-party host). Rendered below
   * the link list as a horizontal strip on mobile. Max 12 entries.
   */
  gallery?: readonly LinkPageGalleryItem[] | null;
  /**
   * Enquiry form (Wave 2 — 2026-12-28). When enabled, a compact form
   * on the public page lets a visitor send the owner a one-shot
   * message. v1 uses a `mailto:` fallback (no server storage) so the
   * feature ships without a new DB migration; `recipientEmail` is the
   * target. A later pass will replace the mailto with a stored
   * enquiry record.
   */
  enquiryForm?: LinkPageEnquiryForm | null;
  /**
   * NEX ecosystem badges (2026-12-28). Owner-selected list of which
   * NEX products they want to surface on their Link Page. Each badge
   * resolves to a canonical NEX URL at render time (see
   * `LINK_PAGE_ECOSYSTEM_BADGES` in `src/lib/link-page/ecosystem.ts`).
   */
  ecosystemBadges?: readonly LinkPageEcosystemBadgeId[] | null;
  /**
   * Product Showcase (owner directive 2026-12-30). References into the
   * owner's existing NEX Shop — product data / price / availability
   * always resolved live from the authoritative store, never duplicated
   * here. Absent = no showcase.
   */
  productShowcase?: LinkPageProductShowcase | null;
  /**
   * Social Media Footer (owner directive 2026-12-30). A compact row of
   * recognised social icons rendered below the product showcase and
   * above the nexapp.id footer. Absent / `enabled === false` = not
   * rendered.
   */
  socialFooter?: LinkPageSocialFooter | null;
  /** Publish state. */
  published: boolean;
  publishedAt: string | null;
  unpublishedAt: string | null;
  /** Audit timestamps. */
  createdAt: string;
  updatedAt: string;
  /**
   * Monotonic client sequence (v5.2 §4). The editor increments this
   * on every mutation; the server rejects any write whose `clientSeq`
   * is `<= lastClientSeq` with 409 `stale_write` and echoes the
   * current `page` so the client can re-seed and retry. Null on first
   * create — the first mutation seeds it. Not exposed on the public
   * `/link/[slug]` view (public renderer never reads it).
   */
  lastClientSeq: number | null;
}

/* -------------------------------------------------------------------------- *
 *  Location View (paid Business+ feature, 2026-12-26)
 *
 *  A Link Page may optionally carry ONE primary business location. When
 *  configured AND the owner's tier is Business+ AND the page is published,
 *  a small "Visit us" pin on the main view flips to a dedicated location
 *  view with a map, address and directions link.
 *
 *  Deliberate shape:
 *   - `primaryLocation` is a SINGULAR field, not an array. v1 launches
 *     with exactly one location per the owner directive. A future v2
 *     can add `secondaryLocations: LinkPageLocation[]` without
 *     disturbing this field.
 *   - `enabled` on the location itself lets the owner save their address
 *     without publishing the location pin — useful for a staged rollout
 *     or a seasonal pause.
 *   - `addressVisibility` is owner-controlled (business-controlled
 *     visibility per 2026-12-26 directive). The pin + map always show;
 *     the printed address string is what this toggle governs.
 *   - `hours` is OPTIONAL — businesses that don't want to publish hours
 *     leave it null. When present, each weekday is either `{closed:true}`
 *     or `{closed:false, open: 'HH:mm', close: 'HH:mm'}`.
 *   - Entitlement expiry: `resolveLocation(stored, tier)` returns null
 *     for owners below Business tier so a lapsed page never leaks the
 *     map pin or location view publicly. See src/lib/link-page/location.ts.
 * -------------------------------------------------------------------------- */

/** Owner-controlled printed-address visibility for the Location view. */
export type LocationAddressVisibility = 'full' | 'city' | 'hidden';

/** Opening hours for a single weekday. */
export type WeekdayHours =
  | { closed: true }
  | { closed: false; open: string; close: string };

/**
 * Named-weekday hours block. Keyed by lowercase 3-letter names to keep
 * the JSON human-readable and avoid Date.getDay() ordering ambiguity on
 * the wire.
 */
export interface WeeklyHours {
  sun: WeekdayHours;
  mon: WeekdayHours;
  tue: WeekdayHours;
  wed: WeekdayHours;
  thu: WeekdayHours;
  fri: WeekdayHours;
  sat: WeekdayHours;
}

export interface LinkPageLocation {
  /**
   * Latitude in decimal degrees. -90..90, stored at full precision from
   * the owner's input. The public renderer centres the map on this value.
   */
  lat: number;
  /** Longitude in decimal degrees. -180..180, full precision. */
  lng: number;
  /**
   * Printed address shown on the location card ("Find us"). Subject to
   * `addressVisibility` — the renderer may render a reduced form even
   * when this is set.
   */
  address: string | null;
  /** Short display label for the pin and map centre (e.g. the business name). */
  label: string | null;
  /**
   * Optional per-location description, shown on the Location view below
   * the address. Separate from `LinkPage.description` — a business can
   * have one page tagline AND a different location-specific blurb
   * ("Tucked above Warung Lily, ring the bell for upstairs.").
   */
  description: string | null;
  /** Owner-controlled printed-address visibility. */
  addressVisibility: LocationAddressVisibility;
  /** Optional weekly opening hours. Absent = not published. */
  hours: WeeklyHours | null;
  /**
   * Owner-stated parking availability. Tri-state so the renderer can
   * distinguish "no parking" from "owner has not answered". Null = not
   * stated (hide from public card); true/false = show "Parking: Yes/No".
   */
  hasParking: boolean | null;
  /**
   * Whether the location is visible on the public page. False = saved
   * but not shown (pin hidden, location view inaccessible). Matches the
   * directive "map icon only appears when configured AND enabled".
   */
  enabled: boolean;
}

/* -------------------------------------------------------------------------- *
 *  Wave 1 / Wave 2 capability types (2026-12-28)
 *
 *  Additive-only shapes for the advanced Link Page capabilities. Every
 *  field is optional on the parent `LinkPage` record so legacy pages
 *  remain valid without migration. All features are free on every tier
 *  unless an explicit gate is noted.
 * -------------------------------------------------------------------------- */

/** Owner-provided contact handles. Any subset may be set. */
export interface LinkPageContactActions {
  /** E.164 or free-form phone number. Rendered as a `tel:` chip. */
  phone?: string | null;
  /** Email address. Rendered as a `mailto:` chip. */
  email?: string | null;
  /** Phone number. Rendered as a WhatsApp chip linking to `wa.me`. */
  whatsapp?: string | null;
  /** Phone number. Rendered as an `sms:` chip. */
  sms?: string | null;
}

export interface LinkPageBookingAvailability {
  /** When false, no booking surface renders publicly. */
  enabled: boolean;
  /** External scheduler URL (Calendly, Cal.com, etc.). */
  bookingUrl?: string | null;
  /** Short human note shown next to the CTA. 0..160 chars. */
  note?: string | null;
  /** Minimum notice in whole hours. 0..336 (two weeks). */
  leadTimeHours?: number | null;
}

export interface LinkPageTestimonial {
  id: string;
  /** Required. 1..400 chars after trim. */
  quote: string;
  /** Required. 1..80 chars after trim. */
  author: string;
  /** Optional role / city / company. 0..80 chars. */
  context?: string | null;
  /** Sort key. Smaller = earlier. */
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface LinkPageGalleryItem {
  id: string;
  /** Absolute https URL to the image. */
  url: string;
  /** Optional caption. 0..160 chars. */
  caption?: string | null;
  /** Sort key. Smaller = earlier. */
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface LinkPageEnquiryForm {
  enabled: boolean;
  /** Prompt shown above the textarea. Defaults to "Message me" at render. */
  prompt?: string | null;
  /** Email the mailto: form targets. If null, the form does not render. */
  recipientEmail?: string | null;
}

/** Sealed set of NEX ecosystem badge ids. */
export type LinkPageEcosystemBadgeId =
  | 'shop'
  | 'chat'
  | 'live'
  | 'hire'
  | 'creator';

/* -------------------------------------------------------------------------- *
 *  Product Showcase + Social Footer (owner directive 2026-12-30)
 *
 *  Additive JSON-sidecar fields on LinkPage. Both are optional — absent =
 *  legacy behaviour. The product showcase is driven BY REFERENCE into
 *  the owner's existing NEX Shop products (listProductsByShop) so there
 *  is no duplicate product storage; price / availability always come from
 *  the authoritative Shop record at render time.
 * -------------------------------------------------------------------------- */

/** Two presentation styles for the Product Showcase. */
export type LinkPageProductShowcaseStyle = 'carousel' | 'grid';

/**
 * Owner-chosen product showcase. `productIds` is an ordered list of
 * references into the owner's Shop. Unknown / unpublished / deleted
 * ids are filtered out at resolve time so the public page can never
 * display a stale price or a sold-out item masquerading as live.
 */
export interface LinkPageProductShowcase {
  enabled: boolean;
  style: LinkPageProductShowcaseStyle;
  /** 0..24 Shop product ids, in display order. */
  productIds: readonly string[];
}

/** Sealed set of social platform ids the Link Page knows how to icon. */
export type LinkPageSocialPlatform =
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'linkedin'
  | 'x'
  | 'pinterest'
  | 'whatsapp'
  | 'website';

export interface LinkPageSocialLink {
  id: string;
  platform: LinkPageSocialPlatform;
  /** Absolute https:// URL (or wa.me / https://wa.me for whatsapp). */
  url: string;
  enabled: boolean;
  /** Sort key. Smaller = earlier. */
  order: number;
}

export interface LinkPageSocialFooter {
  enabled: boolean;
  /** Owner-authored heading. Falls back to 'Find me elsewhere' on render. */
  heading?: string | null;
  items: readonly LinkPageSocialLink[];
}

/** Analytics event — one row per pageview or click. */
export type LinkPageEventKind = 'pageview' | 'click';

export interface LinkPageEvent {
  id: string;
  pageId: string;
  ownerUserId: string;
  kind: LinkPageEventKind;
  /** For click events: the link id that was clicked. Null for pageviews. */
  linkId: string | null;
  /** Coarse viewer fingerprint — the `visitor` cookie id (NexUser.id). We
   *  intentionally store nothing else; no IP, no user-agent. */
  viewerUserId: string;
  /** ISO timestamp. */
  occurredAt: string;
}

/** Summary readback used by the stats screen. Computed, not stored. */
export interface LinkPageStats {
  pageId: string;
  totalViews: number;
  uniqueViewers: number;
  totalClicks: number;
  perLink: Array<{ linkId: string; clicks: number }>;
  since: string | null;
}
