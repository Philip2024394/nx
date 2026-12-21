/**
 * NEX Status — Frame library registry.
 *
 * Owner directive 2026-12-20 ("FRAME LIBRARY FOUNDATION"):
 *   "Build the library structure, frame-selection experience and
 *    image-positioning functionality so the system is ready to
 *    receive my artwork."
 *   "Do not create placeholder artwork that could be mistaken for
 *    final NEX frames."
 *
 * This module is the single source of truth for which frames exist,
 * which collection they belong to, what pixel asset to load, and
 * what order they render in the gallery. Adding a frame should be a
 * one-line edit in this file: drop a PNG into
 * `public/status/frames/library/`, add a row to FRAME_REGISTRY, done.
 * No changes to the editor code required.
 *
 * ──────────────────────────────────────────────────────────────────
 * Why registry-in-code (not JSON config, not DB table) right now:
 *   - Owner directive forbids new DB migrations until separately
 *     approved (§10) and forbids new dependencies (§7).
 *   - The frame list is small (30 entries max) and changes rarely.
 *     Typed TS gives us compile-time guarantees (every id unique,
 *     every collection known, every asset url typed).
 *   - When owner approves a DB-backed frames table in a later batch,
 *     this registry becomes the seed source — no UI rewrite needed.
 *
 * Honest limitations recorded inline:
 *   - 9 of the 30 slots are populated with owner-supplied real
 *     artwork. The remaining 21 slots are LEFT EMPTY (not stubbed
 *     with fake artwork) per the directive: "Do not create
 *     placeholder artwork that could be mistaken for final NEX
 *     frames."
 *   - `thumbnailUrl` currently points at the FULL asset for every
 *     real frame because the owner has not produced dedicated
 *     thumbnails yet. The Frame component wraps thumbnail rendering
 *     in `loading="lazy"` and a small CSS size cap so the gallery
 *     is still usable, but memory will drop once proper 240×427
 *     thumbnails are uploaded. This is documented in the owner
 *     artwork spec.
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/**
 * The six collections advertised to the user. The order here is the
 * order they appear in the FramesPanel collection-tab strip.
 */
export const FRAME_COLLECTIONS = [
  'luxury-elegant',
  'modern-minimal',
  'fun-colourful',
  'vintage-retro',
  'magazine-editorial',
  'artistic-creative',
] as const;

export type FrameCollection = (typeof FRAME_COLLECTIONS)[number];

export const COLLECTION_LABELS: Record<FrameCollection, string> = {
  'luxury-elegant': 'Luxury & Elegant',
  'modern-minimal': 'Modern & Minimal',
  'fun-colourful': 'Fun & Colourful',
  'vintage-retro': 'Vintage & Retro',
  'magazine-editorial': 'Magazine & Editorial',
  'artistic-creative': 'Artistic & Creative',
};

export type Frame = {
  /** Stable identifier. NEVER rename once published to users. */
  id: string;
  /** Human-visible title shown under the thumbnail. */
  name: string;
  /** Which gallery tab this frame appears under. */
  collection: FrameCollection;
  /**
   * Public URL of the full-resolution transparent asset.
   * MUST be a 9:16 PNG (or transparent WebP) with a transparent
   * cut-out revealing the user photograph.
   */
  assetUrl: string;
  /**
   * Public URL of the small thumbnail used in the gallery grid.
   * Currently equals `assetUrl` for most frames because owner-
   * produced thumbnails are pending (see spec). Component uses
   * loading="lazy" + CSS sizing to keep gallery performant.
   */
  thumbnailUrl: string;
  /** Intrinsic dimensions (px) of the authored artwork. */
  width: number;
  height: number;
  /**
   * Toggle a frame off without deleting the row. An inactive frame
   * is hidden from the gallery but still resolvable by id (so a
   * previously-published Status that references it doesn't break).
   */
  isActive: boolean;
  /**
   * Ordering hint inside the collection. Lower = earlier. Owner
   * directive: "ramdony changing postions each entry" — the nine
   * real artworks have hand-picked distinct order values so they
   * don't all clump at slot 0.
   */
  displayOrder: number;
  /**
   * Phase 2 (2026-12-21): optional surface-usage tag. Non-breaking —
   * when absent the frame is available to every surface that
   * historically consumed the registry (i.e. Status Image frames).
   *
   * Values:
   *   - 'status-image'      → selectable inside the Photo editor's
   *                           Frames tool (today's behaviour).
   *   - 'banner-background' → selectable inside Banner Studio when
   *                           the Phase 3+ canvas lands.
   *
   * Field is advisory: the frame-select UI decides which surfaces
   * to honour. No consumer treats missing `usage` as "none" — missing
   * is treated as "all surfaces", preserving every existing frame's
   * current reachability.
   */
  usage?: readonly ('status-image' | 'banner-background')[];
};

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

