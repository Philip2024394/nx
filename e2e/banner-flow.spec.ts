/**
 * NEX Status 2.0 — Banner Studio end-to-end flow.
 *
 * Owner directive 2026-12-21 ("continue untill fully tested and flow
 * working"): exercise Phase 3 + Phase 4A on the live dev server. This
 * replaces visual sign-off for everything that can be checked
 * mechanically:
 *
 *   • Mount Banner mode from the StatusCreator picker (no React error).
 *   • Undo / Redo correctness through a short edit sequence.
 *   • Publish modal bakes all 4 formats.
 *   • The baked JPEG actually carries the `asknexapp.com` watermark in
 *     the bottom-right corner — read back via an offscreen canvas, so
 *     this is pixel-level evidence, not a DOM-text match.
 *   • Touch-target handles on coarse pointer (mobile).
 *
 * Still not covered by automation (physical-device checks):
 *   • A real finger drag on a real phone (the Playwright touch emulator
 *     reproduces Pointer Events, not iOS Safari's scroll heuristics).
 *
 * Preconditions: dev server running at http://localhost:3000.
 */
import { test, expect, type Page } from '@playwright/test';

async function openBannerStudio(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const response = await page.goto('/dev/status-playground');
  expect(response, 'navigation response must exist').not.toBeNull();
  expect(response!.status(), 'playground must return 2xx').toBeLessThan(400);

  // Wait for hydration — same marker used by status-creator.smoke.spec.
  await expect(page.getByText(/Feed debug/)).toBeVisible({ timeout: 10_000 });

  // Open StatusCreator via the dev-only "New status" button on the
  // playground header. The real entry (SelfTile + badge in StatusStrip)
  // only renders when the mock feed returns a self-group; the dev
  // playground header offers an unconditional opener for test harness
  // use.
  await page.getByRole('button', { name: /Open status creator/i }).click();

  // Owner directive 2026-12-21: the creator now opens *directly* on
  // the menu directory. Owner follow-up 2026-12-21 removed the top
  // "Choose a banner" title bar — the menu is presented chrome-free,
  // so the four menu entries themselves are the mount proof. Each
  // routes to its own editor section; clicking the Banner entry opens
  // the Banner Studio with a blank project.
  await expect(page.getByRole('button', { name: 'Banner', exact: true })).toBeVisible();

  // Wait for the menu entries to finish their white-background
  // processing — buttons are disabled until the PNG is ready.
  const bannerEntry = page.getByRole('button', { name: 'Banner', exact: true });
  await expect(bannerEntry).toBeEnabled({ timeout: 15_000 });
  await bannerEntry.click();

  // Now the editor mounts — unique Publish toolbar string proves it.
  await expect(page.getByRole('button', { name: /Publish \/ Download/ })).toBeVisible();

  return { consoleErrors, pageErrors };
}

