/**
 * NEX Living Glass — design tokens (owner directive 2026-12-30).
 *
 * Sealed, intentionally-small token set. These are the ONLY class strings
 * the Living Glass renderer composes. They exist as named exports (not
 * inlined into GlassPanel) so:
 *
 *   - The editor preview and the public page share identical surfaces,
 *     guaranteed by both importing from here.
 *   - A future tweak to the glass look lands once; there is no second
 *     place to update.
 *   - Tailwind's JIT can statically see every class string, so arbitrary
 *     value compositions (`bg-white/10`, `ring-white/15`) are safely purged.
 *
 * Design intent (per owner directive §2): layered translucent surfaces,
 * fine glass edge highlights, controlled backdrop blur, premium shadows —
 * deliberately NOT generic glassmorphism. No neon glow, no thick borders,
 * no noisy gradients.
 */

/** Base translucent surface — the "glass" fill. */
export const GLASS_SURFACE = 'bg-white/8';

/** Hover-elevated surface, applied via group-hover on interactive panels. */
export const GLASS_SURFACE_HOVER = 'group-hover:bg-white/12';

/** Pressed surface — tap feedback (scales slightly inward instead of flashing). */
export const GLASS_PRESS = 'active:scale-[0.985] active:bg-white/14';

/** Edge highlight ring. A single hairline so the panel reads as glass,
 *  not as a border-styled card. */
export const GLASS_RING = 'ring-1 ring-inset ring-white/15';

/** Controlled backdrop blur. 20px is the sweet spot across iOS/Android
 *  without eating battery on long lists. */
export const GLASS_BLUR = 'backdrop-blur-xl';

/** Subtle elevation — NOT a drop shadow; a low-opacity ambient. */
export const GLASS_SHADOW = 'shadow-[0_8px_30px_rgb(0,0,0,0.25)]';

/** Radius scale, picked once so every panel reads as one family. */
export const GLASS_RADIUS = 'rounded-3xl';
export const GLASS_RADIUS_LG = 'rounded-[28px]';
export const GLASS_RADIUS_SM = 'rounded-2xl';

/** Text treatment on glass — soft white, with a reduced-opacity subtitle. */
export const GLASS_TEXT = 'text-white';
export const GLASS_SUBTEXT = 'text-white/70';

/** Focus ring that respects the glass context (visible but not a hard CRT line). */
export const GLASS_FOCUS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-0';

/** Motion. Honours prefers-reduced-motion via Tailwind's `motion-safe` prefix. */
export const GLASS_TRANSITION = 'motion-safe:transition-all motion-safe:duration-200';

/** Composed base — every GlassPanel sibling starts from here. */
export const GLASS_BASE = [
  GLASS_SURFACE,
  GLASS_RING,
  GLASS_BLUR,
  GLASS_SHADOW,
  GLASS_RADIUS,
  GLASS_TEXT,
  GLASS_FOCUS,
  GLASS_TRANSITION,
].join(' ');

/** Composed base for interactive (tap-able) panels. */
export const GLASS_BASE_INTERACTIVE = [
  GLASS_BASE,
  GLASS_SURFACE_HOVER,
  GLASS_PRESS,
  'cursor-pointer select-none',
].join(' ');
