/**
 * Sample 2 — shop home OG image.
 *
 * Rendered at build / request time via `next/og` ImageResponse. When
 * the public shop URL is pasted into WhatsApp / Discord / iMessage /
 * Slack / Facebook / Telegram, the service hits this endpoint for the
 * link-preview card instead of showing a bare URL.
 *
 * 1200×630 is the canonical OG card size that every major surface
 * targets. Kept to system fonts so the file is self-contained — no
 * external font fetch on the render path.
 *
 * Sealed 2026-12-31 as part of the share-sheet rollout. Demo surface
 * only; production shops will swap the brand strings via per-shop
 * metadata.
 */
import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'Scaffolders Tool Belts — X-Rated Boss';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background:
            'radial-gradient(1200px 630px at 20% 10%, rgba(255,138,42,0.35) 0%, rgba(20,22,28,1) 55%, #0a0b10 100%)',
          color: 'white',
        }}
      >
        {/* Brand strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              fontSize: 28,
              fontWeight: 900,
              fontStyle: 'italic',
              letterSpacing: '-0.01em',
              background: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
              backgroundClip: 'text',
              color: 'transparent',
              display: 'flex',
            }}
          >
            X - RATED BOSS
          </div>
          <span style={{ fontSize: 14, color: '#ff9a3c', marginTop: -10, display: 'flex' }}>™</span>
        </div>

        {/* Headline */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              fontSize: 110,
              fontWeight: 900,
              fontStyle: 'italic',
              lineHeight: 0.95,
              display: 'flex',
            }}
          >
            Scaffolders
          </div>
          <div
            style={{
              fontSize: 110,
              fontWeight: 900,
              fontStyle: 'italic',
              lineHeight: 0.95,
              marginTop: 8,
              background: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
              backgroundClip: 'text',
              color: 'transparent',
              display: 'flex',
            }}
          >
            Tool Belts
          </div>
          <div
            style={{
              fontSize: 28,
              color: 'rgba(255,255,255,0.78)',
              marginTop: 24,
              display: 'flex',
            }}
          >
            Built for the professionals.
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 20,
            color: 'rgba(255,255,255,0.55)',
          }}
        >
          <span style={{ display: 'flex' }}>nexapp.id</span>
          <span
            style={{
              display: 'flex',
              padding: '10px 20px',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              color: 'white',
              fontWeight: 700,
              fontSize: 20,
            }}
          >
            Explore the collection →
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
