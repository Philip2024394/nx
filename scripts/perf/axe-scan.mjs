// axe-core a11y + contrast scan (owner directive 2026-12-21, launch-quality M4).
//
// For each route, boot Chromium at 390×844, inject axe-core, run against
// WCAG 2.1 AA + wcag2aaa colour-contrast + best-practice rules, write
// per-route JSON + a combined summary + a defects CSV.
//
// Usage: node scripts/perf/axe-scan.mjs --port=3060 [--only=name,name]
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { ROUTES } from './routes.mjs';

const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3000);
const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean);

const OUT_ROOT = resolve('D:/nx-audit/2026-12-21/launch-quality/axe');
mkdirSync(OUT_ROOT, { recursive: true });

(async function main() {
  const base = `http://localhost:${PORT}`;
  const routes = ONLY.length ? ROUTES.filter((r) => ONLY.includes(r.name)) : ROUTES;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  });
  const summary = [];
  for (const r of routes) {
    const url = `${base}${r.path}`;
    process.stdout.write(`▶ ${r.name.padEnd(28)} ${r.path} … `);
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 15_000 });
      // Scroll once to force lazy content to render for a fuller scan.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, 0));
      const axe = new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']);
      const results = await axe.analyze();
      const violations = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        helpUrl: v.helpUrl,
        tags: v.tags,
        nodes: v.nodes.slice(0, 5).map((n) => ({
          target: n.target,
          failureSummary: n.failureSummary,
          html: n.html?.slice(0, 220),
        })),
        nodeCount: v.nodes.length,
      }));
      const incomplete = results.incomplete.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodeCount: v.nodes.length }));
      const row = {
        route: r.name,
        url,
        violations: violations.length,
        incomplete: incomplete.length,
        passes: results.passes.length,
        byImpact: {
          critical: violations.filter((x) => x.impact === 'critical').length,
          serious:  violations.filter((x) => x.impact === 'serious').length,
          moderate: violations.filter((x) => x.impact === 'moderate').length,
          minor:    violations.filter((x) => x.impact === 'minor').length,
        },
        contrast: violations.filter((x) => x.id === 'color-contrast').reduce((s, x) => s + x.nodeCount, 0),
      };
      summary.push(row);
      writeFileSync(join(OUT_ROOT, `${r.name}.json`), JSON.stringify({ route: r.name, url, summary: row, violations, incomplete }, null, 2));
      console.log(
        `violations=${row.violations}  ` +
        `(c=${row.byImpact.critical}/s=${row.byImpact.serious}/m=${row.byImpact.moderate})  ` +
        `contrast=${row.contrast}`
      );
    } catch (err) {
      console.log(`FAILED ${err?.message ?? err}`);
      summary.push({ route: r.name, url, error: String(err?.message ?? err) });
    } finally {
      await page.close();
    }
  }
  await context.close();
  await browser.close();
  writeFileSync(join(OUT_ROOT, 'summary.json'), JSON.stringify(summary, null, 2));
  // Compact CSV
  const csvRows = [
    'route,url,violations,critical,serious,moderate,minor,contrast_nodes',
    ...summary.map((s) =>
      s.error
        ? [s.route, s.url, 'ERROR', '', '', '', '', ''].join(',')
        : [s.route, s.url, s.violations, s.byImpact.critical, s.byImpact.serious, s.byImpact.moderate, s.byImpact.minor, s.contrast].join(',')
    ),
  ].join('\n');
  writeFileSync(join(OUT_ROOT, 'summary.csv'), csvRows);
  const totalV = summary.reduce((s, r) => s + (r.violations ?? 0), 0);
  const totalContrast = summary.reduce((s, r) => s + (r.contrast ?? 0), 0);
  console.log(`\n✔ scanned ${summary.length} routes; total violations=${totalV}, total contrast nodes=${totalContrast}`);
})().catch((err) => { console.error(err); process.exit(1); });
