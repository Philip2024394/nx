/**
 * Owner directive 2026-12-26 — top-nav verifier for the 7-link header.
 *
 * Single-context walkthrough (not fixture-per-test) because each new
 * Playwright context triggers middleware mint-SID allocation, which is
 * rate-limited to 30/10min per IP (src/middleware.ts:25). Reusing one
 * context + one page across the whole verification stays well under
 * the cap and mirrors how a real visitor browses.
 *
 * Writes screenshots under test-results/nav-top-seven/*.png.
 */
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

async function shot(page: Page, name: string) {
  const dir = path.resolve(process.cwd(), 'test-results', 'nav-top-seven');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${name}.png`);
  try {
    await page.screenshot({ path: file, fullPage: false, timeout: 10_000 });
    // eslint-disable-next-line no-console
    console.log(`[nav-top-seven] ${name} → ${file} (${page.url()})`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.log(`[nav-top-seven] ${name} (screenshot failed, continuing): ${(err as Error).message}`);
  }
}

test.describe.configure({ mode: 'serial' });

test('seven-link header + /live + /promo + /creator + Hire handoff (single-context walkthrough)', async ({ browser }) => {
  test.setTimeout(120_000);
  // Pin a synthetic cf-connecting-ip so this test allocates its own
  // mint-SID rate-limit bucket and does not compete with the owner's
  // browser or other specs sharing this dev server (src/middleware.ts).
  const context = await browser.newContext({
    extraHTTPHeaders: { 'cf-connecting-ip': 'nav-top-seven-spec' },
  });
  const page = await context.newPage();

  // ---- 1. Landing @ desktop width ----
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await shot(page, 'desktop-01-header-transparent');
  await page.evaluate(() => window.scrollTo(0, 240));
  await page.waitForTimeout(250);
  await shot(page, 'desktop-02-header-solid');

  // Scope to the desktop nav wrapper so we aren't matching hidden mobile links.
  const desktopNav = page
    .locator('header div')
    .filter({ has: page.getByRole('link', { name: 'Explore', exact: true }) })
    .first();
  for (const label of ['Explore', 'Live', 'Promo', 'Creator', 'How it works', 'Inbox', 'Sign in']) {
    await expect(desktopNav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }

  // ---- 2. Landing @ tablet width — hamburger panel ----
  // On `/`, viewports below Tailwind's `sm` (640px) render MobileSplash
  // instead of LandingNav (src/app/page.tsx:300). The LandingNav
  // hamburger menu is the 640–767px band. Use 700px to hit it.
  await page.setViewportSize({ width: 700, height: 900 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await shot(page, 'mobile-01-landing');
  await page.getByRole('button', { name: /open navigation/i }).click();
  await page.waitForTimeout(250);
  await shot(page, 'mobile-02-hamburger-open');
  const mobilePanel = page
    .locator('header div')
    .filter({ has: page.getByRole('link', { name: 'Your inbox', exact: true }) })
    .first();
  for (const label of ['Explore a NEX', 'Live', 'Promo', 'Creator', 'How NEX works', 'Your inbox', 'Sign in']) {
    await expect(mobilePanel.getByRole('link', { name: label, exact: true })).toBeVisible();
  }

  // ---- 3. /live ----
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/live`, { waitUntil: 'domcontentloaded' });
  await shot(page, 'desktop-03-live');
  await expect(page.getByRole('tab', { name: /For You/i })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Creator Hire/i })).toBeVisible();

  // ---- 4. /promo ----
  await page.goto(`${BASE}/promo`, { waitUntil: 'domcontentloaded' });
  await shot(page, 'desktop-04-promo');
  await expect(page.getByRole('heading', { name: /Promotions from NEX shops/i })).toBeVisible();
  const grid = page.getByTestId('promo-grid');
  const empty = page.getByTestId('promo-empty-state');
  expect((await grid.count()) + (await empty.count())).toBeGreaterThan(0);

  // ---- 5. /creator — desktop ----
  await page.goto(`${BASE}/creator`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await shot(page, 'desktop-05-creator-top');
  await expect(page.getByRole('heading', { name: /NEX Creator/i }).first()).toBeVisible();
  await expect(page.locator('[data-demo="creator-services"]').first()).toBeVisible();
  await expect(page.getByTestId('discuss-my-project').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(400);
  await shot(page, 'desktop-06-creator-mid');

  // ---- 6. /creator — mobile ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await shot(page, 'mobile-03-creator-top');
  await expect(page.locator('[data-demo="creator-services"]').first()).toBeVisible();

  // ---- 7. Discuss my project → direct NEX chat handoff ----
  // Owner directive late 2026-12-26: the intermediate /demo/hire route
  // is removed from the customer journey; the single CTA on the
  // creator footer navigates straight into the shared NEX chat.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.getByTestId('discuss-my-project').first().click();
  await page.waitForURL(/\/demo\/chat\/demo_conv_/, { timeout: 10_000 });
  await shot(page, 'desktop-07-chat-handoff');
  expect(page.url()).toMatch(/\/demo\/chat\/demo_conv_/);

  await context.close();
});