test.describe('Banner Studio — flow', () => {
  // Owner directive 2026-12-21:
  //   "the page choose a banner is the menu directory for the editor
  //    sections . not banners for edit"
  //
  // The creator opens *directly* on the "Choose a banner" menu. The
  // four banner PNGs are visual labels for the editor sections:
  //   Text   — status Text editor
  //   Photo  — the original Image editor
  //   Video  — the Video editor
  //   Banner — the Banner Studio (graphic designer)
  //
  // This test pins:
  //   (1) menu header visible immediately on creator open;
  //   (2) all four menu entries present with the correct titles AND
  //       their descriptions (the owner-named copy for each section);
  //   (3) the Banner entry routes to the Banner Studio (editor
  //       mounts with a blank project — no pre-loaded template);
  //   (4) the Text entry routes to the Text status editor.
  test('creator opens on "Choose a banner" menu — four entries (Text, Photo, Video, Banner) route to their editors', async ({ page }) => {
    await page.goto('/dev/status-playground');
    await expect(page.getByText(/Feed debug/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Open status creator/i }).click();

    // (1) Menu directory visible immediately — no picker click. Owner
    // follow-up 2026-12-21 removed the header title bar, so the menu
    // entries themselves are the mount proof (chrome-free screen).
    await expect(page.getByRole('button', { name: 'Banner', exact: true })).toBeVisible();

    // (2) All four menu entries present, each with its editor-section
    // title and the owner-named description copy.
    const textEntry = page.getByRole('button', { name: 'Text', exact: true });
    const photoEntry = page.getByRole('button', { name: 'Photo', exact: true });
    const videoEntry = page.getByRole('button', { name: 'Video', exact: true });
    const bannerEntry = page.getByRole('button', { name: 'Banner', exact: true });
    await expect(textEntry).toBeVisible();
    await expect(photoEntry).toBeVisible();
    await expect(videoEntry).toBeVisible();
    await expect(bannerEntry).toBeVisible();

    await expect(
      page.getByText(/A quick thought on a coloured card/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Move, filter, draw, stickers/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Trim up to 15 seconds/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Design a graphic/i),
    ).toBeVisible();

    // Wait for the banner PNGs to finish white-background processing
    // — the entries are disabled until ready.
    await expect(bannerEntry).toBeEnabled({ timeout: 15_000 });

    // (3) Clicking the Banner entry mounts the Banner Studio with a
    // BLANK project — no pre-loaded template image. The editor's
    // Publish toolbar is the unique mount proof.
    await bannerEntry.click();
    await expect(
      page.getByRole('button', { name: /Publish \/ Download/ }),
    ).toBeVisible();
    // Blank project: clicking the canvas should NOT yield a Delete
    // button — nothing selectable is present on a blank scene.
    await page.locator('.banner-canvas-root').first().click({ position: { x: 150, y: 80 } });
    await expect(page.getByRole('button', { name: /^Delete$/ })).toHaveCount(0);
  });

  // The Text entry on the menu directory routes to the Text status
  // editor. Separate test so a text-only regression is clearly
  // attributable.
  test('menu directory — Text entry routes to the Text status editor', async ({ page }) => {
    await page.goto('/dev/status-playground');
    await expect(page.getByText(/Feed debug/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Open status creator/i }).click();
    // Chrome-free menu directory — four entries are the mount proof.
    await expect(page.getByRole('button', { name: 'Banner', exact: true })).toBeVisible();

    const textEntry = page.getByRole('button', { name: 'Text', exact: true });
    await expect(textEntry).toBeEnabled({ timeout: 15_000 });
    await textEntry.click();

    // The Text editor is the mode where the Post button is wired
    // (banner-templates/banner modes hide the Post button — see
    // StatusCreator header). Post becoming visible is the Text
    // editor's unique mount signal.
    await expect(page.getByRole('button', { name: /^Post$/ })).toBeVisible();
    // The header also changes to "Text Status".
    await expect(page.getByText(/Text Status/).first()).toBeVisible();
  });

  // Owner directive 2026-12-21 (follow-up): the menu directory page
  // must be chrome-free. Specifically:
  //   • No "Choose a banner" title text and no "← Back" affordance.
  //   • No Audience row (Private / Contacts / Selected buttons).
  //   • No Caption textarea.
  //   • The page must NOT scroll — the four tiles fit the viewport.
  // This test pins all four conditions so a regression that reintroduces
  // any of them fails explicitly.
  test('menu directory — chrome-free: no title, no back, no audience, no caption, no scroll', async ({ page }) => {
    await page.goto('/dev/status-playground');
    await expect(page.getByText(/Feed debug/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Open status creator/i }).click();

    // Menu mounted — Banner entry is the mount proof.
    const bannerEntry = page.getByRole('button', { name: 'Banner', exact: true });
    await expect(bannerEntry).toBeVisible();

    // (a) No "Choose a banner" title text anywhere.
    await expect(page.getByText(/Choose a banner/)).toHaveCount(0);
    // (b) No "← Back" affordance.
    await expect(page.getByRole('button', { name: /← Back/ })).toHaveCount(0);
    // (c) No Audience row.
    await expect(page.getByText(/^Audience$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Private$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Contacts$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Selected$/ })).toHaveCount(0);
    // (d) No Caption textarea / label.
    await expect(page.getByText(/^Caption \(optional\)$/)).toHaveCount(0);

    // (e) No scrolling — the creator dialog's scroll height should
    // equal its client height (nothing overflows). Query the dialog
    // role; its scrollable body is the only element that could grow.
    const body = page.locator('[role="dialog"] > div').nth(0); // the body wrapper
    // Fall back to measuring document scroll on the dialog itself.
    const metrics = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return { scroll: 0, client: 0 };
      // Find any descendant that scrolls.
      let maxDelta = 0;
      dialog.querySelectorAll('*').forEach((el) => {
        const e = el as HTMLElement;
        const delta = e.scrollHeight - e.clientHeight;
        if (delta > maxDelta) maxDelta = delta;
      });
      return { maxDelta };
    });
    // Allow a tiny tolerance for sub-pixel rounding; anything over 2px
    // means a descendant actually overflows.
    expect(metrics.maxDelta ?? 0).toBeLessThanOrEqual(2);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    void body;
  });

  test('mounts without runtime errors', async ({ page }) => {
    const { consoleErrors, pageErrors } = await openBannerStudio(page);
    expect(pageErrors, `page errors: ${pageErrors.join('; ')}`).toHaveLength(0);
    // Filter 3rd-party noise (favicons, analytics) — none expected on
    // /dev/status-playground, but belt + braces.
    const appErrors = consoleErrors.filter((m) => !/favicon/i.test(m));
    expect(appErrors, `console errors: ${appErrors.join('; ')}`).toHaveLength(0);
  });

  test('undo / redo stack reflects edit sequence', async ({ page }) => {
    await openBannerStudio(page);

    const undo = page.getByRole('button', { name: /^Undo$/ });
    const redo = page.getByRole('button', { name: /^Redo$/ });

    // Fresh scene — nothing to undo yet.
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();

    // Add heading from the Text panel. Desktop viewport (≥768px) is
    // the three-column layout; mobile (390×844) uses the bottom tray
    // that opens the Text panel as a bottom sheet. Click the Text
    // category tab (label 'Text', icon 'Aa') first on mobile.
    const textTab = page.getByRole('button', { name: /^Text/ }).first();
    if (await textTab.isVisible()) {
      await textTab.click();
    }
    await page.getByRole('button', { name: /Add a heading/ }).first().click();

    // Edit landed → Undo becomes enabled.
    await expect(undo).toBeEnabled();
    await expect(redo).toBeDisabled();

    // Undo → Redo becomes enabled.
    await undo.click();
    await expect(redo).toBeEnabled();

    // Redo re-enables Undo.
    await redo.click();
    await expect(undo).toBeEnabled();
  });

  // Stage 1 fix (2026-12-21): switching to Status/Instagram used to
  // project master layers into a narrow safe-area, pushing content
  // outside the adapted canvas 0..1 — making text/image overlays
  // "disappear". New default projection is Fit: master scales
  // proportionally into the target canvas so every layer stays on
  // screen and editable. This test proves layers remain inside the
  // visible canvas after each format change.
  test('overlays stay visible and inside the canvas after format switch (Fit default)', async ({ page }) => {
    await openBannerStudio(page);

    // Add a text layer via the Text category.
    const textTab = page.getByRole('button', { name: /^Text/ }).first();
    if (await textTab.isVisible()) await textTab.click();
    await page.getByRole('button', { name: /Add a heading/ }).first().click();

    const canvas = page.locator('.banner-canvas-root').first();
    await expect(canvas).toBeVisible();

    async function overlayStats() {
      const canvasBox = await canvas.boundingBox();
      if (!canvasBox) throw new Error('canvas has no bounding box');
      // The layer wrapper is the first positioned child of the canvas
      // with contenteditable text inside. Use the text layer body.
      const layer = canvas.locator('> div').first();
      const lb = await layer.boundingBox();
      if (!lb) return null;
      // Compute overlap between layer and canvas bounds.
      const overlapW = Math.max(
        0,
        Math.min(canvasBox.x + canvasBox.width, lb.x + lb.width) - Math.max(canvasBox.x, lb.x),
      );
      const overlapH = Math.max(
        0,
        Math.min(canvasBox.y + canvasBox.height, lb.y + lb.height) - Math.max(canvasBox.y, lb.y),
      );
      const layerArea = Math.max(1, lb.width * lb.height);
      return {
        ratioInside: (overlapW * overlapH) / layerArea,
        lb,
        canvasBox,
      };
    }

    const masterStats = await overlayStats();
    expect(masterStats, 'layer bounding box must exist in master').not.toBeNull();
    expect(
      masterStats!.ratioInside,
      `master: layer must be >=90% inside canvas, got ${masterStats!.ratioInside}`,
    ).toBeGreaterThanOrEqual(0.9);

    // Switch to Status (9:16).
    await page.getByRole('button', { name: /^Status size/ }).click();
    const statusStats = await overlayStats();
    expect(statusStats, 'layer bounding box must exist in status').not.toBeNull();
    expect(
      statusStats!.ratioInside,
      `status: layer must be >=90% inside canvas, got ${statusStats!.ratioInside}`,
    ).toBeGreaterThanOrEqual(0.9);

    // Switch to Instagram square (1:1).
    await page.getByRole('button', { name: /^Instagram size/ }).click();
    const squareStats = await overlayStats();
    expect(squareStats, 'layer bounding box must exist in square').not.toBeNull();
    expect(
      squareStats!.ratioInside,
      `square: layer must be >=90% inside canvas, got ${squareStats!.ratioInside}`,
    ).toBeGreaterThanOrEqual(0.9);

    // Switch back to master — the master composition must be unchanged.
    await page.getByRole('button', { name: /^Facebook size/ }).click();
    const backStats = await overlayStats();
    expect(
      backStats!.ratioInside,
      `return-to-master: layer must still be >=90% inside canvas, got ${backStats!.ratioInside}`,
    ).toBeGreaterThanOrEqual(0.9);
  });

  // Stage 1 Fit/Fill toggle proof. Fit must keep content inside; Fill
  // is allowed to clip the long edge (not asserting clipping, just
  // asserting that the toggle is present and reachable).
  test('format Fit/Fill/Manual toggle appears on adapted formats', async ({ page }) => {
    await openBannerStudio(page);

    // No toggle on master.
    await expect(page.getByRole('button', { name: /^Fit$/ })).toHaveCount(0);

    // Switch to Status → toggle appears.
    await page.getByRole('button', { name: /^Status size/ }).click();
    await expect(page.getByRole('button', { name: /^Fit$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Fill$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Manual$/ })).toBeVisible();

    // Clicking Fill must not throw and must not remove the canvas.
    await page.getByRole('button', { name: /^Fill$/ }).click();
    await expect(page.locator('.banner-canvas-root').first()).toBeVisible();

    // Manual same.
    await page.getByRole('button', { name: /^Manual$/ }).click();
    await expect(page.locator('.banner-canvas-root').first()).toBeVisible();
  });

  test('publish modal bakes 3 formats and watermark is visible bottom-right', async ({ page }) => {
    await openBannerStudio(page);

    // 2026-12-21 (owner directive: "Choose a banner" is a menu
    // directory): the Banner entry now opens the editor on a BLANK
    // project (no pre-loaded template layer), so the canvas is
    // already a flat dark background — exactly the baseline the
    // watermark probe below was tuned for. No clearing step needed.

    // Open publish.
    await page.getByRole('button', { name: /Publish \/ Download/ }).click();

    // Stage 1 (2026-12-21): the Banner editor now exposes 3 formats
    // (master-16x9 "Facebook size", status-9x16 "Status size",
    // square-1x1 "Instagram size"). The redundant Facebook link size
    // (landscape-1.91x1) was removed on owner instruction. Wait up to
    // 15s for the 3rd preview image to have a src.
    await expect(page.locator('img[src^="data:image/"]').nth(2)).toBeVisible({ timeout: 15_000 });

    const dataUrls = await page.locator('img[src^="data:image/"]').evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLImageElement).src)
    );
    expect(dataUrls.length).toBeGreaterThanOrEqual(3);

    // Pixel-level watermark verification. Watermark is drawn at
    // rgba(255,255,255,0.65) over a dark (~#0a0a0a) background, so
    // actual pixels render around RGB 165-175 (plus JPEG noise).
    // Strategy: compare a bottom-right sample region (where the
    // watermark lives) against a top-left reference region (which
    // must be background-only on an empty banner). If the brightest
    // bottom-right pixel is meaningfully brighter than the brightest
    // top-left pixel, the watermark is present.
    const sample = await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);

      const regionStats = (xStart: number, yStart: number, w: number, h: number) => {
        const d = ctx.getImageData(xStart, yStart, w, h).data;
        let maxLum = 0;
        let brightPixels = 0; // RGB avg > 100 (above background noise)
        let total = 0;
        for (let i = 0; i < d.length; i += 4) {
          const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
          if (lum > maxLum) maxLum = lum;
          if (lum > 100) brightPixels++;
          total++;
        }
        return { maxLum, brightPixels, total };
      };

      // Bottom-right 18% × 6% — where watermark text sits.
      const br = regionStats(
        Math.floor(c.width * 0.82),
        Math.floor(c.height * 0.94),
        c.width - Math.floor(c.width * 0.82),
        c.height - Math.floor(c.height * 0.94),
      );
      // Top-left same shape — background reference.
      const tl = regionStats(
        0,
        0,
        c.width - Math.floor(c.width * 0.82),
        c.height - Math.floor(c.height * 0.94),
      );
      return { br, tl, width: c.width, height: c.height };
    }, dataUrls[0]);

    // Watermark pixels should be substantially brighter than background.
    expect(
      sample.br.maxLum,
      `BR max luminance: ${sample.br.maxLum}; TL max luminance: ${sample.tl.maxLum} (in ${sample.width}×${sample.height} JPEG)`,
    ).toBeGreaterThan(sample.tl.maxLum + 50);
    // And we expect a cluster of bright pixels (text strokes).
    expect(
      sample.br.brightPixels,
      `BR bright-pixel count: ${sample.br.brightPixels}/${sample.br.total}`,
    ).toBeGreaterThan(40);
  });

  /* ──────────────────────────────────────────────────────────────
     Stage 1 addendum (2026-12-21, owner-approved):
     Orientation UX. Owner conditions:
       1. Never force rotation.
       2. Hint is friendly + dismissible + session-scoped.
       3. Never shown for Status 9:16.
       4. Landscape uses extra width — tool rail LEFT, canvas CENTER,
          contextual drawer RIGHT.
       5. Export dimensions unchanged.
       6. Drawer scrolls independently.
       7. All editing state (selection, layer positions) survives
          rotation.
       8. Must work on a short landscape viewport (390px tall).
     ────────────────────────────────────────────────────────────── */
  test('landscape hint — shown on Facebook portrait, hidden on Status portrait, dismissible', async ({ page }) => {
    // Force portrait (test default is 390×844 which is portrait, but
    // be explicit so the test is robust to viewport changes).
    await page.setViewportSize({ width: 390, height: 844 });
    await openBannerStudio(page);

    // Default active format is Facebook (master-16x9) → hint visible.
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toBeVisible();

    // Switch to Status → hint must disappear.
    await page.getByRole('button', { name: /^Status size/ }).click();
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toHaveCount(0);

    // Switch to Instagram (square-1x1) → hint reappears.
    await page.getByRole('button', { name: /^Instagram size/ }).click();
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toBeVisible();

    // Dismiss. Hint must disappear and stay dismissed across format
    // changes within this session.
    await page.getByRole('button', { name: /Dismiss landscape tip/i }).click();
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toHaveCount(0);

    await page.getByRole('button', { name: /^Facebook size/ }).click();
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toHaveCount(0);
  });

  test('landscape — short 760×390 viewport clamped by chassis: layout degrades gracefully to stacked (no 3-col); hint still hidden', async ({ page }) => {
    // The dev /dev/status-playground mounts StatusCreator inside a
    // PhoneFrame that clamps content width to 380px at sm:≥640px. On
    // a 760×390 landscape viewport the editor therefore sees ~380px
    // of container width — not enough for the 3-col layout
    // (rail 56 + drawer 280 + gaps already > 380).
    //
    // Container-aware policy (BannerStudio.tsx): engage 3-col only
    // when BOTH (a) orientation is landscape AND (b) the editor's
    // container is >= 500px wide. Otherwise fall back to the stacked
    // (canvas + rail row, drawer below) layout. Orientation detection
    // STILL fires — the hint still hides.
    //
    // This test pins that graceful-degradation contract so we don't
    // ship a landscape 3-col layout that collapses the canvas to 0.
    await page.setViewportSize({ width: 760, height: 390 });
    await openBannerStudio(page);

    // Hint never shows in landscape, even for Facebook.
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toHaveCount(0);

    // Main reports stacked layout (NOT landscape-3col) because the
    // container is clamped by the chassis.
    const main = page.locator('[data-banner-main]');
    await expect(main).toHaveAttribute('data-layout', 'stacked');

    // Open a category panel so the drawer renders (drawer is hidden
    // when nothing is selected or open).
    await page.getByRole('button', { name: /Templates/i }).first().click();
    const drawer = page.locator('[data-banner-drawer]');
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('data-layout', 'stacked');

    // Canvas still has useful area in the stacked layout — the panel
    // sits below the canvas with a 45vh cap, so canvas is left with
    // more than the drawer is given.
    const canvasBox = await page.locator('.banner-canvas-root').first().boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(canvasBox!.width).toBeGreaterThanOrEqual(140);
    expect(canvasBox!.height).toBeGreaterThanOrEqual(80);
  });

  test('landscape 3-col — container ≥500px engages rail LEFT, canvas CENTER, drawer RIGHT', async ({ page }) => {
    // Simulate a container with real room. The PhoneFrame clamp is
    // `sm:w-[380px]` which maxes at ≥640px viewport. Below the sm
    // breakpoint the chassis is dropped and the content flexes to
    // viewport width. A 600×360 viewport is below sm (640) so the
    // chassis is dropped, and 600 > 500 so 3-col engages.
    await page.setViewportSize({ width: 600, height: 360 });
    await openBannerStudio(page);

    const main = page.locator('[data-banner-main]');
    await expect(main).toHaveAttribute('data-orientation', 'landscape');
    await expect(main).toHaveAttribute('data-layout', 'landscape-3col');

    // Hint hidden in landscape.
    await expect(
      page.getByText(/turn your phone sideways/i),
    ).toHaveCount(0);

    // Open a category panel so the drawer renders.
    await page.getByRole('button', { name: /Templates/i }).first().click();
    const drawer = page.locator('[data-banner-drawer]');
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('data-layout', 'landscape-3col');

    // DOM ORDER PROOF: rail BEFORE canvas BEFORE drawer.
    const positions = await page.evaluate(() => {
      const main = document.querySelector('[data-banner-main]')!;
      const children = Array.from(main.children);
      return {
        railIdx: children.findIndex((c) => c.matches('[data-banner-tool-rail]')),
        canvasIdx: children.findIndex((c) => c.matches('[data-banner-canvas-wrap]')),
        drawerIdx: children.findIndex((c) => c.matches('[data-banner-drawer]')),
      };
    });
    expect(positions.railIdx).toBeLessThan(positions.canvasIdx);
    expect(positions.canvasIdx).toBeLessThan(positions.drawerIdx);

    // Drawer scrolls independently.
    const drawerScrollable = await drawer
      .locator('.overflow-y-auto')
      .first()
      .evaluate((el) => getComputedStyle(el).overflowY);
    expect(drawerScrollable).toMatch(/auto|scroll/);

    // Canvas has useful area (600 viewport - 56 rail - 280 drawer -
    // gaps/padding leaves ~230px).
    const canvasBox = await page.locator('.banner-canvas-root').first().boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(canvasBox!.width).toBeGreaterThanOrEqual(120);
  });

  test('rotation preserves editing state — picked banner layer survives portrait→landscape→portrait, position intact', async ({ page }) => {
    // Start portrait, pick a banner template (the opener does this).
    await page.setViewportSize({ width: 390, height: 844 });
    await openBannerStudio(page);

    // Baseline: picked banner is a full-canvas image layer at
    // box {x:0,y:0,w:1,h:1}. Compute the layer bounding box relative
    // to the canvas and assert >=90% inside — same ratio-inside probe
    // used by the Fit-default test.
    const canvas = page.locator('.banner-canvas-root').first();
    async function overlayRatio() {
      const cb = await canvas.boundingBox();
      if (!cb) throw new Error('canvas no bbox');
      const layer = canvas.locator('> div').first();
      const lb = await layer.boundingBox();
      if (!lb) return null;
      const w = Math.max(0, Math.min(cb.x + cb.width, lb.x + lb.width) - Math.max(cb.x, lb.x));
      const h = Math.max(0, Math.min(cb.y + cb.height, lb.y + lb.height) - Math.max(cb.y, lb.y));
      return (w * h) / Math.max(1, lb.width * lb.height);
    }

    const r1 = await overlayRatio();
    expect(r1, 'portrait baseline').not.toBeNull();
    expect(r1!).toBeGreaterThanOrEqual(0.9);

    // Rotate to landscape. Same page, same React tree — selection,
    // scene reducer, picked image, format all must survive.
    await page.setViewportSize({ width: 760, height: 390 });
    // Allow ResizeObserver to re-measure.
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-banner-main]') as HTMLElement | null;
      return el?.getAttribute('data-orientation') === 'landscape';
    });

    // Picked layer survived (canvas has a layer at all, not empty).
    await expect(canvas.locator('> div').first()).toBeVisible();

    const r2 = await overlayRatio();
    expect(r2, 'landscape ratio').not.toBeNull();
    expect(r2!).toBeGreaterThanOrEqual(0.9);

    // Switch to Instagram (square-1x1), then rotate back to portrait.
    // The active format and overrides must persist.
    await page.getByRole('button', { name: /^Instagram size/ }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-banner-main]') as HTMLElement | null;
      return el?.getAttribute('data-orientation') === 'portrait';
    });
    // Instagram still the active format after rotation.
    const activePill = page.getByRole('button', { name: /^Instagram size/ });
    const classAttr = await activePill.getAttribute('class');
    expect(classAttr ?? '').toContain('bg-brand-500');

    const r3 = await overlayRatio();
    expect(r3, 'portrait-return ratio').not.toBeNull();
    expect(r3!).toBeGreaterThanOrEqual(0.9);
  });
});
