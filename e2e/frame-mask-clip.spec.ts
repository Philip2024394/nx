/**
 * Playwright proof of the outer-frame clip.
 *
 * Opens /dev/frame-mask-test, waits for every frame row to publish
 * its four corner-pixel reads, then asserts "PASS" is reported for
 * every row. If any frame still leaks magenta into the corners, the
 * page renders FAIL and this test fails with the failing frame id.
 *
 * Also saves a full-page screenshot to the test-results folder as
 * visible evidence for the owner.
 */
import { test, expect } from '@playwright/test';

test('outer-frame clip hides magenta in corners for every frame', async ({ page }) => {
  test.setTimeout(120_000);

  await page.goto('/dev/frame-mask-test', { waitUntil: 'domcontentloaded' });

  // The harness renders one <section> per frame. Give it room to
  // build 28 flood-fill masks (each ~30–60 ms) + decode PNGs.
  const sections = page.locator('section');
  await expect.poll(async () => (await sections.count()) > 0, { timeout: 15_000 }).toBeTruthy();
  const total = await sections.count();

  // Wait until every row has either PASS or FAIL in its readout block.
  await expect
    .poll(
      async () => {
        const verdicts = await page.locator('section div.font-semibold').allTextContents();
        const settled = verdicts.filter((v) => /PASS|FAIL/.test(v)).length;
        return settled;
      },
      { timeout: 90_000, intervals: [500, 1000, 1500] },
    )
    .toBeGreaterThanOrEqual(total);

  // Collect per-frame verdicts for reporting.
  const rows = await page.locator('section').all();
  const results: { name: string; id: string; verdict: string }[] = [];
  for (const r of rows) {
    const name = (await r.locator('div.text-sm.font-semibold').first().textContent())?.trim() ?? '';
    const id = (await r.locator('code').first().textContent())?.trim() ?? '';
    const verdict = (await r.locator('div.font-semibold').last().textContent())?.trim() ?? '';
    results.push({ name, id, verdict });
  }

  // Attach for test-results.
  await test.info().attach('per-frame verdicts', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  await page.screenshot({
    path: test.info().outputPath('frame-mask-full-page.png'),
    fullPage: true,
  });

  const failing = results.filter((r) => r.verdict.startsWith('FAIL'));
  expect(failing, `frames whose corners leaked test-photo colour: ${JSON.stringify(failing)}`).toEqual([]);
});
