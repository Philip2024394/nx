/**
 * Sample 2 — per-product OG image (dynamic).
 *
 * Resolves the product from the static sample catalogue by slug at
 * render time. Owner-uploaded products live in browser storage only
 * (IndexedDB + localStorage) and are therefore invisible here — for
 * those the generic shop-home card is used as a fallback.
 *
 * Output: 1200×630 PNG served by `/link-page/sample-2/products/<slug>/opengraph-image`.
 */
import { ImageResponse } from 'next/og';
import {
  SAMPLE_2_PRODUCTS,
  formatSample2Price,
} from '@/lib/sample-2/catalogue';

export const runtime = 'nodejs';
export const alt = 'Scaffolders Tool Belt — X-Rated Boss';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const CATEGORY_LABEL: Record<'standard' | 'pro' | 'specialist', string> = {
  pro: 'Pro Series',
  standard: 'Standard Series',
  specialist: 'Specialist Series',
};

export default async function Image({ params }: { params: { slug: string } }) {
  const product = SAMPLE_2_PRODUCTS.find((p) => p.slug === params.slug);

  // Fallback for unknown slugs (e.g. owner-uploaded demos) — show a
  // generic branded card instead of 404-ing the preview.
  if (!product) {
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '72px 80px',
            background:
              'radial-gradient(1200px 630px at 20% 10%, rgba(255,138,42,0.35) 0%, rgba(20,22,28,1) 55%, #0a0b10 100%)',
            color: 'white',
          }}
        >
          <div
            style={{
              fontSize: 36,
              fontWeight: 600,
              color: 'rgba(255,170,85,0.95)',
              textTransform: 'uppercase',
              letterSpacing: '0.15em',
              display: 'flex',
            }}
          >
            X - RATED BOSS
          </div>
          <div
            style={{
              fontSize: 96,
              fontWeight: 900,
              fontStyle: 'italic',
              lineHeight: 0.95,
              marginTop: 24,
              background: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
              backgroundClip: 'text',
              color: 'transparent',
              display: 'flex',
            }}
          >
            Scaffolders Tool Belts
          </div>
        </div>
      ),
      { ...size },
    );
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          padding: 0,
          background:
            'radial-gradient(1200px 630px at 20% 10%, rgba(255,138,42,0.35) 0%, rgba(20,22,28,1) 55%, #0a0b10 100%)',
          color: 'white',
        }}
      >
        {/* Left — product panel (represents the hero) */}
        <div
          style={{
            width: 500,
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: product.gradient,
            margin: 48,
            borderRadius: 32,
            border: '2px solid rgba(255,170,85,0.35)',
          }}
        >
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              color: 'rgba(255,255,255,0.55)',
              textAlign: 'center',
              padding: '0 32px',
              display: 'flex',
            }}
          >
            {product.name}
          </div>
        </div>

        {/* Right — details */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '72px 72px 72px 24px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.18em',
                color: 'rgba(255,170,85,0.95)',
                display: 'flex',
              }}
            >
              {CATEGORY_LABEL[product.category]}
            </div>
            <div
              style={{
                fontSize: 74,
                fontWeight: 900,
                fontStyle: 'italic',
                lineHeight: 1,
                marginTop: 18,
                display: 'flex',
              }}
            >
              {product.name}
            </div>
            <div
              style={{
                fontSize: 28,
                color: 'rgba(255,255,255,0.78)',
                marginTop: 18,
                display: 'flex',
              }}
            >
              {product.tagline}
            </div>
            <div
              style={{
                fontSize: 64,
                fontWeight: 900,
                fontStyle: 'italic',
                marginTop: 32,
                background: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
                backgroundClip: 'text',
                color: 'transparent',
                display: 'flex',
              }}
            >
              {formatSample2Price(product.priceMinor)}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 20,
              color: 'rgba(255,255,255,0.55)',
            }}
          >
            <span
              style={{
                fontWeight: 900,
                fontStyle: 'italic',
                background: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
                backgroundClip: 'text',
                color: 'transparent',
                display: 'flex',
              }}
            >
              X - RATED BOSS
            </span>
            <span style={{ display: 'flex' }}>nexapp.id</span>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
