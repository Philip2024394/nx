import { findPreset, isPresetRef, presetIdOf } from '@/lib/avatars';

/**
 * Shared avatar. Default `rounded="full"` per owner directive 2026-12-29
 * (supersedes the 2026-12-19 SQUARE rule) — every avatar across the app
 * now renders as a circle. The non-full options are retained for the
 * rare caller that needs a rounded-rectangle frame for layout reasons,
 * but new code should rely on the default.
 *
 * `src` may be:
 *   - `preset:<id>` → resolved to a photo or SVG preset from the shared library
 *   - `data:image/…` or `https://…` → rendered as-is
 *   - null / undefined → initials fallback
 */
export default function Avatar({
  name,
  src,
  size = 40,
  rounded = 'full',
  decorative = false,
}: {
  name: string;
  src?: string | null;
  size?: number;
  rounded?: 'lg' | 'xl' | '2xl' | 'xl2' | 'full';
  /**
   * When `true`, the avatar is a purely-decorative glyph inside a
   * container that already carries its own accessible name (e.g. a
   * button with `aria-label="View Alex's status"`). In that case
   * the image contributes no a11y text: `alt=""`, `role="presentation"`
   * on the image, and the initials fallback is `aria-hidden`.
   * This prevents axe's `label-content-name-mismatch` from comparing
   * the preset's label (e.g. "Urban portrait 1") against the enclosing
   * button's aria-label.
   */
  decorative?: boolean;
}) {
  const roundedClass =
    rounded === 'full' ? 'rounded-full' :
    rounded === 'xl2' ? 'rounded-xl2' :
    rounded === '2xl' ? 'rounded-2xl' :
    rounded === 'xl'  ? 'rounded-xl'  :
                        'rounded-lg';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]!.toUpperCase())
    .join('');

  // Preset reference — resolve from the shared library so the header /
  // profile show the same artwork the picker offers.
  if (isPresetRef(src)) {
    const preset = findPreset(presetIdOf(src));
    if (preset?.src) {
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={preset.src} alt={decorative ? '' : preset.label} {...(decorative ? { role: 'presentation' as const, 'aria-hidden': true } : {})} width={size} height={size} className={`${roundedClass} object-cover`} style={{ width: size, height: size, background: preset.bg }} />;
    }
    if (preset?.svg) {
      return (
        <div
          className={`${roundedClass} overflow-hidden grid place-items-center`}
          style={{ width: size, height: size, background: preset.bg }}
          {...(decorative ? { 'aria-hidden': true } : { 'aria-label': preset.label })}
        >
          <svg viewBox="0 0 64 64" width={size} height={size} role={decorative ? 'presentation' : 'img'}>
            {preset.svg}
          </svg>
        </div>
      );
    }
    // Unknown preset id → fall through to initials.
  }

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={decorative ? '' : name} {...(decorative ? { role: 'presentation' as const, 'aria-hidden': true } : {})} width={size} height={size} className={`${roundedClass} object-cover`} style={{ width: size, height: size }} />;
  }
  return (
    // `role="img"` tells assistive tech (and axe) that this element
    // is a graphic whose *name* is `aria-label`, not its text content.
    // Without the role, axe's `label-content-name-mismatch` saw "AR"
    // as visible text and compared it (as text) to any enclosing
    // button's aria-label — producing a mismatch for the destination
    // avatar button. The glyph here is semantically an image of the
    // owner: this role is accurate, not a hack.
    <div
      {...(decorative ? { 'aria-hidden': true } : { role: 'img' as const, 'aria-label': name })}
      className={`${roundedClass} bg-ink-700 text-white grid place-items-center font-semibold`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      <span aria-hidden="true">{initials || 'N'}</span>
    </div>
  );
}
