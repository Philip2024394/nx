/**
 * NEX City v3 Stage 4.c — tests for the pure data helper powering
 * `CityStorefrontBillboard`.
 *
 * Exercises the invariants sealed by owner 2027-01-01:
 *   • The SVG overlay is deterministic and safe to inject.
 *   • The asset URL appears verbatim — the original photograph is never
 *     modified.
 *   • Empty / whitespace business names produce no overlay — we never
 *     paint a "Your Shop Here" placeholder.
 *   • Aspect ratio derives from the asset dimensions, or the
 *     `aspectRatio` override, or a 1/1 fallback.
 *   • `data-template-id` flows through for downstream diagnostics.
 *
 * Tests are pure — no filesystem, no store, no React renderer.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildCityStorefrontBillboardView } from './CityStorefrontBillboard.pure.ts';
import { renderBillboardOverlay } from '../../lib/nex-city/billboard-overlay.ts';
import type {
  CityAsset,
  CityStorefrontTemplate,
} from '../../lib/nex-city/types.ts';

function sampleTemplate(
  overrides: Partial<CityStorefrontTemplate> = {},
): CityStorefrontTemplate {
  return {
    id: 'tpl-xrated-boss-v1',
    slug: 'xrated-boss-sunset',
    label: 'X-Rated Boss — Sunset Scaffolding',
    storefrontAssetId: 'asset-storefront-xrated-boss-v1',
    billboard: {
      corners: [
        { x: 0.335, y: 0.252 },
        { x: 0.99, y: 0.242 },
        { x: 0.99, y: 0.385 },
        { x: 0.335, y: 0.375 },
      ],
      safeInset: 0.06,
      text: {
        fontFamily: 'Bebas Neue, Arial, sans-serif',
        fontWeight: 700,
        colour: '#ffffff',
        strokeColour: '#000000',
        strokeWidth: 2,
        align: 'center',
        maxChars: 18,
        lineHeight: 1.05,
      },
    },
    category: 'construction-tools',
    compatibleCategories: ['construction-tools'],
    isPublished: true,
    createdBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    backgroundAssetId: null,
    ...overrides,
  };
}

function sampleAsset(overrides: Partial<CityAsset> = {}): CityAsset {
  return {
    id: 'asset-storefront-xrated-boss-v1',
    kind: 'image',
    url: '/uploads/city-storefronts/xrated-boss-sunset-reference.png',
    width: 852,
    height: 1846,
    licence: 'HQ-reference-2027-01-01',
    uploadedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/* ───────────────────────── Overlay contract ───────────────────────── */

test('overlay contract: deterministic SVG for the seeded template', () => {
  const t = sampleTemplate();
  const a = renderBillboardOverlay(t, 'X-Rated Boss');
  const b = renderBillboardOverlay(t, 'X-Rated Boss');
  assert.equal(a.svg, b.svg);
  assert.equal(a.renderedText, 'X-Rated Boss');
  assert.equal(a.overflow, false);
});

test('overlay contract: no external references in SVG (safe to inject)', () => {
  const { svg } = renderBillboardOverlay(sampleTemplate(), 'X-Rated Boss');
  assert.ok(!/<image\b/i.test(svg));
  assert.ok(!/xlink:href/i.test(svg));
  assert.ok(!/url\(/i.test(svg));
});

test('overlay contract: SVG never contains the raw asset url', () => {
  const { svg } = renderBillboardOverlay(sampleTemplate(), 'X-Rated Boss');
  assert.ok(!svg.includes('/uploads/city-storefronts/'));
});

/* ───────────────────────── View builder ───────────────────────── */

test('builder: wrapper carries aspect-ratio derived from asset dimensions', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
  });
  assert.equal(view.wrapper.style.aspectRatio, '852 / 1846');
  assert.equal(view.wrapper.style.position, 'relative');
  assert.equal(view.wrapper.dataTemplateId, 'tpl-xrated-boss-v1');
});

test('builder: aspectRatio prop overrides asset dimensions', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
    aspectRatio: '16 / 9',
  });
  assert.equal(view.wrapper.style.aspectRatio, '16 / 9');
});

test('builder: asset with no dimensions falls back to 1 / 1', () => {
  const asset = sampleAsset();
  delete (asset as { width?: number }).width;
  delete (asset as { height?: number }).height;
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: asset,
    businessName: 'X-Rated Boss',
  });
  assert.equal(view.wrapper.style.aspectRatio, '1 / 1');
});

test('builder: image carries the template asset URL verbatim', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
  });
  assert.equal(
    view.image.src,
    '/uploads/city-storefronts/xrated-boss-sunset-reference.png',
  );
  assert.equal(view.image.draggable, false);
  assert.equal(view.image.style.objectFit, 'cover');
});

test('builder: default alt text combines template label + business name', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
  });
  assert.ok(view.image.alt.includes('X-Rated Boss — Sunset Scaffolding'));
  assert.ok(view.image.alt.includes('X-Rated Boss'));
});

test('builder: explicit alt overrides the default', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
    alt: 'Custom alt text',
  });
  assert.equal(view.image.alt, 'Custom alt text');
});

test('builder: overlay present when business name non-empty', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
  });
  assert.ok(view.overlay);
  assert.ok(view.overlay!.html.startsWith('<svg'));
  assert.ok(view.overlay!.html.includes('data-nex-city-overlay="1"'));
  assert.ok(view.overlay!.html.includes('data-template-id="tpl-xrated-boss-v1"'));
  assert.ok(view.overlay!.html.includes('X-Rated Boss'));
  assert.equal(view.overlay!.style.position, 'absolute');
  assert.equal(view.overlay!.style.pointerEvents, 'none');
});

test('builder: empty businessName → NO overlay', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: '',
  });
  assert.equal(view.overlay, null);
});

test('builder: whitespace-only businessName → NO overlay', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: '   ',
  });
  assert.equal(view.overlay, null);
});

test('builder: className + style flow through to wrapper', () => {
  const view = buildCityStorefrontBillboardView({
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
    className: 'rounded-xl',
    style: { border: '2px solid red' },
  });
  assert.equal(view.wrapper.className, 'rounded-xl');
  assert.equal(view.wrapper.style.border, '2px solid red');
  // Our internal style still present + not overwritten.
  assert.equal(view.wrapper.style.position, 'relative');
});

test('builder: view is deterministic across repeated calls', () => {
  const input = {
    template: sampleTemplate(),
    storefrontAsset: sampleAsset(),
    businessName: 'X-Rated Boss',
  };
  const a = buildCityStorefrontBillboardView(input);
  const b = buildCityStorefrontBillboardView(input);
  assert.equal(a.image.src, b.image.src);
  assert.equal(a.image.alt, b.image.alt);
  assert.equal(a.overlay!.html, b.overlay!.html);
});
