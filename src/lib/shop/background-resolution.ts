/**
 * Shop background resolver (owner-sealed 2027-01-02).
 *
 * Single authoritative source that tells EVERY surface — Sample 2 Shop
 * App and NEX-City storefront / billboard / shop-card / previews —
 * what background to render for a given shop. Product-integrity rule:
 * a shop must never appear with one background on one surface and a
 * different background on another.
 *
 * Priority (owner-sealed):
 *   1. Owner custom override  → `shopIdentity.backgroundOverride.assetId`
 *   2. HQ category default    → `CityStorefrontTemplate.backgroundAssetId`
 *                               for the shop's `businessCategorySlug`
 *   3. Neutral fallback       → the Sample 2 default image path
 *
 * LIVE-DEFAULT RULE:
 *   The HQ category default is re-read on every resolution. No copied
 *   URL is ever persisted on the shop. Consequences:
 *     • HQ editing a category background is reflected immediately on
 *       every shop that did NOT set an override.
 *     • A shop that DID set an override is completely unaffected by
 *       HQ changes to the default.
 *     • "Restore default" is null-ing the override, not copying the
 *       HQ URL.
 *
 * NEVER throws: rendering must keep working on store / asset errors.
 * Missing / malformed ids degrade to the next priority level.
 */
import { resolveCityAssetUrl } from '../nex-city/asset-resolution.ts';
import { listStorefrontTemplates } from '../nex-city/store.ts';
import type { ShopIdentity } from '../types.ts';

/**
 * Neutral fallback — deliberately null so every surface renders a plain
 * solid-colour backdrop (the container's base CSS colour) instead of a
 * themed image. The older Sample-2 scaffolding image is NOT the neutral
 * fallback; per the image-sourcing rule (owner-sealed 2027-01-02) a
 * category-themed image must never stand in for "no category chosen"
 * because it would misbrand unrelated shops (e.g. a cake shop rendered
 * against scaffolding). Null signals to the consumer ("render solid
 * colour, no image"). Replacing this with a real owner-supplied neutral
 * image is a follow-up when one exists.
 */
export const NEUTRAL_SHOP_BACKGROUND_URL: string | null = null;

/** Where the resolved URL ultimately came from. Useful for UI hints
 *  ("using the default — customise?") and diagnostics. */
export type ResolvedBackgroundSource =
  | 'owner-custom'
  | 'hq-category-default'
  | 'neutral-fallback';

export interface ResolvedShopBackground {
  /** The shop's category slug (null if the shop has not chosen one). */
  businessCategorySlug: string | null;
  /** The HQ template's `backgroundAssetId` for that category, if any. */
  publishedDefaultAssetId: string | null;
  /** The shop owner's chosen override asset id, if any. */
  ownerOverrideAssetId: string | null;
  /** The URL that should actually be rendered. `null` when the neutral
   *  fallback is in play — the consumer should render a solid-colour
   *  backdrop, never a broken image. Non-null string in every other
   *  case. */
  effectiveUrl: string | null;
  /** Which priority level won. Useful for UI hints + diagnostics. */
  effectiveSource: ResolvedBackgroundSource;
}

/**
 * Resolve the background for a shop.
 *
 * @param identity  The shop's identity record (or null/undefined for
 *                  shops that have never opened setup).
 */
export async function resolveShopBackground(
  identity: ShopIdentity | null | undefined,
): Promise<ResolvedShopBackground> {
  const businessCategorySlug = identity?.businessCategorySlug ?? null;
  const ownerOverrideAssetId = identity?.backgroundOverride?.assetId ?? null;

  // 1. Owner override wins.
  if (ownerOverrideAssetId) {
    const url = await resolveCityAssetUrl(ownerOverrideAssetId);
    if (url) {
      return {
        businessCategorySlug,
        publishedDefaultAssetId: await lookupHqDefaultAssetId(
          businessCategorySlug,
        ),
        ownerOverrideAssetId,
        effectiveUrl: url,
        effectiveSource: 'owner-custom',
      };
    }
    // Override asset went missing / unresolved → fall through to HQ
    // default rather than showing a broken image.
  }

  // 2. HQ per-category published default.
  const publishedDefaultAssetId =
    await lookupHqDefaultAssetId(businessCategorySlug);
  if (publishedDefaultAssetId) {
    const url = await resolveCityAssetUrl(publishedDefaultAssetId);
    if (url) {
      return {
        businessCategorySlug,
        publishedDefaultAssetId,
        ownerOverrideAssetId,
        effectiveUrl: url,
        effectiveSource: 'hq-category-default',
      };
    }
  }

  // 3. Deliberate neutral fallback — never a broken image.
  return {
    businessCategorySlug,
    publishedDefaultAssetId,
    ownerOverrideAssetId,
    effectiveUrl: NEUTRAL_SHOP_BACKGROUND_URL,
    effectiveSource: 'neutral-fallback',
  };
}

/**
 * Look up the HQ-published `backgroundAssetId` for a category slug.
 * Returns null when:
 *   • slug is missing,
 *   • no published template matches,
 *   • the matching template has no background assigned.
 *
 * When multiple published templates match (primary `category` or
 * `compatibleCategories`), the same selection rule as
 * `template-selection.ts` applies: first by slug sort order (already
 * applied by `listStorefrontTemplates`).
 */
async function lookupHqDefaultAssetId(
  businessCategorySlug: string | null,
): Promise<string | null> {
  if (!businessCategorySlug) return null;
  try {
    const candidates = await listStorefrontTemplates({
      publishedOnly: true,
      category: businessCategorySlug,
    });
    for (const tpl of candidates) {
      if (
        typeof tpl.backgroundAssetId === 'string' &&
        tpl.backgroundAssetId.length > 0
      ) {
        return tpl.backgroundAssetId;
      }
    }
    return null;
  } catch {
    return null;
  }
}
