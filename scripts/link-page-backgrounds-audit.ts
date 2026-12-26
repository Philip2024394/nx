/**
 * NEX Link Page — background library AUDIT (Stage 1).
 *
 * Owner directive 2026-12-26: stop treating this as a file-copying
 * exercise. Produce evidence (dimensions, format, sha256, luminance,
 * duplicates) so the final library is curated, not inflated.
 *
 * Read-only by design:
 *   - No writes outside D:/nx/test-results/background-audit/
 *   - No modification of source images.
 *   - No copying, renaming, or deleting of files.
 *   - No catalogue.ts edits.
 *
 * Inputs:
 *   - NX disk:  public/link-page/backgrounds/{library,library-preview,ireland,wallpapers,shop}/
 *   - nexapp:   C:/Users/Victus/nexapp/public/crown-banners/
 *
 * Outputs under test-results/background-audit/:
 *   - audit.json            full per-asset record
 *   - audit-summary.md      human-readable summary
 *   - duplicates.json       sha256 duplicate groups within + across buckets
 *   - contact-<bucket>-NN.png   PNG contact sheets (16 per sheet by default)
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import * as path from 'node:path';
import sharp from 'sharp';

type Bucket =
  | 'library'
  | 'library-preview'
  | 'ireland'
  | 'wallpapers'
  | 'shop'
  | 'crown-banners';

interface AuditRow {
  bucket: Bucket;
  relPath: string;        // relative to its root
  absPath: string;
  bytes: number;
  width: number;
  height: number;
  aspect: number;         // width / height
  orientation: 'portrait' | 'landscape' | 'square';
  format: string;
  avgLuminance: number;   // 0..1
  sha256: string;
}

const NX_BG_ROOT = path.resolve('D:/nx/public/link-page/backgrounds');
const NEXAPP_CROWN = path.resolve('C:/Users/Victus/nexapp/public/crown-banners');
const OUT_ROOT = path.resolve('D:/nx/test-results/background-audit');

const BUCKETS: Array<{ bucket: Bucket; root: string }> = [
  { bucket: 'library',          root: path.join(NX_BG_ROOT, 'library') },
  { bucket: 'library-preview',  root: path.join(NX_BG_ROOT, 'library-preview') },
  { bucket: 'ireland',          root: path.join(NX_BG_ROOT, 'ireland') },
  { bucket: 'wallpapers',       root: path.join(NX_BG_ROOT, 'wallpapers') },
  { bucket: 'shop',             root: path.join(NX_BG_ROOT, 'shop') },
  { bucket: 'crown-banners',    root: NEXAPP_CROWN },
];

const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

async function sha256OfFile(abs: string): Promise<string> {
  const buf = await readFile(abs);
  return createHash('sha256').update(buf).digest('hex');
}

async function luminance(abs: string): Promise<number> {
  try {
    const stats = await sharp(abs).stats();
    const [r, g, b] = stats.channels;
    if (!r || !g || !b) return 0.5;
    const y = 0.2126 * r.mean + 0.7152 * g.mean + 0.0722 * b.mean;
    return Math.max(0, Math.min(1, y / 255));
  } catch {
    return 0.5;
  }
}

async function dims(abs: string): Promise<{ w: number; h: number; format: string }> {
  const meta = await sharp(abs).metadata();
  return { w: meta.width ?? 0, h: meta.height ?? 0, format: meta.format ?? 'unknown' };
}

async function walk(bucket: Bucket, root: string): Promise<AuditRow[]> {
  const rows: AuditRow[] = [];
  let entries: string[];
  try {
    entries = await readdir(root);
  } catch {
    return rows;
  }
  for (const name of entries) {
    const abs = path.join(root, name);
    const st = await stat(abs);
    if (!st.isFile()) continue;
    const ext = path.extname(name).toLowerCase();
    if (!IMG_EXT.has(ext)) continue;
    try {
      const [sha, lum, d] = await Promise.all([
        sha256OfFile(abs),
        luminance(abs),
        dims(abs),
      ]);
      const aspect = d.h > 0 ? d.w / d.h : 0;
      const orientation: AuditRow['orientation'] =
        aspect > 1.05 ? 'landscape' : aspect < 0.95 ? 'portrait' : 'square';
      rows.push({
        bucket,
        relPath: name,
        absPath: abs,
        bytes: st.size,
        width: d.w,
        height: d.h,
        aspect,
        orientation,
        format: d.format,
        avgLuminance: lum,
        sha256: sha,
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[audit] skipped ${abs}: ${(err as Error).message}`);
    }
  }
  return rows;
}

/** Contact sheet: grid of thumbnails with filename labels underneath. */
async function contactSheet(
  rows: AuditRow[],
  outFile: string,
  opts: { cols: number; thumb: number; label: number } = { cols: 4, thumb: 240, label: 28 },
): Promise<void> {
  const { cols, thumb, label } = opts;
  const rowsN = Math.ceil(rows.length / cols);
  const cellW = thumb + 8;
  const cellH = thumb + label + 8;
  const canvasW = cols * cellW + 8;
  const canvasH = rowsN * cellH + 8;

  const composites: sharp.OverlayOptions[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const cx = (i % cols) * cellW + 8;
    const cy = Math.floor(i / cols) * cellH + 8;
    try {
      const thumbBuf = await sharp(r.absPath)
        .resize(thumb, thumb, { fit: 'cover', position: 'centre' })
        .png()
        .toBuffer();
      composites.push({ input: thumbBuf, left: cx, top: cy });
    } catch {
      // fall through — skip broken image
    }
    const labelSvg = `<svg width="${thumb}" height="${label}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#000"/>
      <text x="4" y="${label - 8}" font-family="Arial, sans-serif" font-size="11" fill="#fff">${
        escapeXml(r.relPath.length > 32 ? r.relPath.slice(0, 29) + '...' : r.relPath)
      }</text>
      <text x="4" y="${label - 2}" font-family="Arial, sans-serif" font-size="8" fill="#9ca3af">${
        r.width}×${r.height} ${r.format} ${(r.bytes/1024).toFixed(0)}kB
      </text>
    </svg>`;
    composites.push({ input: Buffer.from(labelSvg), left: cx, top: cy + thumb });
  }

  await sharp({
    create: { width: canvasW, height: canvasH, channels: 3, background: '#111827' },
  })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(outFile);
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}

