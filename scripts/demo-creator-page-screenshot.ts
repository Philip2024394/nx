/**
 * Screenshot the /creator page after adding Jamie as the new hero
 * fully-listed creator post. Local-only.
 *
 * Captures a FULL-page screenshot so the entire feed post is visible:
 *   1. Creator identity strip
 *   2. Video
 *   3. Social counters
 *   4. Caption + hashtags
 *   5. Creator Services container (gig title, description)
 *   6. All package prices
 *   7. Hire CTA
 *
 * Also programmatically verifies video playback (currentTime advances)
 * and dumps the DOM text of the services container.
 */
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const OUT = resolve('D:/nx/demo-screenshots/06-creator-hero.png');
const OUT_EXPANDED = resolve('D:/nx/demo-screenshots/07-creator-hero-expanded.png');

async function main() {
const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({
  viewport: { width: 420, height: 1600 },
  deviceScaleFactor: 2,
});

page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('[console-error]', m.text());
});

await page.goto('http://localhost:3000/creator', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

// Snapshot video playback state (first read)
const videoBefore = await page.evaluate(() => {
  const v = document.querySelector('video');
  if (!v) return { present: false };
  return {
    present: true,
    src: v.currentSrc || v.src,
    currentTime: v.currentTime,
    readyState: v.readyState,
    paused: v.paused,
    muted: v.muted,
    duration: isFinite(v.duration) ? v.duration : null,
  };
});
console.log('[video:before]', JSON.stringify(videoBefore));

// Wait and read again to see if playhead advanced.
await page.waitForTimeout(1500);
const videoAfter = await page.evaluate(() => {
  const v = document.querySelector('video');
  if (!v) return { present: false };
  return {
    present: true,
    currentTime: v.currentTime,
    readyState: v.readyState,
    paused: v.paused,
  };
});
console.log('[video:after ]', JSON.stringify(videoAfter));

const playbackAdvanced =
  (videoBefore as { currentTime?: number }).currentTime !== undefined &&
  (videoAfter as { currentTime?: number }).currentTime !== undefined &&
  ((videoAfter as { currentTime: number }).currentTime >
    (videoBefore as { currentTime: number }).currentTime);
console.log('[video:playing]', playbackAdvanced);

// Dump the feed post DOM text so we can prove the services container
// (gig title + packages + Hire button) renders inside the article.
const postText = await page.evaluate(() => {
  const article = document.querySelector('[data-testid="demo-feed-post"]');
  return article ? (article as HTMLElement).innerText : null;
});
console.log('[post-text:start]');
console.log(postText);
console.log('[post-text:end]');

await page.screenshot({ path: OUT, fullPage: true });
console.log('✓', OUT);

// Click the first "More from this creator" expand toggle (Jamie) and
// re-screenshot to prove the expansion renders.
const toggle = page.locator('[data-testid="creator-footer-expand"]').first();
await toggle.scrollIntoViewIfNeeded();
await toggle.click();
await page.waitForTimeout(400);
const expandedText = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="creator-other-gigs"]');
  return el ? (el as HTMLElement).innerText : null;
});
console.log('[expanded-other-gigs]', JSON.stringify(expandedText));
await page.screenshot({ path: OUT_EXPANDED, fullPage: true });
console.log('✓', OUT_EXPANDED);

await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
