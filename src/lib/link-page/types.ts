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

/** Re-export so existing import sites don't have to reach into backgrounds/. */
export type { LinkPageBackground, LinkPageBackgroundKind } from './backgrounds/types.ts';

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
  /** The ordered link list. */
  links: LinkEntry[];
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
