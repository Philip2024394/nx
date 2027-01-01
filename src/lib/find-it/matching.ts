/**
 * NEX Find It — shared matching engine.
 *
 * Owner-sealed 2027-01-01. One matcher, many content types.
 * Honesty posture (§3/§5):
 *   • Never sends every request to every business.
 *   • Never fabricates a match — a candidate without a scorable reason
 *     is dropped, not "broad-matched" silently.
 *   • Exact matches and alternatives are surfaced separately so the
 *     customer disclosure UI can explain why each seller saw their
 *     request.
 *   • Country filter hard-gates when the customer asked for same
 *     country only.
 *   • Respects visibility.acceptBroaderMatches — when false, drops the
 *     alternative bucket entirely.
 */

import type {
  FindItCustomDetail,
  FindItDetail,
  FindItDigitalDetail,
  FindItFoodDetail,
  FindItMatch,
  FindItProductDetail,
  FindItRequest,
  FindItServiceDetail,
  FindItWholesaleDetail,
} from './types';
import type { FindItCatalogueAdapter } from './adapters';

/** Four commercial destinations, re-exported for the adapter layer. */
export type CommercialDestination =
  | 'retail'
  | 'wholesale'
  | 'source'
  | 'find-local';

/**
 * Catalogue-neutral candidate. Adapters build these from whatever
 * authoritative record they read.
 */
export interface FindItCandidate {
  source:
    | 'sample2_product'
    | 'menu_item'
    | 'service_listing'
    | 'digital_listing';
  id: string;
  businessRef: string;
  title: string;
  description: string;
  country: string | null;
  priceMinor: number | null;
  currency: string | null;
  departmentId?: string;
  categoryId?: string;
  attributes: Record<string, unknown>;
  /** Opaque back-reference used by UI to deep-link to the real listing. */
  raw: unknown;
}

/** Per-candidate outcome — either passes or is dropped with a reason. */
interface Scored {
  candidate: FindItCandidate;
  score: number;
  reason: string;
  kind: 'exact' | 'alternative';
}

export interface MatchOptions {
  /** Upper bound on the match list returned. Default 25. */
  limit?: number;
  /** Clock override, used by tests. */
  now?: () => Date;
}

/**
 * Match a request against all adapters and return ordered FindItMatch
 * records. The caller is responsible for persisting them — this
 * function is pure.
 */
export function matchRequest(
  request: FindItRequest,
  adapters: FindItCatalogueAdapter[],
  options: MatchOptions = {},
): FindItMatch[] {
  const limit = options.limit ?? 25;
  const now = (options.now ?? (() => new Date()))().toISOString();
  const { detail, visibility, country } = request;

  const scored: Scored[] = [];
  for (const adapter of adapters) {
    for (const candidate of adapter.list(detail)) {
      // Country gate (hard) — applied before scoring.
      if (visibility.sameCountryOnly && candidate.country && candidate.country !== country) {
        continue;
      }
      const result = scoreCandidate(detail, candidate);
      if (result === null) continue;
      if (result.kind === 'alternative' && !visibility.acceptBroaderMatches) {
        continue;
      }
      scored.push({ candidate, ...result });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    // Stable tie-break on businessRef so tests are deterministic.
    return a.candidate.businessRef.localeCompare(b.candidate.businessRef);
  });

  return scored.slice(0, limit).map((s, index) => ({
    id: `match_${request.id}_${index}`,
    requestId: request.id,
    businessRef: s.candidate.businessRef,
    reason: s.reason,
    score: s.score,
    createdAt: now,
    kind: s.kind,
  }));
}

/**
 * Per-kind scoring. Returns `null` when the candidate has no scorable
 * signal for this request — never a zero-score "alternative" fallback
 * because that would guarantee spam to unrelated businesses (doctrine).
 */
function scoreCandidate(
  detail: FindItDetail,
  candidate: FindItCandidate,
): { score: number; reason: string; kind: 'exact' | 'alternative' } | null {
  switch (detail.kind) {
    case 'product':
      return scoreProduct(detail, candidate);
    case 'wholesale':
      return scoreWholesale(detail, candidate);
    case 'custom':
      return scoreCustom(detail, candidate);
    case 'food':
      return scoreFood(detail, candidate);
    case 'service':
      return scoreService(detail, candidate);
    case 'digital':
      return scoreDigital(detail, candidate);
  }
}

/* ─── Product / wholesale / custom — share catalogue attributes ─── */

function scoreProduct(
  detail: FindItProductDetail,
  candidate: FindItCandidate,
) {
  if (candidate.source !== 'sample2_product') return null;
  let score = 0;
  const reasons: string[] = [];
  if (detail.departmentId && candidate.departmentId === detail.departmentId) {
    score += 0.5;
    reasons.push('department match');
  }
  if (detail.categoryId && candidate.categoryId === detail.categoryId) {
    score += 0.3;
    reasons.push('sub-category match');
  }
  const itemScore = textMatchScore(
    detail.item,
    `${candidate.title} ${candidate.description}`,
  );
  score += itemScore * 0.2;
  if (itemScore > 0) reasons.push('name or description overlap');
  if (score <= 0) return null;
  // Below the exact-match threshold we surface as alternative only.
  const kind: 'exact' | 'alternative' = score >= 0.5 ? 'exact' : 'alternative';
  return { score, reason: reasons.join(', '), kind };
}

