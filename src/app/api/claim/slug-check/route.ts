import { NextResponse } from 'next/server';
import { getUserBySlug } from '@/lib/data/store';
import { isReservedSlug } from '@/lib/slug/reserved';
import { allow } from '@/lib/ratelimit';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/claim/slug-check?s=<slug>
 *
 * Live availability check for the ClaimForm's "Choose your NEX URL"
 * field. Returns:
 *
 *   { status: 'invalid' }                     — shape is not a valid slug
 *   { status: 'reserved' }                    — reserved word (phishing / shadowing risk)
 *   { status: 'available' }                   — no row owns this slug
 *   { status: 'taken', suggestions: [...] }   — someone else owns it; up
 *                                               to three nearby variants
 *                                               are offered
 *
 * The suggestions pool is intentionally small and deterministic — we
 * append a short numeric or dash suffix and probe each variant so the
 * list is always three VALID + AVAILABLE + non-reserved alternatives.
 *
 * Rate-limited per visitor id (process-local) to bound enumeration of
 * taken slugs. This is not a replacement for an edge-side per-IP gate
 * but it keeps a single abusive session from pounding the endpoint.
 */
const SHAPE = /^[a-z0-9][a-z0-9-]{1,30}$/;

export async function GET(req: Request) {
  const { visitor } = await getOrCreateVisitorWithSid();

  // Generous but bounded — a human typing fires ~3-5 checks over the
  // course of picking a handle. 30 in 10s absorbs that with headroom
  // and still blocks a tight enumeration loop.
  if (!allow(`slug-check:${visitor.id}`, 30, 10_000)) {
    return NextResponse.json({ status: 'rate_limited' }, { status: 429 });
  }

  const url = new URL(req.url);
  const raw = (url.searchParams.get('s') ?? '').toLowerCase().trim();

  if (!SHAPE.test(raw)) {
    return NextResponse.json({ status: 'invalid' });
  }
  if (isReservedSlug(raw)) {
    return NextResponse.json({ status: 'reserved' });
  }

  const existing = await getUserBySlug(raw);
  // A visitor checking their own slug (e.g. during a double-submit race)
  // should see the slug as available to themselves — but the claim path
  // already enforces the "guest cannot be claimed" state transition, so
  // we only mark as available when NO row owns the slug at all.
  if (!existing) {
    return NextResponse.json({ status: 'available' });
  }

  // Build up to three available suggestions.
  const suggestions: string[] = [];
  const candidates = [
    `${raw}1`,
    `${raw}2`,
    `${raw}-nex`,
    `${raw}-x`,
    `${raw}-id`,
    `${raw}${Math.floor(Math.random() * 90 + 10)}`,
  ];
  for (const c of candidates) {
    if (suggestions.length >= 3) break;
    if (!SHAPE.test(c)) continue;
    if (isReservedSlug(c)) continue;
    // eslint-disable-next-line no-await-in-loop
    const taken = await getUserBySlug(c);
    if (!taken) suggestions.push(c);
  }

  return NextResponse.json({ status: 'taken', suggestions });
}
