/**
 * PhoneFrame — generic iPhone chassis wrapper for standalone pages.
 *
 * Owner directive 2026-12-19: on desktop the chassis signals "this is
 * a mobile destination you're previewing on a laptop", matching the
 * landing-page PhoneMock aesthetic. On mobile the chassis is dropped
 * — a phone visitor already IS inside a phone, a picture-of-a-phone
 * around the page would be redundant.
 *
 * Same breakpoint (`sm:` = >=640px) and same chrome (black bezel,
 * side buttons, dynamic island) as `landing/PhoneMock.tsx`. Unlike
 * PhoneMock, this is NOT tied to <PersonalDestination/> — it accepts
 * arbitrary children so we can reuse it for /packages, /shop/stats,
 * and any other mobile-first standalone page the owner opts in.
 *
 * Height policy: no aspect-ratio lock. A real page has variable
 * content height — PhoneMock's 9/19.5 ratio is appropriate for a
 * single-screen mock but would crop longer pages here. We set a
 * sensible min-height on desktop so the chassis never collapses on
 * short pages, and let the page itself grow beyond that if needed.
 */
import type { ReactNode } from 'react';

// `ariaLabel` is still accepted for backwards compatibility — callers
// already pass it — but it is no longer rendered on the DOM. Reason:
// painting `role="group" aria-label=…` on the chassis div made axe's
// `region` rule flag the PhoneFrame as a labelled container whose
// non-landmark descendants (NexWelcome / HowNexWorks wrapper divs
// between the chassis and their inner <main>) are not contained by a
// landmark — even though all textual content IS inside the inner
// landmarks. Switching to role="region" (a landmark) made the
// embedded <main>/<header>/<footer> non-top-level, so that path fails
// too. Dropping the ARIA entirely makes the chassis a purely
// decorative visual device, which is correct — the device chrome is
// not an announceable region, the content inside IS the page.
export default function PhoneFrame({
  children,
  ariaLabel: _ariaLabel,
  transparentInner = false,
  forceChrome = false,
  hideChrome = false,
  hideLeftButtons = false,
  lockDesktopAspect = false,
  desktopWidthClass,
}: {
  children: ReactNode;
  ariaLabel?: string;
  /**
   * When true, the inner panel is transparent (no `bg-white/60 backdrop-blur-sm`).
   * Set this when the child renders its own full-bleed background image so
   * the frosted-glass layer does not wash out the preview. Owner directive
   * 2026-12-26 — "selected background should show full height and width in
   * phone".
   */
  transparentInner?: boolean;
  /**
   * When true, the iPhone chassis + chrome render at every viewport size
   * instead of being hidden on mobile. Set this for editor preview surfaces
   * where the frame itself is the presentation device. Owner directive
   * 2026-12-26 — "add iphone frame for perfect presentation".
   */
  forceChrome?: boolean;
  /**
   * When true, the iPhone chrome (bezel, side buttons, dynamic island,
   * shadow, rounded corners) is suppressed entirely — the content renders
   * full-bleed inside the chassis route group. Used by sample-2 surfaces
   * where the owner wants the demo to look like a real responsive site
   * rather than a device mock. Overrides `forceChrome` when both are set.
   */
  hideChrome?: boolean;
  /**
   * When true, the left-side iPhone volume/mute buttons are suppressed.
   * Used by sample-2 desktop presentation where the owner wanted the
   * thin left-edge bars (which visually read as a "line") removed so
   * they stop crowding header content inside the phone. Owner directive
   * 2026-12-30.
   */
  hideLeftButtons?: boolean;
  /**
   * When true, on desktop (sm+) the inner panel is locked to the real
   * iPhone 14/15 Pro aspect ratio (9:19.5) with `overflow-hidden`
   * instead of the default `sm:min-h-[760px]` growth behaviour. Mobile
   * (<sm) is unchanged — the bezel is still dropped and the page flows
   * naturally. Used by sample-2 surfaces so the phone always presents
   * with authentic proportions and children scroll INSIDE the frame
   * rather than pushing the bezel taller. Owner directive 2026-12-31 —
   * "locked size and correct width to the height so user can feel the
   * layout". Children are expected to provide their own internal scroll
   * container (e.g. `sm:absolute sm:inset-0 sm:overflow-y-auto`) since
   * the locked panel is `relative` and clips overflow.
   */
  lockDesktopAspect?: boolean;
  /**
   * Overrides the desktop width Tailwind class (default `sm:w-[380px]`).
   * Combined with `lockDesktopAspect`, lets a caller bump the phone to a
   * slightly larger visual size while keeping the 9:19.5 ratio so the
   * inner panel has more vertical room for page content. Owner directive
   * 2026-12-31 — "increase little height and width so all phone screen
   * fitting no scrolling". Ignored in `forceChrome` mode (which always
   * uses `w-[380px] max-w-full`).
   */
  desktopWidthClass?: string;
}) {
  if (hideChrome) {
    // Edge-to-edge: no bezel, no side buttons, no dynamic island, no
    // rounded clip, no frosted panel. Children own the entire area.
    return <div className="relative mx-auto w-full">{children}</div>;
  }

  const chromeVis = forceChrome ? '' : 'hidden sm:block';
  const chassis = forceChrome
    ? 'rounded-[2.4rem] bg-ink-900 p-[7px] shadow-[0_30px_80px_-20px_rgba(10,11,16,0.45),0_12px_32px_-12px_rgba(255,114,0,0.15)] my-6'
    : 'sm:rounded-[2.4rem] sm:bg-ink-900 sm:p-[7px] sm:my-10 sm:shadow-[0_30px_80px_-20px_rgba(10,11,16,0.45),0_12px_32px_-12px_rgba(255,114,0,0.15)]';
  // In forceChrome mode, lock to a real iPhone-family aspect ratio
  // (9:19.5, matching iPhone 14/15 Pro) so the phone preview is a
  // faithful presentation device. `overflow-hidden` means the preview
  // is exactly ONE screen — no scrolling, long content clipped. Owner
  // directive 2026-12-26: "one screen size — user sees exactly their
  // links page screen". The child's background covers the entire inner
  // panel (absolute inset-0) so the image goes edge-to-edge including
  // behind the status-bar area under the dynamic island; content gets
  // a top safe-area of 36px to clear the island.
  const innerRound = forceChrome
    ? 'relative rounded-[2rem] overflow-hidden aspect-[9/19.5]'
    : lockDesktopAspect
      ? 'sm:relative sm:rounded-[2rem] sm:overflow-hidden sm:aspect-[9/19.5]'
      : 'sm:rounded-[2rem] sm:overflow-hidden sm:min-h-[760px]';
  const innerBg = transparentInner ? '' : 'bg-white/60 backdrop-blur-sm';
  const width = forceChrome ? 'w-[380px] max-w-full' : `w-full ${desktopWidthClass ?? 'sm:w-[380px]'}`;
  return (
    <div className={`relative mx-auto ${width} ${chassis}`}>
      {/* iPhone side buttons — device chrome, not NEX chrome. Left-side
          buttons can be suppressed per `hideLeftButtons` for surfaces
          where the thin bars visually read as an unwanted "edge line"
          next to inner content (sample-2 desktop). */}
      {!hideLeftButtons && (
        <>
          <div className={`${chromeVis} absolute left-[-3px] top-24 w-[3px] h-10 rounded-l bg-ink-800`} aria-hidden="true" />
          <div className={`${chromeVis} absolute left-[-3px] top-40 w-[3px] h-16 rounded-l bg-ink-800`} aria-hidden="true" />
        </>
      )}
      <div className={`${chromeVis} absolute right-[-3px] top-32 w-[3px] h-14 rounded-r bg-ink-800`} aria-hidden="true" />

      <div className={`${innerRound} ${innerBg}`}>
        {forceChrome ? (
          // Edge-to-edge canvas: the child's background covers the full
          // phone screen (width + height), and the LinkPage content is
          // painted into the same rect. `overflow-hidden` enforces the
          // one-screen rule — content taller than 9:19.5 is clipped at
          // the bottom rather than scrolling. The island sits ABOVE
          // this layer on z-30; the child's own header padding clears
          // the ~30px status-bar band so the avatar is never covered.
          <div className="absolute inset-0 overflow-hidden flex flex-col">
            {children}
          </div>
        ) : (
          children
        )}
        {/* iPhone dynamic island — device chrome. Rendered AFTER the
            background layer so it paints on top of the image, matching
            a real iPhone where the hardware camera cutout sits over the
            wallpaper. Owner directive 2026-12-26 — "the ear piece of
            the phone must not cover the container area". The LinkPage
            content's own `headerPadTop` clears this 24px band. */}
        <div
          className={`${chromeVis} absolute top-2 left-1/2 -translate-x-1/2 z-30 w-[88px] h-[22px] rounded-full bg-ink-900`}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
