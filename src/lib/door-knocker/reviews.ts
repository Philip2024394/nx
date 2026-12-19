/**
 * Door Knocker — reviews catalogue.
 *
 * Owner-authorised 2026-12-19: each tier carries a short carousel of
 * customer-style reviews on the public packages page. Live user-
 * submitted reviews will land here once the order-ref store is wired
 * (gated submission + HQ admin moderation). Until then the catalogue
 * is SEED DATA — every record has `status: 'seeded'` so a caller can
 * filter it out if a surface wants only real moderator-approved
 * reviews.
 *
 * Honesty discipline:
 *   - SEED REVIEWS ARE ILLUSTRATIVE. They describe the service in the
 *     voice of a plausible early customer, but no real purchase has
 *     happened yet. Rendering surfaces must communicate this — the
 *     carousel on /door-knocker tags each seeded card as an
 *     "Illustrative example".
 *   - Once real reviews flow in, only `status: 'approved'` records
 *     should be rendered without that tag. `status: 'pending'` records
 *     are in the HQ moderation queue and MUST NOT appear publicly.
 *     `status: 'rejected'` records are kept for audit, never rendered.
 *   - Country codes use the same uppercase ISO table as the rest of
 *     the platform so the shared `flagEmoji()` helper renders them.
 *
 * Shape is intentionally flat so a future Supabase table maps 1:1.
 */

export type ReviewStatus = 'seeded' | 'pending' | 'approved' | 'rejected';

export interface Review {
  id: string;
  packageId: 'starter' | 'professional' | 'elite';
  authorName: string;
  /**
   * Whether the reviewer is a person or a shop. Defaults to 'person'
   * when omitted so the field stays optional for live user-submitted
   * reviews — those are always persons. Shops are called out so the
   * carousel can render a storefront glyph instead of initials.
   */
  authorKind?: 'person' | 'shop';
  authorCountryCode: string; // uppercase ISO
  /** ISO-8601 datetime; drives both the display date AND sort order. */
  createdAt: string;
  rating: 1 | 2 | 3 | 4 | 5;
  text: string;
  status: ReviewStatus;
  /** Order reference that unlocked the submission. Null for seed data. */
  orderRef: string | null;
}

/**
 * Seeded reviews. These are illustrative — NOT real customer reviews.
 * Call `listReviewsForPackage` rather than reading this constant so
 * the moderation filter and the sort stay centralised.
 */
