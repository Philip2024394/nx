/**
 * Screenshot the /creator page's new Trust & Performance system.
 *
 * Captures:
 *   1. Hero post with right-side trust rail visible (closed state)
 *   2. Performance popup open (Jamie — full-history creator)
 *   3. Reviews popup open
 *   4. Delivery popup open
 *   5. Trust & disputes popup open
 *   6. Projects popup open
 *   7. About popup open
 *   8. Maya ("New creator") with Performance popup — shows the
 *      "building track record" card rather than misleading percentages
 */
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const DIR = 'D:/nx/demo-screenshots';

async function main() {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({
    viewport: { width: 420, height: 900 },
    deviceScaleFactor: 2,
  });

  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console-error]', m.text());
  });

  await page.goto('http://localhost:3000/creator', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  async function shot(name: string) {
    const p = resolve(DIR, name);
    await page.screenshot({ path: p });
    console.log('✓', p);
  }

  // 1. Closed rail — Jamie hero
  await shot('08-trust-rail-closed.png');

  // 2–7. Each view for Jamie
  const views = [
    ['performance', '09-trust-performance.png'],
    ['reviews', '10-trust-reviews.png'],
    ['delivery', '11-trust-delivery.png'],
    ['trust', '12-trust-disputes.png'],
    ['projects', '13-trust-projects.png'],
    ['about', '14-trust-about.png'],
  ] as const;

  for (const [view, file] of views) {
    const btn = page.locator(`[data-testid="creator-trust-btn-${view}"]`).first();
    await btn.click();
    await page.waitForTimeout(350);
    const text = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="creator-trust-panel"]');
      return el ? (el as HTMLElement).innerText.slice(0, 400) : null;
    });
    console.log(`[${view}:panel-text]`, JSON.stringify(text));
    await shot(file);
    await page.locator('[data-testid="creator-trust-close"]').first().click();
    await page.waitForTimeout(200);
  }

  // Scroll to the last post (Maya — new creator). The snap container
  // is the inner div with overflow-y-scroll.
  await page.evaluate(() => {
    const scroller = document.querySelector('[aria-roledescription="carousel"]');
    if (scroller) (scroller as HTMLElement).scrollTop = 1e6;
  });
  await page.waitForTimeout(1200);

  // Pick the LAST rail's performance button — that's Maya's post.
  const mayaBtn = page.locator('[data-testid="creator-trust-btn-performance"]').last();
  await mayaBtn.click();
  await page.waitForTimeout(400);
  const mayaText = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="creator-trust-panel"]');
    return el ? (el as HTMLElement).innerText.slice(0, 400) : null;
  });
  console.log('[maya:panel-text]', JSON.stringify(mayaText));
  const newCreatorSeen = await page
    .locator('[data-testid="trust-new-creator"]')
    .count();
  console.log('[maya:new-creator-card-present]', newCreatorSeen > 0);
  await shot('15-trust-new-creator.png');

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
