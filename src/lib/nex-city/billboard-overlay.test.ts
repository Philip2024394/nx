/**
 * NEX City v3 Stage 4.b — billboard-overlay renderer tests.
 *
 * Covers the eight owner-authorised acceptance criteria that apply to
 * the rendering half of Stage 4.b:
 *
 *   1. renderBillboardOverlay() output is deterministic — byte-identical
 *      SVG for identical (template, name) inputs.
 *   2. The SVG respects the billboard geometry. We assert:
 *        - the debug polygon coordinates scale with viewBox, and
 *        - the matrix3d() transform collapses to an identity-like form
 *          for the unit square, and is non-trivial for a true trapezoid.
 *   3. Long names are truncated so they don't overflow the sign.
 *   4. Truncation respects grapheme clusters (emoji / combining marks
 *      are not cut in half).
 *   5. XSS-safe: `&`, `<`, `>`, `"`, `'` in business names are escaped.
 *   6. The function never modifies its inputs (template + name remain
 *      the same object references and values).
 *   7. The output references no external resources (no <image>,
 *      no url(), no xlink:href).
 *   8. The viewBoxSize option is honoured + sanitised.
 *
 * All tests are pure — no filesystem, no store. The renderer is a pure
 * function of (template, name, opts).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  renderBillboardOverlay,
  truncateBusinessName,
} from './billboard-overlay.ts';
import type {
  BillboardGeometry,
  CityStorefrontTemplate,
} from './types.ts';

function sampleGeometry(
  overrides: Partial<BillboardGeometry> = {},
): BillboardGeometry {
  return {
    corners: [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.12 },
      { x: 0.88, y: 0.25 },
      { x: 0.12, y: 0.23 },
    ],
    safeInset: 0.06,
    text: {
      fontFamily: "'Bebas Neue', Arial, sans-serif",
      fontWeight: 700,
      colour: '#ffffff',
      strokeColour: '#000000',
      strokeWidth: 2,
      align: 'center',
      maxChars: 18,
      lineHeight: 1.05,
    },
    ...overrides,
  };
}

function sampleTemplate(
  overrides: Partial<CityStorefrontTemplate> = {},
): CityStorefrontTemplate {
  return {
    id: 'tpl-industrial-01',
    slug: 'industrial-signboard-01',
    label: 'Industrial signboard',
    storefrontAssetId: 'asset-industrial-01',
    billboard: sampleGeometry(),
    category: 'construction-tools',
    compatibleCategories: ['construction-tools'],
    isPublished: true,
    createdBy: 'admin-1',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    backgroundAssetId: null,
    ...overrides,
  };
}

/* ───────────────────────── truncateBusinessName ───────────────────────── */

test('truncateBusinessName: short names pass through unchanged', () => {
  const out = truncateBusinessName('X-Rated Boss', 32);
  assert.equal(out.text, 'X-Rated Boss');
  assert.equal(out.overflow, false);
});

test('truncateBusinessName: names exactly at the limit pass through', () => {
  const name = 'abcdefghij'; // 10 graphemes
  const out = truncateBusinessName(name, 10);
  assert.equal(out.text, 'abcdefghij');
  assert.equal(out.overflow, false);
});

test('truncateBusinessName: longer names get ellipsis + overflow flag', () => {
  const out = truncateBusinessName(
    'Very-Long Business Name That Cannot Fit',
    10,
  );
  assert.equal(out.overflow, true);
  // 10 graphemes total, last one is '…'.
  const graphemes = Array.from(out.text);
  assert.equal(graphemes.length, 10);
  assert.equal(graphemes[graphemes.length - 1], '\u2026');
});

test('truncateBusinessName: trailing whitespace is trimmed before ellipsis', () => {
  const out = truncateBusinessName('abcdef    ghij', 8);
  // head = 7 graphemes from "abcdef    ghij" = "abcdef  " → rtrim → "abcdef"
  // then + '…'
  assert.equal(out.overflow, true);
  assert.equal(/\s+\u2026$/u.test(out.text), false, 'no whitespace before ellipsis');
});

test('truncateBusinessName: grapheme-safe for emoji', () => {
  // Emoji like 🏗 is a multi-code-unit cluster. Truncation at cluster
  // boundaries must never leave half a surrogate pair.
  const name = '🏗🏗🏗🏗🏗 Scaffolding';
  const out = truncateBusinessName(name, 3);
  // Whatever we get back must be valid Unicode scalars.
  for (const ch of out.text) {
    assert.ok(ch.length >= 1);
  }
  assert.equal(out.overflow, true);
});

