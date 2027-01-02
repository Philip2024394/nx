// NEX Socials — inline SVG icons.
//
// nx does not depend on `lucide-react` (unlike nexapp). We mirror the
// visual shapes we need from Lucide as pure SVGs so the socials
// surface stays package-neutral.
//
// Every icon accepts `size` (default 16) and `strokeWidth` (default 2)
// and inherits `currentColor` so callers can colour via CSS/style.

import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
  strokeWidth?: number;
};

function base(size: number): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
}

export function SparklesIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function HeartIcon({ size = 16, strokeWidth = 2, fill, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} fill={fill ?? "none"} {...rest}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

export function UsersIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function BriefcaseIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <rect x="2" y="7" width="20" height="14" rx="2" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
  );
}

export function CompassIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
  );
}

export function MapPinIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function BadgeCheckIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M3.85 8.62a4 4 0 0 1 4.77-4.77 4 4 0 0 1 6.76 0 4 4 0 0 1 4.77 4.77 4 4 0 0 1 0 6.76 4 4 0 0 1-4.77 4.77 4 4 0 0 1-6.76 0 4 4 0 0 1-4.77-4.77 4 4 0 0 1 0-6.76z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function CheckCircle2Icon({ size = 16, strokeWidth = 2, fill, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} fill={fill ?? "none"} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function EyeIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function MessageCircleIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export function BookmarkIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function XIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function SearchIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function MenuIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function PlayIcon({ size = 16, strokeWidth = 2, fill, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} fill={fill ?? "none"} {...rest}>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function RadioIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <circle cx="12" cy="12" r="2" />
      <path d="M8.5 15.5a5 5 0 0 1 0-7" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M5.5 18.5a9 9 0 0 1 0-13" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

export function CalendarIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

export function TrophyIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3" />
      <path d="M17 6h3v2a3 3 0 0 1-3 3" />
      <path d="M12 14v4" />
      <path d="M8 21h8" />
      <path d="M10 18h4" />
    </svg>
  );
}

export function ThumbsUpIcon({ size = 16, strokeWidth = 2, fill, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} fill={fill ?? "none"} {...rest}>
      <path d="M7 10v11H3V10z" />
      <path d="M7 10l4-7a2 2 0 0 1 3.5 1.8L13 10h5.5a2 2 0 0 1 2 2.3l-1.4 7a2 2 0 0 1-2 1.7H7" />
    </svg>
  );
}

export function ShareIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={strokeWidth} {...rest}>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M16 6l-4-4-4 4" />
      <path d="M12 2v14" />
    </svg>
  );
}
