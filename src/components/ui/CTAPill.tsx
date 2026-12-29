/**
 * CTAPill — glossy orange pill primary CTA.
 *
 * The single source of truth for every customer-facing primary call to
 * action across NEX. Owner-approved pattern first landed on the
 * Settings page (/me) 2026-12-29; this component extracts the exact
 * class string used there so visuals stay identical across pages.
 *
 * Visual spec (do not modify without owner approval — these tokens
 * ARE the approved theme):
 *   - rounded-full (pill)
 *   - bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600
 *   - shadow: orange drop + inner top highlight + inner bottom shade
 *   - hover: lifts the top of the gradient
 *   - active: 1px nudge down
 *
 * Three usage shapes:
 *   <CTAPillLink href="/claim">Claim</CTAPillLink>
 *   <CTAPillButton onClick={fn}>Save</CTAPillButton>
 *   <a className={CTA_PILL_CLASS}>…</a>   // raw class for escape hatch
 *
 * Icons go in a dedicated `icon` prop so spacing + sizing are
 * consistent. For a glyph-only CTA, pass `aria-label` and no children.
 */
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

/**
 * The raw Tailwind class string — exported so it can be composed with
 * additional classes, used inside <form> submit buttons that already
 * carry framework classes, or dropped directly onto a <Link>.
 */
export const CTA_PILL_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 ' +
  'text-white font-semibold text-center ' +
  'bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600 ' +
  'shadow-[0_4px_12px_rgba(255,114,0,0.45),inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(0,0,0,0.12)] ' +
  'hover:from-amber-200 hover:to-brand-600 ' +
  'active:translate-y-px transition ' +
  'disabled:opacity-50 disabled:pointer-events-none ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2';

interface SharedProps {
  icon?: ReactNode;
  /** Appended to the computed class string. */
  className?: string;
  children?: ReactNode;
  /** Shrinks the vertical padding — useful in dense layouts. */
  compact?: boolean;
}

function buildClass({ className, compact }: Pick<SharedProps, 'className' | 'compact'>) {
  const base = compact ? CTA_PILL_CLASS.replace('py-3', 'py-2 text-sm') : CTA_PILL_CLASS;
  return className ? `${base} ${className}` : base;
}

type LinkProps = SharedProps &
  Omit<ComponentProps<typeof Link>, 'className' | 'children'> & {
    href: ComponentProps<typeof Link>['href'];
  };

export function CTAPillLink({ icon, className, compact, children, ...rest }: LinkProps) {
  return (
    <Link {...rest} className={buildClass({ className, compact })}>
      {icon}
      {children}
    </Link>
  );
}

type ButtonProps = SharedProps & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

export function CTAPillButton({ icon, className, compact, children, type, ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type ?? 'button'} className={buildClass({ className, compact })}>
      {icon}
      {children}
    </button>
  );
}

/**
 * Shield + check leading icon used on the Claim CTA. Exported so pages
 * that want the Claim-style identity verification glyph can use the
 * exact same icon without rebuilding it.
 */
export function ShieldCheckGlyph() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]"
    >
      <defs>
        <linearGradient id="nex-cta-shield-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5f9" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5 4.5 5v6.2c0 4.6 3.1 8.6 7.5 10.3 4.4-1.7 7.5-5.7 7.5-10.3V5L12 2.5z"
        fill="url(#nex-cta-shield-gloss)"
      />
      <path
        d="M8.5 12.2l2.6 2.6 4.6-5"
        fill="none"
        stroke="#ff7a00"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
