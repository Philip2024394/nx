/**
 * NEX Live Sponsorship — demo creator + advertiser catalog loader.
 *
 * Reads the static JSON catalogs under `/public/demo-seed/sponsorship/`.
 * Separate module from the campaign store — these are *fixtures* (who
 * exists in the demo), not *state* (what campaigns have been booked).
 *
 * The campaign store (persistence.ts) remains the single source of
 * truth for campaign state. This module is read-only metadata.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { PerformanceMetrics } from '../types.ts';

export interface DemoCreator {
  readonly id: string;
  readonly displayName: string;
  readonly tagline: string;
  readonly accentColor: string;
  readonly portfolioImages: readonly string[];
  readonly metrics: PerformanceMetrics;
  readonly __demo: true;
}

export interface DemoAdvertiser {
  readonly id: string;
  readonly displayName: string;
  readonly shopAccountId: string;
  readonly featuredProductId: string;
  readonly featuredProductTitle: string;
  readonly accentColor: string;
  readonly __demo: true;
}

interface CreatorsFile {
  readonly creators: readonly DemoCreator[];
}

interface AdvertisersFile {
  readonly advertisers: readonly DemoAdvertiser[];
}

const SEED_DIR = path.join(
  process.cwd(),
  'public',
  'demo-seed',
  'sponsorship',
);

let creatorsCache: readonly DemoCreator[] | null = null;
let advertisersCache: readonly DemoAdvertiser[] | null = null;

async function readJson<T>(filename: string): Promise<T> {
  const raw = await fs.readFile(path.join(SEED_DIR, filename), 'utf8');
  return JSON.parse(raw) as T;
}

export async function listDemoCreators(): Promise<readonly DemoCreator[]> {
  if (creatorsCache) return creatorsCache;
  const parsed = await readJson<CreatorsFile>('creators.json');
  creatorsCache = parsed.creators;
  return creatorsCache;
}

export async function getDemoCreator(
  id: string,
): Promise<DemoCreator | undefined> {
  const all = await listDemoCreators();
  return all.find((c) => c.id === id);
}

export async function listDemoAdvertisers(): Promise<
  readonly DemoAdvertiser[]
> {
  if (advertisersCache) return advertisersCache;
  const parsed = await readJson<AdvertisersFile>('advertisers.json');
  advertisersCache = parsed.advertisers;
  return advertisersCache;
}

export async function getDemoAdvertiser(
  id: string,
): Promise<DemoAdvertiser | undefined> {
  const all = await listDemoAdvertisers();
  return all.find((a) => a.id === id);
}
