/**
 * NEX Live — Creator Post Explorer (owner-sealed 2026-12-24).
 *
 * Verifies the inline "more from this creator" strip that expands
 * beneath the creator identity line in a feed card.
 *
 * Coverage:
 *   X1  Chevron toggle is present on the feed card (collapsed by default).
 *   X2  Clicking the toggle expands the explorer; clicking again collapses.
 *   X3  Current post is excluded from the strip.
 *   X4  Empty state is honest when the creator has no other posts.
 *   X5  Thumbnails use the post's actual media (no fabrication).
 *   X6  Cards deep-link to /live/[postId] (no duplicate post copies).
 *   X7  Desktop viewport renders left/right scroll controls.
 *   X8  Mobile viewport hides the desktop controls but keeps the strip
 *       inside the page (no horizontal page overflow).
 *
 * Preconditions:
 *   - Dev server running.
 *   - No reliance on persisted store state — every test intercepts the
 *     `/api/live/feed` + `/api/live/posts?creator=` endpoints to return
 *     deterministic fixtures.
 */
import { test, expect, type Page, type Route } from '@playwright/test';

const CREATOR_ID = 'u_creator_demo';
const CREATOR_SLUG = 'demo-creator';
const CURRENT_POST_ID = 'post_current';

const CURRENT_POST = {
  id: CURRENT_POST_ID,
  creatorUserId: CREATOR_ID,
  kind: 'video',
  caption: 'Current post caption',
  media: {
    kind: 'video',
    src: 'https://cdn.example/current.mp4',
    mimeType: 'video/mp4',
    width: 1080,
    height: 1920,
    durationMs: 8000,
    posterSrc: 'https://cdn.example/current-poster.jpg',
    backgroundColor: '#1f2937',
  },
  music: null,
  audience: 'public',
  audienceUserIds: [],
  lifecycle: 'published',
  likeCount: 12,
  commentCount: 3,
  viewCount: 100,
  shareCount: 2,
  createdAt: '2026-12-20T00:00:00.000Z',
  publishedAt: '2026-12-20T00:00:00.000Z',
  removedAt: null,
};

const OTHER_POSTS = [
  { ...CURRENT_POST, id: 'post_a', caption: 'Other A' },
  { ...CURRENT_POST, id: 'post_b', caption: 'Other B', kind: 'image' },
  { ...CURRENT_POST, id: 'post_c', caption: 'Other C' },
  { ...CURRENT_POST, id: 'post_d', caption: 'Other D' },
  { ...CURRENT_POST, id: 'post_e', caption: 'Other E' },
];

const FEED_FIXTURE = {
  ok: true,
  tab: 'for_you',
  items: [
    {
      post: CURRENT_POST,
      creator: {
        userId: CREATOR_ID,
        displayName: 'Demo Creator',
        slug: CREATOR_SLUG,
        nexId: 'NX-DEMO',
        profileImage: null,
        tagline: null,
      },
      viewerState: {
        liked: false,
        saved: false,
        following: false,
        blockedByMe: false,
        reportedByMe: false,
        notInterested: false,
        pendingConnect: false,
      },
    },
  ],
  nextBefore: null,
  tabSupported: true,
};

async function mountFeed(
  page: Page,
  options: { postsForCreator?: typeof OTHER_POSTS } = {},
): Promise<void> {
  const posts = options.postsForCreator ?? [CURRENT_POST, ...OTHER_POSTS];
  await page.route('**/api/live/feed**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(FEED_FIXTURE),
    });
  });
  await page.route('**/api/live/posts?creator=**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, posts }),
    });
  });
  await page.goto('/live');
}

test.describe('Creator Post Explorer', () => {
  test('X1: chevron toggle is visible and collapsed by default', async ({
    page,
  }) => {
    await mountFeed(page);
    const toggle = page.getByTestId('creator-explorer-toggle').first();
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveAttribute('data-state', 'collapsed');
    // Explorer panel is NOT in the DOM when collapsed.
    await expect(page.getByTestId('creator-post-explorer')).toHaveCount(0);
  });

  test('X2: clicking toggle expands and re-clicking collapses', async ({
    page,
  }) => {
    await mountFeed(page);
    const toggle = page.getByTestId('creator-explorer-toggle').first();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('data-state', 'expanded');
    const panel = page.getByTestId('creator-post-explorer').first();
    await expect(panel).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('creator-post-explorer')).toHaveCount(0);
  });

  test('X3: current post is excluded from the strip', async ({ page }) => {
    await mountFeed(page);
    await page.getByTestId('creator-explorer-toggle').first().click();
    // Wait for the ready state.
    await expect(page.getByTestId('explorer-scroller')).toBeVisible();
    // Current post must NOT appear.
    await expect(
      page.getByTestId(`explorer-card-${CURRENT_POST_ID}`),
    ).toHaveCount(0);
    // The 5 "other" posts MUST appear.
    for (const p of OTHER_POSTS) {
      await expect(page.getByTestId(`explorer-card-${p.id}`)).toBeVisible();
    }
  });

  test('X4: honest empty state when no other posts exist', async ({
    page,
  }) => {
    // Return only the current post — no others for this creator.
    await mountFeed(page, { postsForCreator: [CURRENT_POST] });
    await page.getByTestId('creator-explorer-toggle').first().click();
    await expect(page.getByTestId('explorer-empty')).toBeVisible();
    // No cards and no fabricated thumbnails.
    await expect(
      page.locator('[data-testid^="explorer-card-"]'),
    ).toHaveCount(0);
  });

  test('X5: thumbnails come from each post\'s actual media (no fabrication)', async ({
    page,
  }) => {
    await mountFeed(page);
    await page.getByTestId('creator-explorer-toggle').first().click();
    // Video post → poster image src.
    const videoCard = page
      .getByTestId('explorer-card-post_a')
      .locator('img');
    await expect(videoCard).toHaveAttribute(
      'src',
      'https://cdn.example/current-poster.jpg',
    );
    // Image post → media.src.
    const imageCard = page
      .getByTestId('explorer-card-post_b')
      .locator('img');
    await expect(imageCard).toHaveAttribute(
      'src',
      'https://cdn.example/current.mp4',
    );
  });

  test('X6: card deep-links to /live/[postId]', async ({ page }) => {
    await mountFeed(page);
    await page.getByTestId('creator-explorer-toggle').first().click();
    const card = page.getByTestId('explorer-card-post_a');
    const href = await card.getAttribute('href');
    expect(href).toBe('/live/post_a');
  });

  test('X7: desktop viewport renders left/right scroll controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mountFeed(page);
    await page.getByTestId('creator-explorer-toggle').first().click();
    await expect(page.getByTestId('explorer-nav-left')).toBeVisible();
    await expect(page.getByTestId('explorer-nav-right')).toBeVisible();
    // Clicking right nav must not throw.
    await page.getByTestId('explorer-nav-right').click();
  });

  test('X8: mobile viewport keeps strip inside page (no horizontal overflow)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mountFeed(page);
    await page.getByTestId('creator-explorer-toggle').first().click();
    const scroller = page.getByTestId('explorer-scroller');
    await expect(scroller).toBeVisible();
    // Desktop nav controls are CSS-hidden on mobile (hidden md:flex).
    await expect(page.getByTestId('explorer-nav-left')).toBeHidden();
    await expect(page.getByTestId('explorer-nav-right')).toBeHidden();
    // Page must not introduce a horizontal scrollbar.
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.view + 1);
    // "Swipe to explore more" hint shown on mobile when posts > 4.
    await expect(page.getByTestId('explorer-hint')).toBeVisible();
  });
});
