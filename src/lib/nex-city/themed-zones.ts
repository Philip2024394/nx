/**
 * NEX City — themed-zones clustering.
 *
 * Sealed 2027-01-02 (owner directive: themed streets and districts must
 * reflect a real concentration of same-category merchants, not a painted
 * hint on top of an empty neighbourhood — "make sure that shop owners
 * don't try list other type products on wrong street").
 *
 * Input:  the HQ-verified `CityMapMarker[]` used by the discovery map.
 * Output: zero or more `ThemedZone` records, each carrying a themed
 *         name (from `themed-streets.ts`), a shape (street or district),
 *         and the geometry the client paints on the Leaflet layer.
 *
 * Doctrine:
 *   • Never invents a zone. `minMembers = 3` — a zone only appears when
 *     at least three same-category HQ-verified merchants sit within the
 *     cluster radius of each other.
 *   • Never invents coordinates. Geometry is derived from the member
 *     coordinates only — we do not synthesise neat rectangles or
 *     decorative spurs beyond the real merchant footprint.
 *   • Never mislabels. Sub-category overrides (`bakery → Cake Street`)
 *     only win when the dominant sub-category in the cluster is
 *     registered in `SUB_CATEGORY_THEMED_LABELS`.
 *   • Deterministic. Input ordering of markers does not affect cluster
 *     membership (DBSCAN with symmetric ε-neighbourhoods) or geometry
 *     (centroid + principal axis are order-invariant up to sign).
 *
 * Algorithm:
 *   1. Drop markers without a `businessCategory`. A merchant with no
 *      sealed business category contributes to no themed zone.
 *   2. Resolve each marker's category to (departmentId, sub-category).
 *   3. Group markers by departmentId; within each group run DBSCAN
 *      with ε = 100 m and minPts = 3 using the equirectangular
 *      local-tangent projection (accurate to <1 m for a 100 m window).
 *   4. For each cluster, compute centroid + 2x2 coordinate covariance
 *      → eigenvalues. Linearity ratio = sqrt(λmax / λmin). A ratio
 *      above `LINEARITY_THRESHOLD = 3` reads as a street; otherwise
 *      a district.
 *   5. Pick the dominant sub-category in the cluster — the one with the
 *      most members. Resolve via `resolveThemedLabel`; fall back to the
 *      department label when no sub-category override matches.
 *   6. Emit geometry:
 *        – street: polyline from centroid − 2·σ_major to centroid + 2·σ_major
 *        – district: regular polygon (12-gon) of radius max_dist_to_centroid
 */
import 'server-only';
import type { CityMapMarker } from '@/components/nex-city/verified-markers';
import {
  DEPARTMENTS,
  type DepartmentId,
} from '../products/catalogue/departments.ts';
import {
  resolveThemedLabel,
  formatThemedName,
} from './themed-streets.ts';

/** Cluster radius in metres — owner-confirmed 100 m on 2027-01-02. */
const CLUSTER_RADIUS_M = 100;
/** Minimum cluster size before a themed zone exists. Owner-confirmed. */
const MIN_MEMBERS = 3;
/** Ratio above which a cluster reads as a linear street rather than a
 *  round district. Derived empirically: two rows of shops along a
 *  single road reach ~5, a rough square sits near 1.2. */
const LINEARITY_THRESHOLD = 3;
/** Polygon edge count for district rendering. 12 reads as round without
 *  exploding the wire format. */
const DISTRICT_POLYGON_SIDES = 12;

/** Geographic coordinate pair, [lat, lng]. */
export type LatLng = readonly [number, number];

/** Line segment geometry for a themed street. */
export interface StreetGeometry {
  readonly kind: 'line';
  readonly start: LatLng;
  readonly end: LatLng;
}

/** Closed polygon geometry for a themed district. */
export interface DistrictGeometry {
  readonly kind: 'polygon';
  readonly points: readonly LatLng[];
}

export interface ThemedZone {
  /** Stable id derived from department + rounded centroid. */
  readonly id: string;
  readonly departmentId: DepartmentId;
  readonly dominantCategoryId?: string;
  /** Final rendered name — e.g. "Fashion Street", "Cake Quarter". */
  readonly name: string;
  readonly shape: 'street' | 'district';
  readonly centroid: { readonly lat: number; readonly lng: number };
  readonly geometry: StreetGeometry | DistrictGeometry;
  readonly memberCount: number;
  /** Placement ids of every HQ-verified merchant inside this zone. */
  readonly memberPlacementIds: readonly string[];
}

