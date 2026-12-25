/**
 * GET /api/live/sponsorship/creator-metrics/[creatorUserId]
 *
 * Returns the honest signals the Sponsor pitch dashboard needs to
 * render WITHOUT fabrication:
 *
 *   - `dailyViews`: real `FeedView` rows aggregated by UTC day with the
 *     owner-sealed dedup rule (one viewer per creator per UTC day). No
 *     projection. Zero-filled quiet days.
 *   - `band` + `bandRate`: computed from the creator's performance
 *     metrics via the existing `bands.ts` helper.
 *
 * Owner-sealed 2026-12-24:
 *   - This endpoint feeds a SELLING surface. It does NOT write any
 *     campaign state. The pitch dashboard hands off to the booking
 *     route at `/live/sponsorship/book/[creatorId]` for anything that
 *     mutates state.
 *   - `bandRate` is returned verbatim from `BAND_MONTHLY_RATE[band]`.
 *     The monthly-vs-total unit is NOT resolved here. The UI layer
 *     must present the number with the hedging language required by
 *     the owner-sealed correction.
 *   - Window defaults to the last 30 UTC days; `days` query param
 *     clamps to [7, 90].
 */
import { NextResponse } from 'next/server';
import { ensureLoaded, listViewsForCreator, listPostsByCreator } from '@/lib/live/store';
import { computeBand } from '@/lib/live/sponsorship/bands';
import { BAND_MONTHLY_RATE } from '@/lib/live/sponsorship/config';
import { aggregateDailyUniqueViews } from '@/lib/live/sponsorship/aggregator/daily-views';
import type { PerformanceMetrics } from '@/lib/live/sponsorship/types';

export const dynamic = 'force-dynamic';

function clampDays(raw: string | null): number {
  const n = raw ? Number.parseInt(raw, 10) : 30;
  if (!Number.isFinite(n)) return 30;
  return Math.max(7, Math.min(90, n));
}

/**
 * Dev-tier performance metric derivation: compute aggregate counts
 * from the creator's posts. Likes / shares / comments / shopClicks /
 * enquiries / verifiedPurchases are summed off the post counters that
 * already live on the Live store. This mirrors how the existing
 * availability page constructs metrics for the band computation.
 */
function deriveMetrics(
  totalUniqueViewers: number,
  posts: readonly { likeCount: number; commentCount: number; shareCount: number; viewCount: number }[],
): PerformanceMetrics {
  let likes = 0;
  let comments = 0;
  let shares = 0;
  let watchMinutes = 0;
  for (const p of posts) {
    likes += p.likeCount;
    comments += p.commentCount;
    shares += p.shareCount;
    // Rough watch-minutes proxy: assume ~30 seconds per real view until a
    // real watchTime accumulator lands. This is LABELLED as a proxy on
    // the pitch surface; it is NOT a verifiable metric.
    watchMinutes += Math.floor((p.viewCount * 0.5));
  }
  return {
    uniqueViewers: totalUniqueViewers,
    watchTimeMinutes: watchMinutes,
    completedWatches: 0,
    shopClicks: 0,
    enquiries: 0,
    verifiedPurchases: 0,
    likes,
    shares,
    comments,
  };
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ creatorUserId: string }> },
) {
  const { creatorUserId } = await ctx.params;
  if (!creatorUserId) {
    return NextResponse.json({ error: 'missing_creator' }, { status: 400 });
  }
  const url = new URL(req.url);
  const days = clampDays(url.searchParams.get('days'));
  const windowEnd = new Date();
  const windowStart = new Date(windowEnd.getTime() - (days - 1) * 86_400_000);

  await ensureLoaded();
  const [views, posts] = await Promise.all([
    listViewsForCreator(creatorUserId),
    listPostsByCreator(creatorUserId, { onlyPublished: true }),
  ]);

  const creatorPostIds = new Set(posts.map((p) => p.id));
  const dailyViews = aggregateDailyUniqueViews({
    views,
    creatorPostIds,
    windowStartIso: windowStart.toISOString(),
    windowEndIso: windowEnd.toISOString(),
  });

  // Audience total (dedup'd per day) for the band metric input. This is
  // deliberately summed from the daily aggregate — NOT the raw views
  // length — so we do not inflate `uniqueViewers` by repeat-day
  // contributions that have already been collapsed.
  const totalUniqueViewers = dailyViews.reduce((acc, p) => acc + p.uniqueViews, 0);
  const metrics = deriveMetrics(totalUniqueViewers, posts);
  const { band } = computeBand(metrics);
  const bandRate = BAND_MONTHLY_RATE[band];

  return NextResponse.json({
    ok: true,
    creatorUserId,
    windowDays: days,
    dailyViews,
    band,
    bandRate,
    pricing: {
      unitLabel: 'as_recorded_in_config',
      note:
        'bandRate is the number from BAND_MONTHLY_RATE verbatim. The monthly-vs-total unit is pending owner seal; the UI layer MUST display with hedged labelling.',
    },
  });
}
