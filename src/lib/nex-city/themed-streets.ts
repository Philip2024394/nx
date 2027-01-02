/**
 * NEX City — editorial themed-street / themed-district naming table.
 *
 * Sealed 2027-01-02 (owner directive: "NEX City should have its own
 * themed commercial street identities, where streets become destinations
 * based on the types of businesses found there … these are NEX's
 * shopping-district names, not false changes to real-world street
 * addresses").
 *
 * Doctrine:
 *   • NEVER renames real streets. These labels paint on top of the
 *     CartoDB Dark Matter tiles alongside the actual street names —
 *     visitors keep seeing the real geography.
 *   • NEVER invents a themed label where no real concentration of
 *     merchants exists. The clustering module in `themed-zones.ts`
 *     produces at most one label per (category, geographic cluster);
 *     an empty cluster set produces zero labels.
 *   • Covers EVERY main business category — per the owner's 2027-01-02
 *     instruction, all 30 sealed departments have a themed base name
 *     so no legitimate merchant lands on a nameless street.
 *   • Sub-category overrides let a tighter theme win — a food &
 *     grocery cluster dominated by cake merchants becomes "Cake
 *     Street", not the generic "Market Street".
 *
 * Rendering:
 *   • The clustering module picks "Street" or "District" based on the
 *     geometry of the cluster (linear vs circular). This table supplies
 *     only the theme stem ("Fashion", "Cake", "Scaffolders"), so the
 *     same category can surface as "Fashion Street" in one district and
 *     "Fashion District" in another — both honest, both geometry-led.
 */
import type { DepartmentId } from '../products/catalogue/departments.ts';

/**
 * One themed-name entry for a department or a specific sub-category.
 */
export interface ThemedLabel {
  /** Short evocative stem — NOT including "Street"/"District" suffix.
   *  E.g. "Fashion", "Cake", "Scaffolders". */
  readonly stem: string;
  /** When the clustering module detects a linear concentration, this
   *  suffix is appended. Default "Street". Some themes read better with
   *  a different word — e.g. "Jewellery Row", "Artisan Lane". */
  readonly streetSuffix?: string;
  /** When the clustering module detects a circular/neighbourhood-shaped
   *  concentration. Default "District". Some themes prefer "Quarter",
   *  "Plaza", "Market". */
  readonly districtSuffix?: string;
}

/**
 * Editorial NEX label per sealed department slug. Every department has
 * an entry — coverage is total by design.
 */
