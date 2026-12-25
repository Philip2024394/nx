/**
 * Quick diagnostic: visit /demo/creator-services, capture console and
 * page errors so we can see what the dev-overlay "1 error" badge refers
 * to. Local-only.
 */
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 420, height: 920 } });

page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning')
    console.log(`[${m.type()}]`, m.text());
});
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('requestfailed', (r) =>
  console.log('[requestfailed]', r.url(), r.failure()?.errorText),
);

await page.goto('http://localhost:3000/demo/creator-services', {
  waitUntil: 'networkidle',
});
await page.waitForTimeout(2500);
await browser.close();
