/**
 * Playwright configuration for NEX end-to-end tests.
 *
 * Owner directive 2026-12-20 ("launch readiness"): Status Creator must
 * be exercised through real browser flows, not just unit tests. This
 * config is the minimum viable harness — a single project pointed at
 * the dev server — so that the first smoke test can run. Mobile/desktop
 * matrix, trace-on-retry, and video capture will be added once the
 * initial flow is green and the owner has approved the trade-off between
 * CI run time and coverage.
 *
 * Scope boundaries (follow §7 of the sealed directive):
 *   - No new runtime dependencies. Playwright is a devDependency only.
 *   - No change to app source. Tests exercise the running dev server
 *     at port 3000 (matches `pnpm dev`).
 *   - No coupling to Supabase or any external service. Tests use the
 *     mock store that already drives local dev.
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // One worker keeps the mock store deterministic until we add per-test
  // isolation. CI time is not a concern yet — correctness is.
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    // Trace only on failure so successful runs stay fast. Review via
    // `pnpm exec playwright show-trace <path>` when a test fails.
    trace: 'retain-on-failure',
    // 390×844 is the primary mobile chassis NEX is designed around
    // (owner-sealed presentation standard, 2026-12-19). Desktop coverage
    // comes as a second project once mobile is green.
    viewport: { width: 390, height: 844 },
    userAgent: devices['iPhone 13'].userAgent,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  projects: [
    {
      name: 'mobile-chromium',
      // Use Chromium explicitly with iPhone 13 viewport + UA (devices['iPhone 13']
      // defaults to WebKit, which isn't installed in this sandbox). Keeps the
      // mobile characteristics (DPR 3, touch, isMobile) via the `use` block
      // above while running on the Chromium binary that is installed.
      use: {
        browserName: 'chromium',
        ...devices['iPhone 13'],
        defaultBrowserType: 'chromium',
      },
    },
  ],
  // The dev server is NOT auto-started by this config in local use.
  // Reason: owner environment runs `pnpm dev` manually so the server
  // survives across multiple test executions and manual exploration.
  //
  // In CI, we set PLAYWRIGHT_START_WEB_SERVER=1 to opt in to Playwright
  // starting and stopping the dev server for the test run. This is the
  // minimum CI integration approved 2026-12-29; it leaves the local
  // workflow unchanged and only activates when the env var is set.
  webServer: process.env.PLAYWRIGHT_START_WEB_SERVER === '1'
    ? {
        command: 'pnpm dev',
        url: 'http://localhost:3000',
        reuseExistingServer: false,
        timeout: 120_000,
        stdout: 'pipe',
        stderr: 'pipe',
      }
    : undefined,
});
