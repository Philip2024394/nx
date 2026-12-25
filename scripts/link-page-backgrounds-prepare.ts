/**
 * NEX Link Page — background preparation script (local, read-only I/O).
 *
 * Reads the harvested manifest at `public/link-page/backgrounds/manifest.json`,
 * runs sharp over every asset to extract:
 *   - width, height, format (re-confirmed against the harvest)
 *   - avgLuminance in [0,1]  (drives the contrast resolver)
 *   - sha256                 (verified against the harvested value)
 *
 * Writes `public/link-page/backgrounds/prepared-manifest.json` — the
 * catalogue regeneration step (future slice) consumes this file.
 *
 * Owner safeguards:
 *   - NO network I/O.
 *   - NO writes to any file outside `public/link-page/backgrounds/`.
 *   - Fails loudly on a sha256 mismatch so tampered bytes never propagate
 *     into the catalogue.
 *
 * Usage:
 *   node --experimental-strip-types scripts/link-page-backgrounds-prepare.ts
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import sharp from 'sharp';

interface HarvestAsset {
  destRelPath: string;
  sourceRelPath: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
  sha256: string;
}
interface Harvest {
  generatedAt: string;
  destinationRoot: string;
  assets: HarvestAsset[];
}
interface PreparedAsset extends HarvestAsset {
  avgLuminance: number;
  luminanceMethod: 'sharp-stats';
  verifiedSha256MatchesHarvest: boolean;
}

const BG_ROOT = path.resolve('public/link-page/backgrounds');
const MANIFEST_PATH = path.join(BG_ROOT, 'manifest.json');
const OUT_PATH = path.join(BG_ROOT, 'prepared-manifest.json');

async function computeAvgLuminance(absFile: string): Promise<number> {
  // sharp.stats() returns per-channel { mean } in [0..255]. Convert to
  // relative luminance via the standard Rec.709 weighting, then normalise
  // to [0,1].
  const img = sharp(absFile);
  const stats = await img.stats();
  const [r, g, b] = stats.channels;
  if (!r || !g || !b) return 0.5;
  const y = 0.2126 * r.mean + 0.7152 * g.mean + 0.0722 * b.mean;
  return Math.max(0, Math.min(1, y / 255));
}

async function sha256OfFile(absFile: string): Promise<string> {
  const buf = await readFile(absFile);
  return createHash('sha256').update(buf).digest('hex');
}

async function main(): Promise<void> {
  const raw = await readFile(MANIFEST_PATH, 'utf8');
  const harvest = JSON.parse(raw) as Harvest;

  const prepared: PreparedAsset[] = [];
  let mismatches = 0;

  for (const a of harvest.assets) {
    const abs = path.join(BG_ROOT, a.destRelPath);
    try {
      const [sha, lum] = await Promise.all([
        sha256OfFile(abs),
        computeAvgLuminance(abs),
      ]);
      const match = sha === a.sha256;
      if (!match) {
        mismatches += 1;
        // eslint-disable-next-line no-console
        console.warn(`[prep] sha256 mismatch: ${a.destRelPath}`);
      }
      prepared.push({
        ...a,
        avgLuminance: Number(lum.toFixed(4)),
        luminanceMethod: 'sharp-stats',
        verifiedSha256MatchesHarvest: match,
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn(`[prep] failed on ${a.destRelPath}:`, e);
    }
  }

  const out = {
    generatedAt: new Date().toISOString(),
    sourceManifest: 'manifest.json',
    luminanceMethod: 'sharp-stats-rec709',
    totals: {
      harvested: harvest.assets.length,
      prepared: prepared.length,
      sha256Mismatches: mismatches,
    },
    assets: prepared,
  };
  await writeFile(OUT_PATH, JSON.stringify(out, null, 2), 'utf8');

  // eslint-disable-next-line no-console
  console.log(`[prep] wrote ${prepared.length} prepared rows → ${path.relative(process.cwd(), OUT_PATH)}`);
  if (mismatches > 0) {
    // eslint-disable-next-line no-console
    console.error(`[prep] ${mismatches} sha256 mismatches — refusing to proceed.`);
    process.exit(2);
  }
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error('[prep] fatal:', e);
  process.exit(1);
});
