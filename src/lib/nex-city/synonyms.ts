/**
 * NEX City — sealed synonym table for homepage product search.
 *
 * Deliberately small and hand-curated rather than algorithmic. We want
 * to catch obvious term-variant misses (scaffolders/scaffolding,
 * belts/belt) without turning every search into a thesaurus expansion
 * that smuggles in unrelated listings.
 *
 * Each row is an equivalence group: typing any term in the group causes
 * the search to also match the other terms in that group. Terms are
 * compared case-insensitively. Add groups carefully — the city's
 * discoverability depends on the small businesses inside it, so we MUST
 * NOT let a popular search like "belts" silently swallow an unrelated
 * category like "bats".
 */

const RAW: ReadonlyArray<ReadonlyArray<string>> = [
  ['scaffolder', 'scaffolders', 'scaffolding', 'scaffold'],
  ['belt', 'belts', 'harness', 'harnesses'],
  ['tool', 'tools', 'equipment', 'gear'],
  ['construction', 'builder', 'builders', 'site'],
  ['boot', 'boots', 'footwear', 'shoe', 'shoes'],
  ['shop', 'shops', 'store', 'stores', 'retailer', 'retail'],
];

const TABLE: ReadonlyMap<string, ReadonlyArray<string>> = (() => {
  const m = new Map<string, ReadonlyArray<string>>();
  for (const group of RAW) {
    for (const term of group) m.set(term.toLowerCase(), group);
  }
  return m;
})();

/**
 * Return the equivalence group for a term, or `[term]` if the term is
 * not in the sealed table. Input is trimmed + lowercased.
 */
export function expandSynonyms(term: string): ReadonlyArray<string> {
  const t = term.toLowerCase().trim();
  if (!t) return [];
  const group = TABLE.get(t);
  return group ?? [t];
}

/**
 * Tokenise a user's search query into lowercased non-empty terms.
 * Punctuation is split but not stripped from the middle of compound
 * words (hyphenated terms split into parts so "heavy-duty" matches
 * both "heavy" and "duty").
 */
export function tokeniseQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/**
 * Expand a whole query into the union of its per-token synonym sets.
 * Preserves insertion order so the first token's group ranks first in
 * downstream keyword scorers.
 */
export function expandQuery(query: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of tokeniseQuery(query)) {
    for (const synonym of expandSynonyms(token)) {
      const s = synonym.toLowerCase();
      if (!seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
  }
  return out;
}
