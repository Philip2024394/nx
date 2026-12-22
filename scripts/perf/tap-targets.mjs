// Tap-target measurement (owner directive 2026-12-21, launch-quality M5).
//
// For each route, boot Chromium at 390×844 and list every interactive
// element whose bounding rect is < 44×44 CSS px (Apple's tap-target
// baseline, matched by WCAG 2.5.5 Target Size at Level AAA / 2.5.8 at
// Level AA with a 24×24 floor).
//
// Reports: route × selector × width × height × tag.
// Writes summary.json + summary.csv at
// D:/nx-audit/2026-12-21/launch-quality/tap-targets/.
//
// Usage: node scripts/perf/tap-targets.mjs --port=3060 [--only=name,name]
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { ROUTES } from './routes.mjs';

const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3000);
const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean);

const OUT_ROOT = resolve('D:/nx-audit/2026-12-21/launch-quality/tap-targets');
mkdirSync(OUT_ROOT, { recursive: true });

const MIN = 44;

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
  const allSmall = [];
  for (const r of routes) {
    const url = `${base}${r.path}`;
    process.stdout.write(`▶ ${r.name.padEnd(28)} ${r.path} … `);
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 15_000 });
      const small = await page.evaluate(({ MIN }) => {
        const interactiveSelector = [
          'a[href]',
          'button',
          'input:not([type="hidden"])',
          'textarea',
          'select',
          '[role="button"]',
          '[role="link"]',
          '[role="tab"]',
          '[role="menuitem"]',
          '[role="switch"]',
          '[role="checkbox"]',
          '[tabindex]:not([tabindex="-1"])',
        ].join(',');
        const els = Array.from(document.querySelectorAll(interactiveSelector));
        const out = [];
        for (const el of els) {
          const cs = window.getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          if (cs.pointerEvents === 'none') continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          // Elements that are below the viewport fold still count — a
          // tap target below the fold is still a tap target. Elements
          // fully offscreen (negative top beyond viewport, e.g. skip
          // links) are excluded.
          if (r.bottom < -50 || r.top > 10000) continue;
          if (r.width < MIN || r.height < MIN) {
            const sel = el.tagName.toLowerCase()
              + (el.id ? '#' + el.id : '')
              + (el.className && typeof el.className === 'string'
                  ? '.' + el.className.split(/\s+/).slice(0, 2).join('.')
                  : '');
            out.push({
              selector: sel.slice(0, 160),
              tag: el.tagName.toLowerCase(),
              role: el.getAttribute('role') || null,
              ariaLabel: el.getAttribute('aria-label') || null,
              text: (el.textContent || '').trim().slice(0, 60),
              w: Math.round(r.width),
              h: Math.round(r.height),
              top: Math.round(r.top),
            });
          }
        }
        return out;
      }, { MIN });
      summary.push({ route: r.name, url, smallCount: small.length });
      for (const s of small) allSmall.push({ route: r.name, ...s });
      console.log(`small<${MIN}=${small.length}`);
    } catch (err) {
      console.log(`FAILED ${err?.message ?? err}`);
      summary.push({ route: r.name, url, error: String(err?.message ?? err) });
    } finally {
      await page.close();
    }
  }
  await context.close();
  await browser.close();
  writeFileSync(join(OUT_ROOT, 'summary.json'), JSON.stringify({ min: MIN, perRoute: summary, offenders: allSmall }, null, 2));
  const csvRows = [
    'route,tag,role,w,h,top,text,ariaLabel,selector',
    ...allSmall.map((s) =>
      [
        s.route, s.tag, s.role ?? '', s.w, s.h, s.top,
        JSON.stringify(s.text ?? ''),
        JSON.stringify(s.ariaLabel ?? ''),
        JSON.stringify(s.selector ?? ''),
      ].join(',')
    ),
  ].join('\n');
  writeFileSync(join(OUT_ROOT, 'summary.csv'), csvRows);
  console.log(`\n✔ scanned ${summary.length} routes; ${allSmall.length} tap targets < ${MIN}×${MIN}`);
})().catch((err) => { console.error(err); process.exit(1); });
