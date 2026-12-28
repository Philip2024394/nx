/**
 * NEX Link Page — background category registry.
 *
 * Owner directive 2026-12-26: make categories data-driven so adding a new
 * NX vertical does not require a UI rebuild. A category is just an entry
 * in this list; the BackgroundsPanel dropdown reads it, the filter uses
 * it, and the catalogue classifier assigns it.
 *
 * Adding a new category:
 *   1. Append a row to `BACKGROUND_CATEGORY_REGISTRY` (id, label, order).
 *   2. Either tag items via `tags` or set their `category` to the new id.
 *   3. (Optional) add a filename rule to `classification.ts` so future
 *      catalogue regenerations pick it up automatically.
 * No TypeScript rebuild of the UI code is required.
 *
 * Classification is primary-plus-tags: every item has exactly one primary
 * `category` for the main filter, plus optional `tags` for cross-cutting
 * secondary surfaces (e.g. a "watches" item can carry a "fashion" tag so
 * it also appears under Fashion when filters go that way later).
 */

export interface BackgroundCategoryDefinition {
  /** Stable lowercase slug — used as the category value on catalogue rows and in URLs. */
  id: string;
  /** Human-readable label shown in the picker dropdown. */
  label: string;
  /** Display order in the dropdown. Lower first. */
  order: number;
  /**
   * Whether this category is semantic (filters by `category` or `tags` equality)
   * or structural (filters by `source.originalBucket` — ireland/wallpapers).
   * Nearly all categories are semantic; structural is reserved for the
   * legacy ireland/wallpapers buckets kept for backwards compatibility.
   */
  kind: 'semantic' | 'structural';
  /** Short description used as tooltip or secondary line. Optional. */
  description?: string;
}

/**
 * Primary registry. Order here IS the display order. New categories
 * append at the bottom with `order` set to their position.
 */
export const BACKGROUND_CATEGORY_REGISTRY: ReadonlyArray<BackgroundCategoryDefinition> = [
  { id: 'nature',       label: 'Nature',       order: 10, kind: 'semantic' },
  { id: 'city',         label: 'City',         order: 20, kind: 'semantic' },
  { id: 'abstract',     label: 'Abstract',     order: 30, kind: 'semantic' },
  { id: 'lifestyle',    label: 'Lifestyle',    order: 40, kind: 'semantic' },
  { id: 'seasonal',     label: 'Seasonal',     order: 50, kind: 'semantic' },
  { id: 'business',     label: 'Business',     order: 60, kind: 'semantic' },
  { id: 'food',         label: 'Food',         order: 70, kind: 'semantic' },
  { id: 'property',     label: 'Property',     order: 80, kind: 'semantic' },
  { id: 'rental',       label: 'Rental',       order: 90, kind: 'semantic' },
  { id: 'watches',      label: 'Watches',      order: 100, kind: 'semantic' },
  { id: 'fashion',      label: 'Fashion',      order: 110, kind: 'semantic' },
  { id: 'beauty',       label: 'Beauty',       order: 120, kind: 'semantic' },
  { id: 'barber',       label: 'Barber',       order: 130, kind: 'semantic' },
  { id: 'services',     label: 'Services',     order: 140, kind: 'semantic' },
  { id: 'automotive',   label: 'Automotive',   order: 150, kind: 'semantic' },
  { id: 'fitness',      label: 'Fitness',      order: 160, kind: 'semantic' },
  { id: 'kids',         label: 'Kids',         order: 170, kind: 'semantic' },
  { id: 'pets',         label: 'Pets',         order: 180, kind: 'semantic' },
  { id: 'music',        label: 'Music',        order: 190, kind: 'semantic' },
  { id: 'travel',       label: 'Travel',       order: 200, kind: 'semantic' },
  { id: 'technology',   label: 'Technology',   order: 210, kind: 'semantic' },
  { id: 'jewellery',    label: 'Jewellery',    order: 220, kind: 'semantic' },
  { id: 'furniture',    label: 'Furniture',    order: 230, kind: 'semantic' },
  { id: 'construction', label: 'Construction', order: 240, kind: 'semantic' },
  { id: 'education',    label: 'Education',    order: 250, kind: 'semantic' },
  { id: 'events',       label: 'Events',       order: 260, kind: 'semantic' },
  // Structural / provenance-based collections preserved for backwards compat.
  { id: 'ireland',      label: 'Ireland',      order: 900, kind: 'structural' },
  { id: 'wallpapers',   label: 'Wallpapers',   order: 910, kind: 'structural' },
];

export const BACKGROUND_CATEGORY_IDS = BACKGROUND_CATEGORY_REGISTRY.map((c) => c.id);

const REGISTRY_BY_ID = new Map(BACKGROUND_CATEGORY_REGISTRY.map((c) => [c.id, c] as const));

export function getBackgroundCategory(id: string): BackgroundCategoryDefinition | undefined {
  return REGISTRY_BY_ID.get(id);
}

export function isSemanticCategory(id: string): boolean {
  return REGISTRY_BY_ID.get(id)?.kind === 'semantic';
}

export function isStructuralCategory(id: string): boolean {
  return REGISTRY_BY_ID.get(id)?.kind === 'structural';
}
