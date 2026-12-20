/**
 * POST /api/daily-thought/react
 *
 * Toggle a reaction on today's thought.
 * Body: `{ reaction: 'heart' | 'smile' }`
 *
 * Idempotent in the toggle sense — calling with the same reaction
 * returns the viewer to the previous state (reaction off). Share is
 * intentionally NOT a persisted reaction; it is a client-side action
 * (Web Share API or clipboard fallback) and does not round-trip here.
 *
 * Owner invariant (2026-12-20): "Do not turn this into a social feed."
 * Only two persisted reactions exist. No comments, no @mentions, no
 * aggregate counters. The reaction state is private to the viewer.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { pickThoughtForToday } from '@/lib/daily-thought/selection';
import { toggleReaction, DAILY_THOUGHT_REACTIONS } from '@/lib/daily-thought/store';
import { DAILY_THOUGHT_CATEGORY_LABELS } from '@/lib/daily-thought/catalog';

const BodySchema = z.object({
  reaction: z.enum(DAILY_THOUGHT_REACTIONS as unknown as [string, ...string[]]),
});

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const visitor = await getOrCreateVisitor();
  const { thought, isoDate } = pickThoughtForToday();
  // The narrowed enum ensures only valid reactions hit the store, but
  // the Zod → store boundary still benefits from a runtime guard.
  const reaction = parsed.data.reaction as 'heart' | 'smile';
  const viewer = toggleReaction(visitor.id, isoDate, thought.id, reaction);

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
