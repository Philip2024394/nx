/**
 * NEX City v3 Stage 4.b — billboard overlay renderer.
 *
 * Pure function. Produces deterministic SVG markup that paints a
 * business name onto a storefront template's billboard, respecting the
 * template's four-corner perspective so the text visually tracks the
 * signboard surface rather than floating flat over the photograph.
 *
 * Sealed invariants (owner instruction):
 *   • The source image is NEVER modified — the output is an overlay.
 *     Callers stack this SVG over an `<img>` of the storefront asset.
 *   • Geometry comes entirely from the template; the business supplies
 *     only a name string. Adding a new business never re-specifies
 *     corners.
 *   • Output is deterministic: identical (template, name) inputs produce
 *     byte-identical SVG, so snapshot tests are stable.
 *   • Long names are truncated with ellipsis at grapheme boundaries,
 *     not raw code-unit boundaries — avoiding mangled emoji / combined
 *     characters. The `overflow` flag tells the caller whether this
 *     happened so HQ / the business can be warned.
 *
 * Implementation choice — inline SVG with `<foreignObject>`:
 *   SVG's native `transform=` attribute only supports affine (2D)
 *   transforms, which cannot express true perspective foreshortening.
 *   To render text on a genuinely non-rectangular billboard we solve
 *   the 2D homography from the unit square to the four corners and
 *   apply it as a CSS `matrix3d` on an HTML `<div>` hosted inside a
 *   `<foreignObject>`. This is the standard web technique for arbitrary
 *   quadrilateral transforms (Heckbert 1989; widely referenced in CSS
 *   perspective articles).
 *
 *   The output is intended to be rendered inline in the React tree —
 *   not loaded as `<img src=data:image/svg+xml,…>`, since `foreignObject`
 *   is not rendered in image-element SVG contexts. Stage 4.c will wrap
 *   this in a React component.
 *
 * A debug outline path is also emitted as an SVG-native element so the
 * billboard quadrilateral is visible to automated tests and screenshot
 * reviews even in environments where `foreignObject` degrades.
 */

import type {
  BillboardGeometry,
  CityStorefrontTemplate,
  NormalisedPoint,
} from './types.ts';

export interface BillboardOverlayOptions {
  /** Square viewBox edge length in SVG user units. Default 1000. The
   *  storefront image's aspect ratio is matched by the parent wrapper,
   *  so the exact value only affects rounding precision. */
  viewBoxSize?: number;
}

export interface BillboardOverlayResult {
  /** Deterministic SVG markup. Safe to inject via dangerouslySetInnerHTML
   *  or via React as innerHTML. No external references. */
  svg: string;
  /** True when the input business name exceeded `template.billboard.text
   *  .maxChars` and was truncated to fit. */
  overflow: boolean;
  /** The actually-rendered text (post-truncation, ellipsis included). */
  renderedText: string;
}

/**
 * Split a string into grapheme clusters so truncation respects emoji
 * and combining marks. Falls back to code-point iteration when
 * `Intl.Segmenter` is unavailable (older runtimes).
 */
function splitGraphemes(s: string): string[] {
  const Seg = (Intl as unknown as {
    Segmenter?: new (
      locale: string,
      opts: { granularity: 'grapheme' },
    ) => { segment(input: string): Iterable<{ segment: string }> };
  }).Segmenter;
  if (typeof Seg === 'function') {
    const seg = new Seg('en', { granularity: 'grapheme' });
    const out: string[] = [];
    for (const piece of seg.segment(s)) out.push(piece.segment);
    return out;
  }
  // Code-point fallback — mis-splits ZWJ sequences (e.g. family emoji)
  // but keeps simple BMP + surrogate-pair emoji intact.
  return Array.from(s);
}

/**
 * Clamp a business name to `maxChars` grapheme clusters, appending an
 * ellipsis when truncation actually happens. Whitespace at the trim
 * boundary is collapsed so we don't leave "Supplies    …".
 */
export function truncateBusinessName(
  name: string,
  maxChars: number,
): { text: string; overflow: boolean } {
  if (maxChars <= 0) {
    throw new Error('truncateBusinessName: maxChars must be > 0');
  }
  const trimmed = name.trim();
  const graphemes = splitGraphemes(trimmed);
  if (graphemes.length <= maxChars) {
    return { text: trimmed, overflow: false };
  }
  // Take (maxChars - 1) and append '…' so the final render is exactly
  // maxChars graphemes wide. Trim trailing whitespace before the ellipsis.
  let head = graphemes.slice(0, Math.max(1, maxChars - 1)).join('');
  head = head.replace(/\s+$/u, '');
  return { text: `${head}\u2026`, overflow: true };
}

