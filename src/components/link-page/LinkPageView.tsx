'use client';

/**
 * LinkPageView — public renderer for a NEX Link Page.
 *
 * Client component because the analytics beacon calls `fetch` on mount
 * and on link click. The actual page content is static HTML — no state.
 *
 * Analytics beaconing:
 *   - One `pageview` POST on mount, guarded by a module-level dedupe set
 *     so repeat renders within one tab don't re-fire.
 *   - One `click` POST per outbound tap. We fire-and-forget because the
 *     browser is already navigating; failed beacons are fine.
 *
 * No tracker cookies; viewer identity comes from the existing session
 * cookie resolved server-side when the beacon lands.
 */
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { LinkEntry, LinkPage } from '@/lib/link-page/types';
import type { LinkPageThemeDefinition } from '@/lib/link-page/themes';
import { getLinkCategoryDefinition } from '@/lib/link-page/categories';
import type { LinkCategoryId } from '@/lib/link-page/types';

interface Props {
  slug: string;
  page: LinkPage;
  theme: LinkPageThemeDefinition;
  visibleLinks: readonly LinkEntry[];
}

const beaconedPageviews = new Set<string>();

export default function LinkPageView({ slug, page, theme, visibleLinks }: Props) {
  const didMount = useRef(false);
  useEffect(() => {
    if (didMount.current) return;
    didMount.current = true;
    const key = `${page.id}`;
    if (beaconedPageviews.has(key)) return;
    beaconedPageviews.add(key);
    fetch('/api/link-page/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ slug, kind: 'pageview' }),
    }).catch(() => { /* swallow — beacon is best-effort */ });
  }, [page.id, slug]);

  function trackClick(linkId: string) {
    fetch('/api/link-page/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ slug, kind: 'click', linkId }),
    }).catch(() => { /* swallow */ });
  }

  return (
    <div
      data-testid="link-page-public"
      data-slug={slug}
      className={`min-h-full w-full ${theme.palette.background} flex flex-col items-center`}
    >
      <div className="w-full max-w-md px-5 pt-10 pb-6 flex flex-col items-center">
        {/*
          Avatar ring is layered: an outer white halo (3px) sits inside
          the theme's coloured ring so the avatar reads cleanly on any
          background — from pure white 'minimal' to the near-black
          'dark' and 'luxury' themes.
        */}
        <div className={`relative w-28 h-28 rounded-full ring-4 ${theme.palette.avatarRing} shadow-lg bg-white/5 overflow-hidden grid place-items-center`}>
          {page.avatarOverride ? (
            // We render as img (not next/image) because the avatar may be
            // an off-site URL and this is a public-facing marketing page;
            // keeping next/image out avoids a loader config dance.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={page.avatarOverride}
              alt={page.displayName}
              className="w-full h-full object-cover"
              loading="eager"
              decoding="sync"
            />
          ) : (
            <span
              className={`text-4xl font-black tracking-tight ${theme.palette.headerText}`}
              aria-hidden="true"
            >
              {initials(page.displayName)}
            </span>
          )}
        </div>
        <h2 className={`mt-5 text-2xl font-black tracking-tight text-center ${theme.palette.headerText}`}>
          {page.displayName}
        </h2>
        {page.locationLabel && (
          <p className={`mt-1 text-xs font-medium tracking-wide ${theme.palette.subtleText}`}>
            {page.locationLabel}
          </p>
        )}
        {page.intro && (
          <p className={`mt-3 text-center text-sm leading-relaxed max-w-xs ${theme.palette.subtleText}`}>
            {page.intro}
          </p>
        )}
      </div>

      <ul
        className="w-full max-w-md px-5 pb-4 flex flex-col gap-3"
        role="list"
        aria-label="Links"
      >
        {visibleLinks.length === 0 && (
          <li>
            <div className={`rounded-2xl border-2 border-dashed px-4 py-8 text-center ${theme.palette.subtleText} border-current/20`}>
              <p className="text-sm font-semibold">Nothing here yet</p>
              <p className="mt-1 text-xs opacity-80">The owner hasn&apos;t added any links.</p>
            </div>
          </li>
        )}
        {visibleLinks.map((link) => (
          <li key={link.id}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => trackClick(link.id)}
              data-testid={`link-page-entry-${link.id}`}
              data-link-id={link.id}
              aria-label={`${link.title} — opens in a new tab`}
              className={`group relative flex items-center gap-3 w-full px-4 py-3.5 rounded-2xl font-semibold text-sm transition-all duration-150 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonClass(theme, link.style)}`}
            >
              <span className="flex-none grid place-items-center w-9 h-9 rounded-xl bg-current/10">
                <CategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 text-center truncate">{link.title}</span>
              <span className="flex-none opacity-50 group-hover:opacity-80 transition-opacity" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 17L17 7M8 7h9v9" />
                </svg>
              </span>
            </a>
          </li>
        ))}
      </ul>

      {page.description && (
        <div className="w-full max-w-md px-5 pt-4">
          <p className={`text-center text-xs leading-relaxed ${theme.palette.subtleText}`}>
            {page.description}
          </p>
        </div>
      )}

      <footer className="w-full max-w-md px-5 pt-10 pb-8 flex flex-col items-center">
        <Link
          href="/"
          className={`text-[10px] font-bold uppercase tracking-[0.2em] ${theme.palette.subtleText} opacity-70 hover:opacity-100 transition-opacity`}
          data-testid="link-page-madewith"
        >
          Made with NEX
        </Link>
      </footer>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'N';
}

function buttonClass(theme: LinkPageThemeDefinition, style: LinkEntry['style']): string {
  switch (style) {
    case 'outlined': return theme.palette.buttonOutlined;
    case 'soft':     return theme.palette.buttonSoft;
    case 'glass':    return theme.palette.buttonGlass;
    case 'filled':
    default:         return theme.palette.buttonFilled;
  }
}

function CategoryIcon({ category }: { category: LinkCategoryId }) {
  // Tiny inline SVGs — keep the module icon-library-free.
  const label = getLinkCategoryDefinition(category).label;
  const common = {
    width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none' as const,
    stroke: 'currentColor', strokeWidth: 2,
    strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
    'aria-label': label,
  };
  switch (category) {
    case 'website': return (<svg {...common}><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>);
    case 'social':  return (<svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>);
    case 'music':   return (<svg {...common}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>);
    case 'video':   return (<svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><polygon points="10 9 16 12 10 15 10 9" /></svg>);
    case 'shop':    return (<svg {...common}><path d="M3 9h18l-2 11H5z" /><path d="M8 9V6a4 4 0 1 1 8 0v3" /></svg>);
    case 'contact': return (<svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>);
    case 'booking': return (<svg {...common}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>);
    case 'other':
    default:        return (<svg {...common}><circle cx="12" cy="12" r="10" /></svg>);
  }
}
