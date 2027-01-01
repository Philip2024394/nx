/**
 * NEX City Districts — owner-sealed static registry (2027-01-01).
 *
 * Seven districts. This is DOCTRINE, not content — adding or removing a
 * district is a code change, not a DB write. That keeps the discovery
 * skeleton stable across environments and makes deep-link slugs
 * permanent.
 *
 * Icon hints are inline-SVG tokens interpreted by the district nav
 * renderer. They are NOT image URLs — no HQ asset provenance required.
 *
 * Districts map 1:1 to canonical NEX department IDs defined in
 * `src/lib/products/catalogue/departments.ts`. That means the eventual
 * search-to-district router can key off real product tagging when
 * `departmentId` starts to populate (Phase 9).
 */

export type DistrictIconHint =
  | 'hammer'
  | 'shirt'
  | 'coffee'
  | 'scissors'
  | 'sofa'
  | 'car'
  | 'cpu';

export interface CityDistrict {
  /** Stable machine identifier, e.g. 'district-construction-tools'. */
  id: string;
  /** URL slug, e.g. 'construction-tools'. */
  slug: string;
  /** Human label, e.g. 'Construction & Tools'. */
  label: string;
  iconHint: DistrictIconHint;
  /** Canonical NEX department id this district maps to, or null when
   *  the district spans multiple departments. */
  departmentId: string | null;
  /** Additional department ids for districts that span more than one. */
  secondaryDepartmentIds?: string[];
  /** SEO one-liner. Shown on the district page and in navigation. */
  seoDescription: string;
}

export const CITY_DISTRICTS: ReadonlyArray<CityDistrict> = [
  {
    id: 'district-construction-tools',
    slug: 'construction-tools',
    label: 'Construction & Tools',
    iconHint: 'hammer',
    departmentId: 'tools_diy_construction',
    seoDescription:
      'Trade suppliers, tool hire, PPE and materials from real vetted NEX merchants.',
  },
  {
    id: 'district-fashion',
    slug: 'fashion',
    label: 'Fashion',
    iconHint: 'shirt',
    departmentId: 'fashion_clothing',
    seoDescription:
      'Independent clothing, footwear and accessory shops inside NEX City.',
  },
  {
    id: 'district-food-cafes',
    slug: 'food-cafes',
    label: 'Food & Cafés',
    iconHint: 'coffee',
    departmentId: 'food_grocery_beverages',
    secondaryDepartmentIds: ['food_delivery_restaurants'],
    seoDescription:
      'Local cafés, bakeries and food traders — opening hours shown only when verified.',
  },
  {
    id: 'district-beauty-barber',
    slug: 'beauty-barber',
    label: 'Beauty & Barber',
    iconHint: 'scissors',
    departmentId: 'beauty_personal_care',
    seoDescription:
      'Salons, barbers, nail and grooming specialists verified by HQ.',
  },
  {
    id: 'district-home-living',
    slug: 'home-living',
    label: 'Home & Living',
    iconHint: 'sofa',
    departmentId: 'home_furniture_living',
    seoDescription:
      'Furniture, interiors and household goods from NEX sellers.',
  },
  {
    id: 'district-automotive',
    slug: 'automotive',
    label: 'Automotive',
    iconHint: 'car',
    departmentId: 'automotive_motorcycles_transport',
    seoDescription:
      'Garages, parts suppliers and auto services verified by HQ.',
  },
  {
    id: 'district-electronics',
    slug: 'electronics',
    label: 'Electronics',
    iconHint: 'cpu',
    departmentId: 'electronics_technology',
    seoDescription:
      'Consumer electronics, repairs and specialist gear from NEX shops.',
  },
];

export function getDistrictBySlug(slug: string): CityDistrict | null {
  return CITY_DISTRICTS.find((d) => d.slug === slug) ?? null;
}

export function getDistrictByDepartmentId(
  departmentId: string,
): CityDistrict | null {
  return (
    CITY_DISTRICTS.find(
      (d) =>
        d.departmentId === departmentId ||
        (d.secondaryDepartmentIds ?? []).includes(departmentId),
    ) ?? null
  );
}

/**
 * Phase 7 keyword → district router. Deterministic hand-maintained
 * table. Replaced by real product search in Phase 9 — NOT layered under.
 *
 * Normalisation rules (matched by the router, not this table):
 *   • lowercase
 *   • split on whitespace + punctuation
 *   • match any keyword substring against any token
 *
 * Order matters when two districts tie: first hit wins. List the more
 * specific terms first.
 */
export const DISTRICT_KEYWORDS: Record<string, string[]> = {
  'construction-tools': [
    'scaffold',
    'scaffolding',
    'ladder',
    'tool',
    'tools',
    'drill',
    'hammer',
    'ppe',
    'harness',
    'belt',
    'belts',
    'safety',
    'builder',
    'building',
    'construction',
    'trade',
    'trades',
    'cement',
    'timber',
    'hardware',
  ],
  fashion: [
    'fashion',
    'clothing',
    'clothes',
    'shirt',
    'shirts',
    'dress',
    'dresses',
    'shoe',
    'shoes',
    'accessory',
    'accessories',
    'jacket',
    'coat',
    'bag',
    'bags',
    'boutique',
  ],
  'food-cafes': [
    'food',
    'cafe',
    'café',
    'cafes',
    'coffee',
    'bakery',
    'bread',
    'restaurant',
    'eat',
    'dining',
    'meal',
    'grocery',
    'deli',
  ],
  'beauty-barber': [
    'beauty',
    'barber',
    'salon',
    'hair',
    'haircut',
    'nail',
    'nails',
    'manicure',
    'makeup',
    'grooming',
    'spa',
    'skincare',
  ],
  'home-living': [
    'home',
    'furniture',
    'sofa',
    'chair',
    'table',
    'bed',
    'decor',
    'interior',
    'interiors',
    'household',
    'kitchen',
    'homeware',
  ],
  automotive: [
    'car',
    'cars',
    'auto',
    'automotive',
    'motorcycle',
    'bike',
    'garage',
    'mechanic',
    'tyre',
    'tire',
    'parts',
    'battery',
    'battery',
    'workshop',
  ],
  electronics: [
    'electronic',
    'electronics',
    'laptop',
    'phone',
    'smartphone',
    'computer',
    'tablet',
    'camera',
    'tv',
    'headphones',
    'earbuds',
    'speaker',
    'gaming',
    'console',
  ],
};

/**
 * Route a raw query to a district slug. Returns null on no confident
 * match. Never falls back to a "random" district.
 */
export function routeQueryToDistrict(query: string): string | null {
  const normalised = query.toLowerCase().trim();
  if (!normalised) return null;
  const tokens = normalised.split(/[\s,./\-_:;?!]+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const scores: Record<string, number> = {};
  for (const [districtSlug, keywords] of Object.entries(DISTRICT_KEYWORDS)) {
    let s = 0;
    for (const token of tokens) {
      for (const k of keywords) {
        if (token === k) s += 2;
        else if (token.includes(k) || k.includes(token)) s += 1;
      }
    }
    if (s > 0) scores[districtSlug] = s;
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) return null;
  // Tie: keyword-table insertion order (first entry above wins).
  return ranked[0]![0];
}