function scoreWholesale(
  detail: FindItWholesaleDetail,
  candidate: FindItCandidate,
) {
  if (candidate.source !== 'sample2_product') return null;
  let score = 0;
  const reasons: string[] = ['offers wholesale'];
  // Adapter has already gated on wholesale eligibility — +0.6 floor.
  score += 0.6;
  if (detail.departmentId && candidate.departmentId === detail.departmentId) {
    score += 0.3;
    reasons.push('department match');
  }
  const itemScore = textMatchScore(
    detail.item,
    `${candidate.title} ${candidate.description}`,
  );
  score += itemScore * 0.2;
  if (itemScore > 0) reasons.push('name overlap');
  return { score, reason: reasons.join(', '), kind: 'exact' as const };
}

function scoreCustom(
  detail: FindItCustomDetail,
  candidate: FindItCandidate,
) {
  if (candidate.source !== 'sample2_product') return null;
  // Custom / private-label requests use item + materials as the signal.
  const haystack = `${candidate.title} ${candidate.description}`;
  let score = 0.4; // destination-eligibility floor (source destination)
  const reasons: string[] = ['offers private label or dropshipping'];
  const itemScore = textMatchScore(detail.item, haystack);
  score += itemScore * 0.3;
  if (itemScore > 0) reasons.push('item overlap');
  for (const m of detail.materials) {
    if (m && haystack.toLowerCase().includes(m.toLowerCase())) {
      score += 0.1;
      reasons.push(`mentions ${m}`);
    }
  }
  return {
    score,
    reason: reasons.join(', '),
    kind: score >= 0.5 ? ('exact' as const) : ('alternative' as const),
  };
}

/* ─── Food / service / digital — only score when adapter is live ── */

function scoreFood(
  detail: FindItFoodDetail,
  candidate: FindItCandidate,
) {
  // The menu adapter is unwired today — it returns []. Any candidate
  // reaching here is a real menu item (future). We still write the
  // scorer so the wiring is a one-line swap.
  if (candidate.source !== 'menu_item') return null;
  const haystack = `${candidate.title} ${candidate.description}`;
  let score = 0;
  const reasons: string[] = [];
  const dishScore = textMatchScore(detail.dish, haystack);
  score += dishScore * 0.5;
  if (dishScore > 0) reasons.push('dish overlap');
  if (detail.cuisine) {
    const cuisineScore = textMatchScore(detail.cuisine, haystack);
    score += cuisineScore * 0.25;
    if (cuisineScore > 0) reasons.push('cuisine overlap');
  }
  for (const d of detail.dietary) {
    if (haystack.toLowerCase().includes(d.toLowerCase())) {
      score += 0.1;
      reasons.push(`serves ${d}`);
    }
  }
  if (score <= 0) return null;
  return {
    score,
    reason: reasons.join(', '),
    kind: score >= 0.4 ? ('exact' as const) : ('alternative' as const),
  };
}

function scoreService(
  detail: FindItServiceDetail,
  candidate: FindItCandidate,
) {
  if (candidate.source !== 'service_listing') return null;
  const haystack = `${candidate.title} ${candidate.description}`;
  let score = 0;
  const reasons: string[] = [];
  const svcScore = textMatchScore(detail.service, haystack);
  score += svcScore * 0.6;
  if (svcScore > 0) reasons.push('service overlap');
  if (detail.categoryId && candidate.categoryId === detail.categoryId) {
    score += 0.3;
    reasons.push('sub-category match');
  }
  if (score <= 0) return null;
  return {
    score,
    reason: reasons.join(', '),
    kind: score >= 0.5 ? ('exact' as const) : ('alternative' as const),
  };
}

function scoreDigital(
  detail: FindItDigitalDetail,
  candidate: FindItCandidate,
) {
  if (candidate.source !== 'digital_listing') return null;
  const haystack = `${candidate.title} ${candidate.description}`;
  let score = 0;
  const reasons: string[] = [];
  const titleScore = textMatchScore(detail.title, haystack);
  score += titleScore * 0.5;
  if (titleScore > 0) reasons.push('title overlap');
  if (detail.topic) {
    const topicScore = textMatchScore(detail.topic, haystack);
    score += topicScore * 0.3;
    if (topicScore > 0) reasons.push('topic overlap');
  }
  if (score <= 0) return null;
  return {
    score,
    reason: reasons.join(', '),
    kind: score >= 0.4 ? ('exact' as const) : ('alternative' as const),
  };
}

/* ─── Text overlap — cheap bag-of-words Jaccard ────────────────── */

export function textMatchScore(query: string, haystack: string): number {
  const q = tokenise(query);
  const h = tokenise(haystack);
  if (q.size === 0 || h.size === 0) return 0;
  let overlap = 0;
  for (const t of q) if (h.has(t)) overlap++;
  return overlap / q.size;
}

function tokenise(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );
}
