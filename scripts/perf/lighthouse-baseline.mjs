// Lighthouse mobile baseline runner.
//
// Owner directive 2026-12-21 (launch-quality sweep):
//   - Measure against a prod server (next start), not dev.
//   - Mobile preset with throttled 4G + 4× CPU slowdown.
//   - Capture Performance, LCP, CLS, TBT, Speed Index, FCP.
//   - Emit per-route JSON + HTML reports into D:/nx-audit/2026-12-21/launch-quality/lighthouse/.
//   - Emit a summary CSV + JSON for the results matrix.
//   - INP is a FIELD metric and cannot be captured by Lighthouse lab —
//     reported as "lab:N/A" per honesty rule.
//
// Usage:  node scripts/perf/lighthouse-baseline.mjs [--only=name,name] [--port=3000]
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { ROUTES } from './routes.mjs';

const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3000);
const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const OUT_ROOT = resolve('D:/nx-audit/2026-12-21/launch-quality/lighthouse');
mkdirSync(OUT_ROOT, { recursive: true });

const MOBILE_CONFIG = {
  extends: 'lighthouse:default',
  settings: {
    formFactor: 'mobile',
    throttling: {
      rttMs: 150,
      throughputKbps: 1638.4,
      cpuSlowdownMultiplier: 4,
      requestLatencyMs: 0,
      downloadThroughputKbps: 0,
      uploadThroughputKbps: 0,
    },
    screenEmulation: {
      mobile: true,
      width: 390,
      height: 844,
      deviceScaleFactor: 3,
      disabled: false,
    },
    emulatedUserAgent:
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  },
};

async function runOne(url, name) {
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
  try {
    const runnerResult = await lighthouse(url, {
      port: chrome.port,
      output: ['json', 'html'],
      logLevel: 'error',
    }, MOBILE_CONFIG);
    if (!runnerResult) throw new Error('no_runner_result');
    const [jsonReport, htmlReport] = runnerResult.report;
    const lhr = runnerResult.lhr;
    const jsonPath = join(OUT_ROOT, `${name}.json`);
    const htmlPath = join(OUT_ROOT, `${name}.html`);
    writeFileSync(jsonPath, jsonReport);
    writeFileSync(htmlPath, htmlReport);
    const audits = lhr.audits;
    const summary = {
      route: name,
      url,
      fetchedAt: lhr.fetchTime,
      scores: {
        performance: Math.round((lhr.categories.performance?.score ?? 0) * 100),
        accessibility: Math.round((lhr.categories.accessibility?.score ?? 0) * 100),
        bestPractices: Math.round((lhr.categories['best-practices']?.score ?? 0) * 100),
        seo: Math.round((lhr.categories.seo?.score ?? 0) * 100),
      },
      metrics: {
        fcp: audits['first-contentful-paint']?.numericValue ?? null,
        lcp: audits['largest-contentful-paint']?.numericValue ?? null,
        cls: audits['cumulative-layout-shift']?.numericValue ?? null,
        tbt: audits['total-blocking-time']?.numericValue ?? null,
        si: audits['speed-index']?.numericValue ?? null,
        tti: audits['interactive']?.numericValue ?? null,
        inp: 'lab:N/A (INP is a field metric; use real-user RUM)',
      },
    };
    return summary;
  } finally {
    await chrome.kill();
  }
}

(async function main() {
  const base = `http://localhost:${PORT}`;
  const routes = ONLY.length ? ROUTES.filter((r) => ONLY.includes(r.name)) : ROUTES;
  const results = [];
  for (const r of routes) {
    const url = `${base}${r.path}`;
    process.stdout.write(`▶ ${r.name.padEnd(28)} ${r.path} … `);
    try {
      const s = await runOne(url, r.name);
      results.push({ ...s, ok: true });
      const perf = s.scores.performance;
      const lcp = s.metrics.lcp != null ? `${Math.round(s.metrics.lcp)}ms` : 'n/a';
      const cls = s.metrics.cls != null ? s.metrics.cls.toFixed(3) : 'n/a';
      const tbt = s.metrics.tbt != null ? `${Math.round(s.metrics.tbt)}ms` : 'n/a';
      console.log(`perf=${perf} LCP=${lcp} CLS=${cls} TBT=${tbt}`);
    } catch (err) {
      console.log(`FAILED (${err.message})`);
      results.push({ route: r.name, url, ok: false, error: String(err?.message ?? err) });
    }
  }
  const summaryPath = join(OUT_ROOT, 'summary.json');
  writeFileSync(summaryPath, JSON.stringify(results, null, 2));
  const csvRows = [
    'route,url,ok,performance,accessibility,bestPractices,seo,fcp_ms,lcp_ms,cls,tbt_ms,si_ms,tti_ms',
    ...results.map((r) =>
      r.ok
        ? [
            r.route,
            r.url,
            true,
            r.scores.performance,
            r.scores.accessibility,
            r.scores.bestPractices,
            r.scores.seo,
            r.metrics.fcp != null ? Math.round(r.metrics.fcp) : '',
            r.metrics.lcp != null ? Math.round(r.metrics.lcp) : '',
            r.metrics.cls != null ? r.metrics.cls.toFixed(3) : '',
            r.metrics.tbt != null ? Math.round(r.metrics.tbt) : '',
            r.metrics.si != null ? Math.round(r.metrics.si) : '',
            r.metrics.tti != null ? Math.round(r.metrics.tti) : '',
          ].join(',')
        : [r.route, r.url, false, '', '', '', '', '', '', '', '', '', ''].join(',')
    ),
  ].join('\n');
  writeFileSync(join(OUT_ROOT, 'summary.csv'), csvRows);
  console.log(`\n✔ wrote ${results.length} reports to ${OUT_ROOT}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