// ─── Lookup tables ───────────────────────────────────────────────────

const DEPARTMENT_ID_SET: ReadonlySet<DepartmentId> = new Set(
  DEPARTMENTS.map((d) => d.id),
);

// (subCategoryId → departmentId) for fast sub-category → dept resolution.
const SUB_CATEGORY_TO_DEPT: ReadonlyMap<string, DepartmentId> = (() => {
  const m = new Map<string, DepartmentId>();
  for (const dept of DEPARTMENTS) {
    for (const cat of dept.categories) {
      // First-write-wins: the sealed taxonomy has no duplicate
      // category ids across departments, so collisions shouldn't occur;
      // if one ever does, the first department wins.
      if (!m.has(cat.id)) m.set(cat.id, dept.id);
    }
  }
  return m;
})();

/**
 * Resolve an opaque `businessCategory` slug to (departmentId, categoryId).
 *
 *   • When the slug matches a sealed departmentId → (slug, undefined).
 *   • When the slug matches a sealed sub-category id → (parentDept, slug).
 *   • Otherwise → null (unknown slug — merchant contributes to no zone).
 */
function resolveBusinessCategory(
  slug: string,
): { departmentId: DepartmentId; categoryId?: string } | null {
  if (DEPARTMENT_ID_SET.has(slug as DepartmentId)) {
    return { departmentId: slug as DepartmentId };
  }
  const dept = SUB_CATEGORY_TO_DEPT.get(slug);
  if (dept) return { departmentId: dept, categoryId: slug };
  return null;
}

// ─── Geometry helpers ────────────────────────────────────────────────

/**
 * Equirectangular local projection — good for distances under a few
 * kilometres, which is well beyond our 100 m cluster radius. Returns
 * metres offset from the reference point.
 */
function projectToMetres(
  point: LatLng,
  refLat: number,
  refLng: number,
): { x: number; y: number } {
  const earthRadius = 6_371_000;
  const latRad = (refLat * Math.PI) / 180;
  const x = ((point[1] - refLng) * Math.PI / 180) * earthRadius * Math.cos(latRad);
  const y = ((point[0] - refLat) * Math.PI / 180) * earthRadius;
  return { x, y };
}

/**
 * Inverse of `projectToMetres` — metre offsets back to [lat, lng]. Used
 * to build street line endpoints and district polygon vertices.
 */
function metresToLatLng(
  x: number,
  y: number,
  refLat: number,
  refLng: number,
): LatLng {
  const earthRadius = 6_371_000;
  const latRad = (refLat * Math.PI) / 180;
  const lat = refLat + (y / earthRadius) * (180 / Math.PI);
  const lng = refLng + (x / (earthRadius * Math.cos(latRad))) * (180 / Math.PI);
  return [lat, lng];
}

