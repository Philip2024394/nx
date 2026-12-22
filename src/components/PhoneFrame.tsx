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
}: {
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <div
      className="relative mx-auto w-full sm:w-[380px] sm:my-10 sm:rounded-[2.4rem] sm:bg-ink-900 sm:p-[7px] sm:shadow-[0_30px_80px_-20px_rgba(10,11,16,0.45),0_12px_32px_-12px_rgba(255,114,0,0.15)]"
    >
      {/* iPhone side buttons — device chrome, not NEX chrome. Hidden
          on mobile per owner directive: redundant on a device that
          IS a phone. */}
      <div className="hidden sm:block absolute left-[-3px] top-24 w-[3px] h-10 rounded-l bg-ink-800" aria-hidden="true" />
      <div className="hidden sm:block absolute left-[-3px] top-40 w-[3px] h-16 rounded-l bg-ink-800" aria-hidden="true" />
      <div className="hidden sm:block absolute right-[-3px] top-32 w-[3px] h-14 rounded-r bg-ink-800" aria-hidden="true" />

      <div className="relative sm:rounded-[2rem] sm:overflow-hidden sm:min-h-[760px] bg-white/60 backdrop-blur-sm">
        {/* iPhone dynamic island — device chrome. Hidden on mobile. */}
        <div
          className="hidden sm:block absolute top-2 left-1/2 -translate-x-1/2 z-30 w-[88px] h-[22px] rounded-full bg-ink-900"
          aria-hidden="true"
        />
        {children}
      </div>
    </div>
  );
}
