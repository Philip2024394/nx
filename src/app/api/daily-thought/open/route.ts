/**
 * POST /api/daily-thought/open
 *
 * Mark today's NEX Daily Thought™ as opened by the current viewer.
 * Idempotent: calling multiple times keeps `opened: true` and does not
 * alter `firstSeenAt` or reactions. The response body matches
 * GET /api/daily-thought so the client can swap state in place.
 *
 * CSRF: same-origin check applied (state-changing endpoint).
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { pickThoughtForToday } from '@/lib/daily-thought/selection';
import { markOpened } from '@/lib/daily-thought/store';
import { DAILY_THOUGHT_CATEGORY_LABELS } from '@/lib/daily-thought/catalog';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const visitor = await getOrCreateVisitor();
  const { thought, isoDate } = pickThoughtForToday();
  const viewer = markOpened(visitor.id, isoDate, thought.id);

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
