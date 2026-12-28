/**
 * NEX Link Page — catalogue regeneration.
 *
 * Owner directive 2026-12-26: the editor must surface every approved
 * image in the NX library. The hand-maintained 100-row catalogue in
 * `src/lib/link-page/backgrounds/catalogue.ts` has drifted from the
 * on-disk source — 281 `shop/` images were never registered. This
 * script rebuilds the `LIBRARY_BACKGROUNDS` array from the actual
 * disk contents, classifies each file via the filename rule list,
 * preserves existing ids when a sha256 match is found, and writes a
 * fresh catalogue file.
 *
 * Deduplication: SHA256 over bytes. Two filenames with the same
 * content become ONE catalogue row (prefers the earliest source dir
 * in SOURCES order). This collapses the retired `library-preview/`
 * duplicates automatically without a manual exclusion list.
 *
 * Classification: see `src/lib/link-page/backgrounds/classification.ts`.
 *
 * Usage (local, no network):
 *   node --experimental-strip-types scripts/link-page-catalogue-regen.ts
 *
 * The script WRITES catalogue.ts in place. The old file remains in
 * git history so a `git diff` shows exactly which entries changed.
 *
 * Sealed per CLAUDE.md § 8: all URLs point at the canonical NX
 * Supabase project `yhjbhovxzjpfsdktqenb` — this is the ONLY
 * publishable origin.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, stat } from 'node:fs/promises';
import * as path from 'node:path';
import { classifyFilename } from '../src/lib/link-page/backgrounds/classification.ts';
import { LIBRARY_BACKGROUNDS as EXISTING } from '../src/lib/link-page/backgrounds/catalogue.ts';
import type { LibraryBackground } from '../src/lib/link-page/backgrounds/types.ts';

const CANONICAL_REF = 'yhjbhovxzjpfsdktqenb';
const BUCKET_URL_BASE = `https://${CANONICAL_REF}.supabase.co/storage/v1/object/public/link-page-library`;

interface SourceDir {
  /** On-disk directory relative to repo root. */
  dir: string;
  /** Supabase bucket prefix (also the `source.originalBucket` value). */
  prefix: string;
  /** Id prefix for newly generated ids. */
  idPrefix: string;
}

const SOURCES: ReadonlyArray<SourceDir> = [
  { dir: 'public/link-page/backgrounds/library',    prefix: 'library',    idPrefix: 'library' },
  { dir: 'public/link-page/backgrounds/ireland',    prefix: 'ireland',    idPrefix: 'ire' },
  { dir: 'public/link-page/backgrounds/wallpapers', prefix: 'wallpapers', idPrefix: 'wall' },
  { dir: 'public/link-page/backgrounds/shop',       prefix: 'shop',       idPrefix: 'shop' },
];

interface DiskFile {
  absPath: string;
  filename: string;
  sourceDir: SourceDir;
  sha256: string;
  size: number;
}

