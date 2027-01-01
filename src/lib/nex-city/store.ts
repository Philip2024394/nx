/**
 * NEX City local store — dev persistence for city environments, assets,
 * and merchant placements.
 *
 * Intentionally separate from `src/lib/data/store.ts`. Mixing NEX City
 * records into the main store would dissolve the doctrine boundary: the
 * whole point is that business surfaces cannot accidentally read or
 * write city state. A distinct file + distinct collection set makes the
 * separation mechanical.
 *
 * Production persistence will back this with Supabase (tables in
 * migrations 0052_city_environments.sql + 0053_city_rls.sql, both
 * authored but UNAPPLIED per §15 guardrails). The public surface of this
 * module is designed to stay identical when swapped.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  emptyNexCityStore,
  DEFAULT_STREET_SLOT_COUNT,
  type CityAsset,
  type CityEnvironment,
  type CityMerchantPlacement,
  type CityStreet,
  type NexCityStore,
} from './types.ts';

const STORE_FILENAME = 'nex-city-store.json';

/**
 * Absolute path to the on-disk JSON store. Resolves from the process
 * cwd so tests can redirect it via chdir, matching the main store's
 * discovery pattern.
 */
function storePath(): string {
  return path.resolve(process.cwd(), 'data', STORE_FILENAME);
}

let cache: NexCityStore | null = null;

async function load(): Promise<NexCityStore> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(storePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<NexCityStore>;
    // Migrate-on-read for stores written before Phase 7 introduced
    // `cityStreets`. Missing key collapses to an empty record; existing
    // placements keep their `streetId`/`slotIndex` as null.
    cache = {
      ...emptyNexCityStore(),
      ...parsed,
      cityStreets: parsed.cityStreets ?? {},
    };
    return cache;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      cache = emptyNexCityStore();
      return cache;
    }
    throw err;
  }
}

async function persist(): Promise<void> {
  if (!cache) return;
  const p = storePath();
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, JSON.stringify(cache, null, 2), 'utf8');
}

/** Test-only — drops the in-memory cache. Does NOT touch disk. */
export function __resetNexCityStoreCache(): void {
  cache = null;
}

/* ───────────────────────── Environments ───────────────────────── */

export async function listEnvironments(opts?: {
  publishedOnly?: boolean;
}): Promise<CityEnvironment[]> {
  const s = await load();
  const rows = Object.values(s.cityEnvironments);
  return opts?.publishedOnly ? rows.filter((r) => r.isPublished) : rows;
}

export async function getEnvironmentBySlug(
  slug: string,
): Promise<CityEnvironment | null> {
  const s = await load();
  return (
    Object.values(s.cityEnvironments).find((r) => r.slug === slug) ?? null
  );
}

export async function getEnvironment(
  id: string,
): Promise<CityEnvironment | null> {
  const s = await load();
  return s.cityEnvironments[id] ?? null;
}

export async function upsertEnvironment(env: CityEnvironment): Promise<void> {
  const s = await load();
  s.cityEnvironments[env.id] = env;
  await persist();
}

/* ─────────────────────────── Assets ─────────────────────────── */

export async function listAssets(): Promise<CityAsset[]> {
  const s = await load();
  return Object.values(s.cityAssets);
}

export async function getAsset(id: string): Promise<CityAsset | null> {
  const s = await load();
  return s.cityAssets[id] ?? null;
}

export async function upsertAsset(asset: CityAsset): Promise<void> {
  const s = await load();
  s.cityAssets[asset.id] = asset;
  await persist();
}

/* ─────────────────────── Merchant placements ─────────────────────── */

export async function listPlacements(opts?: {
  environmentId?: string;
  approvedOnly?: boolean;
  streetId?: string;
}): Promise<CityMerchantPlacement[]> {
  const s = await load();
  let rows = Object.values(s.cityPlacements);
  if (opts?.environmentId)
    rows = rows.filter((r) => r.environmentId === opts.environmentId);
  if (opts?.streetId) rows = rows.filter((r) => r.streetId === opts.streetId);
  if (opts?.approvedOnly) rows = rows.filter((r) => r.approvedBy !== null);
  return rows;
}

export async function getPlacement(
  id: string,
): Promise<CityMerchantPlacement | null> {
  const s = await load();
  return s.cityPlacements[id] ?? null;
}

export async function upsertPlacement(
  placement: CityMerchantPlacement,
): Promise<void> {
  // Slot-index discipline (Phase 7): when a placement is bound to a
  // street, `slotIndex` MUST be an integer in [0, slotCount). The range
  // upper bound defaults to DEFAULT_STREET_SLOT_COUNT when the target
  // street is missing from cache (legacy/in-flight writes).
  if (placement.streetId != null) {
    if (
      placement.slotIndex == null ||
      !Number.isInteger(placement.slotIndex) ||
      placement.slotIndex < 0
    ) {
      throw new Error(
        `Placement bound to streetId=${placement.streetId} requires an integer slotIndex >= 0`,
      );
    }
    const s = await load();
    const street = s.cityStreets[placement.streetId];
    const cap = street?.slotCount ?? DEFAULT_STREET_SLOT_COUNT;
    if (placement.slotIndex >= cap) {
      throw new Error(
        `slotIndex ${placement.slotIndex} exceeds street capacity ${cap}`,
      );
    }
    // Uniqueness: one business per (street, slot). Other slots may be
    // overwritten but two placements cannot collide on a slot.
    for (const other of Object.values(s.cityPlacements)) {
      if (other.id === placement.id) continue;
      if (
        other.streetId === placement.streetId &&
        other.slotIndex === placement.slotIndex
      ) {
        throw new Error(
          `slotIndex ${placement.slotIndex} on street ${placement.streetId} is already taken by placement ${other.id}`,
        );
      }
    }
  }
  const s = await load();
  s.cityPlacements[placement.id] = placement;
  await persist();
}

export async function deletePlacement(id: string): Promise<boolean> {
  const s = await load();
  if (!(id in s.cityPlacements)) return false;
  delete s.cityPlacements[id];
  await persist();
  return true;
}

/* ──────────────────────── Virtual streets ──────────────────────── */

export async function listStreets(opts?: {
  districtSlug?: string;
  publishedOnly?: boolean;
}): Promise<CityStreet[]> {
  const s = await load();
  let rows = Object.values(s.cityStreets);
  if (opts?.districtSlug)
    rows = rows.filter((r) => r.districtSlug === opts.districtSlug);
  if (opts?.publishedOnly) rows = rows.filter((r) => r.isPublished);
  return rows.sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function getStreetBySlug(
  districtSlug: string,
  slug: string,
): Promise<CityStreet | null> {
  const s = await load();
  return (
    Object.values(s.cityStreets).find(
      (r) => r.districtSlug === districtSlug && r.slug === slug,
    ) ?? null
  );
}

export async function getStreet(id: string): Promise<CityStreet | null> {
  const s = await load();
  return s.cityStreets[id] ?? null;
}

export async function upsertStreet(street: CityStreet): Promise<void> {
  if (
    !Number.isInteger(street.slotCount) ||
    street.slotCount <= 0 ||
    street.slotCount > 16
  ) {
    throw new Error(
      `CityStreet.slotCount must be an integer in (0, 16]; got ${street.slotCount}`,
    );
  }
  const s = await load();
  s.cityStreets[street.id] = street;
  await persist();
}

/* ───────────────────────── Snapshot ───────────────────────── */

/** Read-only snapshot for debugging / tests. */
export async function snapshot(): Promise<NexCityStore> {
  const s = await load();
  return JSON.parse(JSON.stringify(s)) as NexCityStore;
}
