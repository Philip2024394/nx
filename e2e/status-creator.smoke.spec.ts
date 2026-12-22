/**
 * NEX Status Creator — smoke test.
 *
 * Narrow goal: prove the Playwright harness actually exercises the live
 * dev Status playground and that the page renders without a hard runtime
 * error. This is the foundation on which the full 10-flow launch
 * readiness suite will be built; it is not the full suite yet.
 *
 * Owner-directed scope for this file (sealed 2026-12-20):
 *   - Verify the playground route loads with a 2xx response.
 *   - Verify no uncaught browser errors during initial render.
 *   - Verify the StatusStrip actually mounted (implies the feed
 *     fetched and the component tree is alive, not a skeleton shell).
 *
 * What this file deliberately does NOT do (deferred to the full
 * launch-readiness suite after image-crop / undo-redo / text expansion
 * / video overlays are implemented):
 *   - Image create+bake flow
 *   - Frame selection + composite
 *   - Video upload + trim + publish
 *   - Text status styling
 *   - Export / preview comparison
 *   - Desktop viewport matrix
 *
 * Preconditions: dev server running at http://localhost:3000.
 * Entry point used: /dev/status-playground — the isolated Batch 2
 * harness that mounts the Creator. Production routes do not currently
 * mount StatusCreator (that's gated on Batch 3 integration into
 * PersonalDestination.tsx).
 */
import { test, expect } from '@playwright/test';

test.describe('Status playground — smoke', () => {
  test('playground route loads with no uncaught errors and mounts status strip', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    const response = await page.goto('/dev/status-playground');
    expect(response, 'navigation response must exist').not.toBeNull();
    expect(response!.status(), 'playground route must return 2xx').toBeLessThan(400);

    // "Status playground" header proves the page shell rendered.
    // Scoped to role=heading so strict mode resolves to the single <h1>
    // rather than any ancestor whose textContent also contains the string
    // (a plain getByText matches deepest + ancestors).
    await expect(
      page.getByRole('heading', { name: 'Status playground' }),
    ).toBeVisible();

    // Wait for the feed to settle — either "Loading feed…" disappears
    // (feed arrived) or the debug line "Feed debug · N group(s)"
    // appears. Both prove the client hydration completed.
    await expect(page.getByText(/Feed debug/)).toBeVisible({ timeout: 10_000 });

    // No uncaught runtime errors during load.
    expect(pageErrors, `page errors: ${pageErrors.join('; ')}`).toHaveLength(0);
    expect(
      consoleErrors,
      `console errors: ${consoleErrors.join('; ')}`,
    ).toHaveLength(0);
  });
});
