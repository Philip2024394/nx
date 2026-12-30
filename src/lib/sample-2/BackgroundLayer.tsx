/**
 * Sample 2 — shared Stormy Scaffolding backdrop + legibility scrim.
 * Server component; no hooks.
 */
import type { ReactNode } from 'react';

const BACKGROUND_SRC = '/link-page/decor/sample-2-stormy-scaffolding.png';

export function Sample2BackgroundLayer({
  children,
  scrim = 'default',
}: {
  children: ReactNode;
  scrim?: 'default' | 'strong';
}) {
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
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url('${BACKGROUND_SRC}')` }}
      />
      <div aria-hidden="true" className={`absolute inset-0 ${scrimClass}`} />
      <div className="relative z-10 flex flex-1 flex-col">{children}</div>
    </div>
  );
}
