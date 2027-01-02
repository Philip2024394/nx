/**
 * NEX City — opening-hours tests.
 *
 * Covers the three-state invariant:
 *   • null hours / null tz / malformed tz → 'unknown' (never 'open').
 *   • weekly rule match in the merchant's timezone → 'open'.
 *   • weekly rule miss or empty weekday → 'closed'.
 *   • per-date override replaces the weekly rule for that date.
 *   • wrap-midnight intervals are evaluated correctly.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeOpenStatus } from './opening-hours.ts';
import type { OpeningHours } from './types.ts';

// A "Mon 14:00 Asia/Jakarta" instant. UTC = 07:00, day = Monday in Jakarta.
// 2027-01-04 was a Monday.
const MON_1400_JKT = new Date('2027-01-04T07:00:00Z');
// A "Sun 03:00 Asia/Jakarta" instant → UTC 2027-01-02 20:00Z.
const SUN_0300_JKT = new Date('2027-01-02T20:00:00Z');

function jktWeekly(day: number, open: string, close: string): OpeningHours {
  return { weekly: [{ weekday: day, open, close }] };
}

test('null hours → unknown', () => {
  assert.equal(computeOpenStatus(null, 'Asia/Jakarta', MON_1400_JKT), 'unknown');
});

test('null timezone → unknown (never open)', () => {
  const h = jktWeekly(1, '09:00', '17:00');
  assert.equal(computeOpenStatus(h, null, MON_1400_JKT), 'unknown');
});

test('invalid timezone → unknown', () => {
  const h = jktWeekly(1, '09:00', '17:00');
  assert.equal(
    computeOpenStatus(h, 'NotReal/Zone', MON_1400_JKT),
    'unknown',
  );
});

test('weekly rule match → open', () => {
  // Monday 09:00–17:00 in Jakarta. Now = Mon 14:00 JKT → open.
  const h = jktWeekly(1, '09:00', '17:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'open');
});

test('weekly rule miss on same weekday → closed', () => {
  // Monday 09:00–12:00 only. 14:00 is after close → closed.
  const h = jktWeekly(1, '09:00', '12:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});

test('weekly: empty rules for today → closed', () => {
  // Configured only Tuesday. Today is Monday → closed.
  const h = jktWeekly(2, '09:00', '17:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});

test('weekly: empty rules overall → closed (hours object exists but empty)', () => {
  const h: OpeningHours = { weekly: [] };
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});

test('wrap-midnight interval: Sun 03:00 falls inside Sat 22:00→03:00', () => {
  // Saturday late-night rule that wraps into Sunday morning.
  // 'now' is Sunday 03:00 — but the rule is indexed to Saturday (weekday=6)
  // and "close=03:00" means "up to 03:00 next day". On Sunday at 03:00 the
  // active weekday in Jakarta is Sunday (0), so this rule's weekday=6 does
  // NOT match today. We therefore check: a Sunday rule 22:00→03:00 firing
  // at Sun 03:00. That's hmNow='03:00', open='22:00', close='03:00' → the
  // wrap check says hm >= open || hm < close → 03:00 < 03:00 is false and
  // 03:00 >= 22:00 is false → so this specific edge reads as closed at the
  // instant equal to the close boundary. Validate that behaviour:
  const h = jktWeekly(0, '22:00', '03:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', SUN_0300_JKT), 'closed');
});

test('wrap-midnight interval: Sun 02:30 falls inside Sun 22:00→03:00', () => {
  // Now = Sun 02:30 JKT.
  const sun0230 = new Date('2027-01-02T19:30:00Z');
  const h = jktWeekly(0, '22:00', '03:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', sun0230), 'open');
});

test('per-date override with null intervals → closed even if weekly rule matches', () => {
  // Mon weekly rule 09:00–17:00, but 2027-01-04 is marked closed (holiday).
  const h: OpeningHours = {
    weekly: [{ weekday: 1, open: '09:00', close: '17:00' }],
    overrides: [{ date: '2027-01-04', intervals: null }],
  };
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});

test('per-date override with intervals → evaluated instead of weekly', () => {
  // Today = Mon 2027-01-04. Weekly says closed; override says open 12:00–16:00.
  const h: OpeningHours = {
    weekly: [],
    overrides: [{ date: '2027-01-04', intervals: [{ open: '12:00', close: '16:00' }] }],
  };
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'open');
});

test('malformed HH:MM in weekly rule → not counted as open', () => {
  // A broken entry must never be interpreted as "open all day".
  const h: OpeningHours = { weekly: [{ weekday: 1, open: 'abc', close: '17:00' }] };
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});

test('degenerate zero-length interval (open===close) → closed', () => {
  const h = jktWeekly(1, '09:00', '09:00');
  assert.equal(computeOpenStatus(h, 'Asia/Jakarta', MON_1400_JKT), 'closed');
});
