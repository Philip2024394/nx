/**
 * Owner directive 2026-12-22 demo verifier: capture screenshots of the
 * key user-visible surfaces so the owner can see the actual experience
 * rather than relying on route 200s. Writes PNGs under test-results/
 * and leaves URL + status output in the test log.
 *
 * This file is purely visual — it never asserts. Run with
 *   PLAYWRIGHT_BASE_URL=http://localhost:3003 npx playwright test e2e/nav-demo.spec.ts
 */

import { test } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3003';

async function shot(page: import('@playwright/test').Page, name: string) {
  const dir = path.resolve(process.cwd(), 'test-results', 'nav-demo');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  // eslint-disable-next-line no-console
  console.log(`[nav-demo] ${name} → ${file} (${page.url()})`);
}

test.describe('Nav demo — visible surfaces', () => {
  test('mobile: / landing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await shot(page, '01-mobile-slash');
  });

  test('mobile: /welcome Discovery Hub', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/welcome`, { waitUntil: 'networkidle' });
    await shot(page, '02-mobile-welcome-discovery-hub');
  });

  test('mobile: /alex → hamburger → NEX Directory → Link Page tile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await shot(page, '03-mobile-alex-chassis');
    await page.getByRole('button', { name: 'Menu' }).first().click({ timeout: 20_000 });
    await shot(page, '04-mobile-nex-directory');
    await page.getByTestId('nex-directory-tile-link-page').click();
    await shot(page, '05-mobile-link-page-category');
    await page.getByTestId('category-sub-link-packages').click();
    // Dedicated Link-Page packages container (owner directive 2026-12-23).
    await page.waitForSelector('[data-testid="link-page-packages-body"]');
    await shot(page, '05b-mobile-link-page-packages');
  });

  test('mobile: /alex → hamburger → NEX Live tile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await page.getByRole('button', { name: 'Menu' }).first().click({ timeout: 20_000 });
    await page.getByTestId('nex-directory-tile-live').click();
    await shot(page, '06-mobile-live-category');
  });

  test('desktop: / marketing', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await shot(page, '07-desktop-slash');
  });

  test('desktop: /welcome', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE}/welcome`, { waitUntil: 'networkidle' });
    await shot(page, '08-desktop-welcome');
  });
});