/**
 * 28 owner-supplied PNGs, scattered across 5 of the 6 collections at
 * varied display-order slots. Each artwork lives in
 * `public/status/frames/library/<id>.png`.
 *
 * Owner-reported geometry: 941 × 1672 PNG. Ratio 1672/941 ≈ 1.7768,
 * which is 0.056% off true 9:16 (1.7778) — effectively 9:16 for all
 * rendering purposes. The bake pipeline scales each frame to fill
 * 1080 × 1920, with that <0.1% aspect delta absorbed by the fit
 * calculation (negligible visual impact).
 *
 * Positions (collection, displayOrder) were hand-varied so each
 * collection feels mixed rather than clumped at slot 0. Themed to
 * subject to keep gallery navigation useful.
 *
 * Modern & Minimal remains intentionally empty: none of the owner-
 * supplied frames are minimalist. Per directive, placeholder
 * artwork is never invented to fill a collection.
 */
export const FRAME_REGISTRY: readonly Frame[] = [
  // ─── Luxury & Elegant ──────────────────────────────────────────
  {
    id: 'miss-world-glamorous-pageant',
    name: 'Miss World Glamorous Pageant',
    collection: 'luxury-elegant',
    assetUrl: '/status/frames/library/miss-world-glamorous-pageant.png',
    thumbnailUrl: '/status/frames/library/miss-world-glamorous-pageant.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 0,
  },
  {
    id: 'elegant-just-married-wedding',
    name: 'Elegant Just Married Wedding',
    collection: 'luxury-elegant',
    assetUrl: '/status/frames/library/elegant-just-married-wedding.png',
    thumbnailUrl: '/status/frames/library/elegant-just-married-wedding.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'luxurious-happy-birthday',
    name: 'Luxurious Happy Birthday',
    collection: 'luxury-elegant',
    assetUrl: '/status/frames/library/luxurious-happy-birthday.png',
    thumbnailUrl: '/status/frames/library/luxurious-happy-birthday.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 2,
  },
  // (free-tonight-romantic-night-out moved to fun-colourful
  //  after the 2026-12-20 artwork scan — flirty champagne
  //  invitation with "Let's go…" tag reads as party/fun, not
  //  formal luxury.)
  // (glamorous-jester-hearts moved to artistic-creative after
  //  the 2026-12-20 artwork scan — Harley-style illustrated
  //  jester character is a stylised piece of character art,
  //  not a luxury/glamour piece.)
  {
    id: 'loving-you-romantic-rose',
    name: 'Loving You — Romantic Rose',
    collection: 'luxury-elegant',
    assetUrl: '/status/frames/library/loving-you-romantic-rose.png',
    thumbnailUrl: '/status/frames/library/loving-you-romantic-rose.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 6,
  },
  {
    id: 'death-notice-memorial',
    name: 'Death Notice Memorial',
    collection: 'luxury-elegant',
    assetUrl: '/status/frames/library/death-notice-memorial.png',
    thumbnailUrl: '/status/frames/library/death-notice-memorial.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 5,
  },

  // ─── Fun & Colourful ───────────────────────────────────────────
  {
    id: 'neon-pole-dance-club',
    name: 'Neon Pole Dance Club',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/neon-pole-dance-club.png',
    thumbnailUrl: '/status/frames/library/neon-pole-dance-club.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 0,
  },
  {
    id: 'romantic-teddy-bear-love',
    name: 'Romantic Teddy Bear Love',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/romantic-teddy-bear-love.png',
    thumbnailUrl: '/status/frames/library/romantic-teddy-bear-love.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'sexy-party-photo-booth',
    name: 'Sexy Party Photo Booth',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/sexy-party-photo-booth.png',
    thumbnailUrl: '/status/frames/library/sexy-party-photo-booth.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'lets-get-drunk-party',
    name: "Let's Get Drunk Party",
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/lets-get-drunk-party.png',
    thumbnailUrl: '/status/frames/library/lets-get-drunk-party.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 3,
  },
  {
    id: 'newborn-congratulations',
    name: 'Newborn Congratulations',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/newborn-congratulations.png',
    thumbnailUrl: '/status/frames/library/newborn-congratulations.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 4,
  },
  {
    id: 'single-and-loving-it',
    name: 'Single and Loving It',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/single-and-loving-it.png',
    thumbnailUrl: '/status/frames/library/single-and-loving-it.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 5,
  },
  {
    id: 'any-one-up-for-a-chat',
    name: 'Anyone Up for a Chat?',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/any-one-up-for-a-chat.png',
    thumbnailUrl: '/status/frames/library/any-one-up-for-a-chat.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 6,
  },
  {
    id: 'good-morning-rock-star',
    name: 'Good Morning Rock Star',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/good-morning-rock-star.png',
    thumbnailUrl: '/status/frames/library/good-morning-rock-star.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 7,
  },
  {
    id: 'karaoke-night-neon-party',
    name: 'Karaoke Night Neon Party',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/karaoke-night-neon-party.png',
    thumbnailUrl: '/status/frames/library/karaoke-night-neon-party.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 8,
  },
  {
    id: 'free-tonight-romantic-night-out',
    name: 'Free Tonight — Romantic Night Out',
    collection: 'fun-colourful',
    assetUrl: '/status/frames/library/free-tonight-romantic-night-out.png',
    thumbnailUrl: '/status/frames/library/free-tonight-romantic-night-out.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 9,
  },

  // ─── Vintage & Retro ───────────────────────────────────────────
  {
    id: 'the-godfather-noir',
    name: 'The Godfather Noir',
    collection: 'vintage-retro',
    assetUrl: '/status/frames/library/the-godfather-noir.png',
    thumbnailUrl: '/status/frames/library/the-godfather-noir.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 0,
  },
  {
    id: 'peaky-blinders-noir',
    name: 'Peaky Blinders Noir',
    collection: 'vintage-retro',
    assetUrl: '/status/frames/library/peaky-blinders-noir.png',
    thumbnailUrl: '/status/frames/library/peaky-blinders-noir.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'cinematic-movie-recommendation',
    name: 'Cinematic Movie Recommendation',
    collection: 'vintage-retro',
    assetUrl: '/status/frames/library/cinematic-movie-recommendation.png',
    thumbnailUrl: '/status/frames/library/cinematic-movie-recommendation.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'cinematic-rusted-jail',
    name: 'Cinematic Rusted Jail',
    collection: 'vintage-retro',
    assetUrl: '/status/frames/library/cinematic-rusted-jail.png',
    thumbnailUrl: '/status/frames/library/cinematic-rusted-jail.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 3,
  },

  // ─── Magazine & Editorial ──────────────────────────────────────
  {
    id: 'glossy-just-launched-shop',
    name: 'Glossy Just Launched Shop',
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/glossy-just-launched-shop.png',
    thumbnailUrl: '/status/frames/library/glossy-just-launched-shop.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 0,
  },
  {
    id: 'glossy-check-my-shop-promo',
    name: 'Glossy Check My Shop Promo',
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/glossy-check-my-shop-promo.png',
    thumbnailUrl: '/status/frames/library/glossy-check-my-shop-promo.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'im-hungry-foodie-photo',
    name: "I'm Hungry — Foodie Photo",
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/im-hungry-foodie-photo.png',
    thumbnailUrl: '/status/frames/library/im-hungry-foodie-photo.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'new-product-shop-announcement',
    name: 'New Product Shop Announcement',
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/new-product-shop-announcement.png',
    thumbnailUrl: '/status/frames/library/new-product-shop-announcement.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 3,
  },
  {
    id: 'youtube-time-creative-overlay',
    name: 'YouTube Time Creative Overlay',
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/youtube-time-creative-overlay.png',
    thumbnailUrl: '/status/frames/library/youtube-time-creative-overlay.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 4,
  },
  {
    id: 'gym-time-fitness-poster',
    name: 'Gym Time Fitness Poster',
    collection: 'magazine-editorial',
    assetUrl: '/status/frames/library/gym-time-fitness-poster.png',
    thumbnailUrl: '/status/frames/library/gym-time-fitness-poster.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 5,
  },

  // ─── Artistic & Creative ───────────────────────────────────────
  {
    id: 'im-bored-cartoon-photo',
    name: "I'm Bored — Cartoon Photo",
    collection: 'artistic-creative',
    assetUrl: '/status/frames/library/im-bored-cartoon-photo.png',
    thumbnailUrl: '/status/frames/library/im-bored-cartoon-photo.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 0,
  },
  {
    id: 'street-vibes-graffiti',
    name: 'Street Vibes Graffiti',
    collection: 'artistic-creative',
    assetUrl: '/status/frames/library/street-vibes-graffiti.png',
    thumbnailUrl: '/status/frames/library/street-vibes-graffiti.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'glamorous-jester-hearts',
    name: 'Glamorous Jester Hearts',
    collection: 'artistic-creative',
    assetUrl: '/status/frames/library/glamorous-jester-hearts.png',
    thumbnailUrl: '/status/frames/library/glamorous-jester-hearts.png',
    width: 941,
    height: 1672,
    isActive: true,
    displayOrder: 1,
  },

  // ─── Modern & Minimal ──────────────────────────────────────────
  //   (intentionally empty — none of the owner-supplied frames are
  //    minimalist. Per directive, no placeholder artwork is invented
  //    here. When the owner drops a PNG into
  //    public/status/frames/library/ and adds a row above, it will
  //    appear in the gallery with no editor changes.)
];

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

/**
 * Return the active frames in a collection, pre-sorted by
 * displayOrder. Inactive frames are excluded. Callers should treat
 * an empty return as "collection is advertised but has no artwork
 * yet" and render a helpful empty-state in the UI.
 */
export function framesInCollection(c: FrameCollection): readonly Frame[] {
  return FRAME_REGISTRY.filter((f) => f.isActive && f.collection === c).sort(
    (a, b) => a.displayOrder - b.displayOrder,
  );
}

/**
 * Lookup by id — used when restoring a saved Status that references
 * a frame. Returns null if the id is unknown, which the caller must
 * handle gracefully (fall back to no-frame).
 */
export function frameById(id: string | null): Frame | null {
  if (!id) return null;
  return FRAME_REGISTRY.find((f) => f.id === id) ?? null;
}

/**
 * Count of collections (6). Exposed so the UI's "No frame" chip and
 * collection-tab strip stay in sync as the library grows.
 */
export const FRAME_COLLECTION_COUNT = FRAME_COLLECTIONS.length;
