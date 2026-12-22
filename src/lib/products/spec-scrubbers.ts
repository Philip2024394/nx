// src/lib/products/spec-scrubbers.ts
//
// Consolidated public-page scrubbers · owner-authorised 2026-12-22
// (NEX Complete Product System Port mandate).
//
// LOAD-BEARING SECURITY CODE. The scrubber chain prevents wholesale,
// competitor-research, landed-cost and xrated-category keys from
// reaching buyers. Each individual scrubber is ported verbatim from
// the nexapp reference source; only the module layout is changed
// (consolidation into one file; import of WHOLESALE_SPEC_KEY from
// the local port of identity-wholesale-spec).
//
// Original nexapp provenance:
//   · stripWholesaleFromSpec             — src/lib/nex-native/catalogue/strip-wholesale.ts
//   · scrubCompetitorResearchFromSpec    — src/lib/nex-native/competitor-research/parse.ts
//   · scrubLandedCostFromSpec            — src/lib/nex-native/landed-cost/parse.ts
//   · scrubXratedCategoryFromSpec        — src/lib/nex-native/xrated-quality-gates/product-category.ts
//
// Each scrubber is PURE · no DB, no I/O, no React. Safe to import
// from server components, server actions, and unit tests.

import { WHOLESALE_SPEC_KEY } from "./catalogue/identity-wholesale-spec.ts";

// ─── Reserved admin-only keys ───────────────────────────────────────
//
// Co-located here (with their ORIGINAL exported names preserved) so
// the public-page scrub chain depends on this single file without
// pulling in competitor-research / landed-cost / xrated-quality-gates
// subtrees (which are out-of-scope for this port).

export const COMPETITOR_RESEARCH_SPEC_KEY = "__competitor_research" as const;
export const LANDED_COST_SPEC_KEY        = "__landed_cost"         as const;
export const XRATED_CATEGORY_SPEC_KEY    = "__xrated_category"     as const;

// ─── stripWholesaleFromSpec ─────────────────────────────────────────
//
// W9 regression · the server-boundary scrub for `__wholesale` must
// never leak trade pricing into the public retail product-detail
// client payload.
//
// Return a shallow-copied spec with the `__wholesale` key removed.
//
// · null/undefined input → null (idempotent).
// · Non-object spec → returned as null (no modification).
// · Object spec with no `__wholesale` key → structurally equal copy.
// · Object spec with `__wholesale` → new object without that key.

export function stripWholesaleFromSpec(
  spec: unknown,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  // Arrays should never be at this slot, but if they are, refuse to
  // return an array-shaped record · the caller uses record shape.
  if (Array.isArray(spec)) return null;
  const src = spec as Record<string, unknown>;
  // Omit the reserved wholesale key. Use rest-destructure so we don't
  // mutate the source object (server-component data flow expects
  // pure/frozen reads).
  const { [WHOLESALE_SPEC_KEY]: _omit, ...rest } = src;
  void _omit;
  return rest;
}

// ─── scrubCompetitorResearchFromSpec ────────────────────────────────
//
// Strip the admin-only competitor-research subkey before a spec object
// crosses to a public surface. Narrow: only removes
// `__competitor_research`. Returns a shallow clone — input never mutated.

export function scrubCompetitorResearchFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(COMPETITOR_RESEARCH_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === COMPETITOR_RESEARCH_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}

// ─── scrubLandedCostFromSpec ────────────────────────────────────────
//
// Strip the admin-only landed-cost subkey before a spec object
// crosses to a public surface. Narrow — only removes `__landed_cost`.

export function scrubLandedCostFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(LANDED_COST_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === LANDED_COST_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}

// ─── scrubXratedCategoryFromSpec ────────────────────────────────────
//
// Strip the admin-only category tag before a spec object crosses to a
// public surface. Chained with `scrubCompetitorResearchFromSpec` and
// `scrubLandedCostFromSpec` in the public product page.

export function scrubXratedCategoryFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(XRATED_CATEGORY_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === XRATED_CATEGORY_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}

// ─── scrubPublicSpec · composed chain ───────────────────────────────
//
// Apply all four scrubbers in sequence: wholesale → competitor-research
// → landed-cost → xrated-category. The order is historical (matches
// how the scrubbers were introduced in nexapp) and semantically
// commutative — every scrubber removes a disjoint key set.

export function scrubPublicSpec(spec: unknown): unknown {
  const a = stripWholesaleFromSpec(spec);
  if (a === null) return null;
  const b = scrubCompetitorResearchFromSpec(a);
  if (b === null) return null;
  const c = scrubLandedCostFromSpec(b);
  if (c === null) return null;
  const d = scrubXratedCategoryFromSpec(c);
  return d;
}
