/**
 * NEX City v3 — read-only asset URL resolution.
 *
 * `resolveCityAssetUrl` turns a `CityAsset` id into a renderable URL,
 * or null when the id is absent or the asset can't be found. It is
 * intentionally a thin composition over `getAsset`:
 *
 *   • No mutation, no writes, no caching — CityAsset rows remain the
 *     HQ-owned authoritative record, writable ONLY through `upsertAsset`.
 *   • Never throws — storefront rendering must keep working even if an
 *     asset id is stale or the store is temporarily unreadable. The
 *     caller is expected to own the fallback (e.g. street-stop.ts
 *     falling back to the merchant's first product image).
 *
 * The resolver deliberately does NOT invent a URL for unknown ids or
 * return a placeholder. Fabrication would hide broken references; a
 * null return surfaces them at the fallback site instead.
 */

import { getAsset } from './store.ts';

/**
 * Resolve an asset id to its URL.
 *
 * @param assetId  The id stored on a `CityMerchantPlacement` (e.g.
 *                 `streetStorefrontAssetId`). Accepts null/undefined
 *                 for caller convenience.
 * @returns        The asset's URL if present and non-empty; null otherwise.
 */
export async function resolveCityAssetUrl(
  assetId: string | null | undefined,
): Promise<string | null> {
  if (assetId == null || assetId === '') return null;
  try {
    const asset = await getAsset(assetId);
    if (!asset) return null;
    if (typeof asset.url !== 'string' || asset.url.length === 0) return null;
    return asset.url;
  } catch {
    // Store read failure (disk error, JSON corruption) must NOT break
    // rendering. The caller already has a fallback path for null.
    return null;
  }
}