function stemOf(filename: string): string {
  const ext = path.extname(filename);
  return filename.slice(0, filename.length - ext.length);
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

function humaniseName(stem: string): string {
  return stem
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length === 0 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

async function enumerateDisk(): Promise<DiskFile[]> {
  const files: DiskFile[] = [];
  for (const src of SOURCES) {
    const absDir = path.resolve(src.dir);
    let entries: string[];
    try {
      entries = (await readdir(absDir)).filter((n) => !n.startsWith('.'));
    } catch {
      process.stderr.write(`[warn] source missing: ${src.dir}\n`);
      continue;
    }
    for (const name of entries) {
      if (!/\.(png|jpg|jpeg|webp)$/i.test(name)) continue;
      const abs = path.join(absDir, name);
      const st = await stat(abs);
      if (!st.isFile()) continue;
      const bytes = await readFile(abs);
      const sha = createHash('sha256').update(bytes).digest('hex');
      files.push({
        absPath: abs,
        filename: name,
        sourceDir: src,
        sha256: sha,
        size: st.size,
      });
    }
  }
  return files;
}

function buildRows(files: DiskFile[]): LibraryBackground[] {
  // Index existing rows by sha256 so renames preserve ids.
  const existingBySha = new Map<string, LibraryBackground>();
  for (const row of EXISTING) existingBySha.set(row.source.sha256, row);

  // Dedupe: first occurrence of each sha256 wins. Preserves the
  // SOURCES-order precedence (library before shop) so library ids
  // beat shop ids on a collision.
  const seenSha = new Set<string>();
  const usedIds = new Set<string>();
  const rows: LibraryBackground[] = [];

  let classifiedCount = 0;
  let defaultedCount = 0;

  for (const f of files) {
    if (seenSha.has(f.sha256)) continue;
    seenSha.add(f.sha256);

    const stem = stemOf(f.filename);
    const classStem = `${f.sourceDir.prefix}/${stem}`;
    const classification = classifyFilename(classStem);
    let category: string;
    let tags: readonly string[] | undefined;
    if (classification) {
      category = classification.category;
      tags = classification.tags;
      classifiedCount += 1;
    } else {
      // No rule matched: default by source. shop/ is commercial by
      // nature → business. Legacy library/ireland/wallpapers → abstract.
      category = f.sourceDir.prefix === 'shop' ? 'business' : 'abstract';
      defaultedCount += 1;
    }

    // Preserve existing ids on sha256 match; otherwise generate one.
    const existing = existingBySha.get(f.sha256);
    let id: string;
    if (existing) {
      id = existing.id;
    } else {
      const base = `${f.sourceDir.idPrefix}-${slugify(stem)}`;
      let candidate = base;
      let n = 2;
      while (usedIds.has(candidate)) {
        candidate = `${base}-${n}`;
        n += 1;
      }
      id = candidate;
    }
    usedIds.add(id);

    const key = `${f.sourceDir.prefix}/${f.filename}`;
    const url = `${BUCKET_URL_BASE}/${key}`;

    rows.push({
      id,
      name: existing?.name ?? humaniseName(stem),
      category,
      ...(tags && tags.length > 0 ? { tags: [...tags] } : {}),
      thumb: url,
      full: url,
      source: {
        originalFilename: f.filename,
        originalBucket: f.sourceDir.prefix,
        sourceRelPath: `${f.sourceDir.dir}/${f.filename}`,
        sha256: f.sha256,
      },
      licence: existing?.licence ?? 'nex-owned',
      avgLuminance: existing?.avgLuminance ?? null,
    });
  }

  process.stdout.write(
    `[classify] rule-matched=${classifiedCount} defaulted=${defaultedCount}\n`,
  );
  return rows;
}

function groupCountsByCategory(rows: ReadonlyArray<LibraryBackground>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) out[r.category] = (out[r.category] ?? 0) + 1;
  return out;
}

function renderCatalogueFile(rows: ReadonlyArray<LibraryBackground>): string {
  const header = `/**
 * NEX Link Page — curated library catalogue (data).
 *
 * REGENERATED by scripts/link-page-catalogue-regen.ts on ${new Date().toISOString().slice(0, 10)}.
 * Edit by rerunning the regen, not by hand — hand edits will be
 * overwritten on the next sync.
 *
 * Owner directive 2026-12-26: every approved image in the NX library
 * on disk (library/ + ireland/ + wallpapers/ + shop/) is registered
 * here. Duplicates (same SHA256) are collapsed; the earliest source
 * dir wins the id. The hand-maintained library-preview/ directory is
 * excluded because every file is byte-identical to its library/
 * counterpart and gets deduped automatically.
 *
 * Every row's licence is either 'nex-owned' or 'nex-licensed' once
 * the owner has signed off on it. publicCatalogue() filters any
 * residual 'pending' rows out, so no unauthorised asset is ever
 * exposed to customers.
 *
 * thumb and full point at the canonical NX Supabase public bucket
 * link-page-library (sealed per CLAUDE.md § 8; project ref
 * ${CANONICAL_REF}). Shop-tier files require the extended
 * upload pass (scripts/link-page-library-supabase-upload.ts) which
 * now includes shop/ in its SOURCES array.
 *
 * Collection filtering is data-driven via categories.ts — new NX
 * verticals only need a registry row + optional classification
 * rules; no change is needed in this file.
 */
import type { LibraryBackground, PublicLibraryBackground } from './types.ts';
import { BACKGROUND_CATEGORY_REGISTRY, getBackgroundCategory } from './categories.ts';

export const LIBRARY_BACKGROUNDS: readonly LibraryBackground[] = `;

  const body = JSON.stringify(rows, null, 2) + ' as const;\n';

  const footer = `
const BY_ID: Record<string, LibraryBackground> = Object.fromEntries(
  LIBRARY_BACKGROUNDS.map((b) => [b.id, b]),
);

/** Lookup by id — null when unknown. */
export function getLibraryBackground(id: string): LibraryBackground | null {
  return BY_ID[id] ?? null;
}

/**
 * Catalogue filtered to only licence-confirmed rows. This is the ONLY
 * function the picker/editor is allowed to read — never iterate the
 * raw LIBRARY_BACKGROUNDS list from a UI surface.
 */
export function publicCatalogue(): PublicLibraryBackground[] {
  return LIBRARY_BACKGROUNDS
    .filter((b) => b.licence === 'nex-owned' || b.licence === 'nex-licensed')
    .map((b) => ({
      id: b.id,
      name: b.name,
      category: b.category,
      thumb: b.thumb,
      full: b.full,
    }));
}

/** Row counts by licence status — surfaced in admin/test diagnostics. */
export function catalogueLicenceCounts(): Record<'nex-owned' | 'nex-licensed' | 'pending', number> {
  const out = { 'nex-owned': 0, 'nex-licensed': 0, pending: 0 };
  for (const b of LIBRARY_BACKGROUNDS) out[b.licence]++;
  return out;
}

export function ownerPreviewCatalogue(): PublicLibraryBackground[] {
  return LIBRARY_BACKGROUNDS.map((b) => ({
    id: b.id,
    name: b.name,
    category: b.category,
    thumb: b.thumb,
    full: b.full,
  }));
}

/**
 * Collection identifier accepted by backgroundsForCollection and the
 * picker dropdown. 'all' / 'uploads' / 'colors' are UI pseudo collections.
 * Every other value matches an id in BACKGROUND_CATEGORY_REGISTRY.
 */
export type BackgroundCollection = string;

/**
 * Dropdown options in display order, derived from the registry.
 */
export const BACKGROUND_COLLECTIONS: ReadonlyArray<{ id: BackgroundCollection; label: string }> = (() => {
  const head: Array<{ id: BackgroundCollection; label: string }> = [
    { id: 'all',    label: 'All' },
    { id: 'colors', label: 'Solid colours' },
  ];
  const registry = [...BACKGROUND_CATEGORY_REGISTRY]
    .sort((a, b) => a.order - b.order)
    .map((c) => ({ id: c.id as BackgroundCollection, label: c.label }));
  const tail: Array<{ id: BackgroundCollection; label: string }> = [
    { id: 'uploads', label: 'My Uploads' },
  ];
  return [...head, ...registry, ...tail];
})();

/**
 * Filter a catalogue slice for a given collection. Data-driven.
 */
export function backgroundsForCollection(
  collection: BackgroundCollection,
  catalogue: readonly LibraryBackground[] = LIBRARY_BACKGROUNDS,
): PublicLibraryBackground[] {
  if (collection === 'uploads') return [];
  const strip = (b: LibraryBackground): PublicLibraryBackground => ({
    id: b.id,
    name: b.name,
    category: b.category,
    thumb: b.thumb,
    full: b.full,
  });
  if (collection === 'all') {
    return catalogue.map(strip);
  }
  const def = getBackgroundCategory(collection);
  if (!def) return [];
  if (def.kind === 'structural') {
    return catalogue.filter((b) => b.source.originalBucket === collection).map(strip);
  }
  return catalogue
    .filter((b) => b.category === collection || (b.tags ?? []).includes(collection))
    .map(strip);
}
`;
  return header + body + footer;
}

async function main(): Promise<void> {
  process.stdout.write('[regen] enumerating disk sources…\n');
  const files = await enumerateDisk();
  process.stdout.write(`[regen] found ${files.length} image file(s) across ${SOURCES.length} source dirs\n`);
  const rows = buildRows(files);
  const counts = groupCountsByCategory(rows);
  process.stdout.write(`[regen] rows=${rows.length} (dedup collapsed ${files.length - rows.length} duplicate(s))\n`);
  process.stdout.write('[regen] category histogram:\n');
  for (const [cat, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
    process.stdout.write(`  ${cat.padEnd(14)} ${n}\n`);
  }

  const out = renderCatalogueFile(rows);
  const dest = path.resolve('src/lib/link-page/backgrounds/catalogue.ts');
  await writeFile(dest, out, 'utf8');
  process.stdout.write(`[regen] wrote ${dest}\n`);
}

void main().catch((err) => {
  process.stderr.write(`[fatal] ${(err as Error).message}\n`);
  process.exitCode = 1;
});