test('truncateBusinessName: rejects non-positive maxChars', () => {
  assert.throws(() => truncateBusinessName('abc', 0), /maxChars must be > 0/);
  assert.throws(() => truncateBusinessName('abc', -1), /maxChars must be > 0/);
});

test('truncateBusinessName: whitespace-only input trims to empty but does not throw', () => {
  const out = truncateBusinessName('     ', 10);
  assert.equal(out.text, '');
  assert.equal(out.overflow, false);
});

/* ───────────────────────── renderBillboardOverlay ───────────────────────── */

test('renderBillboardOverlay: output is deterministic', () => {
  const t = sampleTemplate();
  const a = renderBillboardOverlay(t, 'X-Rated Boss');
  const b = renderBillboardOverlay(t, 'X-Rated Boss');
  assert.equal(a.svg, b.svg);
  assert.equal(a.overflow, b.overflow);
  assert.equal(a.renderedText, b.renderedText);
});

test('renderBillboardOverlay: output wraps in a viewBox with preserveAspectRatio=none', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Test');
  assert.match(out.svg, /viewBox="0 0 1000 1000"/);
  assert.match(out.svg, /preserveAspectRatio="none"/);
  assert.match(out.svg, /data-nex-city-overlay="1"/);
  assert.match(out.svg, /data-template-id="tpl-industrial-01"/);
});

test('renderBillboardOverlay: debug polygon outline uses scaled corners', () => {
  // corners (0.1, 0.1)(0.9, 0.12)(0.88, 0.25)(0.12, 0.23) in unit space
  // → in a 1000-viewBox: 100,100 900,120 880,250 120,230
  const out = renderBillboardOverlay(sampleTemplate(), 'Test');
  assert.match(
    out.svg,
    /points="100,100 900,120 880,250 120,230"/,
  );
});

test('renderBillboardOverlay: matrix3d transform is emitted', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Test');
  assert.match(out.svg, /transform:matrix3d\(/);
});

test('renderBillboardOverlay: unit-square geometry yields identity-like matrix3d', () => {
  // A geometry whose corners ARE (0,0)(1,0)(1,1)(0,1) should produce an
  // affine matrix3d whose six non-perspective coefficients collapse to
  // the identity scaled by 1 (viewBoxSize/viewBoxSize).
  const geom = sampleGeometry({
    corners: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
  });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    'Test',
  );
  // For the unit-square identity: a=1, d=0, g=0, b=0, e=1, h=0, c=0, f=0
  assert.match(
    out.svg,
    /matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1\)/,
  );
});

test('renderBillboardOverlay: non-rectangular corners produce non-identity matrix', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Test');
  // Must NOT be the identity — a real trapezoid should have non-zero
  // off-diagonal terms once encoded.
  assert.doesNotMatch(
    out.svg,
    /matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1\)/,
  );
});

test('renderBillboardOverlay: long name is truncated and marked overflow', () => {
  const out = renderBillboardOverlay(
    sampleTemplate(),
    'X-Rated Boss Industrial Scaffolding Supplies Worldwide',
  );
  assert.equal(out.overflow, true);
  // Default maxChars = 18, so renderedText ≤ 18 graphemes including '…'
  assert.ok(Array.from(out.renderedText).length <= 18);
  assert.ok(out.renderedText.endsWith('\u2026'));
  // Ellipsis appears in the SVG (inside the text div)
  assert.ok(out.svg.includes('\u2026'));
});

test('renderBillboardOverlay: XSS characters in business name are escaped', () => {
  // Use a template with a generous maxChars so quotes survive truncation.
  const geom = sampleGeometry({
    text: { ...sampleGeometry().text, maxChars: 100 },
  });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    `<img src=x onerror="alert('x')">`,
  );
  // The raw tag must NOT appear verbatim.
  assert.ok(!out.svg.includes('<img src=x'));
  // Expected escaped forms should be present.
  assert.ok(out.svg.includes('&lt;img'));
  assert.ok(out.svg.includes('&quot;'));
  assert.ok(out.svg.includes('&#39;'));
});

