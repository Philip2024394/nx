/**
 * NEX City v3 Stage 4.b — storefront-template resolution.
 *
 * Pure selection logic: given a placement, decide which
 * `CityStorefrontTemplate` (if any) should be used to render its
 * storefront billboard. No UI, no rendering, no side effects beyond a
 * single read from the templates store.
 *
 * Sealed selection order (owner instruction):
 *   1. Explicit override wins. If `placement.storefrontTemplateId` names
 *      a template AND that template is currently published, it is used.
 *      If the named template is missing or unpublished, the placement
 *      gets NO template — we never silently fall back to a category
 *      match, because that would let an unpublished template disappear
 *      from HQ yet still drive public rendering via whichever category
 *      sibling happens to sort first.
 *   2. Category match. If no explicit override is set and the placement
 *      declares a `businessCategory`, we return the first published
 *      template whose `category` matches OR whose `compatibleCategories`
 *      list contains it. Ties broken by slug (deterministic).
 *   3. Otherwise: null. The placement renders without a storefront
 *      template — callers fall back to the placement's own
 *      `streetStorefrontAssetId`, or to a plain entrance.
 *
 * Missing templates never throw — this function returns `null`.
 * Unpublished templates can never appear to the public through this
 * entry point.
 */

import {
  getStorefrontTemplate,
  listStorefrontTemplates,
} from './store.ts';
import type {
  CityMerchantPlacement,
  CityStorefrontTemplate,
} from './types.ts';

export async function resolveTemplateForPlacement(
  placement: CityMerchantPlacement,
): Promise<CityStorefrontTemplate | null> {
  // 1. Explicit override.
  if (
    typeof placement.storefrontTemplateId === 'string' &&
    placement.storefrontTemplateId.length > 0
  ) {
    const byId = await getStorefrontTemplate(placement.storefrontTemplateId);
    if (!byId) return null;
    if (!byId.isPublished) return null;
    return byId;
  }

  // 2. Category match.
  if (
    typeof placement.businessCategory === 'string' &&
    placement.businessCategory.length > 0
  ) {
    const candidates = await listStorefrontTemplates({
      publishedOnly: true,
      category: placement.businessCategory,
    });
    return candidates[0] ?? null;
  }

  // 3. No override, no category → no template.
  return null;
}
