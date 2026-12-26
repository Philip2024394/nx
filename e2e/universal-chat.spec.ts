/**
 * NEX Universal Chat — foundation tests.
 *
 * Verifies the shared NEX chat renders correctly for BOTH conversation
 * kinds served by the unified descriptor model:
 *
 *   U1  Personal — '/demo/chat-starter' entry → chat renders a
 *       participant header, NO pinned Hire brief, NO payment safety
 *       notice.
 *   U2  Hire ↔ personal conditional notice — payment safety notice is
 *       present on a Hire conversation and absent on a personal one.
 *   U3  Persistence — after a page refresh, the chat descriptor still
 *       resolves (participant header still renders). This exercises the
 *       sessionStorage round-trip performed by `loadConversation`.
 *
 * Honest scope:
 *   - Messages are React component state. They are NOT expected to
 *     survive a refresh. Tests do not assert otherwise.
 *   - Everything here stays inside the browser; no Supabase coupling.
 */
import { test, expect } from '@playwright/test';

test.describe('NEX Universal Chat — conversation kinds', () => {
  test('U1 — personal conversation renders header without Hire chrome', async ({ page }) => {
    await page.goto('/demo/chat-starter');

    const startBtn = page.getByTestId('start-personal-chat-u_sam');
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    // Lands on the shared NEX chat under a fresh conversation id.
    await expect(page).toHaveURL(/\/demo\/chat\/demo_conv_/);

    // Participant header renders with the chosen participant's name.
    const personalHeader = page.getByTestId('personal-header');
    await expect(personalHeader).toBeVisible();
    await expect(personalHeader).toContainText('Sam Patel');

    // Hire chrome must NOT appear on a personal conversation.
    await expect(page.getByTestId('pinned-brief')).toHaveCount(0);
    await expect(page.getByTestId('payment-safety-notice')).toHaveCount(0);
  });

  test('U2 — payment safety notice is Hire-only', async ({ page }) => {
    // Personal — notice absent.
    await page.goto('/demo/chat-starter');
    await page.getByTestId('start-personal-chat-u_zara').click();
    await expect(page.getByTestId('personal-header')).toBeVisible();
    await expect(page.getByTestId('payment-safety-notice')).toHaveCount(0);

    // Hire — notice present. We reach a Hire conversation through the
    // existing /creator → "Hire creator" path.
    await page.goto('/creator');
    await page.getByTestId('discuss-my-project').first().click();
    await expect(page).toHaveURL(/\/demo\/chat\/demo_conv_/);
    await expect(page.getByTestId('payment-safety-notice')).toBeVisible();
    await expect(page.getByTestId('pinned-brief')).toBeVisible();
  });

  test('U3 — personal descriptor survives a page refresh', async ({ page }) => {
    await page.goto('/demo/chat-starter');
    await page.getByTestId('start-personal-chat-u_dev').click();
    await expect(page.getByTestId('personal-header')).toContainText('Devon Lee');

    // Refresh in place — the descriptor was persisted to sessionStorage
    // under the unified key, so the participant header should still
    // resolve.
    await page.reload();
    await expect(page.getByTestId('personal-header')).toContainText('Devon Lee');
    await expect(page.getByTestId('payment-safety-notice')).toHaveCount(0);
  });
});
