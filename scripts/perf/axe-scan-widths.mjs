// Multi-viewport spot-check wrapping axe-scan for 360/375/390/428 widths.
// M9 verification harness. Runs axe against a short critical-path route
// list at each width and reports deltas (violation counts per width).
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';

const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3080);
const WIDTHS = [360, 375, 390, 428];
const CRITICAL = ['/', '/welcome', '/claim', '/alex', '/me', '/inbox', '/billing'];

(async function main() {
  const browser = await chromium.launch({ headless: true });
  const base = `http://localhost:${PORT}`;
  const rows = [];
  for (const w of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: w, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    for (const route of CRITICAL) {
      const page = await context.newPage();
      try {
        await page.goto(`${base}${route}`, { waitUntil: 'networkidle', timeout: 20_000 });
        const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
        const results = await axe.analyze();
        const nonC = results.violations.filter((v) => v.id !== 'color-contrast');
        const c = results.violations.filter((v) => v.id === 'color-contrast').reduce((s, v) => s + v.nodes.length, 0);
        const nonCCount = nonC.reduce((s, v) => s + v.nodes.length, 0);
        rows.push({ width: w, route, nonContrast: nonCCount, contrast: c, nonContrastRules: nonC.map((v) => v.id) });
        console.log(`[${w}] ${route.padEnd(10)}  non-contrast=${nonCCount}  contrast=${c}  rules=${nonC.map((v) => v.id).join(',')}`);
      } catch (e) {
        console.log(`[${w}] ${route.padEnd(10)}  ERROR ${e.message?.slice(0, 80)}`);
        rows.push({ width: w, route, error: e.message });
      } finally {
        await page.close();
      }
    }
    await context.close();
  }
  await browser.close();
  // summary
  const nonCTotal = rows.reduce((s, r) => s + (r.nonContrast || 0), 0);
  console.log(`\n== TOTAL non-contrast violations across ${WIDTHS.length} widths × ${CRITICAL.length} routes: ${nonCTotal} ==`);
})();
