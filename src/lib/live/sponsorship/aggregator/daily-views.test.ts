/**
 * NEX Live — aggregator unit tests.
 *
 * Pure function; no sidecar, no env var, no demo mode toggle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDailyUniqueViews,
  enumerateDayKeys,
  toUtcDayKey,
  type AggregatorFeedViewRow,
} from './daily-views.ts';

test('toUtcDayKey: returns YYYY-MM-DD in UTC', () => {
  assert.equal(toUtcDayKey('2026-12-20T00:00:00Z'), '2026-12-20');
  assert.equal(toUtcDayKey('2026-12-20T23:59:59Z'), '2026-12-20');
  assert.equal(toUtcDayKey('2026-12-21T00:00:00Z'), '2026-12-21');
});

test('toUtcDayKey: returns null for invalid input', () => {
  assert.equal(toUtcDayKey('not-a-date'), null);
  assert.equal(toUtcDayKey(''), null);
});

test('enumerateDayKeys: inclusive ordered chronological window', () => {
  const keys = enumerateDayKeys('2026-12-20T05:00:00Z', '2026-12-23T10:00:00Z');
  assert.deepEqual(keys, ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
});

test('enumerateDayKeys: single-day window returns one key', () => {
  const keys = enumerateDayKeys('2026-12-20T05:00:00Z', '2026-12-20T20:00:00Z');
  assert.deepEqual(keys, ['2026-12-20']);
});

test('enumerateDayKeys: inverted window returns empty', () => {
  const keys = enumerateDayKeys('2026-12-23T05:00:00Z', '2026-12-20T20:00:00Z');
  assert.deepEqual(keys, []);
});

test('aggregator: zero-fills quiet days', () => {
  const result = aggregateDailyUniqueViews({
    views: [],
    creatorPostIds: new Set(['p1']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-22T00:00:00Z',
  });
  assert.deepEqual(result, [
    { date: '2026-12-20', uniqueViews: 0 },
    { date: '2026-12-21', uniqueViews: 0 },
    { date: '2026-12-22', uniqueViews: 0 },
  ]);
});

test('aggregator: ignores views outside creator post set', () => {
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: '2026-12-20T12:00:00Z', lastAt: '2026-12-20T12:00:00Z' },
    { postId: 'OTHER', viewerUserId: 'u2', firstAt: '2026-12-20T12:00:00Z', lastAt: '2026-12-20T12:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-20T23:59:59Z',
  });
  assert.deepEqual(result, [{ date: '2026-12-20', uniqueViews: 1 }]);
});

test('aggregator: ignores views outside the window', () => {
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: '2026-12-19T23:00:00Z', lastAt: '2026-12-19T23:00:00Z' },
    { postId: 'p1', viewerUserId: 'u2', firstAt: '2026-12-20T12:00:00Z', lastAt: '2026-12-20T12:00:00Z' },
    { postId: 'p1', viewerUserId: 'u3', firstAt: '2026-12-21T00:00:00Z', lastAt: '2026-12-21T00:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-20T23:59:59Z',
  });
  assert.deepEqual(result, [{ date: '2026-12-20', uniqueViews: 1 }]);
});

test('aggregator: dedups viewer per creator per UTC day across all posts', () => {
  // Same viewer, same day, three different posts belonging to the creator.
  // Owner-sealed 2026-12-24: counted ONCE. The aggregate is an audience
  // metric — it is NOT a sponsor-impression count. Would-be inflation
  // (counting the same viewer three times) is explicitly rejected.
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: '2026-12-20T08:00:00Z', lastAt: '2026-12-20T08:00:00Z' },
    { postId: 'p2', viewerUserId: 'u1', firstAt: '2026-12-20T09:00:00Z', lastAt: '2026-12-20T09:00:00Z' },
    { postId: 'p3', viewerUserId: 'u1', firstAt: '2026-12-20T10:00:00Z', lastAt: '2026-12-20T10:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1', 'p2', 'p3']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-20T23:59:59Z',
  });
  assert.deepEqual(result, [{ date: '2026-12-20', uniqueViews: 1 }]);
});

test('aggregator: dedups but still separates distinct viewers same day', () => {
  // Three distinct viewers across multiple posts on the same day: three
  // unique viewers for the creator that day.
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: '2026-12-20T08:00:00Z', lastAt: '2026-12-20T08:00:00Z' },
    { postId: 'p2', viewerUserId: 'u1', firstAt: '2026-12-20T09:00:00Z', lastAt: '2026-12-20T09:00:00Z' },
    { postId: 'p2', viewerUserId: 'u2', firstAt: '2026-12-20T09:30:00Z', lastAt: '2026-12-20T09:30:00Z' },
    { postId: 'p3', viewerUserId: 'u3', firstAt: '2026-12-20T10:00:00Z', lastAt: '2026-12-20T10:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1', 'p2', 'p3']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-20T23:59:59Z',
  });
  assert.deepEqual(result, [{ date: '2026-12-20', uniqueViews: 3 }]);
});

test('aggregator: same viewer on two days counts once per day, not combined', () => {
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: '2026-12-20T08:00:00Z', lastAt: '2026-12-20T08:00:00Z' },
    { postId: 'p2', viewerUserId: 'u1', firstAt: '2026-12-21T08:00:00Z', lastAt: '2026-12-21T08:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1', 'p2']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-21T23:59:59Z',
  });
  assert.deepEqual(result, [
    { date: '2026-12-20', uniqueViews: 1 },
    { date: '2026-12-21', uniqueViews: 1 },
  ]);
});

test('aggregator: rejects invalid firstAt silently', () => {
  const views: AggregatorFeedViewRow[] = [
    { postId: 'p1', viewerUserId: 'u1', firstAt: 'bad', lastAt: '2026-12-20T12:00:00Z' },
    { postId: 'p1', viewerUserId: 'u2', firstAt: '2026-12-20T12:00:00Z', lastAt: '2026-12-20T12:00:00Z' },
  ];
  const result = aggregateDailyUniqueViews({
    views,
    creatorPostIds: new Set(['p1']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-20T23:59:59Z',
  });
  assert.deepEqual(result, [{ date: '2026-12-20', uniqueViews: 1 }]);
});

test('aggregator: honest zero — no fabricated projection', () => {
  const result = aggregateDailyUniqueViews({
    views: [],
    creatorPostIds: new Set(['p1']),
    windowStartIso: '2026-12-20T00:00:00Z',
    windowEndIso: '2026-12-26T00:00:00Z',
  });
  assert.equal(result.length, 7);
  for (const point of result) {
    assert.equal(point.uniqueViews, 0);
  }
});
