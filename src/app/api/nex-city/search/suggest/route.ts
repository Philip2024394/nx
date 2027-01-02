/**
 * GET /api/nex-city/search/suggest?q=…&country=XX
 *
 * Sealed 2027-01-02 (owner directive: "the search bar for products
 * must be connected fully with users products that they upload").
 *
 * Returns the real autosuggest list used by CitySearchCommandBar:
 * product-name hits first, then business-name hits, then the static
 * district-keyword fallback. Every entry is a thing a real shopper
 * could click through to.
 *
 * Input:
 *   • q       — free-text query (required). Under 2 chars ⇒ [].
 *   • country — optional ISO-2. When absent, the handler falls back
 *               to the `nex_city_country` cookie; when that's absent
 *               too, to DEFAULT_CITY_COUNTRY. This keeps the suggest
 *               endpoint in lockstep with the visible header filter.
 *
 * Shape: { q, country, suggestions: CitySuggestion[] }
 *
 * No auth — the catalogue surfaced here is already public, and the
 * endpoint honours the same `approvedOnly` gate as the rendered list.
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  CITY_COUNTRY_COOKIE,
  resolveCityCountry,
} from '@/lib/nex-city/country';
import { listCitySuggestions } from '@/lib/nex-city/suggest';
import type { CommercialDestination } from '@/lib/commerce/eligibility';

/**
 * Canonicalise a `channel` query param into a `CommercialDestination`
 * or null. We accept only the three marketplace channels exposed by the
 * home-page tiles; unknown values (and the geo-only `find-local`) fall
 * back to null so the suggest endpoint returns the unfiltered universe.
 */
function parseChannel(raw: string | null): CommercialDestination | null {
  switch (raw) {
    case 'retail':
    case 'wholesale':
    case 'source':
      return raw;
    default:
      return null;
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim();
  const countryParam = url.searchParams.get('country');
  const channel = parseChannel(url.searchParams.get('channel'));
  const cookieStore = await cookies();
  const country = resolveCityCountry(
    countryParam ?? undefined,
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );

  if (!q) {
    return NextResponse.json(
      { q, country, channel, suggestions: [] },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  const suggestions = await listCitySuggestions(q, {
    country,
    channel: channel ?? undefined,
  });
  return NextResponse.json(
    { q, country, channel, suggestions },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
