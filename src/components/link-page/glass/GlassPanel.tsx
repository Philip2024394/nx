'use client';

/**
 * NEX Living Glass — GlassPanel (owner directive 2026-12-30).
 *
 * Primitive Visual Touch Panel. Four variants deliberately cover the full
 * directive matrix without exploding into a design DSL:
 *
 *   - 'hero'     Large (aspect-[16/10]) banner-style panel. Title + optional
 *                subtitle overlaid in bottom-left. Used for a "Portfolio",
 *                "Latest video" or shop lead.
 *   - 'image'    Square tile, optional cover image fills the surface, title
 *                bar overlays the lower third. Used for gallery-like links
 *                where the picture IS the content.
 *   - 'compact'  Square tile, icon + label, no cover. Default for social /
 *                category-style links.
 *   - 'list'     Full-width horizontal row (icon + title + subtitle + chevron).
 *                Default for ordinary website / contact links.
 *
 * Interaction:
 *   - Entire panel is the tap target (large, mobile-first).
 *   - Press compression via `active:scale-[0.985]` — no jarring flash.
 *   - motion-safe:transition respects reduced-motion preferences.
 *   - focus-visible outline uses a translucent white ring so it reads on
 *     any background without neon glare.
 *
 * Accessibility:
 *   - Anchor element — real link navigation, not a button.
 *   - target="_blank" + `rel="noopener noreferrer nofollow"` on external hops.
 *   - aria-label defaults to "{title} — opens in a new tab".
 */

import * as React from 'react';
import {
  GLASS_BASE_INTERACTIVE,
  GLASS_SUBTEXT,
  GLASS_RADIUS_SM,
} from './tokens';

export type GlassPanelVariant = 'hero' | 'image' | 'compact' | 'list';

export interface GlassPanelProps {
  variant: GlassPanelVariant;
  href: string;
  title: string;
  subtitle?: string | null;
  /** Optional cover image URL — rendered as a background on hero + image variants. */
  coverUrl?: string | null;
  /** Optional icon slot — rendered on compact + list variants. */
  icon?: React.ReactNode;
  /** Fires before navigation — used for analytics beacons. Fire-and-forget. */
  onTap?: () => void;
  /** External link? Adds target=_blank + rel. Defaults to true. */
  external?: boolean;
  /** Data-testid — surfaced for e2e targeting. */
  testId?: string;
  /** data-link-id — matches existing LinkPage analytics plumbing. */
  linkId?: string;
}

/**
 * The panel surface. Internal — shared by every variant so the glass
 * tokens are composed in exactly one place.
 */
function Surface({
  children,
  className = '',
  onTap,
  href,
  external = true,
  testId,
  linkId,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onTap?: () => void;
  href: string;
  external?: boolean;
  testId?: string;
  linkId?: string;
  ariaLabel: string;
}) {
  const relProps = external
    ? { target: '_blank', rel: 'noopener noreferrer nofollow' as const }
    : {};
  return (
    <a
      href={href}
      onClick={onTap}
      aria-label={ariaLabel}
      data-testid={testId}
      data-link-id={linkId}
      className={`group block relative overflow-hidden ${GLASS_BASE_INTERACTIVE} ${className}`}
      {...relProps}
    >
      {children}
    </a>
  );
}

/** Hero — big banner panel. */
function HeroPanel(p: GlassPanelProps) {
  const label = `${p.title} — opens in a new tab`;
  return (
    <Surface
      href={p.href}
      onTap={p.onTap}
      external={p.external ?? true}
      testId={p.testId}
      linkId={p.linkId}
      ariaLabel={label}
      className="aspect-[16/10] w-full"
    >
      {p.coverUrl ? (
        <>
          <img
            src={p.coverUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-90"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
        </>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 p-4">
        <h3 className="text-lg font-semibold leading-tight line-clamp-2">{p.title}</h3>
        {p.subtitle ? (
          <p className={`mt-1 text-sm ${GLASS_SUBTEXT} line-clamp-1`}>{p.subtitle}</p>
        ) : null}
      </div>
    </Surface>
  );
}

/** Image — square cover + title bar. */
function ImagePanel(p: GlassPanelProps) {
  const label = `${p.title} — opens in a new tab`;
  return (
    <Surface
      href={p.href}
      onTap={p.onTap}
      external={p.external ?? true}
      testId={p.testId}
      linkId={p.linkId}
      ariaLabel={label}
      className="aspect-square w-full"
    >
      {p.coverUrl ? (
        <img
          src={p.coverUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-90"
          loading="lazy"
        />
      ) : null}
      <div className="absolute inset-x-0 bottom-0 bg-black/40 backdrop-blur-sm px-3 py-2">
        <h3 className="text-sm font-semibold truncate">{p.title}</h3>
      </div>
    </Surface>
  );
}

/** Compact — square icon tile. */
function CompactPanel(p: GlassPanelProps) {
  const label = `${p.title} — opens in a new tab`;
  return (
    <Surface
      href={p.href}
      onTap={p.onTap}
      external={p.external ?? true}
      testId={p.testId}
      linkId={p.linkId}
      ariaLabel={label}
      className="aspect-square w-full flex flex-col items-center justify-center gap-2 p-3"
    >
      {p.icon ? (
        <span className={`grid place-items-center w-10 h-10 ${GLASS_RADIUS_SM} bg-white/10`}>
          {p.icon}
        </span>
      ) : null}
      <span className="text-xs font-semibold text-center leading-tight line-clamp-2 px-1">
        {p.title}
      </span>
    </Surface>
  );
}

/** List — full-width horizontal row. */
function ListPanel(p: GlassPanelProps) {
  const label = `${p.title} — opens in a new tab`;
  return (
    <Surface
      href={p.href}
      onTap={p.onTap}
      external={p.external ?? true}
      testId={p.testId}
      linkId={p.linkId}
      ariaLabel={label}
      className="flex items-center gap-3 w-full px-4 py-3"
    >
      {p.icon ? (
        <span className={`flex-none grid place-items-center w-10 h-10 ${GLASS_RADIUS_SM} bg-white/10`}>
          {p.icon}
        </span>
      ) : null}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{p.title}</div>
        {p.subtitle ? (
          <div className={`text-xs ${GLASS_SUBTEXT} truncate`}>{p.subtitle}</div>
        ) : null}
      </div>
      <span className="flex-none opacity-60 group-hover:opacity-100 motion-safe:transition-opacity" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </span>
    </Surface>
  );
}

export function GlassPanel(props: GlassPanelProps) {
  switch (props.variant) {
    case 'hero':    return <HeroPanel {...props} />;
    case 'image':   return <ImagePanel {...props} />;
    case 'compact': return <CompactPanel {...props} />;
    case 'list':
    default:        return <ListPanel {...props} />;
  }
}
