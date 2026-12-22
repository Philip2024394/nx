// Viewport sweep (owner directive 2026-12-21, launch-quality M3).
//
// For each route × each phone width, boot Chromium at that width and
// measure:
//   - horizontal overflow:  documentElement.scrollWidth > innerWidth
//   - element clipping  :   any element whose bounding rect extends
//                           beyond the viewport right edge
//   - safe-area respect :   fixed/absolute elements whose bottom edge
//                           sits inside the simulated bottom inset (34 px,
//                           iPhone 13 home-indicator standard)
//
// Writes a JSON summary + per-viewport screenshots of any failing route
// into D:/nx-audit/2026-12-21/launch-quality/viewport-sweep/.
//
// Usage: node scripts/perf/viewport-sweep.mjs --port=3060 [--only=name,name]
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { ROUTES } from './routes.mjs';

const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3000);
const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean);

const WIDTHS = [360, 375, 390, 428];
const HEIGHT = 844;

const OUT_ROOT = resolve('D:/nx-audit/2026-12-21/launch-quality/viewport-sweep');
mkdirSync(OUT_ROOT, { recursive: true });

async function measure(page) {
  return page.evaluate(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const docW = document.documentElement.scrollWidth;
    const horizontalOverflow = docW - w;
    // Elements whose right edge goes past the viewport right edge AND
    // whose nearest scroll container is the document itself (i.e. they
    // genuinely push the page wider — not items sitting inside an
    // intentional horizontal scroller like a carousel).
    const SVG_PRIMITIVES = new Set(['PATH', 'RECT', 'CIRCLE', 'LINE', 'ELLIPSE', 'POLYGON', 'POLYLINE', 'G', 'DEFS', 'CLIPPATH', 'USE', 'SYMBOL', 'STOP', 'LINEARGRADIENT', 'RADIALGRADIENT']);
    function nearestScrollContainer(el) {
      let node = el.parentElement;
      while (node && node !== document.documentElement) {
        const cs = window.getComputedStyle(node);
        if (cs.overflowX === 'scroll' || cs.overflowX === 'auto' ||
            cs.overflow === 'scroll' || cs.overflow === 'auto') {
          return node;
        }
        node = node.parentElement;
      }
      return document.documentElement;
    }
    const clippedSelectors = [];
    const all = Array.from(document.body.querySelectorAll('*'));
    for (const el of all) {
      if (SVG_PRIMITIVES.has(el.tagName)) continue;
      // Only consider leaf-ish elements to keep output readable.
      if (el.children.length !== 0 && el.tagName !== 'SPAN' && el.tagName !== 'A' && el.tagName !== 'BUTTON' && el.tagName !== 'IMG') continue;
      const cs = window.getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= w + 1) continue;
      // Skip if the element is inside an ancestor with horizontal scroll
      // or horizontal clipping — the ancestor owns the overflow.
      if (nearestScrollContainer(el) !== document.documentElement) continue;
      // Also skip if any ancestor has overflow-x: hidden (clipped but
      // not scrollable — a deliberate visual mask).
      let masked = false;
      let node = el.parentElement;
      while (node && node !== document.documentElement) {
        const acs = window.getComputedStyle(node);
        if (acs.overflowX === 'hidden' || acs.overflow === 'hidden' || acs.overflow === 'clip') { masked = true; break; }
        node = node.parentElement;
      }
      if (masked) continue;
      const sel = el.tagName.toLowerCase()
        + (el.id ? '#' + el.id : '')
        + (el.className && typeof el.className === 'string'
            ? '.' + el.className.split(/\s+/).slice(0, 2).join('.')
            : '');
      clippedSelectors.push({ selector: sel.slice(0, 160), right: Math.round(r.right), width: Math.round(r.width) });
      if (clippedSelectors.length >= 10) break;
    }
    // Fixed/absolute elements with bottom within 34px of viewport bottom
    // (without padding-bottom accounting for safe-area).
    const fixedBottomCrashers = [];
    for (const el of all) {
      const cs = window.getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'absolute' || cs.position === 'sticky') {
        const r = el.getBoundingClientRect();
        if (r.bottom > h - 34 && r.bottom <= h + 2 && r.width > 100 && r.height > 20) {
          const pb = parseFloat(cs.paddingBottom || '0');
          if (pb < 20) {
            const sel = el.tagName.toLowerCase()
              + (el.id ? '#' + el.id : '')
              + (el.className && typeof el.className === 'string'
                  ? '.' + el.className.split(/\s+/).slice(0, 2).join('.')
                  : '');
            fixedBottomCrashers.push({ selector: sel.slice(0, 160), bottom: Math.round(r.bottom), paddingBottom: pb });
            if (fixedBottomCrashers.length >= 5) break;
          }
        }
      }
    }
    return { w, h, docW, horizontalOverflow, clippedSelectors, fixedBottomCrashers };
  });
}

(async function main() {
  const base = `http://localhost:${PORT}`;
  const routes = ONLY.length ? ROUTES.filter((r) => ONLY.includes(r.name)) : ROUTES;
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const width of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: HEIGHT },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    });
    for (const r of routes) {
      const url = `${base}${r.path}`;
      const page = await context.newPage();
      process.stdout.write(`▶ ${String(width).padEnd(4)} ${r.name.padEnd(28)} … `);
      let ok = false, err = null, m = null;
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 15_000 });
        m = await measure(page);
        ok = true;
      } catch (e) {
        err = e?.message ?? String(e);
      }
      const bad = ok && (m.horizontalOverflow > 1 || m.clippedSelectors.length > 0);
      if (bad) {
        try {
          const shot = join(OUT_ROOT, `${r.name}@${width}.png`);
          await page.screenshot({ path: shot, fullPage: false });
        } catch { /* ignore */ }
      }
      if (ok) {
        console.log(
          `overflow=${m.horizontalOverflow}  clipped=${m.clippedSelectors.length}  fixedBtm=${m.fixedBottomCrashers.length}  ${bad ? '✗' : '✓'}`
        );
      } else {
        console.log(`FAILED ${err}`);
      }
      results.push({ width, route: r.name, path: r.path, ok, err, ...m });
      await page.close();
    }
    await context.close();
  }
  await browser.close();
  const summary = { generatedAt: new Date().toISOString(), widths: WIDTHS, height: HEIGHT, results };
  const summaryPath = join(OUT_ROOT, 'summary.json');
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  // Compact per-route CSV
  const csvRows = [
    'width,route,ok,horizontalOverflow,clippedCount,fixedBottomCount',
    ...results.map((r) =>
      r.ok
        ? [r.width, r.route, true, r.horizontalOverflow, r.clippedSelectors?.length ?? 0, r.fixedBottomCrashers?.length ?? 0].join(',')
        : [r.width, r.route, false, '', '', ''].join(',')
    ),
  ].join('\n');
  writeFileSync(join(OUT_ROOT, 'summary.csv'), csvRows);
  const defects = results.filter((r) => r.ok && (r.horizontalOverflow > 1 || r.clippedSelectors.length > 0));
  console.log(`\n✔ swept ${results.length} route×width cells; ${defects.length} with overflow/clipping defects`);
})().catch((err) => { console.error(err); process.exit(1); });
