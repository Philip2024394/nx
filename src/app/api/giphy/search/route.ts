import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

/**
 * GET /api/giphy/search?q=...&limit=18&rating=pg
 *
 * Env-guarded Giphy proxy. The owner-sealed governance posture for
 * D:\nx explicitly refuses to invent API credentials, so this route
 * returns a honest 503 when `GIPHY_API_KEY` is not configured — the
 * client then renders a documented fallback ("Giphy unavailable").
 *
 * When the key IS configured the request is forwarded server-side so
 * the key never reaches the browser, and the response is trimmed to a
 * minimal shape (id / title / url / preview url + width/height) so the
 * client cannot be tricked into trusting unvetted Giphy fields.
 *
 * Rating defaults to `pg` so a reaction picker doesn't surface NSFW
 * content by accident. Query cap of 60 chars matches Giphy's own
 * practical limit.
 */
const ALLOWED_RATINGS = new Set(['g', 'pg', 'pg-13', 'r']);

export async function GET(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const key = process.env.GIPHY_API_KEY;
  if (!key) {
    // Documented, honest fallback — the picker UI surfaces this to the
    // user instead of guessing with a public demo key.
    return NextResponse.json(
      {
        error: 'giphy_unconfigured',
        detail: 'GIPHY_API_KEY is not set in the server environment. Giphy search is unavailable.',
      },
      { status: 503 },
    );
  }

  const visitor = await getOrCreateVisitor();
  if (!allow(`giphy:${visitor.id}`, 30, 60_000)) return bad('rate_limited', 429);

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  const limitParam = Number(url.searchParams.get('limit') ?? '18');
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(24, Math.floor(limitParam))) : 18;
  const rating = (url.searchParams.get('rating') ?? 'pg').toLowerCase();
  if (!ALLOWED_RATINGS.has(rating)) return bad('invalid_rating');

  const endpoint = q
    ? new URL('https://api.giphy.com/v1/gifs/search')
    : new URL('https://api.giphy.com/v1/gifs/trending');
  endpoint.searchParams.set('api_key', key);
  endpoint.searchParams.set('limit', String(limit));
  endpoint.searchParams.set('rating', rating);
  if (q) endpoint.searchParams.set('q', q);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint.toString(), { cache: 'no-store' });
  } catch (err) {
    return NextResponse.json(
      { error: 'giphy_upstream_error', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    );
  }
  if (!upstream.ok) {
    return NextResponse.json(
      { error: 'giphy_upstream_status', status: upstream.status },
      { status: 502 },
    );
  }
  let payload: unknown;
  try { payload = await upstream.json(); } catch { return bad('giphy_upstream_invalid', 502); }
  const raw = (payload as { data?: unknown[] }).data ?? [];
  const results = raw
    .filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null)
    .map((r) => {
      const images = (r.images as Record<string, Record<string, string>> | undefined) ?? {};
      const fixed = images['fixed_height'] ?? {};
      const preview = images['fixed_height_small'] ?? fixed;
      return {
        id: String(r.id ?? ''),
        title: typeof r.title === 'string' ? r.title.slice(0, 120) : '',
        url: String(fixed.url ?? ''),
        width: Number(fixed.width ?? 0),
        height: Number(fixed.height ?? 0),
        previewUrl: String(preview.url ?? fixed.url ?? ''),
      };
    })
    .filter((r) => r.id && r.url);

  return NextResponse.json({ results, q, rating, limit });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
