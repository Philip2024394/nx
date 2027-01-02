/**
 * NEX City — honest open/closed status.
 *
 * Owner-sealed doctrine (2027-01-01, v3):
 *   "Never manufacture opening hours." We ALWAYS default to Unknown —
 *   never to Open — when either the hours or the timezone is missing or
 *   malformed. The entrance badge has three states, not two.
 *
 * Why location-scoped: hours live on the `CityMerchantPlacement`, not
 * the business row, so a merchant with two streets can present honest
 * per-location hours. A user walking up to the Yogyakarta storefront
 * must see the Yogyakarta timezone, not the user's device timezone.
 *
 * Why Intl.DateTimeFormat: we need the merchant's local wall-clock
 * time without pulling in a tz library. `Intl` shipped with Node 20+
 * and every evergreen browser understands IANA ids.
 *
 * What we intentionally do NOT do:
 *   • We do not use getDay() against the visitor's device — that would
 *     put a Sydney visitor on the wrong weekday relative to London
 *     opening hours.
 *   • We do not invent minute-of-day comparisons across midnight in UTC.
 *     Wrap-midnight intervals are evaluated inside the merchant's
 *     local time.
 */

import type { OpeningHours } from './types.ts';

export type OpenStatus = 'open' | 'closed' | 'unknown';

const WEEKDAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/**
 * Compute the open/closed/unknown status for a placement's opening
 * hours in its own timezone.
 *
 * @param hours    The placement's openingHours record. Null → unknown.
 * @param timezone IANA id (e.g. 'Asia/Jakarta'). Null or invalid → unknown.
 * @param now      Defaults to `new Date()`; pass a fixed instant for tests.
 */
export function computeOpenStatus(
  hours: OpeningHours | null,
  timezone: string | null,
  now: Date = new Date(),
): OpenStatus {
  if (!hours || !timezone) return 'unknown';

  let parts: Intl.DateTimeFormatPart[];
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    parts = fmt.formatToParts(now);
  } catch {
    // Unknown IANA id — never silently substitute a fallback tz.
    return 'unknown';
  }

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = get('hour');
  const minute = get('minute');
  const weekdayLabel = get('weekday').toLowerCase();

  if (!year || !month || !day || !hour || !minute || !weekdayLabel) {
    return 'unknown';
  }
  // Intl can return "24" at midnight in some locales; clamp to "00".
  if (hour === '24') hour = '00';
  const isoDate = `${year}-${month}-${day}`;
  const hmNow = `${hour}:${minute}`;

  // Date overrides take precedence over weekly rules for that date.
  const override = hours.overrides?.find((o) => o.date === isoDate);
  if (override) {
    if (!override.intervals || override.intervals.length === 0) return 'closed';
    return override.intervals.some((i) => isTimeInInterval(hmNow, i.open, i.close))
      ? 'open'
      : 'closed';
  }

  const weekdayIndex = WEEKDAY_NAMES.indexOf(
    weekdayLabel as (typeof WEEKDAY_NAMES)[number],
  );
  if (weekdayIndex < 0) return 'unknown';

  const todaysRules = hours.weekly.filter((r) => r.weekday === weekdayIndex);
  if (todaysRules.length === 0) return 'closed';

  return todaysRules.some((r) => isTimeInInterval(hmNow, r.open, r.close))
    ? 'open'
    : 'closed';
}

/**
 * Returns true iff `hm` (HH:MM) falls inside `[open, close)` in the
 * merchant's local wall-clock time. Supports intervals that wrap
 * midnight — e.g. open=22:00, close=02:00 means "open from 22:00 to
 * 02:00 the next day".
 */
function isTimeInInterval(hm: string, open: string, close: string): boolean {
  if (!isHHMM(hm) || !isHHMM(open) || !isHHMM(close)) return false;
  if (open === close) return false; // degenerate — treat as closed.
  if (open < close) return hm >= open && hm < close;
  // Wraps midnight.
  return hm >= open || hm < close;
}

function isHHMM(s: string): boolean {
  return /^\d{2}:\d{2}$/.test(s);
}
