/**
 * NEX Live footer — persistence sidecar (dev-only, single-instance).
 *
 * Isolated from the Batch C sponsorship sidecar by design (owner-sealed
 * 2026-12-23 separation rule: organic rotation MUST NOT share a table with
 * paid campaigns). Path defaults to `data/live-footer-placements.json`,
 * overridable via `NEX_LIVE_FOOTER_PLACEMENT_DATA_FILE`.
 *
 * Same single-instance limitation as the sponsorship sidecar — do NOT
 * treat this as approved commercial architecture. See the Batch C
 * persistence module for the full dev-only disclaimer.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

import type { FooterPlacementStore } from '../types.ts';

function empty(): FooterPlacementStore {
  return {
    schemaVersion: 1,
    activePlacements: {},
    placementHistory: {},
    fairExposureTally: {},
  };
}

function resolveDataFile(): string {
  const override = process.env.NEX_LIVE_FOOTER_PLACEMENT_DATA_FILE;
  if (override && override.length > 0) return override;
  return path.join(process.cwd(), 'data', 'live-footer-placements.json');
}

export function footerDataFilePath(): string {
  return resolveDataFile();
}

let bannerEmitted = false;
function emitStartupBannerOnce(): void {
  if (bannerEmitted) return;
  bannerEmitted = true;
  // eslint-disable-next-line no-console
  console.warn(
    '[NEX Live Footer] DEVELOPMENT persistence — single-instance only. ' +
      'Organic rotation sidecar is isolated from the paid-campaign sidecar.',
  );
}

let mem: FooterPlacementStore | null = null;
let loadPromise: Promise<FooterPlacementStore> | null = null;

async function load(): Promise<FooterPlacementStore> {
  emitStartupBannerOnce();
  if (mem) return mem;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(resolveDataFile(), 'utf8');
      const parsed = JSON.parse(raw) as Partial<FooterPlacementStore>;
      mem = {
        schemaVersion: 1,
        activePlacements: parsed.activePlacements ?? {},
        placementHistory: parsed.placementHistory ?? {},
        fairExposureTally: parsed.fairExposureTally ?? {},
      };
    } catch {
      mem = empty();
    }
    return mem;
  })();
  return loadPromise;
}

export async function ensureLoaded(): Promise<void> {
  await load();
}

let writeChain: Promise<unknown> = Promise.resolve();

export async function withSerializedWrite<T>(
  fn: (store: FooterPlacementStore) => Promise<T> | T,
): Promise<T> {
  const run = async (): Promise<T> => {
    const store = await load();
    const result = await fn(store);
    await persistNow();
    return result;
  };
  const next = writeChain.then(run, run);
  writeChain = next.catch(() => undefined);
  return next;
}

async function persistNow(): Promise<void> {
  if (!mem) return;
  await fs.mkdir(path.dirname(resolveDataFile()), { recursive: true });
  await fs.writeFile(
    resolveDataFile(),
    JSON.stringify(mem, null, 2),
    'utf8',
  );
}

export async function readSnapshot(): Promise<FooterPlacementStore> {
  const store = await load();
  return JSON.parse(JSON.stringify(store)) as FooterPlacementStore;
}

export function __resetInMemoryForTests(): void {
  // Set mem to null (not empty()) so the next load() actually reads from
  // the sidecar — tests that simulate a server restart depend on the
  // disk being the source of truth after this call.
  mem = null;
  loadPromise = null;
  writeChain = Promise.resolve();
  bannerEmitted = false;
}
