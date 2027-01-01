/**
 * Social platform glyphs for the NEX Link Page Social Footer.
 *
 * Shared between LinkPageView (public) and LinkPageEditor (preview +
 * editor chrome). Deliberate tiny inline SVGs, no icon-library
 * dependency, so Tailwind purge can't drop them and the public page
 * ships zero extra JS.
 *
 * Owner directive 2026-12-30.
 */
import type { LinkPageSocialPlatform } from '@/lib/link-page/types';

export const SOCIAL_PLATFORM_LABELS: Record<LinkPageSocialPlatform, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  x: 'X',
  pinterest: 'Pinterest',
  whatsapp: 'WhatsApp',
  website: 'Website',
};

/** Order the editor + public row use when the owner hasn't customised. */
export const SOCIAL_PLATFORM_ORDER: readonly LinkPageSocialPlatform[] = [
  'instagram', 'facebook', 'tiktok', 'youtube',
  'linkedin', 'x', 'pinterest', 'whatsapp', 'website',
];

export function SocialGlyph({ platform, size = 20 }: { platform: LinkPageSocialPlatform; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  switch (platform) {
    case 'instagram':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'facebook':
      return (
        <svg {...common}>
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg {...common}>
          <path d="M9 12v5a3 3 0 1 0 3 3V3" />
          <path d="M12 3a5 5 0 0 0 5 5" />
        </svg>
      );
    case 'youtube':
      return (
        <svg {...common}>
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <path d="M10 9l5 3-5 3V9z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M7 10v7" />
          <circle cx="7" cy="7" r="1" fill="currentColor" stroke="none" />
          <path d="M11 17v-4a3 3 0 0 1 6 0v4" />
          <path d="M11 10v7" />
        </svg>
      );
    case 'x':
      return (
        <svg {...common}>
          <path d="M4 4l16 16M20 4L4 20" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M11 22c0-2 1-4 1-6M9 11a3 3 0 1 1 6 0c0 2-2 4-4 4-1 0-2-1-2-2" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg {...common}>
          <path d="M20 12a8 8 0 1 1-3.2-6.4L20 4l-1.1 3.4A8 8 0 0 1 20 12z" />
          <path d="M9 10c0 3 2 5 5 5l1-1-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z" />
        </svg>
      );
    case 'website':
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
        </svg>
      );
  }
}
