/**
 * NEX City — Option B classifier for product ↔ merchant category
 * mismatches. Sealed 2027-01-02 (owner directive: warn merchants when
 * a product's classification conflicts with their registered business
 * category, allow legitimate exceptions, do not automatically block
 * product publication, route repeated/suspicious mismatches to HQ).
 *
 * This module is pure. No I/O, no dates, no side effects. Safe to call
 * from both server (API save path) and client (ProductEditor banner).
 *
 * Doctrine:
 *   • Matching is by sealed taxonomy id only — never by keyword.
 *   • Unknown → not a mismatch. A merchant without a
 *     `businessCategory` has not claimed a primary; any product is
 *     permissible until they set one.
 *   • A product without sealed ids (legacy row) is not a mismatch —
 *     the check can't fire on data that doesn't exist yet.
 *   • A product may match either at the sub-category level (exact
 *     `categoryId`) or at the department level (its `departmentId`
 *     contains the merchant's category); both count as aligned.
 *   • Nothing here grants or revokes publication. The classifier emits
 *     a level; the UI and recorder decide what to do with it.
 */
import {
  DEPARTMENTS,
  type DepartmentId,
} from '../products/catalogue/departments.ts';

/**
 *   • `none`   — aligned, or the check cannot fire (unknown inputs).
 *   • `warn`   — mismatch detected; the merchant must confirm it is
 *                intentional via the exception checkbox before save.
 *   • `review` — mismatch detected AND the merchant has repeated
 *                mismatches; HQ should see the row. NOT a block — the
 *                product still publishes. Upgrade decided by the
 *                recorder, not this function (this function returns
 *                'warn' for any mismatch; the recorder combines with
 *                the prior-count to decide 'review').
 */
export type MismatchLevel = 'none' | 'warn' | 'review';

/** One-off check for a single product classification. */
export function classifyMismatch(input: {
  /** Merchant's sealed `businessCategory`. Null = no primary set. */
  merchantBusinessCategory: string | null | undefined;
  /** Product's sealed `departmentId`. Undefined = legacy. */
  productDepartmentId: string | null | undefined;
  /** Product's sealed `categoryId`. Undefined = legacy. */
  productCategoryId: string | null | undefined;
}): MismatchLevel {
  const mc = input.merchantBusinessCategory;
  if (!mc) return 'none'; // merchant has not claimed a primary
  const pd = input.productDepartmentId;
  const pc = input.productCategoryId;
  if (!pd && !pc) return 'none'; // legacy product — cannot classify

  const resolvedMerchant = resolveMerchantCategory(mc);
  if (!resolvedMerchant) return 'none'; // unknown slug — do not cry wolf

  // Exact sub-category match wins.
  if (resolvedMerchant.categoryId && pc === resolvedMerchant.categoryId) {
    return 'none';
  }
  // Department-level match wins when the merchant is department-scoped,
  // or when the merchant is sub-category-scoped but the product sits in
  // the same department (multi-line merchant legitimately selling
  // another line of the same department).
  if (pd && pd === resolvedMerchant.departmentId) return 'none';

  return 'warn';
}

/**
 * Promote `warn` to `review` when the merchant has accumulated
 * mismatches. `REVIEW_PRIOR_THRESHOLD` is conservative — a handful of
 * one-off outside-category listings over a merchant's lifetime is
 * ordinary for a multi-line shop; persistent drift signals the row is
 * worth a human look.
 */
const REVIEW_PRIOR_THRESHOLD = 3;

export function upgradeWithHistory(
  level: MismatchLevel,
  priorCountForBusiness: number,
): MismatchLevel {
  if (level !== 'warn') return level;
  return priorCountForBusiness >= REVIEW_PRIOR_THRESHOLD ? 'review' : 'warn';
}

// ─── Lookup tables (sealed taxonomy) ────────────────────────────────

const DEPARTMENT_ID_SET: ReadonlySet<DepartmentId> = new Set(
  DEPARTMENTS.map((d) => d.id),
);

const SUB_CATEGORY_TO_DEPT: ReadonlyMap<string, DepartmentId> = (() => {
  const m = new Map<string, DepartmentId>();
  for (const dept of DEPARTMENTS) {
    for (const cat of dept.categories) {
      if (!m.has(cat.id)) m.set(cat.id, dept.id);
    }
  }
  return m;
})();

function resolveMerchantCategory(
  slug: string,
): { departmentId: DepartmentId; categoryId?: string } | null {
  if (DEPARTMENT_ID_SET.has(slug as DepartmentId)) {
    return { departmentId: slug as DepartmentId };
  }
  const dept = SUB_CATEGORY_TO_DEPT.get(slug);
  if (dept) return { departmentId: dept, categoryId: slug };
  return null;
}

/**
 * Display-safe label for the merchant's claimed category. Used by the
 * warning banner so the merchant reads "Primary category: Bakery" in
 * plain English, not the raw slug. Returns the slug when no sealed
 * label exists — never fabricates.
 */
export function formatMerchantCategoryLabel(
  slug: string | null | undefined,
): string | null {
  if (!slug) return null;
  const dept = DEPARTMENTS.find((d) => d.id === slug);
  if (dept) return dept.label;
  for (const d of DEPARTMENTS) {
    const cat = d.categories.find((c) => c.id === slug);
    if (cat) return cat.label;
  }
  return slug;
}
