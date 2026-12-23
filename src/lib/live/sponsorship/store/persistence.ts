/**
 * NEX Live — Creator Sponsorship / Shop Shelf / Free Discovery persistence.
 *
 * ──────────────────────────────────────────────────────────────────────────
 *  !! DEVELOPMENT persistence — SINGLE-INSTANCE ONLY !!
 * ──────────────────────────────────────────────────────────────────────────
 *
 * This module is a dev-only JSON sidecar. It is NOT production-safe:
 *
 *   • It assumes a single application instance. A process-local mutex
 *     (see `withSerializedWrite`) does NOT protect against two Next.js
 *     servers writing the same file.
 *   • `fs.writeFile` + debounced persistence is NOT a durable
 *     transactional substrate.
 *   • No ACID guarantees. No crash recovery beyond "last persisted file".
 *
 * Owner safeguard 2026-12-23: do NOT treat this as approved commercial
 * architecture. When shipping sponsorship for real, a database-backed
 * rewrite is required. RLS SQL has been drafted review-only at
 * `D:\nx-audit\2026-12-23\sponsorship\rls-review-only.sql`.
 *
 * File isolation (safeguard 1):
 *   • Sponsorship data lives in `data/sponsorship.json`, SEPARATE from
 *     the Live feed sidecar at `data/live.json`.
 *   • No cross-write between the two files.
 *   • A startup banner is emitted the first time this module is loaded
 *     so the single-instance limitation is visible in dev logs.
 *
 * Serialization (safeguard 3 enabler):
 *   • Every write path MUST go through `withSerializedWrite(fn)`.
 *   • The mutex provides a critical section inside which capacity
 *     checks + state-machine transitions happen atomically from the
 *     perspective of the single process.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

import type {
  SponsorshipCampaign,
  DemoAdvertiserBusiness,
  DemoFeaturedProduct,
  RenewalOffer,
} from '../types.ts';

// ---------------------------------------------------------------------------
// Sidecar shape.
// ---------------------------------------------------------------------------

export interface SponsorshipStore {
  readonly schemaVersion: 1;
  advertisers: Record<string, DemoAdvertiserBusiness>;
  featuredProducts: Record<string, DemoFeaturedProduct>;
  /** Campaign id → campaign. */
  campaigns: Record<string, SponsorshipCampaign>;
  /** Renewal offers keyed by campaignId (one offer per expiring campaign). */
  renewalOffers: Record<string, RenewalOffer>;
}

function emptyStore(): SponsorshipStore {
  return {
    schemaVersion: 1,
    advertisers: {},
    featuredProducts: {},
    campaigns: {},
    renewalOffers: {},
  };
}

// ---------------------------------------------------------------------------
// File location — isolated from the Live feed sidecar.
// ---------------------------------------------------------------------------

function resolveSponsorshipDataFile(): string {
  // Test harnesses may set NEX_LIVE_SPONSORSHIP_DATA_FILE to an isolated
  // temp path so unit tests do not stomp on the dev sidecar at
  // data/sponsorship.json. Production never sets this env var — the
  // module is dev-only anyway.
  const override = process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE;
  if (override && override.length > 0) {
    return override;
  }
  return path.join(process.cwd(), 'data', 'sponsorship.json');
}

export function sponsorshipDataFilePath(): string {
  return resolveSponsorshipDataFile();
}

// ---------------------------------------------------------------------------
// Startup banner — emitted once per module instance.
// ---------------------------------------------------------------------------

let bannerEmitted = false;
function emitStartupBannerOnce(): void {
  if (bannerEmitted) return;
  bannerEmitted = true;
  // eslint-disable-next-line no-console
  console.warn(
    '[NEX Live Sponsorship] DEVELOPMENT persistence — single-instance only. ' +
      'Not production-safe. Not approved commercial architecture.',
  );
}

// ---------------------------------------------------------------------------
// In-memory singleton + lazy load.
// ---------------------------------------------------------------------------

let mem: SponsorshipStore | null = null;
let loadPromise: Promise<SponsorshipStore> | null = null;

async function load(): Promise<SponsorshipStore> {
  emitStartupBannerOnce();
  if (mem) return mem;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(resolveSponsorshipDataFile(), 'utf8');
      const parsed = JSON.parse(raw) as Partial<SponsorshipStore>;
      mem = {
        schemaVersion: 1,
        advertisers: parsed.advertisers ?? {},
        featuredProducts: parsed.featuredProducts ?? {},
        campaigns: (parsed.campaigns ?? {}) as Record<
          string,
          SponsorshipCampaign
        >,
        renewalOffers: parsed.renewalOffers ?? {},
      };
    } catch {
      mem = emptyStore();
    }
    return mem;
  })();
  return loadPromise;
}

export async function ensureLoaded(): Promise<void> {
  await load();
}

// ---------------------------------------------------------------------------
// Serialized-write mutex — the critical section every state-machine
// transition runs inside. A simple promise chain is sufficient for
// single-instance dev.
// ---------------------------------------------------------------------------

let writeChain: Promise<unknown> = Promise.resolve();

export async function withSerializedWrite<T>(
  fn: (store: SponsorshipStore) => Promise<T> | T,
): Promise<T> {
  const run = async (): Promise<T> => {
    const store = await load();
    const result = await fn(store);
    await persistNow();
    return result;
  };
  // Chain: next write waits for the current one to finish — or fail. On
  // failure we still allow the chain to progress, so one bad write does
  // not deadlock subsequent writes.
  const next = writeChain.then(run, run);
  writeChain = next.catch(() => undefined);
  return next;
}

async function persistNow(): Promise<void> {
  if (!mem) return;
  await fs.mkdir(path.dirname(resolveSponsorshipDataFile()), { recursive: true });
  await fs.writeFile(
    resolveSponsorshipDataFile(),
    JSON.stringify(mem, null, 2),
    'utf8',
  );
}

// ---------------------------------------------------------------------------
// Read-only snapshot — consumed by GET endpoints and the shelf ranker.
// ---------------------------------------------------------------------------

export async function readSnapshot(): Promise<SponsorshipStore> {
  const store = await load();
  // Deep clone so callers cannot mutate the in-memory singleton.
  return JSON.parse(JSON.stringify(store)) as SponsorshipStore;
}

// ---------------------------------------------------------------------------
// Test-only reset — never exposed in production code paths.
// ---------------------------------------------------------------------------

export function __resetInMemoryForTests(): void {
  mem = emptyStore();
  loadPromise = null;
  writeChain = Promise.resolve();
  bannerEmitted = false;
}

export async function __useTempFileForTests(tmpPath: string): Promise<void> {
  // Redirect in-memory to a fresh empty store + override the data file
  // via a module-level getter is not possible without restructure; tests
  // instead rely on __resetInMemoryForTests + a unique cwd. This helper
  // is reserved for future test infra and currently a no-op.
  void tmpPath;
  __resetInMemoryForTests();
}
