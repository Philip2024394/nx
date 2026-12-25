/**
 * NEX Live — daily-unique-views aggregator for a single creator.
 *
 * Phase 1 scope (owner-sealed 2026-12-23): the Sponsor pitch dashboard
 * shows a red historical line of the creator's audience over time. The
 * line MUST be derived from real `FeedView` rows — never fabricated,
 * never projected. If a day has no views, the bucket is `0`.
 *
 * The aggregator is a PURE function over `FeedView[]` + the set of the
 * creator's post ids. It takes no store dependency, performs no I/O,
 * and emits one point per calendar day inside the requested window
 * (UTC). This makes it directly unit-testable and keeps the component
 * layer dependency-free.
 *
 * Counting rule (honest metric — owner-sealed 2026-12-24 correction):
 *   - One point per UTC calendar day in `[windowStartIso, windowEndIso]`.
 *   - A viewer is counted at MOST ONCE per creator per UTC day,
 *     regardless of how many of the creator's posts they watched that
 *     day. The dedup key is `(viewerUserId, utcDay)` within the
 *     creator's post set.
 *   - This is an AUDIENCE aggregate, NOT a sponsor-impression count.
 *     Sponsor impressions are a separate metric scoped to actual
 *     campaign-window page-views (see Batch E scope); do NOT display
 *     this aggregate on any sponsor-impression surface.
 *   - `lastAt` is ignored; repeat visits never inflate the count.
 */

// Minimal structural import — keeps this module pure and test-friendly.
export interface AggregatorFeedViewRow {
  readonly postId: string;
  readonly viewerUserId: string;
  readonly firstAt: string; // ISO8601
  readonly lastAt: string;  // ISO8601 (not used; present so callers can pass raw FeedView)
}

export interface DailyViewPoint {
  /** ISO calendar date, UTC. Format: YYYY-MM-DD. */
  readonly date: string;
  /** Count of FeedView rows whose `firstAt` falls on this UTC day AND
   *  whose `postId` is in the creator's post set. Zero when quiet. */
  readonly uniqueViews: number;
}

export interface AggregatorInput {
  readonly views: readonly AggregatorFeedViewRow[];
  /** All post ids owned by the creator. */
  readonly creatorPostIds: ReadonlySet<string>;
  /** Inclusive window start, ISO8601. Day-level UTC boundary used. */
  readonly windowStartIso: string;
  /** Inclusive window end, ISO8601. Day-level UTC boundary used. */
  readonly windowEndIso: string;
}

/**
 * Convert ISO timestamp → YYYY-MM-DD in UTC. Returns null for invalid
 * input so bad rows are dropped rather than throwing.
 */
export function toUtcDayKey(iso: string): string | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Produce the ordered list of UTC day-keys in `[start, end]`, inclusive. */
export function enumerateDayKeys(startIso: string, endIso: string): string[] {
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return [];
  // Normalise to UTC midnight so the loop is stable regardless of the
  // time-of-day in the input ISO strings.
  const start = Date.UTC(
    new Date(s).getUTCFullYear(),
    new Date(s).getUTCMonth(),
    new Date(s).getUTCDate(),
  );
  const end = Date.UTC(
    new Date(e).getUTCFullYear(),
    new Date(e).getUTCMonth(),
    new Date(e).getUTCDate(),
  );
  const out: string[] = [];
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

/**
 * Aggregate a creator's daily audience over the requested window.
 *
 * Deterministic output: the returned array has exactly one entry per
 * calendar day in `[windowStartIso, windowEndIso]`, in chronological
 * order, with zero-filled quiet days.
 */
export function aggregateDailyUniqueViews(input: AggregatorInput): DailyViewPoint[] {
  const days = enumerateDayKeys(input.windowStartIso, input.windowEndIso);
  if (days.length === 0) return [];

  // Pre-size zero-filled buckets so quiet days are preserved even when
  // the creator has no views that day.
  const bucketSets = new Map<string, Set<string>>();
  for (const key of days) bucketSets.set(key, new Set<string>());

  // Dedup: one viewer per (creator, UTC day). The creator scope is
  // enforced by the postId membership check — ALL rows contributing to
  // this aggregate belong to the creator's post set, so collapsing on
  // `viewerUserId` within a day is a creator-day dedup.
  for (const row of input.views) {
    if (!input.creatorPostIds.has(row.postId)) continue;
    const key = toUtcDayKey(row.firstAt);
    if (key === null) continue;
    const seen = bucketSets.get(key);
    if (!seen) continue;
    seen.add(row.viewerUserId);
  }

  return days.map((date) => ({
    date,
    uniqueViews: bucketSets.get(date)?.size ?? 0,
  }));
}
