/**
 * Nav Stage 2 — verifier.
 *
 * Owner directive 2026-12-22 ("OWNER PRIORITY — FINISH NEX NAVIGATION
 * AND MAKE NEW FEATURES VISIBLE"). Proves the hamburger on a destination
 * page opens the two-level NEX Directory and that the owner's required
 * categories (NEX Live, Link Page, Chat, Shop, Profile, Vault, Settings)
 * are all present in the grid, with category containers that open on
 * tap and expose the expected sub-sections.
 *
 * Runs against the local dev server on :3003 to avoid colliding with
 * other active sessions on :3000 / :3002.
 */

import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3003';

test.describe('NEX Directory (Nav Stage 2)', () => {
  test('hamburger on /alex opens the directory grid with all required categories', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`, { waitUntil: 'networkidle' });

    // Click with auto-wait for actionability (matches the other tests
    // in this file, which rely on `.first().click()`'s implicit waits).
    await page.getByRole('button', { name: 'Menu' }).first().click({ timeout: 15_000 });

    // Directory grid renders inside the chassis overlay.
    await expect(page.getByTestId('nex-directory-grid')).toBeVisible({ timeout: 15_000 });

    // Owner's required categories — tile per category.
    for (const id of ['chat', 'profile', 'shop', 'live', 'link-page', 'vault', 'settings']) {
      await expect(page.getByTestId(`nex-directory-tile-${id}`)).toBeVisible();
    }
  });

  test('tapping Link Page tile opens the category container with Open + Packages rows', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await page.getByRole('button', { name: 'Menu' }).first().click();

    await page.getByTestId('nex-directory-tile-link-page').click();
    const container = page.getByTestId('category-container-link-page');
    await expect(container).toBeVisible();
    await expect(page.getByTestId('category-sub-link-open')).toBeVisible();
    await expect(page.getByTestId('category-sub-link-packages')).toBeVisible();
  });

  test('tapping Link Page packages opens the Link-Page-specific packages container', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await page.getByRole('button', { name: 'Menu' }).first().click();
    await page.getByTestId('nex-directory-tile-link-page').click();
    await page.getByTestId('category-sub-link-packages').click();

    // Dedicated Link Page packages body — not the generic Packages overlay.
    await expect(page.getByTestId('link-page-packages-body')).toBeVisible();
    // Each of the three Link Page tiers renders a card.
    await expect(page.getByTestId('link-page-tier-creator')).toBeVisible();
    await expect(page.getByTestId('link-page-tier-business')).toBeVisible();
    await expect(page.getByTestId('link-page-tier-pro')).toBeVisible();
  });

  test('tapping NEX Live tile opens a container with Open Live feed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await page.getByRole('button', { name: 'Menu' }).first().click();

    await page.getByTestId('nex-directory-tile-live').click();
    await expect(page.getByTestId('category-container-live')).toBeVisible();
    await expect(page.getByTestId('category-sub-live-feed')).toBeVisible();
  });

  test('back button returns from category container to grid', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/alex`);
    await page.getByRole('button', { name: 'Menu' }).first().click();
    await page.getByTestId('nex-directory-tile-shop').click();
    await expect(page.getByTestId('category-container-shop')).toBeVisible();

    await page.getByTestId('category-back').click();
    await expect(page.getByTestId('nex-directory-grid')).toBeVisible();
  });
});