/** Euclidean distance in the projected plane. */
function distance2D(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// ─── DBSCAN ──────────────────────────────────────────────────────────

/**
 * Density-based cluster discovery. We run one invocation per
 * department group — which keeps N small (tens of merchants, not
 * thousands) so the O(N²) neighbour search is fine.
 *
 * Returns arrays of marker indices relative to the input `markers`.
 */
function dbscan(
  markers: readonly CityMapMarker[],
): number[][] {
  if (markers.length < MIN_MEMBERS) return [];

  // Reference centre = centroid of all points (keeps the projection's
  // latitudinal shrinkage well-calibrated for the whole group).
  let sumLat = 0;
  let sumLng = 0;
  for (const m of markers) { sumLat += m.lat; sumLng += m.lng; }
  const refLat = sumLat / markers.length;
  const refLng = sumLng / markers.length;

  const projected = markers.map((m) =>
    projectToMetres([m.lat, m.lng], refLat, refLng),
  );

  const visited = new Array<boolean>(markers.length).fill(false);
  const assigned = new Array<number>(markers.length).fill(-1);
  const clusters: number[][] = [];

  function neighbours(idx: number): number[] {
    const out: number[] = [];
    for (let j = 0; j < projected.length; j++) {
      if (j === idx) continue;
      if (distance2D(projected[idx]!, projected[j]!) <= CLUSTER_RADIUS_M) {
        out.push(j);
      }
    }
    return out;
  }

  for (let i = 0; i < markers.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const seeds = neighbours(i);
    if (seeds.length + 1 < MIN_MEMBERS) continue; // noise

    const clusterId = clusters.length;
    const members: number[] = [i];
    assigned[i] = clusterId;

    // Grow the cluster by BFS over density-reachable points.
    const queue = [...seeds];
    while (queue.length > 0) {
      const j = queue.shift()!;
      if (!visited[j]) {
        visited[j] = true;
        const jn = neighbours(j);
        if (jn.length + 1 >= MIN_MEMBERS) {
          for (const k of jn) if (!visited[k]) queue.push(k);
        }
      }
      if (assigned[j] === -1) {
        assigned[j] = clusterId;
        members.push(j);
      }
    }

    clusters.push(members);
  }

  return clusters;
}

// ─── Shape analysis ──────────────────────────────────────────────────

interface ShapeAnalysis {
  shape: 'street' | 'district';
  centroid: { lat: number; lng: number };
  geometry: StreetGeometry | DistrictGeometry;
}

/**
 * Compute centroid, principal axis, and either a street polyline or
 * district polygon for one cluster. Deterministic: order-invariant.
 */
function analyseShape(cluster: CityMapMarker[]): ShapeAnalysis {
  let sumLat = 0;
  let sumLng = 0;
  for (const m of cluster) { sumLat += m.lat; sumLng += m.lng; }
  const refLat = sumLat / cluster.length;
  const refLng = sumLng / cluster.length;

  const pts = cluster.map((m) => projectToMetres([m.lat, m.lng], refLat, refLng));

  // Covariance matrix [[sxx, sxy], [sxy, syy]] around the centroid
  // (centroid is (0,0) in the projected frame).
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) {
    sxx += p.x * p.x;
    syy += p.y * p.y;
    sxy += p.x * p.y;
  }
  sxx /= pts.length;
  syy /= pts.length;
  sxy /= pts.length;

  // Eigenvalues of a 2×2 symmetric matrix — closed form.
  const trace = sxx + syy;
  const det = sxx * syy - sxy * sxy;
  const disc = Math.max(0, (trace * trace) / 4 - det);
  const root = Math.sqrt(disc);
  const lambdaMax = trace / 2 + root;
  const lambdaMin = Math.max(trace / 2 - root, 1e-6);

  const sigmaMajor = Math.sqrt(lambdaMax);
  const sigmaMinor = Math.sqrt(lambdaMin);

  // Eigenvector of λmax: if (sxx − λ)·vx + sxy·vy = 0 with vy = 1.
  let vx: number, vy: number;
  if (Math.abs(sxy) > 1e-9) {
    vy = 1;
    vx = (lambdaMax - syy) / sxy;
  } else {
    // Axis-aligned covariance — the major axis is whichever of x/y has
    // the larger variance.
    if (sxx >= syy) { vx = 1; vy = 0; } else { vx = 0; vy = 1; }
  }
  const vLen = Math.sqrt(vx * vx + vy * vy) || 1;
  vx /= vLen;
  vy /= vLen;

  const linearity = sigmaMajor / Math.max(sigmaMinor, 1e-6);
  const shape: 'street' | 'district' = linearity >= LINEARITY_THRESHOLD ? 'street' : 'district';

  const centroid = { lat: refLat, lng: refLng };

  if (shape === 'street') {
    // 2·σ along the major axis covers ~95 % of cluster membership on a
    // normal-ish spread — the line reads as the street those merchants
    // sit along rather than a spur beyond them.
    const reach = Math.max(sigmaMajor * 2, 25);
    const start = metresToLatLng(-vx * reach, -vy * reach, refLat, refLng);
    const end = metresToLatLng(vx * reach, vy * reach, refLat, refLng);
    return { shape, centroid, geometry: { kind: 'line', start, end } };
  }

  // District: regular N-gon whose radius is the farthest member
  // distance from the centroid. That way the label always sits over
  // real merchant ground — no decorative overshoot.
  let maxR = 0;
  for (const p of pts) {
    const r = Math.sqrt(p.x * p.x + p.y * p.y);
    if (r > maxR) maxR = r;
  }
  maxR = Math.max(maxR, 25);
  const polygon: LatLng[] = [];
  for (let k = 0; k < DISTRICT_POLYGON_SIDES; k++) {
    const theta = (k / DISTRICT_POLYGON_SIDES) * 2 * Math.PI;
    polygon.push(
      metresToLatLng(Math.cos(theta) * maxR, Math.sin(theta) * maxR, refLat, refLng),
    );
  }
  return { shape, centroid, geometry: { kind: 'polygon', points: polygon } };
}