/* ───────────────────────── Homography maths ───────────────────────── */

/**
 * Solve the 2D projective transform taking the unit square corners
 * (0,0), (1,0), (1,1), (0,1) to the supplied destination points
 * `dst[0..3]` (in the same order, clockwise from top-left).
 *
 * Returns coefficients of:
 *   x' = (a·x + b·y + c) / (g·x + h·y + 1)
 *   y' = (d·x + e·y + f) / (g·x + h·y + 1)
 *
 * Derivation follows Heckbert (1989). For parallelograms (`sx=sy=0`),
 * `g` and `h` collapse to zero and the transform becomes affine, which
 * is still valid.
 */
function solveHomographyFromUnitSquare(
  dst: readonly [NormalisedPoint, NormalisedPoint, NormalisedPoint, NormalisedPoint],
): {
  a: number; b: number; c: number;
  d: number; e: number; f: number;
  g: number; h: number;
} {
  const [p0, p1, p2, p3] = dst;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let g: number;
  let h: number;
  if (Math.abs(sx) < 1e-12 && Math.abs(sy) < 1e-12) {
    g = 0;
    h = 0;
  } else {
    const dx1 = p1.x - p2.x;
    const dy1 = p1.y - p2.y;
    const dx2 = p3.x - p2.x;
    const dy2 = p3.y - p2.y;
    const denom = dx1 * dy2 - dx2 * dy1;
    // Denominator is only zero for degenerate (collinear) quads, which
    // geometry validation has already rejected in practice. Guard
    // defensively so a bad input never produces NaN.
    if (denom === 0) {
      g = 0;
      h = 0;
    } else {
      g = (sx * dy2 - sy * dx2) / denom;
      h = (sy * dx1 - sx * dy1) / denom;
    }
  }
  return {
    a: p1.x - p0.x + g * p1.x,
    b: p3.x - p0.x + h * p3.x,
    c: p0.x,
    d: p1.y - p0.y + g * p1.y,
    e: p3.y - p0.y + h * p3.y,
    f: p0.y,
    g,
    h,
  };
}

/** Round a number for deterministic output (6 decimals is plenty). */
function roundFixed(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 1e6) / 1e6;
  // Avoid "-0"
  return Object.is(r, -0) ? '0' : String(r);
}

/**
 * Build a CSS matrix3d() string from the 2D homography coefficients,
 * composed with a scale that maps the unit square to a `baseSize`×`baseSize`
 * HTML source rectangle.
 *
 * Standard encoding:
 *   matrix3d(a, d, 0, g,
 *            b, e, 0, h,
 *            0, 0, 1, 0,
 *            c, f, 0, 1)
 * where the 2D homography acts on (x/baseSize, y/baseSize).
 */
function homographyToMatrix3d(
  homo: ReturnType<typeof solveHomographyFromUnitSquare>,
  baseSize: number,
): string {
  const inv = 1 / baseSize;
  const m = {
    a: homo.a * inv, b: homo.b * inv,
    d: homo.d * inv, e: homo.e * inv,
    g: homo.g * inv, h: homo.h * inv,
    c: homo.c, f: homo.f,
  };
  // prettier-ignore
  return `matrix3d(${roundFixed(m.a)}, ${roundFixed(m.d)}, 0, ${roundFixed(m.g)}, ${roundFixed(m.b)}, ${roundFixed(m.e)}, 0, ${roundFixed(m.h)}, 0, 0, 1, 0, ${roundFixed(m.c)}, ${roundFixed(m.f)}, 0, 1)`;
}

/* ───────────────────────── Escaping ───────────────────────── */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * CSS value escape for strings that must appear inside a `style="..."`
 * attribute — strip characters that would break the attribute
 * serialisation. Fonts / colours are expected to be well-formed already;
 * this is a defensive strip, not a full CSS tokeniser.
 */
