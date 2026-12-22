/**
 * NEX Live — publish-flow gating smoke.
 *
 * Narrow goal: prove the publish entry point is claimed-only and
 * redirects a guest to /claim. The actual publish happy path for
 * video/image depends on the media-upload boundary
 * (/api/upload/live-media) being wired on this install; this spec
 * focuses on the guard, not the end-to-end bake.
 *
 * Preconditions: dev server running at http://localhost:3000.
 */
import { test, expect } from '@playwright/test';

test.describe('NEX Live — publish flow', () => {
  test('guest visiting /live/publish is redirected to /claim', async ({ page, context }) => {
    // Fresh context — no visitor cookie means visitor is either null or
    // in a non-claimed state.
    await context.clearCookies();
    await page.goto('/live/publish');
    await expect(page).toHaveURL(/\/claim(\?.*)?$/);
  });

  test('guest visiting /live/notifications is redirected to /claim', async ({ page, context }) => {
    await context.clearCookies();
    await page.goto('/live/notifications');
    await expect(page).toHaveURL(/\/claim(\?.*)?$/);
  });
});
