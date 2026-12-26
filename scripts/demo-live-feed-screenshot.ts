/**
 * Screenshot the real /live feed with the demo overlay enabled to verify
 * the new fully-listed "jamie_hero" demo post renders. Local-only.
 */
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const OUT = resolve('D:/nx/demo-screenshots/05-live-feed-hero.png');

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({
  viewport: { width: 420, height: 920 },
  deviceScaleFactor: 2,
});

page.on('pageerror', (e) => console.log('[pageerror]', e.message));

await page.goto('http://localhost:3000/live', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.screenshot({ path: OUT, fullPage: false });
console.log('✓', OUT);
await browser.close();
