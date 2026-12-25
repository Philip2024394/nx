/**
 * Captures the four acceptance screenshots for the /demo/creator-services
 * flow required by the owner directive 2026-12-25:
 *
 *   1. feed.png         — Creator Feed with video post + services container
 *   2. services.png     — Expanded Creator Services container
 *   3. selection.png    — Package selection state (orange highlight)
 *   4. chat.png         — Chat handoff with service-context header
 *
 * Reads live from http://localhost:3000. Local-only; writes PNGs to
 * D:/nx/demo-screenshots/.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = 'http://localhost:3000';
const OUT = resolve('D:/nx/demo-screenshots');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({
  viewport: { width: 420, height: 920 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();

try {
  // --- 1. Feed view ----------------------------------------------------
  await page.goto(`${BASE}/demo/creator-services`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=CREATOR SERVICES', { timeout: 10_000 });
  // Give the first video a moment to autoplay via IntersectionObserver
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/01-feed.png`, fullPage: false });
  console.log('✓ 01-feed.png');

  // --- 2. Expanded services container ---------------------------------
  // Scroll past the video so the services container is the focus
  const firstContainer = page.locator('text=CHOOSE A PACKAGE').first();
  await firstContainer.scrollIntoViewIfNeeded();
  // Nudge up a bit so the service title + packages are both in frame
  await page.evaluate(() => window.scrollBy(0, -140));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/02-services.png`, fullPage: false });
  console.log('✓ 02-services.png');

  // --- 3. Package selection state -------------------------------------
  // Click the middle package card (role=radio) to show selection ring
  const packageRadios = page.getByRole('radio').filter({ hasText: /Signature|Premium|Essential|Flagship|Platinum|Hero/ });
  const count = await packageRadios.count();
  if (count >= 2) {
    await packageRadios.nth(1).click();
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${OUT}/03-selection.png`, fullPage: false });
  console.log('✓ 03-selection.png');

  // --- 4. Chat handoff ------------------------------------------------
  // Press Hire CTA on the first service (button text is "Hire {firstName}")
  const hireBtn = page.locator('[data-testid="hire-creator"]').first();
  await hireBtn.scrollIntoViewIfNeeded();
  await hireBtn.click();
  await page.waitForURL(/\/demo\/hire\?/, { timeout: 5_000 });
  await page.waitForTimeout(400);

  // Press Send to Chat to land on /demo/chat
  const sendBtn = page.getByRole('button', { name: /Send to NEX Chat/i });
  await sendBtn.click();
  await page.waitForURL(/\/demo\/chat\/demo_conv_/, { timeout: 5_000 });
  await page.waitForSelector('text=Hire enquiry opener', { timeout: 5_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/04-chat.png`, fullPage: false });
  console.log('✓ 04-chat.png');

  console.log(`\nAll screenshots saved to ${OUT}`);
} catch (err) {
  console.error('Screenshot run failed:', err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