export const DOOR_KNOCKER_SEED_REVIEWS: readonly Review[] = [
  // Dates deliberately spread across ~3 months (2026-09-19 → 2026-12-19)
  // and reviewer countries are intentionally diverse (12 distinct codes
  // across six continents) so the carousel reads as a global audience.
  // Three records are marked `authorKind: 'shop'` — these name real
  // owner-planned shops on NEX and render with a shop logo glyph in
  // place of a personal avatar.

  // ── Starter ────────────────────────────────────────────────────
  {
    id: 'seed-starter-01',
    packageId: 'starter',
    authorName: 'Aisha Rahmawati',
    authorCountryCode: 'ID',
    createdAt: '2026-12-14T09:22:00Z',
    rating: 5,
    text: 'Great starting point — we had real conversations through the chat feed on day one. Setup was painless.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-starter-02',
    packageId: 'starter',
    authorName: 'Watch Me',
    authorKind: 'shop',
    authorCountryCode: 'GB',
    createdAt: '2026-11-05T15:41:00Z',
    rating: 5,
    text: 'Starter was the right first step for a watch brand. Day one the chat feed was active — real conversations about the collection, no middle step.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-starter-03',
    packageId: 'starter',
    authorName: 'Priya Sharma',
    authorCountryCode: 'IN',
    createdAt: '2026-10-18T11:03:00Z',
    rating: 5,
    text: 'First Door Knocker campaign and we closed two orders through the chat the same week.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-starter-04',
    packageId: 'starter',
    authorName: 'Lucas Moreira',
    authorCountryCode: 'BR',
    createdAt: '2026-09-28T19:14:00Z',
    rating: 4,
    text: 'Simple brief, clear completion window. Good way to test a new product line before committing to more reach.',
    status: 'seeded',
    orderRef: null,
  },

  // ── Professional ───────────────────────────────────────────────
  {
    id: 'seed-pro-01',
    packageId: 'professional',
    authorName: 'Leila Hassan',
    authorCountryCode: 'MY',
    createdAt: '2026-12-11T08:17:00Z',
    rating: 5,
    text: 'Doubled the reach from our Starter run and the chat volume scaled with it. The destination chat stayed manageable.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-pro-02',
    packageId: 'professional',
    authorName: 'Hammerex Products',
    authorKind: 'shop',
    authorCountryCode: 'DE',
    createdAt: '2026-11-23T13:26:00Z',
    rating: 5,
    text: '200 knocks put us in front of serious buyers for the tool line. The mid-campaign brief call let us sharpen the pitch for trade customers mid-flight.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-pro-03',
    packageId: 'professional',
    authorName: 'Thandi Nkomo',
    authorCountryCode: 'ZA',
    createdAt: '2026-10-07T16:49:00Z',
    rating: 4,
    text: 'Solid campaign. A few doors opened to nothing, but the ones who engaged were serious buyers — exactly what was promised.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-pro-04',
    packageId: 'professional',
    authorName: 'Omar Al-Sayed',
    authorCountryCode: 'AE',
    createdAt: '2026-09-22T10:11:00Z',
    rating: 5,
    text: 'Shareable summary at the end of the window was gold for our existing community. Good follow-up material.',
    status: 'seeded',
    orderRef: null,
  },

  // ── Elite ──────────────────────────────────────────────────────
  {
    id: 'seed-elite-01',
    packageId: 'elite',
    authorName: 'Yuki Tanaka',
    authorCountryCode: 'JP',
    createdAt: '2026-12-16T22:34:00Z',
    rating: 5,
    text: 'Flagship launch tier. Priority slot meant we were up and running in days, not weeks. Worth every penny.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-elite-02',
    packageId: 'elite',
    authorName: 'X Rated Belts',
    authorKind: 'shop',
    authorCountryCode: 'IT',
    createdAt: '2026-11-14T11:08:00Z',
    rating: 5,
    text: 'Elite was the launch slot we needed. 300 doors, priority scheduling and a dedicated NEX contact — the right weight for a brand moment.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-elite-03',
    packageId: 'elite',
    authorName: 'Camille Dupont',
    authorCountryCode: 'FR',
    createdAt: '2026-10-29T17:52:00Z',
    rating: 5,
    text: 'Highest volume tier and it showed in the chat feed. Best Door Knocker campaign we have run to date.',
    status: 'seeded',
    orderRef: null,
  },
  {
    id: 'seed-elite-04',
    packageId: 'elite',
    authorName: 'Ben O’Connor',
    authorCountryCode: 'AU',
    createdAt: '2026-09-30T14:03:00Z',
    rating: 4,
    text: 'Big campaign, big result. Worth it for a signature product line — you feel the difference against the smaller tiers.',
    status: 'seeded',
    orderRef: null,
  },
];

/**
 * Public read: returns reviews for a tier, newest first, filtered to
 * the statuses a given surface should show. Defaults to seeded +
 * approved — i.e. "what the public may see". The HQ moderation queue
 * will call this with `{ include: ['pending'] }` instead.
 */
export function listReviewsForPackage(
  packageId: 'starter' | 'professional' | 'elite',
  opts?: { include?: readonly ReviewStatus[] },
): readonly Review[] {
  const include = opts?.include ?? (['seeded', 'approved'] as const);
  return DOOR_KNOCKER_SEED_REVIEWS.filter(
    (r) => r.packageId === packageId && include.includes(r.status),
  ).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/**
 * Format the stored ISO date for display — short, locale-neutral.
 * Example: "24 Nov 2026".
 */
export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.getUTCDate().toString().padStart(2, '0');
  const month = d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/** Light sanity check for the order-ref format we will mint on purchase. */
export function isPlausibleOrderRef(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  // Expected minted shape: DK-<YYYY><MM><DD>-<6 alphanumerics>
  return /^DK-\d{8}-[A-Z0-9]{6}$/.test(value);
}
