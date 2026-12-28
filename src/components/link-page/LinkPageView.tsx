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
 *
 * Design-token rendering (2026-12-24): the public page now consumes the
 * theme's `design` tokens — font family, button radius, avatar shape,
 * header alignment, spacing, button padding — so the design the owner
 * saw in the editor preview is the design the public visitor sees. The
 * editor preview and this component use the same two inputs (palette +
 * design) so there is no editor/public divergence.
 */
import { useEffect, useRef, useState } from 'react';
import type { LinkEntry, LinkPage, LinkLayout, LinkPageLocation, WeeklyHours, WeekdayHours } from '@/lib/link-page/types';
import type { LinkPageThemeDefinition, LinkPageThemeDesign, LinkPageTier } from '@/lib/link-page/themes';
import { DEFAULT_DESIGN, applyPageDesignOverrides } from '@/lib/link-page/themes';
import { getLinkCategoryDefinition } from '@/lib/link-page/categories';
import type { LinkCategoryId } from '@/lib/link-page/types';
import { resolveBackground } from '@/lib/link-page/backgrounds/resolve';
import { resolveLinkLayout, cardShapeClass } from '@/lib/link-page/layouts';
import {
  getButtonColorChrome,
  getButtonEffectDefinition,
  resolveButtonEffect,
  type ButtonColorChrome,
} from '@/lib/link-page/button-palette';
import {
  googleMapsDirectionsUrl,
  googleMapsEmbedUrl,
  resolveLocationForPublic,
  visibleAddressFor,
} from '@/lib/link-page/location';
import { resolveFeaturedLink } from '@/lib/link-page/featured';
import {
  LINK_PAGE_ECOSYSTEM_BADGES,
  getEcosystemBadgeDescriptor,
  resolveEcosystemBadgeUrl,
  resolveEcosystemBadges,
} from '@/lib/link-page/ecosystem';
import type {
  LinkPageContactActions,
  LinkPageBookingAvailability,
  LinkPageEnquiryForm,
  LinkPageGalleryItem,
  LinkPageTestimonial,
  LinkPageEcosystemBadgeId,
} from '@/lib/link-page/types';

interface Props {
  slug: string;
  page: LinkPage;
  theme: LinkPageThemeDefinition;
  visibleLinks: readonly LinkEntry[];
  /**
   * Pre-resolved URL for a page whose background.kind='upload'. Null when
   * the ref is unknown, the state is non-active, or the upload adapter
   * is not yet provisioned — the renderer falls back to the palette.
   */
  uploadUrl?: string | null;
  /**
   * Tier used to collapse a paid layout back to 'stack' when the owner is
   * not entitled to it. Defaults to 'free' — public pages are rendered on
   * behalf of the page's owner and the enclosing route passes their
   * resolved tier. Prevents a lapsed owner's page from leaking a paid
   * layout.
   */
  ownerTier?: LinkPageTier;
}

const beaconedPageviews = new Set<string>();

