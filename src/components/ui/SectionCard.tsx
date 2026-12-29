/**
 * SectionCard — orange-trimmed cream grouped card with an uppercase
 * title and an optional small orange badge glyph preceding the title.
 *
 * Owner-approved pattern first landed on the Settings page (/me)
 * 2026-12-29. Use this everywhere a page shows a labelled group of
 * rows / fields / links.
 *
 * Visual spec (do not modify without owner approval):
 *   - rounded-2xl
 *   - border-2 border-brand-500/80
 *   - bg-stone-50 (cream interior)
 *   - shadow: subtle orange glow
 *   - Title: text-[11px] font-black uppercase tracking-wider text-brand-600
 *   - Title badge (optional): 20x20 round orange gradient with white glyph
 */
import type { ReactNode } from 'react';

interface Props {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  /** Appended to the <section> class — e.g. a data-testid override. */
  className?: string;
  /** Extra attributes forwarded to the underlying <section>. */
  'data-testid'?: string;
}

export function SectionCard({ title, icon, children, className, ...rest }: Props) {
  const base =
    'rounded-2xl border-2 border-brand-500/80 bg-stone-50 p-3 ' +
    'shadow-[0_2px_10px_rgba(255,114,0,0.08)]';
  const final = className ? `${base} ${className}` : base;
  const testid =
    rest['data-testid'] ??
    `section-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <section className={final} data-testid={testid}>
      <h2 className="px-1 pb-2 flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-brand-600">
        {icon && (
          <span
            aria-hidden
            className="shrink-0 grid place-items-center w-5 h-5 rounded-full bg-gradient-to-b from-amber-300 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_3px_rgba(255,114,0,0.4)]"
          >
            {icon}
          </span>
        )}
        <span>{title}</span>
      </h2>
      <div className="flex flex-col gap-1.5">{children}</div>
    </section>
  );
}
