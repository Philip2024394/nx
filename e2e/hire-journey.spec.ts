/**
 * NEX Creator — customer journey test (owner-approved late 2026-12-26).
 *
 * Verifies the single collapsed path into the shared NEX chat:
 *
 *   D1  "Discuss my project" on a creator footer card opens the chat
 *       directly (no intermediate Hire page), with a pinned structured
 *       brief card carrying the gig context AND the payment safety
 *       notice.
 *   D2  Creator association survives the handoff — the creator's rating
 *       fingerprint on /creator matches the one rendered on the pinned
 *       brief card inside the conversation.
 *
 * The earlier two-route split (advertised vs. custom brief) was
 * collapsed into this single CTA per owner directive: "see the Creator,
 * see their price and availability, press Discuss my project, and land
 * straight in chat. Everything else happens in that conversation."
 *
 * Preconditions:
 *   - Dev server running (pnpm dev on :3000, or set PLAYWRIGHT_BASE_URL).
 *   - No Supabase coupling; this exercises the local in-browser
 *     sessionStorage + IndexedDB handoff.
 */
import { test, expect } from '@playwright/test';

test.describe('NEX Creator journey — single "Discuss my project" CTA into shared chat', () => {
  test('D1 — Discuss my project opens chat directly with pinned brief', async ({ page }) => {
    await page.goto('/creator');

    // The /creator feed is TikTok-style; the first visible footer card
    // carries the single "Discuss my project" CTA.
    const discussBtn = page.getByTestId('discuss-my-project').first();
    await expect(discussBtn).toBeVisible();
    await discussBtn.click();

    // Navigation lands directly on /demo/chat/{conversationId} — no
    // intermediate Hire page stop.
    await expect(page).toHaveURL(/\/demo\/chat\/demo_conv_/);

    // Pinned structured brief card renders with the gig context carried
    // through from the tapped footer card.
    const pinnedBrief = page.getByTestId('pinned-brief');
    await expect(pinnedBrief).toBeVisible();
    await expect(pinnedBrief).toContainText(/Hire enquiry\s*·\s*advertised gig/i);

    // Payment safety notice appears once and carries the owner-sealed
    // opening line.
    const notice = page.getByTestId('payment-safety-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('A note from NEX about safe payments');
    await expect(notice).toContainText('PayPal, Stripe or a reputable escrow provider');
    await expect(notice).toContainText('NEX does not process or hold payments for Hire projects');
  });

  test('D2 — Correct creator association survives the handoff', async ({ page }) => {
    await page.goto('/creator');

    // Read the first visible creator footer card and grab its rating
    // chip text as a lightweight creator fingerprint. The rating chip's
    // aria-label format is "Rating X.X out of 5".
    const ratingChip = page
      .locator('[data-demo="creator-footer-card"]')
      .first()
      .locator('[aria-label^="Rating"]')
      .first();
    const ratingAria = await ratingChip.getAttribute('aria-label');
    expect(ratingAria).toMatch(/^Rating \d\.\d out of 5$/);

    // Open the chat and confirm the pinned brief carries the same
    // creator rating fingerprint.
    await page.getByTestId('discuss-my-project').first().click();
    await expect(page).toHaveURL(/\/demo\/chat\/demo_conv_/);
    const briefRating = page
      .getByTestId('pinned-brief')
      .locator('[aria-label^="Rating"]');
    await expect(briefRating).toHaveAttribute('aria-label', ratingAria!);
  });
});