// ─── Dominant sub-category ───────────────────────────────────────────

function dominantSubCategory(cluster: CityMapMarker[]): string | undefined {
  const counts = new Map<string, number>();
  for (const m of cluster) {
    if (!m.businessCategory) continue;
    const resolved = resolveBusinessCategory(m.businessCategory);
    if (resolved?.categoryId) {
      counts.set(resolved.categoryId, (counts.get(resolved.categoryId) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return undefined;
  let bestId: string | undefined;
  let bestN = 0;
  // Iteration order over Map is insertion order — deterministic.
  for (const [id, n] of counts) {
    if (n > bestN) { bestN = n; bestId = id; }
  }
  // Require the sub-category to be a true majority of the cluster,
  // otherwise the sub-theme overrides a correctly generic dept label.
  if (bestN * 2 < cluster.length) return undefined;
  return bestId;
}

// ─── Public entry point ──────────────────────────────────────────────

/**
 * Build themed zones from the current marker set. Deterministic.
 *
 * Empty input → empty output; markers without a `businessCategory`
 * participate in no zone.
 */
export function buildThemedZones(
  markers: readonly CityMapMarker[],
): ThemedZone[] {
  // 1. Group markers by resolved department id. Applies two
  //    classification-integrity safeguards (owner-requested 2027-01-02):
  //
  //    (a) The merchant's sealed `businessCategory` must resolve to a
  //        sealed departmentId or sub-category — unknown slugs are
  //        silently dropped rather than treated as a fallback.
  //
  //    (b) The merchant must ACTUALLY stock at least one on-theme
  //        product per `catalogueDepartmentCounts` /
  //        `catalogueCategoryCounts`. A merchant who slapped
  //        `businessCategory: 'bakery'` on their placement but sells no
  //        bakery items does not join Cake Street. This closes the
  //        "convenient department on one product" loophole.
  const byDept = new Map<DepartmentId, CityMapMarker[]>();
  for (const m of markers) {
    if (!m.businessCategory) continue;
    const resolved = resolveBusinessCategory(m.businessCategory);
    if (!resolved) continue;
    const onThemeProductCount = resolved.categoryId
      ? (m.catalogueCategoryCounts?.[resolved.categoryId] ?? 0)
      : (m.catalogueDepartmentCounts?.[resolved.departmentId] ?? 0);
    if (onThemeProductCount < 1) continue;
    const arr = byDept.get(resolved.departmentId) ?? [];
    arr.push(m);
    byDept.set(resolved.departmentId, arr);
  }

  const zones: ThemedZone[] = [];

  for (const [departmentId, group] of byDept) {
    if (group.length < MIN_MEMBERS) continue;
    const clusters = dbscan(group);

    for (const clusterIdx of clusters) {
      const cluster = clusterIdx.map((i) => group[i]!);
      // Classification-integrity safeguard (c) — owner-requested
      // 2027-01-02: the min-3 rule counts DISTINCT merchants, not
      // placements. A chain with three branches of the same business
      // cannot single-handedly mint a themed street; three different
      // HQ-verified businesses must genuinely cluster within 100 m.
      const distinctBusinesses = new Set(cluster.map((c) => c.businessId)).size;
      if (distinctBusinesses < MIN_MEMBERS) continue;
      const sub = dominantSubCategory(cluster);
      const label = resolveThemedLabel(departmentId, sub);
      if (!label) continue; // e.g. `everything_else`
      const shape = analyseShape(cluster);
      const name = formatThemedName(label, shape.shape);
      if (!name) continue;
      const id = `${departmentId}_${shape.centroid.lat.toFixed(4)}_${shape.centroid.lng.toFixed(4)}`;
      zones.push({
        id,
        departmentId,
        dominantCategoryId: sub,
        name,
        shape: shape.shape,
        centroid: shape.centroid,
        geometry: shape.geometry,
        memberCount: cluster.length,
        memberPlacementIds: cluster.map((c) => c.placementId),
      });
    }
  }

  // Deterministic output order — name, then id (for stable tests and
  // stable client rendering order, which matters for z-index).
  zones.sort((a, b) =>
    a.name === b.name ? a.id.localeCompare(b.id) : a.name.localeCompare(b.name),
  );
  return zones;
}