export const DEPARTMENT_THEMED_LABELS: Record<DepartmentId, ThemedLabel> = {
  electronics_technology:           { stem: 'Electronics',       streetSuffix: 'Row',    districtSuffix: 'Plaza'    },
  home_furniture_living:            { stem: 'Furniture',         streetSuffix: 'Street', districtSuffix: 'District' },
  kitchen_dining:                   { stem: 'Kitchenware',       streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  fashion_clothing:                 { stem: 'Fashion',           streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  jewellery_watches:                { stem: 'Jewellery',         streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  beauty_personal_care:             { stem: 'Beauty',            streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  health_wellness_medical:          { stem: 'Wellness',          streetSuffix: 'Row',    districtSuffix: 'District' },
  baby_nursery_parenting:           { stem: 'Little Ones',       streetSuffix: 'Lane',   districtSuffix: 'Quarter'  },
  toys_games_hobbies:               { stem: 'Toy',               streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  sports_fitness_outdoors:          { stem: 'Sports',            streetSuffix: 'Avenue', districtSuffix: 'District' },
  garden_outdoor_agriculture:       { stem: 'Garden',            streetSuffix: 'Lane',   districtSuffix: 'Market'   },
  tools_diy_construction:           { stem: 'Scaffolders',       streetSuffix: 'Street', districtSuffix: 'District' },
  automotive_motorcycles_transport: { stem: 'Motor',             streetSuffix: 'Row',    districtSuffix: 'District' },
  food_grocery_beverages:           { stem: 'Market',            streetSuffix: 'Street', districtSuffix: 'Market'   },
  pet_supplies_animals:             { stem: 'Pet',               streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  books_education_stationery:       { stem: 'Bookbinder',        streetSuffix: "'s Row", districtSuffix: 'Quarter'  },
  office_business_industrial:       { stem: 'Trade',             streetSuffix: 'Row',    districtSuffix: 'District' },
  arts_crafts_handmade:             { stem: 'Artisan',           streetSuffix: 'Lane',   districtSuffix: 'Quarter'  },
  music_film_entertainment:         { stem: 'Cadence',           streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  travel_luggage_outdoor:           { stem: 'Voyager',           streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  digital_products_software:        { stem: 'Code',              streetSuffix: 'Lane',   districtSuffix: 'Plaza'    },
  accommodation_property:           { stem: 'Estate',            streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  food_delivery_restaurants:        { stem: 'Diner',             streetSuffix: 'Street', districtSuffix: 'Quarter'  },
  services_marketplace:             { stem: 'Services',          streetSuffix: 'Row',    districtSuffix: 'District' },
  experiences_activities_tickets:   { stem: 'Ticket',            streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  second_hand_refurbished:          { stem: 'Second-Chance',     streetSuffix: 'Lane',   districtSuffix: 'Market'   },
  luxury_premium_collectibles:      { stem: 'Prestige',          streetSuffix: 'Row',    districtSuffix: 'Quarter'  },
  gifts_celebrations_seasonal:      { stem: 'Gift',              streetSuffix: 'Lane',   districtSuffix: 'Market'   },
  renewable_energy_utilities:       { stem: 'Power',             streetSuffix: 'Street', districtSuffix: 'District' },
  // Fallback department — never surfaces as a themed label. Kept
  // present for exhaustiveness; clustering skips this slug.
  everything_else:                  { stem: '',                  streetSuffix: '',       districtSuffix: ''         },
};

/**
 * Fine-grained overrides keyed by (department, categoryId). When a
 * cluster is dominated by one sub-category, this label wins over the
 * department's themed label. Matches the owner's 2027-01-02 examples
 * directly: "Cake Street — cake shops, bakeries, cake decorators and
 * cake suppliers."
 *
 * Extend this table when HQ identifies a new concentrated sub-category
 * worth naming. A sub-category with no row here simply falls back to
 * the department's themed label — never invented.
 */
export interface SubCategoryThemedEntry {
  readonly departmentId: DepartmentId;
  readonly categoryId: string;
  readonly label: ThemedLabel;
}

export const SUB_CATEGORY_THEMED_LABELS: readonly SubCategoryThemedEntry[] = [
  // Real sealed sub-category ids only — verified against
  // `catalogue/departments.ts` 2027-01-02. New rows must cite the exact
  // category id as it appears in the sealed taxonomy; a row naming a
  // non-existent category id would silently never fire.
  { departmentId: 'food_grocery_beverages', categoryId: 'bakery',
    label: { stem: 'Cake', streetSuffix: 'Street', districtSuffix: 'Quarter' } },
  { departmentId: 'fashion_clothing', categoryId: 'bags_luggage',
    label: { stem: 'Handbag', streetSuffix: 'Row', districtSuffix: 'Quarter' } },
  { departmentId: 'fashion_clothing', categoryId: 'shoes',
    label: { stem: 'Cobbler', streetSuffix: "'s Row", districtSuffix: 'Quarter' } },
  { departmentId: 'beauty_personal_care', categoryId: 'haircare',
    label: { stem: 'Barber', streetSuffix: 'Street', districtSuffix: 'Quarter' } },
];

/**
 * Resolve the themed label for a department, applying the dominant
 * sub-category override when one is present.
 *
 * `dominantCategoryId` is optional — when undefined, or when no
 * sub-category override is registered, the department's themed label
 * wins. Returns null for `everything_else` (the sealed fallback
 * department) so the clustering module skips it.
 */
export function resolveThemedLabel(
  departmentId: DepartmentId,
  dominantCategoryId: string | undefined,
): ThemedLabel | null {
  if (departmentId === 'everything_else') return null;
  if (dominantCategoryId) {
    const override = SUB_CATEGORY_THEMED_LABELS.find(
      (r) => r.departmentId === departmentId && r.categoryId === dominantCategoryId,
    );
    if (override) return override.label;
  }
  return DEPARTMENT_THEMED_LABELS[departmentId] ?? null;
}

/**
 * Join a themed label with the detected geometry. `shape` comes from
 * the clustering module's linearity test.
 */
export function formatThemedName(
  label: ThemedLabel,
  shape: 'street' | 'district',
): string {
  if (!label.stem) return '';
  const suffix = shape === 'street'
    ? (label.streetSuffix ?? 'Street')
    : (label.districtSuffix ?? 'District');
  // Some suffixes start with `'s` or punctuation and intentionally join
  // without a space ("Goldsmith's Lane"). Everything else gets a space.
  const sep = suffix.startsWith("'") ? '' : ' ';
  return `${label.stem}${sep}${suffix}`.trim();
}
