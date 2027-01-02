/**
 * NEX City — autosuggest source for the header search command bar.
 *
 * Sealed 2027-01-02 (owner directive: "the search bar for products
 * must be connected fully with users products that they upload to
 * their shops").
 *
 * Priority (honesty first):
 *   1. Real product hits — product names and keywords from approved
 *      placements in the current country, via `searchCityShops`. These
 *      are what the visitor is actually shopping, so they rank first.
 *   2. Real business hits — displayName matches from the same approved
 *      placements (surface the merchant even when no product name hit
 *      fires yet).
 *   3. District keyword fallback — CITY_DISTRICTS labels + the sealed
 *      DISTRICT_KEYWORDS table. These are the same entries the old
 *      static corpus used; they survive as a last-resort signal so a
 *      visitor typing "electronics" before any merchant has uploaded
 *      a product still sees a district entry point.
 *
 * Empty query ⇒ []. Queries with no matches ⇒ []. We never fabricate
 * suggestions — the doctrine (§4) forbids showing an "everything"
 * default.
 *
 * Deduplication: case-insensitive on `label`. Real hits always win a
 * duplicate collision so the static fallback can't shadow an actual
 * product.
 */
import {
  CITY_DISTRICTS,
  DISTRICT_KEYWORDS,
  getDistrictBySlug,
} from './districts.ts';
import { searchCityShops } from './product-search.ts';
import type { CommercialDestination } from '../commerce/eligibility.ts';

export type SuggestionKind = 'product' | 'business' | 'keyword' | 'district';

export interface CitySuggestion {
  /** Text the user sees + submits as `q`. */
  label: string;
  /** Where the suggestion came from. */
  kind: SuggestionKind;
  /** Short secondary label (business name, district name, etc.). */
  hint: string | null;
}

export interface CitySuggestOptions {
  /** ISO-2 country filter. Required so suggestions match the surface. */
  country?: string;
  /** Hard cap on returned suggestions. Default 8. */
  limit?: number;
  /**
   * Channel filter — forwarded to `searchCityShops` so the autosuggest
   * reflects the channel homepage the visitor is typing against. Null /
   * undefined = no channel gate (the search-box default).
   */
  channel?: CommercialDestination;
}

export async function listCitySuggestions(
  query: string,
  opts: CitySuggestOptions = {},
): Promise<CitySuggestion[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const limit = Math.max(1, Math.floor(opts.limit ?? 8));
  const out: CitySuggestion[] = [];
  const seen = new Set<string>();

  function push(s: CitySuggestion) {
    const key = s.label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(s);
  }

  // ─── 1 + 2. Real hits (product names, then business names) ────────
  const hits = await searchCityShops(query, {
    country: opts.country,
    limit: 12,
    channel: opts.channel,
  });
  for (const hit of hits) {
    if (out.length >= limit) break;
    // Products matched by the score engine come with their own name.
    // The first product per hit is the strongest match for the query.
    const topProduct = hit.matchingProducts[0];
    if (topProduct) {
      push({
        label: topProduct.name,
        kind: 'product',
        hint: hit.business?.displayName ?? null,
      });
    }
  }
  // Business names get a second sweep so a merchant whose product name
  // didn't match but whose displayName does still appears.
  for (const hit of hits) {
    if (out.length >= limit) break;
    const name = hit.business?.displayName;
    if (!name) continue;
    if (!name.toLowerCase().includes(q)) continue;
    push({ label: name, kind: 'business', hint: 'Shop' });
  }

  // ─── 3. District-keyword fallback ─────────────────────────────────
  if (out.length < limit) {
    for (const [slug, keywords] of Object.entries(DISTRICT_KEYWORDS)) {
      if (out.length >= limit) break;
      const district = getDistrictBySlug(slug);
      if (!district) continue;
      for (const k of keywords) {
        if (out.length >= limit) break;
        const l = k.toLowerCase();
        if (!l.includes(q)) continue;
        push({ label: k, kind: 'keyword', hint: district.label });
      }
    }
  }

  if (out.length < limit) {
    for (const d of CITY_DISTRICTS) {
      if (out.length >= limit) break;
      if (!d.label.toLowerCase().includes(q)) continue;
      push({ label: d.label, kind: 'district', hint: 'District' });
    }
  }

  return out;
}
