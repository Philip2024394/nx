/**
 * NEX City v3 Stage 4.c — pure data-building helper for
 * `CityStorefrontBillboard`.
 *
 * The TSX component is a thin React shell around this module. Extracting
 * the pure logic here lets `node --test` (which does not load `.tsx`)
 * exercise the invariants directly.
 *
 * Sealed invariants (owner instruction 2027-01-01):
 *   • The original storefront image is NEVER modified — we emit the
 *     asset URL as-is, to be consumed by an `<img>` tag.
 *   • Geometry comes from the template; the business only supplies a
 *     name.
 *   • Empty / whitespace-only business names → no overlay at all. We
 *     never paint a placeholder ("Your Shop Here").
 *   • Aspect ratio is derived from the asset's stored dimensions or
 *     overridden by the caller; fallback is 1 / 1.
 */

import type { CSSProperties } from 'react';

import { renderBillboardOverlay } from '../../lib/nex-city/billboard-overlay.ts';
import type {
  CityAsset,
  CityStorefrontTemplate,
} from '../../lib/nex-city/types.ts';

export interface BuildCityStorefrontBillboardInput {
  template: CityStorefrontTemplate;
  storefrontAsset: CityAsset;
  businessName: string;
  aspectRatio?: string;
  className?: string;
  style?: CSSProperties;
  alt?: string;
}

export interface CityStorefrontBillboardView {
  /** Outer wrapper data — styles, className, data attributes. */
  wrapper: {
    className: string | undefined;
    style: CSSProperties;
    dataTemplateId: string;
  };
  /** The storefront photograph. */
  image: {
    src: string;
    alt: string;
    style: CSSProperties;
    draggable: false;
  };
  /**
   * The overlay. `null` when businessName is empty/whitespace — the
   * caller should render NO overlay at all in that case.
   */
  overlay: {
    style: CSSProperties;
    html: string;
  } | null;
}

export function buildCityStorefrontBillboardView(
  input: BuildCityStorefrontBillboardInput,
): CityStorefrontBillboardView {
  const { template, storefrontAsset, businessName } = input;

  const ratio =
    input.aspectRatio ??
    (storefrontAsset.width && storefrontAsset.height
      ? `${storefrontAsset.width} / ${storefrontAsset.height}`
      : '1 / 1');

  const showOverlay = businessName.trim().length > 0;
  const overlayResult = showOverlay
    ? renderBillboardOverlay(template, businessName)
    : null;

  const wrapperStyle: CSSProperties = {
    position: 'relative',
    width: '100%',
    aspectRatio: ratio,
    overflow: 'hidden',
    ...input.style,
  };

  const imageStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'block',
    objectFit: 'cover',
  };

  const overlayStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
  };

  const resolvedAlt =
    input.alt ?? `${template.label} — ${businessName}`.trim();

  return {
    wrapper: {
      className: input.className,
      style: wrapperStyle,
      dataTemplateId: template.id,
    },
    image: {
      src: storefrontAsset.url,
      alt: resolvedAlt,
      style: imageStyle,
      draggable: false,
    },
    overlay: overlayResult
      ? { style: overlayStyle, html: overlayResult.svg }
      : null,
  };
}
