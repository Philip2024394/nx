import { findPreset, isPresetRef, presetIdOf } from '@/lib/avatars';

/**
 * Shared square avatar. Default `rounded="lg"` matches the sticky header
 * (size 44). Larger surfaces (e.g. the Profile tab at size 112) can pass
 * `rounded="xl2"` so the corner-radius stays visually proportional to
 * the header's "picture" shape instead of looking like a near-sharp
 * square. Keep the frame square — never pass `rounded-full`.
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
  rounded = 'lg',
}: {
  name: string;
  src?: string | null;
  size?: number;
  rounded?: 'lg' | 'xl' | '2xl' | 'xl2';
}) {
  const roundedClass =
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
      return <img src={preset.src} alt={preset.label} width={size} height={size} className={`${roundedClass} object-cover`} style={{ width: size, height: size, background: preset.bg }} />;
    }
    if (preset?.svg) {
      return (
        <div
          className={`${roundedClass} overflow-hidden grid place-items-center`}
          style={{ width: size, height: size, background: preset.bg }}
          aria-label={preset.label}
        >
          <svg viewBox="0 0 64 64" width={size} height={size} role="img">
            {preset.svg}
          </svg>
        </div>
      );
    }
    // Unknown preset id → fall through to initials.
  }

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} width={size} height={size} className={`${roundedClass} object-cover`} style={{ width: size, height: size }} />;
  }
  return (
    <div
      className={`${roundedClass} bg-ink-700 text-white grid place-items-center font-semibold`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-label={name}
    >
      {initials || 'N'}
    </div>
  );
}
