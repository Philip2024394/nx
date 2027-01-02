/**
 * CityStorefrontBillboard — reusable storefront + billboard composer.
 *
 * Stage 4.c primary deliverable. Pure presentational component that
 * composes:
 *   1. The HQ-owned storefront photograph (an `<img>` for the template's
 *      storefront asset).
 *   2. The Stage 4.b overlay SVG, absolutely positioned across the image,
 *      painting the business name on the billboard panel with the
 *      template's perspective geometry.
 *
 * Sealed invariants (owner instruction 2027-01-01):
 *   • The original storefront image is NEVER modified — it renders as a
 *     plain `<img>` underneath the overlay. The overlay is a sibling
 *     element, not an image edit.
 *   • Geometry comes from the HQ template (`template.billboard`). The
 *     business supplies only a name string.
 *   • One template can serve many businesses. This component is reusable
 *     across InteractiveStreet, StorefrontGrid and individual shop pages
 *     in Stage 4.f.
 *   • Safe default: if the business name is empty, we render the image
 *     alone — no overlay. We never paint a placeholder.
 *
 * The data-building logic lives in `./CityStorefrontBillboard.pure.ts`
 * so it can be exercised under `node --test` without a JSX loader.
 */
import type { CSSProperties } from 'react';

import {
  buildCityStorefrontBillboardView,
  type BuildCityStorefrontBillboardInput,
} from './CityStorefrontBillboard.pure';

export type CityStorefrontBillboardProps = BuildCityStorefrontBillboardInput;

export default function CityStorefrontBillboard(
  props: CityStorefrontBillboardProps,
): React.JSX.Element {
  const view = buildCityStorefrontBillboardView(props);

  return (
    <div
      className={view.wrapper.className}
      style={view.wrapper.style}
      data-nex-city-storefront="1"
      data-template-id={view.wrapper.dataTemplateId}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={view.image.src}
        alt={view.image.alt}
        style={view.image.style as CSSProperties}
        draggable={view.image.draggable}
      />
      {view.overlay ? (
        <div
          style={view.overlay.style as CSSProperties}
          data-nex-city-overlay-wrapper="1"
          // The SVG is assembled by our own sealed renderer with full
          // HTML escaping on every external value — safe to inject.
          dangerouslySetInnerHTML={{ __html: view.overlay.html }}
        />
      ) : null}
    </div>
  );
}
