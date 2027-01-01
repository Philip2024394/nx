/**
 * Ad-hoc screenshot capture for the Notifications Centre.
 *
 * Captures the redesigned /inbox page at:
 *   • 360 × 780 (minimum supported mobile)
 *   • 390 × 844 (primary NX design viewport)
 *   • 1440 × 900 (desktop)
 *
 * And the footer red-pill (isolated to the bottom tab bar) at 390×844
 * so the badge can be audited in one crop.
 *
 * This is Claude A's runtime evidence for the handover, per spec §10.
 * Tolerates empty notification state — an empty Centre is still the
 * real rendered surface.
 */
import { test, expect } from '@playwright/test';

test.describe('Notifications Centre — screenshots', () => {
  test('360x780 mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/inbox');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await page.screenshot({
      path: '.screenshots/notifications-360x780.png',
      fullPage: true,
    });
  });

  test('390x844 mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/inbox');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await page.screenshot({
      path: '.screenshots/notifications-390x844.png',
      fullPage: true,
    });
  });

  test('1440x900 desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/inbox');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await page.screenshot({
      path: '.screenshots/notifications-1440x900.png',
      fullPage: true,
    });
  });

  test('footer pill visible on home (empty → no pill; badge hidden when count=0)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Footer nav is fixed at the bottom of the viewport.
    const footer = page.getByRole('navigation', { name: 'Primary' });
    await expect(footer).toBeVisible();
    await page.screenshot({
      path: '.screenshots/footer-home-390x844.png',
      fullPage: false,
      clip: { x: 0, y: 700, width: 390, height: 144 },
    });
  });
});