function group<T, K extends string>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const k = key(r);
    const arr = m.get(k) ?? [];
    arr.push(r);
    m.set(k, arr);
  }
  return m;
}

function filenameStem(p: string): string {
  return path.basename(p).replace(/\.[^.]+$/, '').toLowerCase();
}

async function main(): Promise<void> {
  await mkdir(OUT_ROOT, { recursive: true });

  const all: AuditRow[] = [];
  for (const { bucket, root } of BUCKETS) {
    // eslint-disable-next-line no-console
    console.log(`[audit] walking ${bucket} :: ${root}`);
    const rows = await walk(bucket, root);
    // eslint-disable-next-line no-console
    console.log(`[audit]   ${rows.length} files`);
    all.push(...rows);
  }

  // Full audit JSON
  await writeFile(
    path.join(OUT_ROOT, 'audit.json'),
    JSON.stringify(all, null, 2),
    'utf8',
  );

  // Duplicate detection — exact sha256 match within + across buckets.
  const bySha = group(all, (r) => r.sha256 as 'sha');
  const dupGroups: Array<{ sha256: string; files: Array<{ bucket: Bucket; relPath: string }>}> = [];
  for (const [sha, files] of bySha) {
    if (files.length > 1) {
      dupGroups.push({
        sha256: sha,
        files: files.map((f) => ({ bucket: f.bucket, relPath: f.relPath })),
      });
    }
  }

  // Filename-stem near-dup check (library vs library-preview)
  const libStems = new Set(all.filter((r) => r.bucket === 'library').map((r) => filenameStem(r.relPath)));
  const previewStems = all.filter((r) => r.bucket === 'library-preview');
  const previewStemMatches = previewStems.filter((r) => libStems.has(filenameStem(r.relPath))).length;

  await writeFile(
    path.join(OUT_ROOT, 'duplicates.json'),
    JSON.stringify({
      exactSha256Groups: dupGroups,
      exactSha256DuplicateCount: dupGroups.reduce((n, g) => n + g.files.length - 1, 0),
      libraryVsPreview: {
        libraryCount: libStems.size,
        previewCount: previewStems.length,
        previewStemsMatchingLibrary: previewStemMatches,
      },
    }, null, 2),
    'utf8',
  );

  // Contact sheets — 16 per sheet (4×4), one or more sheets per bucket.
  const SHEET_SIZE = 16;
  const byBucket = group(all, (r) => r.bucket);
  for (const [bucket, rows] of byBucket) {
    rows.sort((a, b) => a.relPath.localeCompare(b.relPath));
    for (let i = 0; i < rows.length; i += SHEET_SIZE) {
      const slice = rows.slice(i, i + SHEET_SIZE);
      const sheetIdx = Math.floor(i / SHEET_SIZE) + 1;
      const out = path.join(OUT_ROOT, `contact-${bucket}-${String(sheetIdx).padStart(2, '0')}.png`);
      await contactSheet(slice, out);
      // eslint-disable-next-line no-console
      console.log(`[audit] wrote ${out} (${slice.length} imgs)`);
    }
  }

  // Human-readable summary
  const lines: string[] = [];
  lines.push('# NEX Link Page — Background Library Audit');
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('## Per-bucket counts');
  lines.push('');
  lines.push('| Bucket | Files | Portrait | Landscape | Square | Min px | Max px | Formats |');
  lines.push('|---|---:|---:|---:|---:|---|---|---|');
  for (const [bucket, rows] of byBucket) {
    const portrait = rows.filter((r) => r.orientation === 'portrait').length;
    const landscape = rows.filter((r) => r.orientation === 'landscape').length;
    const square = rows.filter((r) => r.orientation === 'square').length;
    const widths = rows.map((r) => r.width).filter((w) => w > 0);
    const heights = rows.map((r) => r.height).filter((h) => h > 0);
    const minPx = Math.min(...widths, ...heights);
    const maxPx = Math.max(...widths, ...heights);
    const formats = Array.from(new Set(rows.map((r) => r.format))).join(', ');
    lines.push(`| ${bucket} | ${rows.length} | ${portrait} | ${landscape} | ${square} | ${minPx} | ${maxPx} | ${formats} |`);
  }
  lines.push('');
  lines.push('## Duplicate summary');
  lines.push('');
  lines.push(`- Exact sha256 duplicate groups: **${dupGroups.length}**`);
  lines.push(`- Total duplicate files (groups × (members−1)): **${dupGroups.reduce((n, g) => n + g.files.length - 1, 0)}**`);
  lines.push(`- library-preview filenames also present in library: **${previewStemMatches}/${previewStems.length}**`);
  lines.push('');
  lines.push('See duplicates.json for the full groups and audit.json for per-file data.');

  await writeFile(path.join(OUT_ROOT, 'audit-summary.md'), lines.join('\n'), 'utf8');

  // eslint-disable-next-line no-console
  console.log(`[audit] wrote ${path.join(OUT_ROOT, 'audit-summary.md')}`);
  // eslint-disable-next-line no-console
  console.log(`[audit] done — ${all.length} files audited`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error('[audit] FATAL', e);
  process.exit(1);
});
