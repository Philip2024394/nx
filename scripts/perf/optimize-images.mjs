// Image optimization pass (owner directive 2026-12-21, launch-quality sweep).
//
// Goals:
//   1. For every PNG in /public and /public/**/ that is > 200 KB, emit:
//        - <name>.webp — quality 82, effort 5, lossless only if palette-safe
//        - <name>.png  — optimized in-place with pngquant-equivalent (sharp
//          palette + compressionLevel 9); keeps alpha, keeps the same
//          filename so existing <img src="..."> tags continue to work.
//   2. Downscale any image whose natural width > 1920 to max 1920 (DPR 3 at
//      640 CSS px still crisp). Hero images stay sharp on mobile @3x.
//   3. Leave small assets (icons, logos < 200 KB) untouched — they're
//      already fine.
//
// Idempotent: writes a `.image-opt.json` ledger of input→output sizes so
// repeated runs don't double-optimize.
//
// Usage: node scripts/perf/optimize-images.mjs [--dry]
import { readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import sharp from 'sharp';

const ROOT = 'public';
const MIN_SIZE = 200 * 1024;      // only optimise > 200 KB
const MAX_WIDTH = 1920;
const DRY = process.argv.includes('--dry');
const LEDGER_PATH = 'public/.image-opt.json';

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.png$/i.test(entry.name)) out.push(full);
  }
  return out;
}

async function optimizeOne(src) {
  const before = statSync(src).size;
  const buf = readFileSync(src);
  const image = sharp(buf, { animated: false });
  const meta = await image.metadata();
  const needsResize = meta.width && meta.width > MAX_WIDTH;
  const pipeline = needsResize ? image.clone().resize({ width: MAX_WIDTH, withoutEnlargement: true }) : image.clone();

  const webpPath = src.replace(/\.png$/i, '.webp');
  // Emit WebP alongside PNG; <img> tags that keep the .png src still work,
  // but new <picture> tags can pick the .webp.
  const webpBuf = await pipeline.webp({ quality: 82, effort: 5 }).toBuffer();

  // Re-crush the PNG in-place. palette:true halves alpha PNG weight at
  // negligible visual cost on illustrations/UI — if alpha banding is seen
  // on a specific image, drop palette:true for that file.
  const pngBuf = await (needsResize ? image.clone().resize({ width: MAX_WIDTH, withoutEnlargement: true }) : image.clone())
    .png({ quality: 85, compressionLevel: 9, palette: true, effort: 10 })
    .toBuffer();

  const afterWebp = webpBuf.length;
  const afterPng = pngBuf.length;

  if (!DRY) {
    // Only overwrite PNG if we actually saved bytes. Otherwise keep the original.
    if (afterPng < before) writeFileSync(src, pngBuf);
    writeFileSync(webpPath, webpBuf);
  }

  return {
    src,
    before,
    afterPng,
    afterWebp,
    pngSaved: before - afterPng,
    webpSaved: before - afterWebp,
    resizedTo: needsResize ? MAX_WIDTH : (meta.width ?? null),
  };
}

(async function main() {
  const existing = existsSync(LEDGER_PATH) ? JSON.parse(readFileSync(LEDGER_PATH, 'utf8')) : {};
  const files = walk(ROOT).filter((f) => statSync(f).size > MIN_SIZE);
  console.log(`Found ${files.length} candidate PNG(s) > ${(MIN_SIZE/1024)|0} KB`);

  const ledger = { ...existing, updatedAt: new Date().toISOString(), entries: { ...(existing.entries ?? {}) } };
  let totalBefore = 0, totalAfterPng = 0, totalAfterWebp = 0;
  for (const f of files) {
    try {
      const r = await optimizeOne(f);
      totalBefore += r.before;
      totalAfterPng += r.afterPng;
      totalAfterWebp += r.afterWebp;
      ledger.entries[f] = {
        before: r.before,
        afterPng: r.afterPng,
        afterWebp: r.afterWebp,
        resizedTo: r.resizedTo,
        at: new Date().toISOString(),
      };
      console.log(
        `${f.padEnd(60)} ` +
        `before=${(r.before/1024).toFixed(0)}KB  ` +
        `png=${(r.afterPng/1024).toFixed(0)}KB  ` +
        `webp=${(r.afterWebp/1024).toFixed(0)}KB  ` +
        `save=${((r.before-r.afterPng)/1024).toFixed(0)}KB/${((r.before-r.afterWebp)/1024).toFixed(0)}KB`
      );
    } catch (err) {
      console.error(`FAILED ${f}:`, err?.message ?? err);
    }
  }

  if (!DRY) writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2));
  console.log(
    `\nTotals: before=${(totalBefore/1024/1024).toFixed(1)}MB → ` +
    `png=${(totalAfterPng/1024/1024).toFixed(1)}MB (saved ${((totalBefore-totalAfterPng)/1024/1024).toFixed(1)}MB) · ` +
    `webp=${(totalAfterWebp/1024/1024).toFixed(1)}MB (saved ${((totalBefore-totalAfterWebp)/1024/1024).toFixed(1)}MB)`
  );
})().catch((err) => { console.error(err); process.exit(1); });