function sanitiseCssValue(v: string): string {
  return v.replace(/[<>"']/g, '');
}

/* ───────────────────────── Public entry point ───────────────────────── */

export function renderBillboardOverlay(
  template: CityStorefrontTemplate,
  businessName: string,
  opts: BillboardOverlayOptions = {},
): BillboardOverlayResult {
  const viewBoxSize = Math.max(1, Math.floor(opts.viewBoxSize ?? 1000));
  const geom: BillboardGeometry = template.billboard;
  const { text: textHints, safeInset } = geom;

  const { text: renderedText, overflow } = truncateBusinessName(
    businessName,
    textHints.maxChars,
  );

  // Scale normalised corners (0..1) into viewBox coordinates.
  const dst: [NormalisedPoint, NormalisedPoint, NormalisedPoint, NormalisedPoint] = [
    { x: geom.corners[0].x * viewBoxSize, y: geom.corners[0].y * viewBoxSize },
    { x: geom.corners[1].x * viewBoxSize, y: geom.corners[1].y * viewBoxSize },
    { x: geom.corners[2].x * viewBoxSize, y: geom.corners[2].y * viewBoxSize },
    { x: geom.corners[3].x * viewBoxSize, y: geom.corners[3].y * viewBoxSize },
  ];
  const homo = solveHomographyFromUnitSquare(dst);
  const transform = homographyToMatrix3d(homo, viewBoxSize);

  const fontFamily = sanitiseCssValue(textHints.fontFamily);
  const colour = sanitiseCssValue(textHints.colour);
  const strokeColour = textHints.strokeColour
    ? sanitiseCssValue(textHints.strokeColour)
    : null;
  const strokeWidth =
    typeof textHints.strokeWidth === 'number' ? textHints.strokeWidth : 0;
  const align = textHints.align;
  const justify =
    align === 'left'
      ? 'flex-start'
      : align === 'right'
        ? 'flex-end'
        : 'center';
  const padPct = Math.round(safeInset * 10000) / 100; // e.g. 6 → "6%"

  // Debug outline — quad in viewBox space as a closed polygon. Emitted
  // with zero-opacity stroke so screenshots aren't polluted, but present
  // in the DOM so tests can assert the geometry without parsing matrix3d.
  const polyPoints = dst
    .map((p) => `${roundFixed(p.x)},${roundFixed(p.y)}`)
    .join(' ');

  // Text-shadow provides a pseudo-stroke that works in foreignObject
  // HTML without needing an SVG <text stroke>; deterministic output.
  const textShadow =
    strokeColour && strokeWidth > 0
      ? `text-shadow: ` +
        [
          `-${strokeWidth}px -${strokeWidth}px 0 ${strokeColour}`,
          `${strokeWidth}px -${strokeWidth}px 0 ${strokeColour}`,
          `-${strokeWidth}px ${strokeWidth}px 0 ${strokeColour}`,
          `${strokeWidth}px ${strokeWidth}px 0 ${strokeColour}`,
        ].join(', ') +
        ';'
      : '';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" ` +
    `preserveAspectRatio="none" ` +
    `data-nex-city-overlay="1" ` +
    `data-template-id="${escapeHtml(template.id)}">` +
    `<polygon points="${polyPoints}" ` +
    `fill="none" stroke="none" data-nex-billboard-outline="1"/>` +
    `<foreignObject x="0" y="0" width="${viewBoxSize}" height="${viewBoxSize}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" ` +
    `style="position:relative;width:${viewBoxSize}px;height:${viewBoxSize}px;pointer-events:none;">` +
    `<div data-nex-billboard-text="1" ` +
    `style="` +
    `position:absolute;left:0;top:0;` +
    `width:${viewBoxSize}px;height:${viewBoxSize}px;` +
    `transform-origin:0 0;` +
    `transform:${transform};` +
    `display:flex;align-items:center;justify-content:${justify};` +
    `padding:${padPct}%;box-sizing:border-box;` +
    `font-family:${fontFamily};font-weight:${textHints.fontWeight};` +
    `font-size:${Math.round(viewBoxSize / 10)}px;` +
    `line-height:${textHints.lineHeight};` +
    `color:${colour};` +
    `text-align:${align};` +
    `white-space:nowrap;overflow:hidden;` +
    textShadow +
    `">${escapeHtml(renderedText)}</div>` +
    `</div>` +
    `</foreignObject>` +
    `</svg>`;

  return { svg, overflow, renderedText };
}