export default function LinkPageView({ slug, page, theme, visibleLinks, uploadUrl = null, ownerTier = 'free' }: Props) {
  const design = applyPageDesignOverrides(theme.design ?? DEFAULT_DESIGN, page);
  const effectiveLayout = resolveLinkLayout(page.linkLayout ?? null, ownerTier);
  const colorChromeOverride = getButtonColorChrome(page.buttonColor ?? null);
  // Per-link solid colour cascade (owner directive 2026-12-26 Option A):
  //   link.color > page.buttonColor > theme palette.
  // Null link.color means "inherit" — fall back to the page override, which
  // itself falls back to the theme palette inside buttonClass().
  const linkChrome = (link: LinkEntry): ButtonColorChrome | null =>
    getButtonColorChrome(link.color ?? null) ?? colorChromeOverride;
  const effectiveButtonEffect = resolveButtonEffect(page.buttonEffect ?? null, ownerTier);
  const buttonEffectClasses = getButtonEffectDefinition(effectiveButtonEffect).classes;
  const publicLocation = resolveLocationForPublic(page.primaryLocation ?? null, ownerTier);
  // Two-view state: home (links) vs location (map). Starts on 'home' so a
  // visitor who deep-links to /link/<slug>?view=location can still see the
  // profile first on devices where the query-param path isn't preserved.
  const [view, setView] = useState<'home' | 'location'>('home');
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

  const headerAlignClass =
    design.headerAlign === 'left'
      ? 'items-start text-left'
      : 'items-center text-center';

  // Shared renderer: editor preview + public page use the same resolver.
  const rendered = resolveBackground(page, {
    uploadResolver: uploadUrl ? () => uploadUrl : undefined,
  });
  const bgClass = rendered.usedPaletteFallback ? theme.palette.background : '';

  return (
    <div
      data-testid="link-page-public"
      data-slug={slug}
      data-bg-fallback={rendered.usedPaletteFallback ? 'palette' : 'image'}
      style={rendered.usedPaletteFallback ? undefined : rendered.style}
      className={`relative overflow-hidden min-h-screen sm:min-h-[760px] w-full flex-1 ${bgClass} ${design.fontBody} flex flex-col items-center`}
    >
      {rendered.videoUrl && (
        <video
          data-testid="link-page-public-video"
          src={rendered.videoUrl}
          poster={rendered.posterUrl}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
        />
      )}
      {!rendered.usedPaletteFallback && rendered.scrimClass && (
        <span
          aria-hidden="true"
          data-testid="link-page-public-scrim"
          className={`pointer-events-none absolute inset-0 ${rendered.scrimClass}`}
        />
      )}
      <div className={`relative w-full max-w-md px-5 ${design.headerPadTop} pb-6 flex flex-col ${headerAlignClass}`}>
        <div className={`relative ${design.avatarSize} ${design.avatarShape} ring-4 ${theme.palette.avatarRing} shadow-lg bg-white/5 overflow-hidden grid place-items-center`}>
          {page.avatarOverride ? (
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
              className={`text-4xl font-black ${design.headerExtraClasses} ${theme.palette.headerText}`}
              aria-hidden="true"
            >
              {initials(page.displayName)}
            </span>
          )}
        </div>
        <h2 className={`mt-5 ${design.headerFontClasses} ${design.headerExtraClasses} ${design.fontHeader} ${theme.palette.headerText}`}>
          {page.displayName}
        </h2>
        {(publicLocation || page.publishedSlug) && (
          <div className="mt-2 flex items-center justify-center gap-1.5 flex-wrap">
            {publicLocation && (
              <button
                type="button"
                data-testid="link-page-location-pin"
                onClick={() => setView('location')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 text-ink-900 text-[11px] font-semibold shadow-sm hover:bg-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2`}
                aria-label="Open the location view"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 22s-7-7.58-7-13a7 7 0 1 1 14 0c0 5.42-7 13-7 13z" />
                  <circle cx="12" cy="9" r="2.5" />
                </svg>
                <span>Visit us</span>
              </button>
            )}
            {page.publishedSlug && (
              <a
                href={`/link/${slug}/vcard`}
                data-testid="link-page-save-contact"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 text-ink-900 text-[11px] font-semibold shadow-sm hover:bg-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                aria-label="Save this contact to your phone"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M19 8v6M22 11h-6" />
                </svg>
                <span>Save contact</span>
              </a>
            )}
          </div>
        )}
        {page.locationLabel && (
          <p className={`mt-1 ${design.locationFontClasses} ${theme.palette.subtleText}`}>
            {page.locationLabel}
          </p>
        )}
        {page.intro && (
          <p className={`mt-3 max-w-xs ${design.introFontClasses} ${theme.palette.subtleText}`}>
            {page.intro}
          </p>
        )}
      </div>

      {page.contactActions && (
        <ContactActionsRow
          contacts={page.contactActions}
          theme={theme}
          design={design}
        />
      )}

      {page.bookingAvailability?.enabled && (
        <BookingSurface
          booking={page.bookingAvailability}
          theme={theme}
          design={design}
          buttonAdaptClass={rendered.buttonAdaptClass}
          buttonEffectClasses={buttonEffectClasses}
        />
      )}

      {(() => {
        // Featured link lift (2026-12-28). Resolution rule lives in
        // `resolveFeaturedLink()` so the editor preview and the public
        // page cannot diverge — see src/lib/link-page/featured.ts.
        const { featured, listLinks } = resolveFeaturedLink(page, visibleLinks);
        return (
          <>
            {featured && (
              <FeaturedLink
                link={featured}
                theme={theme}
                design={design}
                buttonAdaptClass={rendered.buttonAdaptClass}
                chrome={linkChrome(featured)}
                buttonEffectClasses={buttonEffectClasses}
                onClick={() => trackClick(featured.id)}
              />
            )}
            <LinkList
              layout={effectiveLayout}
              visibleLinks={listLinks}
              theme={theme}
              design={design}
              buttonAdaptClass={rendered.buttonAdaptClass}
              resolveLinkChrome={linkChrome}
              buttonEffectClasses={buttonEffectClasses}
              onLinkClick={trackClick}
            />
          </>
        );
      })()}

      {page.description && (
        <div className="relative w-full max-w-md px-5 pt-4">
          <p className={`text-center ${design.introFontClasses} ${theme.palette.subtleText}`}>
            {page.description}
          </p>
        </div>
      )}

      {page.gallery && page.gallery.length > 0 && (
        <GallerySurface
          items={page.gallery}
          theme={theme}
          design={design}
        />
      )}

      {page.testimonials && page.testimonials.length > 0 && (
        <TestimonialsSurface
          testimonials={page.testimonials}
          theme={theme}
          design={design}
        />
      )}

      {page.enquiryForm?.enabled && page.enquiryForm.recipientEmail && (
        <EnquirySurface
          form={page.enquiryForm}
          theme={theme}
          design={design}
          buttonAdaptClass={rendered.buttonAdaptClass}
          buttonEffectClasses={buttonEffectClasses}
        />
      )}

      {page.ecosystemBadges && page.ecosystemBadges.length > 0 && (
        <EcosystemBadgesRow
          badges={page.ecosystemBadges}
          slug={slug}
          theme={theme}
          design={design}
        />
      )}

      <footer className="relative mt-auto w-full max-w-md px-5 pt-10 pb-8 flex flex-col items-center">
        {/* Owner directive 2026-12-26: Nexapp.id attribution renders at
            16px, with a continuous orange "running glow" halo, and is a
            clickable outbound link to https://nexapp.id. The anchor is
            an <a>, not next/link, so the browser actually leaves the
            current page instead of attempting a client-side navigation
            on an external origin. */}
        <a
          href="https://nexapp.id"
          target="_blank"
          rel="noopener noreferrer"
          className={`text-base font-bold uppercase tracking-[0.2em] ${theme.palette.headerText} hover:opacity-90 transition-opacity animate-nx-brand-glow`}
          data-testid="link-page-madewith"
        >
          Nexapp.id
        </a>
      </footer>

      {publicLocation && (
        <LocationView
          location={publicLocation}
          theme={theme}
          design={design}
          open={view === 'location'}
          onBack={() => setView('home')}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Featured Link — prominent card lifted above the main list.
 *
 *  Owner directive 2026-12-28: one selected link can be featured. The
 *  featured surface:
 *   - Uses the same button chrome as regular links (per-link colour
 *     cascade + theme palette), so it doesn't clash with the owner's
 *     design choices.
 *   - Adds a restrained visual lift: larger padding, a "Featured" eyebrow
 *     badge, and a left-aligned layout with the category icon in a
 *     larger halo. The entire card is a single anchor — any tap on the
 *     surface navigates.
 *   - Analytics beacon fires with the featured link's id, identical to
 *     any other click. The featured treatment is presentation only.
 *   - Responsive: `max-w-md` + `px-5` matches the main list so it
 *     aligns on 360 / 390 / desktop; padding is proportional so it
 *     doesn't dominate small viewports.
 * -------------------------------------------------------------------------- */

function FeaturedLink({
  link,
  theme,
  design,
  buttonAdaptClass,
  chrome,
  buttonEffectClasses,
  onClick,
}: {
  link: LinkEntry;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  buttonAdaptClass: string;
  chrome: ButtonColorChrome | null;
  buttonEffectClasses: string;
  onClick: () => void;
}) {
  const style = link.style ?? design.defaultButtonStyle;
  const chromeClass = buttonClass(theme, style, chrome, buttonEffectClasses);
  return (
    <div className="relative w-full max-w-md px-5 pb-2 pt-1" data-testid="link-page-featured">
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        onClick={onClick}
        data-testid={`link-page-featured-${link.id}`}
        data-link-id={link.id}
        aria-label={`Featured — ${link.title} — opens in a new tab`}
        className={`group relative flex items-center gap-3 w-full px-4 py-4 ${design.buttonRadius} ${design.buttonFontClasses} transition-all duration-150 ${design.buttonShadow} hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${chromeClass} ${buttonAdaptClass}`}
      >
        <span
          className={`flex-none grid place-items-center w-11 h-11 ${design.buttonRadius} bg-current/15`}
          aria-hidden="true"
        >
          <CategoryIcon category={link.category} />
        </span>
        <span className="flex-1 min-w-0 text-left">
          <span
            className="block text-[9px] font-bold uppercase tracking-[0.18em] opacity-70"
            data-testid="link-page-featured-eyebrow"
          >
            Featured
          </span>
          <span className="block text-base font-bold truncate leading-tight">
            {link.title}
          </span>
        </span>
        <span className="flex-none opacity-60 group-hover:opacity-100 transition-opacity" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 17L17 7M8 7h9v9" />
          </svg>
        </span>
      </a>
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Location View — second view of the Link Page.
 *
 *  Two-view design per the 2026-12-26 directive. Renders as a sibling
 *  absolutely-positioned overlay inside the PhoneFrame so the main
 *  profile view DOM is preserved — no route change, no remount. A
 *  CSS `transform: translateX` + `transition` gives the slide feel.
 *
 *  The map uses Google Maps `output=embed` (no API key) and the
 *  directions button links to `maps/dir/?api=1&destination=lat,lng`.
 *  Both URLs are built in `src/lib/link-page/location.ts` so this
 *  component carries zero URL assembly logic of its own.
 * -------------------------------------------------------------------------- */

function LocationView({
  location,
  theme,
  design,
  open,
  onBack,
}: {
  location: LinkPageLocation;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  open: boolean;
  onBack: () => void;
}) {
  const address = visibleAddressFor(location);
  const embedUrl = googleMapsEmbedUrl(location.lat, location.lng);
  const dirUrl = googleMapsDirectionsUrl(location.lat, location.lng);
  return (
    <section
      data-testid="link-page-location-view"
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      className={[
        'absolute inset-0 z-20 flex flex-col',
        theme.palette.background,
        design.fontBody,
        'transition-transform duration-300 ease-out',
        open ? 'translate-x-0' : 'translate-x-full',
      ].join(' ')}
    >
      <div className="relative w-full flex items-center gap-2 px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={onBack}
          data-testid="link-page-location-back"
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 text-ink-900 text-xs font-semibold shadow-sm hover:bg-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2`}
          aria-label="Back to the profile"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          <span>Back</span>
        </button>
      </div>

      <div className="relative w-full flex-1 min-h-[220px] bg-ink-100">
        {/* `loading="lazy"` so the iframe doesn't fetch Google Maps on page
            mount — only when the Location view is actually opened. */}
        <iframe
          data-testid="link-page-location-map"
          title={`Map centred on ${location.label ?? 'the business location'}`}
          src={embedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="absolute inset-0 w-full h-full border-0"
        />
      </div>

      <div className="relative w-full max-w-md mx-auto px-4 pt-4 pb-6 flex flex-col gap-3">
        <div
          data-testid="link-page-location-card"
          className="w-full rounded-2xl bg-white shadow-xl border border-ink-100 p-4"
        >
          <p className="text-[10px] font-bold uppercase tracking-widest text-orange-600">
            Find us
          </p>
          {location.label && (
            <h3 className="mt-1 text-lg font-black text-ink-900">
              {location.label}
            </h3>
          )}
          {address && (
            <p
              data-testid="link-page-location-address"
              className="mt-2 text-sm text-ink-800 leading-relaxed"
            >
              {address}
            </p>
          )}
          {location.description && (
            <p className="mt-2 text-xs text-ink-600 leading-relaxed">
              {location.description}
            </p>
          )}
          {location.hours && <HoursList hours={location.hours} />}
          {location.hasParking !== null && location.hasParking !== undefined && (
            <p
              data-testid="link-page-location-parking"
              className="mt-3 text-xs text-ink-700"
            >
              <span className="font-semibold">Parking:</span>{' '}
              {location.hasParking ? 'Available' : 'Not available'}
            </p>
          )}
        </div>
        <a
          href={dirUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="link-page-location-directions"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-orange-500 text-white text-sm font-bold uppercase tracking-wider hover:bg-orange-600 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
        >
          <span>Get directions</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17L17 7M8 7h9v9" />
          </svg>
        </a>
      </div>
    </section>
  );
}

const WEEKDAY_LABELS: ReadonlyArray<{ key: keyof WeeklyHours; label: string }> = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

function HoursList({ hours }: { hours: WeeklyHours }) {
  return (
    <ul
      data-testid="link-page-location-hours"
      className="mt-3 flex flex-col gap-0.5 text-xs text-ink-800"
    >
      {WEEKDAY_LABELS.map(({ key, label }) => {
        const d: WeekdayHours = hours[key];
        return (
          <li key={key} className="flex items-center justify-between">
            <span className="font-semibold text-ink-700">{label}</span>
            <span>
              {d.closed ? 'Closed' : `${d.open} – ${d.close}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'N';
}

function buttonClass(
  theme: LinkPageThemeDefinition,
  style: NonNullable<LinkEntry['style']> | LinkPageThemeDesign['defaultButtonStyle'],
  colorOverride: ButtonColorChrome | null,
  effectClasses: string,
): string {
  const chrome = colorOverride
    ? colorOverride[style]
    : themePaletteFor(theme, style);
  return effectClasses ? `${chrome} ${effectClasses}` : chrome;
}

function themePaletteFor(
  theme: LinkPageThemeDefinition,
  style: NonNullable<LinkEntry['style']> | LinkPageThemeDesign['defaultButtonStyle'],
): string {
  switch (style) {
    case 'outlined': return theme.palette.buttonOutlined;
    case 'soft':     return theme.palette.buttonSoft;
    case 'glass':    return theme.palette.buttonGlass;
    case 'filled':
    default:         return theme.palette.buttonFilled;
  }
}

/**
 * Layout-aware link list. All five layouts share the same enabled-link
 * input (data) and the same per-button chrome resolver (presentation),
 * so switching a layout can never mutate a link's URL / title / order.
 *
 * Grid layouts use CSS `grid` with a fixed column count — the owner
 * cannot hand-position tiles, so the grid is always coherent.
 */
function LinkList({
  layout,
  visibleLinks,
  theme,
  design,
  buttonAdaptClass,
  resolveLinkChrome,
  buttonEffectClasses,
  onLinkClick,
}: {
  layout: LinkLayout;
  visibleLinks: readonly LinkEntry[];
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  buttonAdaptClass: string;
  /** Per-link cascade: link.color > page.buttonColor > theme palette. */
  resolveLinkChrome: (link: LinkEntry) => ButtonColorChrome | null;
  buttonEffectClasses: string;
  onLinkClick: (linkId: string) => void;
}) {
  const containerTestId = `link-page-link-list-${layout}`;

  if (visibleLinks.length === 0) {
    return (
      <div
        className="relative w-full max-w-md px-5 pb-4"
        data-testid={containerTestId}
        data-layout={layout}
        role="list"
        aria-label="Links"
      >
        <div className={`${design.buttonRadius} border-2 border-dashed px-4 py-8 text-center ${theme.palette.subtleText} border-current/20`}>
          <p className="text-sm font-semibold">Nothing here yet</p>
          <p className="mt-1 text-xs opacity-80">The owner hasn&apos;t added any links.</p>
        </div>
      </div>
    );
  }

  // Grid-based paid layouts tighten to px-3 so tiles have room inside the
  // phone chassis on mobile (~280px usable). Stack + pill keep px-5.
  const containerBase = 'relative w-full max-w-md pb-4';
  const stackPadding = 'px-5';
  const gridPadding = 'px-3';

  if (layout === 'icon-grid') {
    return (
      <ul
        className={`${containerBase} ${gridPadding} grid grid-cols-3 gap-2`}
        role="list"
        aria-label="Links"
        data-testid={containerTestId}
        data-layout={layout}
      >
        {visibleLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => onLinkClick(link.id)}
              data-testid={`link-page-entry-${link.id}`}
              data-link-id={link.id}
              aria-label={`${link.title} — opens in a new tab`}
              className={`group flex flex-col items-center gap-1 w-full py-2 transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonAdaptClass}`}
            >
              <span
                className={`grid place-items-center w-12 h-12 rounded-full ${design.buttonShadow} ${buttonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)}`}
              >
                <CategoryIcon category={link.category} />
              </span>
              <span className={`text-center text-[10px] font-semibold ${theme.palette.headerText} truncate w-full leading-tight`}>
                {link.title}
              </span>
            </a>
          </li>
        ))}
      </ul>
    );
  }

  if (layout === 'card-grid') {
    return (
      <ul
        className={`${containerBase} ${gridPadding} grid grid-cols-2 gap-2`}
        role="list"
        aria-label="Links"
        data-testid={containerTestId}
        data-layout={layout}
      >
        {visibleLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => onLinkClick(link.id)}
              data-testid={`link-page-entry-${link.id}`}
              data-link-id={link.id}
              aria-label={`${link.title} — opens in a new tab`}
              className={`group aspect-square flex flex-col items-center justify-center gap-1.5 w-full ${cardShapeClass(layout, design.buttonRadius)} ${design.buttonShadow} transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass}`}
            >
              <span className="grid place-items-center w-9 h-9 rounded-full bg-current/10">
                <CategoryIcon category={link.category} />
              </span>
              <span className="text-[10px] font-semibold text-center px-1.5 truncate w-full leading-tight">{link.title}</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }

  if (layout === 'compact') {
    return (
      <ul
        className={`${containerBase} ${gridPadding} grid grid-cols-2 gap-1.5`}
        role="list"
        aria-label="Links"
        data-testid={containerTestId}
        data-layout={layout}
      >
        {visibleLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => onLinkClick(link.id)}
              data-testid={`link-page-entry-${link.id}`}
              data-link-id={link.id}
              aria-label={`${link.title} — opens in a new tab`}
              className={`group flex items-center gap-1.5 w-full px-2 py-1.5 ${design.buttonRadius} ${design.buttonShadow} text-[11px] font-semibold transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass}`}
            >
              <span className="flex-none grid place-items-center w-6 h-6 rounded-full bg-current/10">
                <CategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 truncate">{link.title}</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }

  if (layout === 'pill') {
    return (
      <ul
        className={`${containerBase} ${stackPadding} flex flex-col ${design.linkGap}`}
        role="list"
        aria-label="Links"
        data-testid={containerTestId}
        data-layout={layout}
      >
        {visibleLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => onLinkClick(link.id)}
              data-testid={`link-page-entry-${link.id}`}
              data-link-id={link.id}
              aria-label={`${link.title} — opens in a new tab`}
              className={`group relative flex items-center gap-2.5 w-full px-4 py-2.5 rounded-full ${design.buttonFontClasses} transition-all duration-150 ${design.buttonShadow} hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass}`}
            >
              <span className="flex-none grid place-items-center w-7 h-7 rounded-full bg-current/10">
                <CategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 truncate">{link.title}</span>
              <span className="flex-none opacity-60 group-hover:opacity-100 transition-opacity" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 17L17 7M8 7h9v9" />
                </svg>
              </span>
            </a>
          </li>
        ))}
      </ul>
    );
  }

  // Default: 'stack' — preserved exactly as before so existing e2e + public
  // pages render identically for free-tier owners.
  return (
    <ul
      className={`${containerBase} ${stackPadding} flex flex-col ${design.linkGap}`}
      role="list"
      aria-label="Links"
      data-testid={containerTestId}
      data-layout={layout}
    >
      {visibleLinks.map((link) => (
        <li key={link.id}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={() => onLinkClick(link.id)}
            data-testid={`link-page-entry-${link.id}`}
            data-link-id={link.id}
            aria-label={`${link.title} — opens in a new tab`}
            className={`group relative flex items-center gap-3 w-full ${design.buttonPadding} ${design.buttonRadius} ${design.buttonFontClasses} transition-all duration-150 ${design.buttonShadow} hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current ${buttonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass}`}
          >
            <span className={`flex-none grid place-items-center w-9 h-9 ${design.buttonRadius} bg-current/10`}>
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
  );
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

/* -------------------------------------------------------------------------- *
 *  Wave 1 / Wave 2 public surfaces (2026-12-28)
 * -------------------------------------------------------------------------- */

function sanitiseDigits(s: string): string {
  return s.replace(/[^\d+]/g, '');
}

function buildContactHref(kind: 'phone' | 'email' | 'whatsapp' | 'sms', raw: string): string {
  const v = raw.trim();
  if (kind === 'email') return `mailto:${v}`;
  if (kind === 'whatsapp') return `https://wa.me/${sanitiseDigits(v).replace(/^\+/, '')}`;
  if (kind === 'sms') return `sms:${sanitiseDigits(v)}`;
  return `tel:${sanitiseDigits(v)}`;
}

function ContactActionsRow({
  contacts,
  theme,
  design,
}: {
  contacts: LinkPageContactActions;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
}) {
  const chips: Array<{ kind: 'phone' | 'email' | 'whatsapp' | 'sms'; label: string; value: string }> = [];
  if (contacts.phone) chips.push({ kind: 'phone', label: 'Call', value: contacts.phone });
  if (contacts.whatsapp) chips.push({ kind: 'whatsapp', label: 'WhatsApp', value: contacts.whatsapp });
  if (contacts.email) chips.push({ kind: 'email', label: 'Email', value: contacts.email });
  if (contacts.sms) chips.push({ kind: 'sms', label: 'Text', value: contacts.sms });
  if (chips.length === 0) return null;
  return (
    <div className="relative w-full max-w-md px-5 pt-3">
      <ul className="flex flex-wrap items-center justify-center gap-2" data-testid="link-page-contact-actions">
        {chips.map((c) => (
          <li key={c.kind}>
            <a
              href={buildContactHref(c.kind, c.value)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm ${design.buttonRadius} border ${theme.palette.subtleText} border-current/30 hover:border-current/60 transition-colors`}
              data-testid={`link-page-contact-${c.kind}`}
              aria-label={`${c.label} — ${c.value}`}
            >
              <ContactIcon kind={c.kind} />
              <span>{c.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ContactIcon({ kind }: { kind: 'phone' | 'email' | 'whatsapp' | 'sms' }) {
  const common = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (kind) {
    case 'email':    return (<svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>);
    case 'whatsapp': return (<svg {...common}><path d="M20 12a8 8 0 1 1-3.2-6.4L20 4l-1.1 3.4A8 8 0 0 1 20 12z" /><path d="M9 10c0 3 2 5 5 5l1-1-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z" /></svg>);
    case 'sms':      return (<svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>);
    case 'phone':
    default:         return (<svg {...common}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.2 4.2 2 2 0 0 1 4.2 2h3a2 2 0 0 1 2 1.7l.5 2.4a2 2 0 0 1-.5 1.9L8 9.1a16 16 0 0 0 6 6l1.1-1.2a2 2 0 0 1 1.9-.5l2.4.5a2 2 0 0 1 1.6 2z" /></svg>);
  }
}

function BookingSurface({
  booking,
  theme,
  design,
  buttonAdaptClass,
  buttonEffectClasses,
}: {
  booking: LinkPageBookingAvailability;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  buttonAdaptClass: string;
  buttonEffectClasses: string;
}) {
  const href = booking.bookingUrl ?? null;
  return (
    <div className="relative w-full max-w-md px-5 pt-5" data-testid="link-page-booking">
      <div className={`${design.buttonRadius} border border-current/15 p-4 flex flex-col items-center gap-2`}>
        <div className={`text-xs uppercase tracking-[0.2em] ${theme.palette.subtleText}`}>Book an appointment</div>
        {booking.note && (
          <p className={`text-center text-sm ${theme.palette.subtleText}`}>{booking.note}</p>
        )}
        {booking.leadTimeHours != null && booking.leadTimeHours > 0 && (
          <p className={`text-center text-xs ${theme.palette.subtleText}`}>
            {booking.leadTimeHours}h notice required
          </p>
        )}
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-2 inline-flex items-center gap-2 ${design.buttonPadding} ${design.buttonRadius} ${design.buttonFontClasses} ${design.buttonShadow} ${buttonEffectClasses} ${buttonAdaptClass} ${theme.palette.buttonFilled}`}
            data-testid="link-page-booking-cta"
          >
            Book now
          </a>
        )}
      </div>
    </div>
  );
}

function GallerySurface({
  items,
  theme,
  design,
}: {
  items: readonly LinkPageGalleryItem[];
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
}) {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  return (
    <div className="relative w-full max-w-md px-5 pt-5" data-testid="link-page-gallery">
      <div className={`text-xs uppercase tracking-[0.2em] text-center ${theme.palette.subtleText} mb-2`}>Gallery</div>
      <ul className="flex overflow-x-auto gap-2 snap-x snap-mandatory pb-1">
        {sorted.map((g) => (
          <li key={g.id} className="snap-start flex-none w-32 h-32 relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={g.url}
              alt={g.caption ?? ''}
              loading="lazy"
              className={`w-full h-full object-cover ${design.buttonRadius}`}
              data-testid={`link-page-gallery-${g.id}`}
            />
            {g.caption && (
              <span className={`absolute inset-x-0 bottom-0 text-[10px] px-1.5 py-0.5 ${theme.palette.subtleText} bg-black/40 ${design.buttonRadius}`}>
                {g.caption}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TestimonialsSurface({
  testimonials,
  theme,
  design,
}: {
  testimonials: readonly LinkPageTestimonial[];
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
}) {
  const sorted = [...testimonials].sort((a, b) => a.order - b.order);
  return (
    <div className="relative w-full max-w-md px-5 pt-5" data-testid="link-page-testimonials">
      <div className={`text-xs uppercase tracking-[0.2em] text-center ${theme.palette.subtleText} mb-2`}>What people say</div>
      <ul className="flex flex-col gap-3">
        {sorted.map((t) => (
          <li
            key={t.id}
            className={`${design.buttonRadius} border border-current/15 p-3`}
            data-testid={`link-page-testimonial-${t.id}`}
          >
            <p className={`text-sm italic ${theme.palette.subtleText}`}>&ldquo;{t.quote}&rdquo;</p>
            <p className={`mt-1 text-xs ${theme.palette.subtleText}`}>
              — {t.author}{t.context ? `, ${t.context}` : ''}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EnquirySurface({
  form,
  theme,
  design,
  buttonAdaptClass,
  buttonEffectClasses,
}: {
  form: LinkPageEnquiryForm;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  buttonAdaptClass: string;
  buttonEffectClasses: string;
}) {
  const [msg, setMsg] = useState('');
  const email = form.recipientEmail ?? '';
  const prompt = form.prompt ?? 'Message me';
  const mailto = () => {
    const subject = encodeURIComponent('Enquiry via Link Page');
    const body = encodeURIComponent(msg);
    return `mailto:${email}?subject=${subject}&body=${body}`;
  };
  return (
    <div className="relative w-full max-w-md px-5 pt-5" data-testid="link-page-enquiry">
      <div className={`${design.buttonRadius} border border-current/15 p-4`}>
        <label className={`block text-xs uppercase tracking-[0.2em] ${theme.palette.subtleText} mb-2`}>
          {prompt}
        </label>
        <textarea
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Write your message…"
          className={`w-full ${design.buttonRadius} border border-current/20 bg-transparent p-2 text-sm`}
          data-testid="link-page-enquiry-textarea"
        />
        <a
          href={mailto()}
          aria-disabled={!msg.trim()}
          onClick={(e) => { if (!msg.trim()) e.preventDefault(); }}
          className={`mt-2 inline-flex items-center justify-center w-full ${design.buttonPadding} ${design.buttonRadius} ${design.buttonFontClasses} ${design.buttonShadow} ${buttonEffectClasses} ${buttonAdaptClass} ${theme.palette.buttonFilled} ${!msg.trim() ? 'opacity-50 pointer-events-none' : ''}`}
          data-testid="link-page-enquiry-send"
        >
          Send
        </a>
      </div>
    </div>
  );
}

function EcosystemBadgesRow({
  badges,
  slug,
  theme,
  design,
}: {
  badges: readonly LinkPageEcosystemBadgeId[];
  slug: string;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
}) {
  const resolved = resolveEcosystemBadges(badges)
    .map((id) => {
      const d = getEcosystemBadgeDescriptor(id);
      const url = resolveEcosystemBadgeUrl(id, slug);
      return d && url ? { id, label: d.label, url } : null;
    })
    .filter((x): x is { id: LinkPageEcosystemBadgeId; label: string; url: string } => x !== null);
  if (resolved.length === 0) return null;
  // Touch the sealed catalogue so a future catalogue rename produces a
  // compile error here, not a silent empty row.
  void LINK_PAGE_ECOSYSTEM_BADGES;
  return (
    <div className="relative w-full max-w-md px-5 pt-5" data-testid="link-page-ecosystem">
      <div className={`text-xs uppercase tracking-[0.2em] text-center ${theme.palette.subtleText} mb-2`}>Elsewhere on NEX</div>
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {resolved.map((b) => (
          <li key={b.id}>
            <a
              href={b.url}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm ${design.buttonRadius} border ${theme.palette.subtleText} border-current/30 hover:border-current/60 transition-colors`}
              data-testid={`link-page-ecosystem-${b.id}`}
            >
              {b.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
