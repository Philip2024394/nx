/**
 * Sample 2 — shared backdrop + legibility scrim.
 * Server component; no hooks.
 *
 * v3 2027-01-02 (owner-sealed): tri-state `imageUrl` prop.
 *   • undefined (prop omitted) → historical Stormy Scaffolding default
 *     is used, keeping the shared demo page (`/link-page/sample-2`)
 *     byte-identical with pre-v2 renders.
 *   • string  → that URL is used as the backdrop image.
 *   • null    → solid-colour backdrop (no image at all). Used for the
 *     resolver's neutral fallback path — never a themed image in place
 *     of "no category chosen" (image-sourcing rule 2027-01-02).
 */
import type { ReactNode } from 'react';

const DEFAULT_BACKGROUND_SRC =
  '/link-page/decor/sample-2-stormy-scaffolding.png';

export function Sample2BackgroundLayer({
  children,
  scrim = 'default',
  imageUrl,
}: {
  children: ReactNode;
  scrim?: 'default' | 'strong';
  imageUrl?: string | null;
}) {
  // Distinguish: prop omitted (undefined) → legacy default image;
  // prop === null → intentional neutral (no image); prop string → use it.
  const BACKGROUND_SRC: string | null =
    typeof imageUrl === 'string' && imageUrl.length > 0
      ? imageUrl
      : imageUrl === null
        ? null
        : DEFAULT_BACKGROUND_SRC;
  const scrimClass =
    scrim === 'strong'
      ? 'bg-gradient-to-b from-black/80 via-black/70 to-black/90'
      : 'bg-gradient-to-b from-black/55 via-black/35 to-black/85';
  return (
    <div
      className="relative flex w-full flex-col overflow-hidden bg-[#0b0b12] text-white"
      // Fill at least the viewport OR the PhoneFrame inner panel's
      // sm:min-h-[760px], whichever is taller — stops the parent's
      // `bg-white/60` panel showing below short pages.
      style={{ minHeight: 'max(100vh, 760px)' }}
    >
      {/* The sky backdrop is slightly oversized (scale 1.08) and drifts
          very slowly left-and-right on an easing loop. Because the image
          is a photograph with clouds in it, the pan reads as the clouds
          themselves gliding across the sky — no overlay sprites, no JS,
          no hard edges. `prefers-reduced-motion: reduce` kills the
          animation. Sealed 2026-12-31. Skipped entirely when
          BACKGROUND_SRC is null (neutral fallback). */}
      {BACKGROUND_SRC !== null && (
        <div
          aria-hidden="true"
          className="sample2-sky-drift absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url('${BACKGROUND_SRC}')` }}
        />
      )}
      <div aria-hidden="true" className={`absolute inset-0 ${scrimClass}`} />
      <div className="relative z-10 flex flex-1 flex-col">{children}</div>
      <style
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: `
@keyframes sample2-sky-drift {
  0%   { transform: scale(1.08) translate3d(-1.2%, 0, 0); }
  50%  { transform: scale(1.08) translate3d( 1.2%, 0, 0); }
  100% { transform: scale(1.08) translate3d(-1.2%, 0, 0); }
}
.sample2-sky-drift {
  will-change: transform;
  transform: scale(1.08);
  animation: sample2-sky-drift 90s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .sample2-sky-drift { animation: none; }
}
`,
        }}
      />
    </div>
  );
}
