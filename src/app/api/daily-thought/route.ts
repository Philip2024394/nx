/**
 * GET /api/daily-thought
 *
 * Returns today's NEX Daily Thought™ for the current viewer, along with
 * the viewer's state (opened? reactions?). Safe to call on every page
 * load — the response is a pure function of (today's date, viewer id)
 * and does NOT advance any state. Marking the thought as opened is a
 * separate POST /api/daily-thought/open call.
 *
 * Owner invariants (2026-12-20):
 *   - Exactly one thought per viewer per calendar day.
 *   - Refreshing or reloading the strip MUST NOT produce a different
 *     thought or re-advance state. This endpoint is a pure read.
 *   - The daily display state belongs to the VIEWER, not to any
 *     contact — hence the key below is `visitor.id`, not a contact id.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { pickThoughtForToday } from '@/lib/daily-thought/selection';
import { getViewerState } from '@/lib/daily-thought/store';
import { DAILY_THOUGHT_CATEGORY_LABELS } from '@/lib/daily-thought/catalog';

export async function GET() {
  const visitor = await getOrCreateVisitor();
  const { thought, isoDate } = pickThoughtForToday();
  const viewer = getViewerState(visitor.id, isoDate, thought.id);

  return NextResponse.json({
    thought: {
      id: thought.id,
      category: thought.category,
      categoryLabel: DAILY_THOUGHT_CATEGORY_LABELS[thought.category],
      title: thought.title,
      body: thought.body,
    },
    isoDate,
    viewer,
  });
}