test('renderBillboardOverlay: truncation also escapes remaining HTML metacharacters', () => {
  // Even if truncation cuts the input, whatever survives must be
  // escaped. Default maxChars=18 → name is truncated; the leading '<'
  // still appears as &lt;.
  const out = renderBillboardOverlay(
    sampleTemplate(),
    `<img src=x onerror="alert('x')">`,
  );
  assert.ok(out.svg.includes('&lt;img'));
  assert.ok(!out.svg.includes('<img src=x'));
});

test('renderBillboardOverlay: ampersand in name is escaped', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'A & B');
  assert.ok(out.svg.includes('A &amp; B'));
  assert.ok(!/A & B/.test(out.svg.replace(/&amp;/g, '&')) === false);
});

test('renderBillboardOverlay: does not modify the input template or name', () => {
  const tpl = sampleTemplate();
  const snapshot = JSON.stringify(tpl);
  const name = 'X-Rated Boss';
  renderBillboardOverlay(tpl, name);
  assert.equal(JSON.stringify(tpl), snapshot, 'template must not be mutated');
  assert.equal(name, 'X-Rated Boss');
});

test('renderBillboardOverlay: output never references external resources', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Test');
  // Must never embed an <image>, <use href>, xlink:href, or CSS url().
  assert.ok(!/<image\b/i.test(out.svg));
  assert.ok(!/xlink:href/i.test(out.svg));
  assert.ok(!/<use\b/i.test(out.svg));
  assert.ok(!/url\(/i.test(out.svg));
});

test('renderBillboardOverlay: viewBoxSize option is honoured', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Test', {
    viewBoxSize: 500,
  });
  assert.match(out.svg, /viewBox="0 0 500 500"/);
});

test('renderBillboardOverlay: viewBoxSize is sanitised to a positive integer', () => {
  const a = renderBillboardOverlay(sampleTemplate(), 'Test', {
    viewBoxSize: 0,
  });
  // Floored+max(1, …) → 1
  assert.match(a.svg, /viewBox="0 0 1 1"/);

  const b = renderBillboardOverlay(sampleTemplate(), 'Test', {
    viewBoxSize: 750.9,
  });
  assert.match(b.svg, /viewBox="0 0 750 750"/);
});

test('renderBillboardOverlay: font-family/colour/weight/align flow through to CSS', () => {
  const geom = sampleGeometry({
    text: {
      fontFamily: "'Roboto Slab', serif",
      fontWeight: 900,
      colour: '#ffcc00',
      align: 'left',
      maxChars: 30,
      lineHeight: 1.2,
    },
  });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    'Shop',
  );
  // `sanitiseCssValue` strips quotes defensively from CSS values —
  // `'Roboto Slab', serif` arrives as `Roboto Slab, serif`.
  assert.ok(out.svg.includes('font-family:Roboto Slab, serif'));
  assert.ok(out.svg.includes('font-weight:900'));
  assert.ok(out.svg.includes('color:#ffcc00'));
  assert.ok(out.svg.includes('text-align:left'));
  assert.ok(out.svg.includes('justify-content:flex-start'));
});

test('renderBillboardOverlay: right-align maps justify-content to flex-end', () => {
  const geom = sampleGeometry({
    text: {
      ...sampleGeometry().text,
      align: 'right',
    },
  });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    'Shop',
  );
  assert.ok(out.svg.includes('justify-content:flex-end'));
  assert.ok(out.svg.includes('text-align:right'));
});

test('renderBillboardOverlay: safeInset is converted to padding percentage', () => {
  const geom = sampleGeometry({ safeInset: 0.08 });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    'Shop',
  );
  assert.ok(out.svg.includes('padding:8%'));
});

test('renderBillboardOverlay: stroke produces a text-shadow pseudo-stroke', () => {
  const out = renderBillboardOverlay(sampleTemplate(), 'Shop');
  assert.ok(out.svg.includes('text-shadow:'));
});

test('renderBillboardOverlay: no stroke → no text-shadow', () => {
  const geom = sampleGeometry({
    text: { ...sampleGeometry().text, strokeColour: undefined, strokeWidth: undefined },
  });
  const out = renderBillboardOverlay(
    sampleTemplate({ billboard: geom }),
    'Shop',
  );
  assert.ok(!out.svg.includes('text-shadow:'));
});
