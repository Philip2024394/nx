/**
 * Shop identity schema (owner-sealed 2027-01-02).
 *
 * Validates PATCH bodies for the dedicated
 * `/api/shop/identity` endpoint that writes the NEX-City business
 * category + optional background override onto `NexUser.shopIdentity`.
 *
 * Deliberately NOT part of `shop-profile-schema.ts`:
 *   • ShopProfile is a strict COMPLETE-PROFILE payload where omitted
 *     fields are a validation error and clear values on save.
 *   • Identity is a separate concern (category + visual override) that
 *     needs classic PATCH semantics — either field may be updated
 *     independently.
 *
 * Contract:
 *   • `businessCategorySlug` — kebab-case slug matching an existing
 *     published `CityStorefrontTemplate.category` or
 *     `compatibleCategories` entry. Unknown slugs are accepted here
 *     (FK-style enforcement belongs at the route layer, where the
 *     template store is available) but shape is strictly validated.
 *     `null` clears the category; the background resolver then returns
 *     the neutral fallback.
 *   • `backgroundOverride` — optional `{ assetId, selectedAt }`.
 *     `assetId` must be a non-empty string; route layer performs the
 *     FK check against `cityAssets`. `null` clears the override and
 *     restores the live HQ default.
 *
 * LIVE-DEFAULT RULE: we NEVER store a copied URL here. The resolver
 * reads the HQ per-category default at render time. See
 * `background-resolution.ts`.
 */
import { z } from 'zod';

/** Kebab-case slug: `^[a-z0-9]+(-[a-z0-9]+)*$`. */
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const businessCategorySlugSchema = z
  .string()
  .min(1, 'businessCategorySlug must not be empty')
  .max(64, 'businessCategorySlug must be 64 chars or fewer')
  .regex(SLUG_RE, 'businessCategorySlug must be kebab-case');

export const backgroundOverrideSchema = z.object({
  assetId: z
    .string()
    .min(1, 'backgroundOverride.assetId must not be empty')
    .max(128, 'backgroundOverride.assetId must be 128 chars or fewer'),
  selectedAt: z
    .string()
    .datetime({ message: 'backgroundOverride.selectedAt must be ISO-8601' }),
});

/**
 * PATCH body. Both fields optional so the client can update one at a
 * time. Explicit `null` clears that field. Validation only — no FK
 * enforcement (that happens at the route against the live template
 * and asset stores).
 */
export const shopIdentityPatchSchema = z
  .object({
    businessCategorySlug: businessCategorySlugSchema.nullable().optional(),
    backgroundOverride: backgroundOverrideSchema.nullable().optional(),
  })
  .strict();

export type ShopIdentityPatch = z.infer<typeof shopIdentityPatchSchema>;
