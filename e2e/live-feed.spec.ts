/**
 * NEX Live — public feed smoke.
 *
 * Narrow goal: prove /live renders without a hard runtime error, the
 * feed-tab control is present, and the "Matches coming later — we won't
 * fake it" honesty copy is visible (Matches tab is server-reported as
 * not-yet-supported).
 *
 * Deliberately NOT covered here (see live-publish.spec.ts and
 * live-connect-72h.spec.ts for those paths):
 *   - End-to-end video upload + bake
 *   - Right-rail persistence across reload (Heart / Save)
 *   - Connect request 72h lifecycle in browser
 *
 * Preconditions: dev server running at http://localhost:3000.
 */
import { test, expect } from '@playwright/test';

test.describe('NEX Live — public feed', () => {
  test('/live loads with tablist and matches-not-fake honesty copy', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const response = await page.goto('/live');
    expect(response, 'navigation response must exist').not.toBeNull();
    expect(response!.status(), '/live must return 2xx').toBeLessThan(400);

    // Tabs are the primary nav affordance on the feed shell.
    await expect(page.getByRole('tablist')).toBeVisible();

    // "Matches" tab is advertised but server-reports supported:false —
    // the honesty copy must be visible somewhere on the page.
    await expect(page.getByText(/Matches coming later/i)).toBeVisible();

    expect(pageErrors, `page errors: ${pageErrors.join('; ')}`).toHaveLength(0);
  });

  test('deep link to an unknown post 404s rather than leaking private content', async ({ page }) => {
    const response = await page.goto('/live/does-not-exist');
    expect(response, 'navigation response must exist').not.toBeNull();
    expect(response!.status(), 'unknown post id must 404').toBe(404);
  });
});
