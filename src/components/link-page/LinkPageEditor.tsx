'use client';

/**
 * LinkPageEditor — visual designer for the owner's NEX Link Page.
 *
 * Owner directive 2026-12-24: this is an *image-editor-style* surface,
 * not a form. The user's phone is the centrepiece — a realistic phone
 * chassis containing a live rendering of their public Link Page using
 * the same tokens as `LinkPageView`. A vertical toolbar on the right
 * hosts the editing controls, organised into DESIGN · PROFILE · LINKS
 * · LAYOUT accordion sections. Every change — theme, display name,
 * intro, link add/reorder/hide — updates the phone preview instantly.
 *
 * Editor ↔ public parity: the preview inside the phone chassis uses
 * the SAME design tokens as `LinkPageView` (fontBody, headerAlign,
 * buttonRadius, buttonShadow, …). When the owner looks at the preview
 * they are looking at the public page.
 *
 * v5.2 behaviour preserved verbatim:
 *   - Guest-friendly entry; publish routes guests through /claim.
 *   - Single-flight save coordinator + monotonic clientSeq.
 *   - 409 re-seed on stale_write, 404 re-seed on page drop.
 *   - Flush-before-publish, beforeunload nav guard.
 *   - Locked-theme client-side preview; server rejects the save.
 *
 * Testids preserved for the existing e2e suite:
 *   link-page-editor, link-page-status-pill, link-page-publish,
 *   link-page-public-url, link-page-view-live, link-page-unpublish,
 *   link-page-public-url-draft, link-page-public-url-pending,
 *   link-page-display-name, link-page-intro, link-page-description,
 *   link-page-location, link-page-theme-grid, link-page-theme-*,
 *   link-page-link-list, link-page-add-row, link-page-add-title,
 *   link-page-add-url, link-page-add-category, link-page-add-submit,
 *   link-page-add-url-error, link-page-move-up-*, link-page-move-down-*,
 *   link-page-edit-*, link-page-edit-title-*, link-page-edit-url-*,
 *   link-page-edit-category-*, link-page-toggle-*, link-page-delete-*,
 *   link-page-saving, link-page-error, link-page-back.
 */
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LinkEntry, LinkLayout, LinkPage, LinkPageLocation, LocationAddressVisibility, WeeklyHours, LinkPageContactActions, LinkPageBookingAvailability, LinkPageEnquiryForm, LinkPageEcosystemBadgeId, LinkPageProductShowcase, LinkPageProductShowcaseStyle, LinkPageSocialFooter, LinkPageSocialLink, LinkPageSocialPlatform } from '@/lib/link-page/types';
import type { LinkPageProductSnapshot } from '@/lib/link-page/products-shared';
import { PRODUCT_SHOWCASE_MAX } from '@/lib/link-page/products-shared';
import { ProductShowcaseSurface, SocialFooterSurface } from '@/components/link-page/LinkPageView';
import { SOCIAL_PLATFORM_LABELS, SOCIAL_PLATFORM_ORDER, SocialGlyph } from '@/components/link-page/SocialIcons';
import { LINK_PAGE_ECOSYSTEM_BADGES } from '@/lib/link-page/ecosystem';
import type { LinkPageTier, LinkPageThemeDefinition, LinkPageThemeDesign } from '@/lib/link-page/themes';
import {
  LINK_PAGE_THEMES, isThemeAllowed, getThemeDefinition, DEFAULT_DESIGN,
  applyPageDesignOverrides,
  LINK_PAGE_FONT_FAMILY_OPTIONS, LINK_PAGE_FONT_SCALE_OPTIONS,
} from '@/lib/link-page/themes';
import { LINK_LAYOUTS, isLinkLayoutAllowed, resolveLinkLayout, cardShapeClass } from '@/lib/link-page/layouts';
import {
  LINK_PAGE_BUTTON_COLORS,
  LINK_PAGE_BUTTON_EFFECTS,
  LINK_PAGE_BUTTON_ANIMATIONS,
  composeButtonChromeClass,
  getButtonColorChrome,
  getButtonEffectDefinition,
  isButtonEffectAllowed,
  isButtonAnimationAllowed,
  resolveButtonEffect,
  resolveButtonAnimation,
  normaliseButtonShade,
  buttonShadeFilter,
  type ButtonColorChrome,
  type LinkPageButtonColor,
  type LinkPageButtonEffect,
  type LinkPageButtonAnimation,
} from '@/lib/link-page/button-palette';
import { isLocationAllowed } from '@/lib/link-page/location';
import {
  googleMapsApiKey,
  loadGooglePlaces,
  type GooglePlacesClient,
  type PlacePrediction,
} from '@/lib/link-page/google-places';
import { loadLeaflet, OSM_TILE_URL, OSM_ATTRIBUTION, type LeafletLib } from '@/lib/link-page/leaflet-loader';
// Self-hosted Leaflet stylesheet — 2027-01-02 migration off the unpkg
// CDN. The loader previously injected a <link> tag at runtime; that
// path is gone and CSS now ships through the client chunk.
import 'leaflet/dist/leaflet.css';
import { LINK_CATEGORIES, getLinkCategoryDefinition } from '@/lib/link-page/categories';
import type { LinkCategoryId, LinkPageBackground } from '@/lib/link-page/types';
import { validateLinkUrl } from '@/lib/link-page/validation';
import { publicCatalogue, resolveBackground } from '@/lib/link-page/backgrounds/resolve';
import { BACKGROUND_COLLECTIONS, type BackgroundCollection } from '@/lib/link-page/backgrounds/catalogue';
import type { PublicLibraryBackground } from '@/lib/link-page/backgrounds/types';
import PhoneFrame from '@/components/PhoneFrame';
import { UserAvatar } from '@/lib/avatars';

/**
 * Resize an avatar File to a square JPEG data URL. 384×384 at 82% quality
 * keeps the payload well under the 256 KB validator cap while still
 * rendering sharply on retina screens. Client-side only — no upload
 * endpoint, no new storage.
 */
async function fileToAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const target = 384;
  const canvas = document.createElement('canvas');
  canvas.width = target;
  canvas.height = target;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  const scale = Math.max(target / bitmap.width, target / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (target - w) / 2, (target - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Read any File (image OR video) as a raw data URL. Used for the logo
 * video and hero media where we don't re-encode on the client (the
 * browser can't easily transcode video) — the validator caps size
 * instead. Max ~1.2 MB for logo/hero video; images stay resized via
 * `fileToAvatarDataUrl`.
 */
async function fileToDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(new Error('read_failed'));
    r.readAsDataURL(file);
  });
}

interface Props {
  initialPage: LinkPage;
  ownerSlug: string | null;
  ownerTier: LinkPageTier;
  /** v5.2: true when the visitor has not yet claimed a NEX ID. */
  isGuest: boolean;
  /**
   * Catalogue to show inside the Backgrounds panel. Server decides which
   * slice the owner sees:
   *   - default                         → publicCatalogue() (confirmed only)
   *   - NX_LINK_PAGE_BG_PREVIEW_PENDING → ownerPreviewCatalogue() (all rows)
   *
   * This prop MUST NEVER reach the public Link Page. Public rendering uses
   * publicCatalogue() + the default resolver path.
   */
  backgroundCatalogue?: readonly PublicLibraryBackground[];
  /** True when the owner's editor is running in the pending-preview mode. */
  backgroundPreviewActive?: boolean;
  /** Owner directive 2026-12-30 — identity row in the editor header
   *  (avatar + displayName / location + hamburger). Mirrors PageShell's
   *  identity branch so the Link Page editor matches /me and /claim. */
  viewerProfileImage?: string | null;
  viewerDisplayName?: string;
  viewerLocation?: string | null;
  /**
   * Owner directive 2026-12-30 — the owner's own Shop products for the
   * Products panel picker. Server-loaded in /me/link-page/page.tsx and
   * passed in; the editor does not fetch its own product list. Absent
   * / empty = the picker shows the empty-state "No products yet".
   */
  shopProducts?: readonly {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
    image: string | null;
  }[];
}

type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'error'; message: string }
  | { kind: 'saved' };

interface ApiError {
  status: number;
  error: string;
  /** For 409 stale_write — server's current state to re-seed. */
  page?: LinkPage;
  currentSeq?: number | null;
}

async function apiFetch(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = typeof parsed === 'object' && parsed && 'error' in parsed
      ? String((parsed as { error: unknown }).error)
      : `http_${res.status}`;
    const e: ApiError & Error = Object.assign(new Error(err), {
      status: res.status,
      error: err,
      page: (parsed as { page?: LinkPage }).page,
      currentSeq: (parsed as { currentSeq?: number | null }).currentSeq ?? null,
    });
    throw e;
  }
  return parsed;
}

type ToolbarSection = 'design' | 'backgrounds' | 'profile' | 'links' | 'location' | 'advanced';

/** Default background used when a legacy page record lacks the field. */
const DEFAULT_BG_UI: LinkPageBackground = { kind: 'none', ref: null, positionX: 50, positionY: 50 };

export default function LinkPageEditor({
  initialPage,
  ownerSlug,
  ownerTier,
  isGuest,
  backgroundCatalogue,
  backgroundPreviewActive = false,
  viewerProfileImage = null,
  viewerDisplayName = 'NEX Guest',
  viewerLocation = null,
  shopProducts = [],
}: Props) {
  const [page, setPage] = useState<LinkPage>(initialPage);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);
  // Owner directive 2026-12-26 (follow-up): clicking a locked *layout*
  // tile reveals that layout in the live preview so the owner can see
  // what paid unlocks, while the server still rejects the save. Null =
  // no override, use the persisted layout. Allowed picks clear this.
  const [previewLayoutId, setPreviewLayoutId] = useState<LinkLayout | null>(null);
  // Owner directive 2026-12-26: same mechanic for the paid 3D button
  // effects (raised / deep / glow). Clicking a locked effect previews
  // it in the phone + opens the upgrade modal; the save is blocked
  // server-side. Null = no override. Allowed picks clear this.
  const [previewButtonEffectId, setPreviewButtonEffectId] = useState<LinkPageButtonEffect | null>(null);
  // Owner directive 2026-12-30: same preview-on-lock pattern for the
  // new paid button animations (dance / wiggle / shake). Null = no
  // override; use the persisted animation.
  const [previewButtonAnimationId, setPreviewButtonAnimationId] = useState<LinkPageButtonAnimation | null>(null);
  // Owner directive 2026-12-26: clicking a locked theme opens an upgrade
  // modal explaining paid benefits (no watermarks, full Link Page
  // features). Set to the attempted theme so the modal can name it.
  const [upgradeModalFor, setUpgradeModalFor] = useState<LinkPageThemeDefinition | null>(null);
  const [activeSection, setActiveSection] = useState<ToolbarSection>('design');
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [copyFlash, setCopyFlash] = useState<boolean>(false);
  // Client-side signed URL for the most-recently-uploaded personal
  // background. Keyed by uploadRef so a stale url doesn't survive when
  // the owner swaps backgrounds. Null = fall back to palette.
  const [uploadUrlForRef, setUploadUrlForRef] = useState<{ ref: string; url: string } | null>(null);
  // Uncommitted selection shown in the phone preview while the owner
  // browses the library. Null = the committed page.background is live.
  // Apply → persist via patchHeader + clear. Cancel/Remove → clear.
  const [stagedBackground, setStagedBackground] = useState<LinkPageBackground | null>(null);
  // Separate signed-URL carrier for staged uploads so their preview
  // URL doesn't have to be re-derived through the service.
  const [stagedUploadUrl, setStagedUploadUrl] = useState<{ ref: string; url: string } | null>(null);

  // v5.2 §4: monotonic client sequence shared by every mutating request.
  const clientSeqRef = useRef<number>((initialPage.lastClientSeq ?? 0) + 1);
  // Count of in-flight writes — drives the `beforeunload` guard.
  const inflightRef = useRef<number>(0);
  const [pendingWrites, setPendingWrites] = useState(0);

  // On-mount refresh — stale server-rendered HTML + fresh client cookie
  // can disagree; a single GET keeps the client aligned.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await apiFetch('/api/link-page') as { page: LinkPage };
        if (!cancelled) {
          setPage(resp.page);
          clientSeqRef.current = (resp.page.lastClientSeq ?? 0) + 1;
        }
      } catch {
        // Silent — the server shell already rendered a valid page.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Nav guard — warn if unsaved work would be lost.
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (inflightRef.current > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const nextSeq = useCallback((): number => {
    const n = clientSeqRef.current;
    clientSeqRef.current = n + 1;
    return n;
  }, []);

  function flashSaved() {
    setStatus({ kind: 'saved' });
    setTimeout(() => setStatus({ kind: 'idle' }), 1200);
  }

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    inflightRef.current += 1;
    setPendingWrites(inflightRef.current);
    setStatus({ kind: 'busy' });
    try {
      const value = await fn();
      flashSaved();
      return value;
    } catch (e) {
      const err = e as ApiError & Error;
      if (err.status === 409 && err.page) {
        setPage(err.page);
        clientSeqRef.current = (err.page.lastClientSeq ?? 0) + 1;
        setStatus({ kind: 'error', message: 'Changed elsewhere — reloaded latest. Try again.' });
      } else if (err.status === 404) {
        try {
          const resp = await apiFetch('/api/link-page') as { page: LinkPage };
          setPage(resp.page);
          clientSeqRef.current = (resp.page.lastClientSeq ?? 0) + 1;
          setStatus({ kind: 'error', message: 'Draft was reset — please retry.' });
        } catch {
          setStatus({ kind: 'error', message: err.message });
        }
      } else {
        setStatus({ kind: 'error', message: err.message });
      }
      return null;
    } finally {
      inflightRef.current -= 1;
      setPendingWrites(inflightRef.current);
    }
  }

  function withSeq(body: Record<string, unknown>): string {
    return JSON.stringify({ ...body, clientSeq: nextSeq() });
  }

  async function patchHeader(patch: Partial<Record<string, unknown>>) {
    await run(async () => {
      const resp = await apiFetch('/api/link-page', {
        method: 'PATCH',
        body: withSeq(patch),
      }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  async function addLink(input: {
    title: string;
    url: string;
    category: LinkEntry['category'];
    color?: LinkPageButtonColor | null;
    style?: LinkEntry['style'];
  }) {
    return run(async () => {
      const resp = await apiFetch('/api/link-page/links', {
        method: 'POST',
        body: withSeq(input),
      }) as { link: LinkEntry };
      setPage((prev) => ({ ...prev, links: [...prev.links, resp.link] }));
    });
  }

  async function patchLink(linkId: string, patch: Partial<LinkEntry>) {
    await run(async () => {
      const resp = await apiFetch(`/api/link-page/links/${encodeURIComponent(linkId)}`, {
        method: 'PATCH',
        body: withSeq(patch as Record<string, unknown>),
      }) as { link: LinkEntry };
      setPage((prev) => ({
        ...prev,
        links: prev.links.map((l) => (l.id === linkId ? resp.link : l)),
      }));
    });
  }

  async function removeLink(linkId: string) {
    await run(async () => {
      const seq = nextSeq();
      await apiFetch(`/api/link-page/links/${encodeURIComponent(linkId)}?clientSeq=${seq}`, { method: 'DELETE' });
      setPage((prev) => ({
        ...prev,
        // Mirror the server-side auto-clear: if the deleted link was the
        // featured one, drop the dangling reference client-side too.
        featuredLinkId: prev.featuredLinkId === linkId ? null : prev.featuredLinkId,
        links: prev.links
          .filter((l) => l.id !== linkId)
          .map((l, i) => ({ ...l, order: i })),
      }));
    });
  }

  async function reorder(fromIdx: number, toIdx: number) {
    if (toIdx < 0 || toIdx >= page.links.length) return;
    const next = [...page.links];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    const nextIds = next.map((l) => l.id);
    setPage((prev) => ({ ...prev, links: next.map((l, i) => ({ ...l, order: i })) }));
    await run(async () => {
      await apiFetch('/api/link-page/links/reorder', {
        method: 'POST',
        body: withSeq({ order: nextIds }),
      });
    });
  }

  async function flushInflight(): Promise<void> {
    const start = Date.now();
    while (inflightRef.current > 0 && Date.now() - start < 5000) {
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function doPublish() {
    await flushInflight();
    if (isGuest) {
      window.location.href = '/claim?next=' + encodeURIComponent('/me/link-page');
      return;
    }
    if (!ownerSlug) {
      setStatus({ kind: 'error', message: 'Set your NEX username before publishing.' });
      return;
    }
    await run(async () => {
      const resp = await apiFetch('/api/link-page/publish', { method: 'POST', body: JSON.stringify({}) }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  async function doUnpublish() {
    await flushInflight();
    await run(async () => {
      const resp = await apiFetch('/api/link-page/unpublish', { method: 'POST', body: JSON.stringify({}) }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  const publicUrl = ownerSlug ? `/link/${encodeURIComponent(ownerSlug)}` : null;
  const activeThemeId = previewThemeId ?? page.theme.id;
  const previewTheme = getThemeDefinition(activeThemeId);
  // Owner directive 2026-12-26: apply the page's font + size overrides on
  // top of the theme's own tokens so the preview shows exactly what the
  // public page will render after the next save.
  const previewDesign = applyPageDesignOverrides(previewTheme.design ?? DEFAULT_DESIGN, page);
  const visibleLinks = page.links.filter((l) => l.enabled);

  return (
    <div
      data-testid="link-page-editor"
      // Owner directive 2026-12-30: the editor chrome now wears the
      // same NEX theme as /me and /claim — dark wallpaper + scrim
      // instead of a plain light-grey canvas. The phone preview
      // itself is untouched so the live rendering remains honest.
      className="relative min-h-screen"
      style={{
        backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Scrim — matches PageShell's identity-branch overlay so the
          Link Page editor reads as part of the Settings surface. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/55 to-black/80"
      />

      {/* Identity header — owner directive 2026-12-30: the white "Links
          Page" strip is removed; the header now mirrors PageShell's
          identity branch (avatar + displayName / location + round NEX
          Directory hamburger) so the editor matches /me and /claim.
          The row sits directly on the wallpaper scrim — no opaque
          container band. Sticky so the hamburger stays reachable as
          the owner scrolls the controls column. */}
      <header
        className="relative sticky top-0 z-20 flex items-center gap-3 px-4 pb-3 pt-6 max-w-[1600px] mx-auto"
        data-testid="link-page-identity"
      >
        <Link href="/me" className="shrink-0 group" aria-label="Open your NEX account">
          <span className="relative block rounded-full">
            <span aria-hidden className="absolute inset-0 rounded-full nex-heartbeat" />
            <span className="relative block rounded-full ring-2 ring-emerald-400 ring-offset-2 ring-offset-black/40 transition group-hover:ring-emerald-300">
              <UserAvatar
                profileImage={viewerProfileImage}
                displayName={viewerDisplayName}
                size={44}
              />
            </span>
          </span>
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate text-sm font-semibold text-white">
              {viewerDisplayName || 'NEX Guest'}
            </span>
          </div>
          {viewerLocation && (
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-300">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span className="truncate">{viewerLocation}</span>
            </div>
          )}
        </div>
        <Link
          href="/nex-directory"
          aria-label="Open NEX Directory"
          data-testid="link-page-home"
          className="shrink-0 w-10 h-10 grid place-items-center rounded-full bg-black/55 ring-1 ring-brand-500/50 text-white hover:bg-black/75 hover:ring-brand-500 shadow-[0_3px_10px_rgba(255,114,0,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/80 transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16" />
            <path d="M4 12h16" />
            <path d="M4 17h16" />
          </svg>
        </Link>
      </header>

      {/* Heart-beat keyframes for the identity avatar's active ring —
          mirrors the PageShell identity branch so the ring animates
          identically everywhere the header appears. */}
      <style>{`@keyframes nex-heartbeat{
        0%   { box-shadow: 0 0 0 0 rgba(52,211,153,0.70); }
        8%   { box-shadow: 0 0 0 7px rgba(52,211,153,0); }
        16%  { box-shadow: 0 0 0 0 rgba(52,211,153,0.70); }
        24%  { box-shadow: 0 0 0 7px rgba(52,211,153,0); }
        100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); }
      }
      .nex-heartbeat{ animation: nex-heartbeat 1.6s ease-out infinite; }`}</style>

      {/* Publish-state band — always visible when the page is claimed
          or published. Lives above the canvas so its testids
          (`link-page-public-url`, `link-page-public-url-draft`,
          `link-page-public-url-pending`) are never hidden inside a
          tab the e2e suite hasn't activated. `relative` so it paints
          above the absolute wallpaper scrim. */}
      <div className="relative max-w-[1600px] mx-auto px-4 pt-4">
        <PublishStateBand page={page} publicUrl={publicUrl} isGuest={isGuest} />
      </div>

      {/* Studio canvas: centre phone + right toolbar. On smaller screens
          the layout stacks (phone on top, toolbar below). `relative`
          lifts this above the wallpaper scrim. */}
      <div className="relative max-w-[1600px] mx-auto px-4 py-6 lg:grid lg:grid-cols-[1fr_360px] lg:gap-6">

        {/* Phone preview — dominant centre element. Owner directive
            2026-12-30: capped at max-w-[340px] so forceChrome's
            aspect-[9/19.5] no longer runs the preview taller than
            the available viewport on desktop (was 400px → ~867px
            tall). */}
        <div className="flex justify-center lg:sticky lg:top-20 lg:self-start">
          <div className="w-full max-w-[340px]">
            <PhoneFrame
              ariaLabel="Live preview of your NEX Link Page"
              forceChrome
              transparentInner
            >
              <LivePreview
                page={page}
                theme={previewTheme}
                design={previewDesign}
                visibleLinks={visibleLinks}
                stagedBackground={stagedBackground}
                stagedUploadUrl={stagedUploadUrl}
                uploadUrl={uploadUrlForRef && page.background?.ref === uploadUrlForRef.ref ? uploadUrlForRef.url : null}
                allowPendingPreview={backgroundPreviewActive}
                previewLayoutId={previewLayoutId}
                previewButtonEffect={previewButtonEffectId}
                ownerTier={ownerTier}
                shopProducts={shopProducts}
              />
            </PhoneFrame>
          </div>
        </div>

        {/* Right toolbar — sectioned vertical editing panel. Owner
            directive 2026-12-30: orange-rimmed cream card so it
            matches the SectionCard vocabulary used on /me and
            /support. The toolbar sits directly on the wallpaper
            scrim with a soft orange glow for depth. */}
        <aside
          data-testid="link-page-toolbar"
          className="mt-6 lg:mt-0 rounded-2xl bg-stone-50 border-2 border-brand-500/80 shadow-[0_6px_18px_rgba(255,114,0,0.25)] overflow-hidden"
        >
          <ToolbarTabs active={activeSection} onChange={setActiveSection} />

          {/* Owner directive 2026-12-30: px-5 (was p-4) so active rings
              and border highlights on grid tiles (button colour picker,
              layout picker, etc.) sit clearly inside the cream rim
              instead of touching the orange border. */}
          <div className="px-5 py-5">
            {activeSection === 'design' && (
              <DesignPanel
                page={page}
                ownerTier={ownerTier}
                activeThemeId={activeThemeId}
                onPickTheme={(t) => {
                  const locked = !isThemeAllowed(t.id, ownerTier);
                  if (locked) {
                    // Preview the locked theme in the phone so the owner
                    // sees what they would get, then surface the upgrade
                    // CTA. Owner directive 2026-12-26: "when they click
                    // on this they will see pop up container asking them
                    // to upgrade to paid account for no watermarks and
                    // full features of links in bio pages".
                    setPreviewThemeId(t.id);
                    setUpgradeModalFor(t);
                  } else {
                    setPreviewThemeId(null);
                    void patchHeader({ themeId: t.id });
                  }
                }}
                onPickFontFamily={(value) => { void patchHeader({ fontFamily: value }); }}
                onPickFontScale={(value) => { void patchHeader({ fontScale: value }); }}
                previewLayoutId={previewLayoutId}
                onPickLinkLayout={(layout) => {
                  // Allowed pick → clear any preview override and persist.
                  setPreviewLayoutId(null);
                  void patchHeader({ linkLayout: layout });
                }}
                onLockedLayoutAttempt={(layoutId, layoutTier) => {
                  // Owner directive 2026-12-26: show the locked layout on the
                  // live preview so the user can SEE what paid unlocks. Save
                  // is still blocked server-side; the upgrade modal explains
                  // why. Clearing the theme preview avoids a visual conflict.
                  setPreviewThemeId(null);
                  setPreviewLayoutId(layoutId);
                  // Reuse the theme upgrade modal; carry the matching paid
                  // tier through so the CTA names the right plan.
                  const t = LINK_PAGE_THEMES.find((t) => t.tierRequired === layoutTier) ?? LINK_PAGE_THEMES[0];
                  if (t) setUpgradeModalFor(t);
                }}
                previewButtonEffect={previewButtonEffectId}
                onPickButtonColor={(color) => {
                  // Colours are free — PATCH immediately, no preview override.
                  void patchHeader({ buttonColor: color });
                }}
                onPickButtonColorShade={(shade) => {
                  // Brightness shade is free on every tier — persist without
                  // debounce (range input fires on each step; `patchHeader`
                  // is coalesced by v5.2 §4's monotonic client-sequence).
                  void patchHeader({ buttonColorShade: shade });
                }}
                onPickButtonEffect={(effect) => {
                  // Allowed pick → clear any preview override + persist.
                  setPreviewButtonEffectId(null);
                  void patchHeader({ buttonEffect: effect });
                }}
                onLockedEffectAttempt={(effect, effectTier) => {
                  // Preview the locked effect in the phone + open upgrade
                  // modal. Save remains blocked server-side.
                  setPreviewButtonEffectId(effect);
                  const t = LINK_PAGE_THEMES.find((t) => t.tierRequired === effectTier) ?? LINK_PAGE_THEMES[0];
                  if (t) setUpgradeModalFor(t);
                }}
                previewButtonAnimation={previewButtonAnimationId}
                onPickButtonAnimation={(animation) => {
                  setPreviewButtonAnimationId(null);
                  void patchHeader({ buttonAnimation: animation });
                }}
                onLockedAnimationAttempt={(animation, animationTier) => {
                  setPreviewButtonAnimationId(animation);
                  const t = LINK_PAGE_THEMES.find((t) => t.tierRequired === animationTier) ?? LINK_PAGE_THEMES[0];
                  if (t) setUpgradeModalFor(t);
                }}
              />
            )}
            {activeSection === 'backgrounds' && (
              <BackgroundsPanel
                page={page}
                catalogue={backgroundCatalogue ?? publicCatalogue()}
                previewActive={backgroundPreviewActive}
                ownerTier={ownerTier}
                staged={stagedBackground}
                onStage={(bg, uploadUrl) => {
                  setStagedBackground(bg);
                  if (uploadUrl && bg.kind === 'upload' && bg.ref) {
                    setStagedUploadUrl({ ref: bg.ref, url: uploadUrl });
                  } else {
                    setStagedUploadUrl(null);
                  }
                }}
                onApply={async (bg, uploadUrl) => {
                  await patchHeader({ background: bg });
                  if (uploadUrl && bg.kind === 'upload' && bg.ref) {
                    setUploadUrlForRef({ ref: bg.ref, url: uploadUrl });
                  }
                  setStagedBackground(null);
                  setStagedUploadUrl(null);
                }}
                onCancel={() => {
                  setStagedBackground(null);
                  setStagedUploadUrl(null);
                }}
                onUploadComplete={({ ref, url }) => setUploadUrlForRef({ ref, url })}
              />
            )}
            {activeSection === 'profile' && (
              <ProfilePanel
                page={page}
                onPatch={patchHeader}
              />
            )}
            {activeSection === 'links' && (
              <LinksPanel
                page={page}
                onAdd={addLink}
                onPatch={patchLink}
                onRemove={removeLink}
                onReorder={reorder}
                onToggleFeatured={(linkId) => {
                  // Mutually exclusive: starring an un-featured link replaces
                  // whichever (if any) was featured. Starring the currently-
                  // featured link clears it.
                  const next = page.featuredLinkId === linkId ? null : linkId;
                  void patchHeader({ featuredLinkId: next });
                }}
                lockedForLayoutPreview={previewLayoutId !== null}
                onLockedLayoutUpgrade={() => {
                  // Reuse the first paid theme to carry a creator-tier label
                  // through the modal — the modal's content is generic enough
                  // and the owner already saw the paid style in the preview.
                  const t = LINK_PAGE_THEMES.find((t) => t.tierRequired !== 'free') ?? LINK_PAGE_THEMES[0];
                  if (t) setUpgradeModalFor(t);
                }}
              />
            )}
            {activeSection === 'location' && (
              <LocationPanel
                page={page}
                ownerTier={ownerTier}
                onPatch={patchHeader}
                onLockedUpgrade={() => {
                  // Carry the Business tier label through the upgrade modal
                  // — the Location feature requires Business+.
                  const t = LINK_PAGE_THEMES.find((t) => t.tierRequired === 'business')
                    ?? LINK_PAGE_THEMES.find((t) => t.tierRequired !== 'free')
                    ?? LINK_PAGE_THEMES[0];
                  if (t) setUpgradeModalFor(t);
                }}
              />
            )}
            {activeSection === 'advanced' && (
              <AdvancedPanel page={page} onPatch={patchHeader} shopProducts={shopProducts} />
            )}
          </div>
        </aside>
      </div>

      {/* Bottom-of-page primary CTA — owner directive 2026-12-25. */}
      <div className="max-w-[1600px] mx-auto px-4 pb-10 pt-2 flex justify-center">
        <button
          type="button"
          onClick={() => setIsFullScreen(true)}
          data-testid="link-page-create-page"
          className="w-full max-w-sm px-6 py-3 rounded-full bg-brand-500 text-white text-sm font-bold uppercase tracking-wider shadow-md hover:bg-brand-600 active:bg-brand-700 transition-colors"
        >
          Create page
        </button>
      </div>

      {isFullScreen && (
        <FullScreenPagePreview
          page={page}
          theme={previewTheme}
          design={previewDesign}
          visibleLinks={visibleLinks}
          publicUrl={publicUrl}
          isGuest={isGuest}
          copyFlash={copyFlash}
          uploadUrl={uploadUrlForRef && page.background?.ref === uploadUrlForRef.ref ? uploadUrlForRef.url : null}
          allowPendingPreview={backgroundPreviewActive}
          shopProducts={shopProducts}
          onClose={() => setIsFullScreen(false)}
          onCopy={async () => {
            if (!publicUrl) return;
            const absolute = typeof window !== 'undefined'
              ? new URL(publicUrl, window.location.origin).toString()
              : publicUrl;
            try {
              await navigator.clipboard.writeText(absolute);
              setCopyFlash(true);
              setTimeout(() => setCopyFlash(false), 1500);
            } catch { /* clipboard denied — no-op */ }
          }}
          onPublish={doPublish}
          onUnpublish={doUnpublish}
        />
      )}

      {upgradeModalFor && (
        <UpgradeThemeModal
          theme={upgradeModalFor}
          onClose={() => setUpgradeModalFor(null)}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Upgrade modal — surfaced when the owner clicks a locked theme.
 *
 *  Owner directive 2026-12-26: "when they click on this they will see
 *  pop up container asking them to upgrade to paid account for no
 *  watermarks and full features of links in bio pages". The phone
 *  preview still shows the locked theme behind the modal so the owner
 *  sees what they would get on upgrade.
 * -------------------------------------------------------------------------- */

function UpgradeThemeModal({
  theme,
  onClose,
}: {
  theme: LinkPageThemeDefinition;
  onClose: () => void;
}) {
  // Any click outside the card closes the modal; Escape also closes.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tierLabel =
    theme.tierRequired === 'pro' ? 'Pro'
    : theme.tierRequired === 'business' ? 'Business'
    : 'Creator';

  // Reference monthly USD prices from src/lib/billing/catalog.ts
  // (link_page_<tier>_monthly.priceMinor). Mirrored here so the upgrade
  // modal can show the price without pulling the billing module into the
  // client bundle. Keep in sync with the catalogue.
  const tierPriceLabel =
    theme.tierRequired === 'pro' ? '$9.99/mo'
    : theme.tierRequired === 'business' ? '$5.99/mo'
    : '$2.99/mo';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-page-upgrade-title"
      data-testid="link-page-upgrade-modal"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white shadow-xl border border-ink-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5">
          <h3
            id="link-page-upgrade-title"
            className="text-lg font-black text-ink-900 flex items-center gap-2"
          >
            <IconLock />
            {tierLabel} theme locked
          </h3>
          <p
            data-testid="link-page-upgrade-copy"
            className="mt-2 text-xs text-ink-600 leading-snug"
          >
            Unlock all features and remove the Nexapp.id brand.
          </p>
          <div className="mt-5 flex items-center gap-2">
            <Link
              href="/packages"
              data-testid="link-page-upgrade-cta"
              className="flex-1 px-4 py-2.5 rounded-lg bg-brand-500 text-white text-xs font-bold uppercase tracking-wider text-center hover:bg-brand-600 shadow-sm"
            >
              Upgrade — {tierPriceLabel}
            </Link>
            <button
              type="button"
              onClick={onClose}
              data-testid="link-page-upgrade-close"
              className="px-3 py-2.5 rounded-lg border border-ink-200 text-xs font-semibold text-ink-700 hover:bg-ink-50"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Full-screen page preview — the "Create page" takeover.
 *
 *  Shows the owner's finished Link Page edge-to-edge, with a thin top
 *  bar for Back + Copy URL + Publish/Unpublish. Renders the same
 *  LivePreview as the in-editor phone so there is zero visual drift.
 * -------------------------------------------------------------------------- */

function FullScreenPagePreview({
  page,
  theme,
  design,
  visibleLinks,
  publicUrl,
  isGuest,
  copyFlash,
  uploadUrl,
  allowPendingPreview = false,
  shopProducts = [],
  onClose,
  onCopy,
  onPublish,
  onUnpublish,
}: {
  page: LinkPage;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  visibleLinks: readonly LinkEntry[];
  publicUrl: string | null;
  isGuest: boolean;
  copyFlash: boolean;
  uploadUrl: string | null;
  allowPendingPreview?: boolean;
  shopProducts?: readonly {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
    image: string | null;
  }[];
  onClose: () => void;
  onCopy: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  const canCopy = Boolean(publicUrl);
  const [qrOpen, setQrOpen] = useState(false);
  return (
    <div
      data-testid="link-page-fullscreen"
      className="fixed inset-0 z-50 bg-ink-900 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Your Link Page"
    >
      <div className="flex items-center gap-2 px-3 py-2.5 bg-white border-b border-ink-100 shadow-sm">
        <button
          type="button"
          onClick={onClose}
          data-testid="link-page-fullscreen-back"
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold text-brand-700 hover:bg-brand-50"
        >
          ← Back to editor
        </button>
        <div className="flex-1 min-w-0">
          {publicUrl ? (
            <span className="text-[11px] font-mono text-ink-600 truncate block">nex.com{publicUrl}</span>
          ) : (
            <span className="text-[11px] text-ink-500">Preview — publish to get a shareable URL</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          disabled={!canCopy || !page.published}
          data-testid="link-page-fullscreen-qr"
          title={page.published ? 'Show QR code for this Link Page' : 'Publish first to generate a QR'}
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-ink-100 text-ink-800 hover:bg-ink-200 disabled:opacity-40 disabled:hover:bg-ink-100"
        >
          QR
        </button>
        <button
          type="button"
          onClick={onCopy}
          disabled={!canCopy}
          data-testid="link-page-fullscreen-copy"
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-ink-100 text-ink-800 hover:bg-ink-200 disabled:opacity-40 disabled:hover:bg-ink-100"
        >
          {copyFlash ? 'Copied!' : 'Copy URL'}
        </button>
        {page.published ? (
          <button
            type="button"
            onClick={onUnpublish}
            data-testid="link-page-fullscreen-unpublish"
            className="px-2.5 py-1.5 rounded-md text-xs font-semibold border border-ink-300 hover:bg-ink-50"
          >
            Unpublish
          </button>
        ) : (
          <button
            type="button"
            onClick={onPublish}
            data-testid="link-page-fullscreen-publish"
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 shadow-sm"
          >
            {isGuest ? 'Claim & publish' : 'Publish'}
          </button>
        )}
      </div>
      <div className="flex-1 overflow-auto">
        <div className="min-h-full w-full flex items-start justify-center">
          <div className="w-full max-w-md">
            <LivePreview
              page={page}
              theme={theme}
              design={design}
              visibleLinks={visibleLinks}
              uploadUrl={uploadUrl}
              allowPendingPreview={allowPendingPreview}
              shopProducts={shopProducts}
            />
          </div>
        </div>
      </div>
      {qrOpen && publicUrl && page.published && (
        <QrModal publicUrl={publicUrl} onClose={() => setQrOpen(false)} />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  QR modal — shows the Link Page QR for the canonical URL. The SVG is
 *  streamed from the server (`/link/<slug>/qr?format=svg`) so the client
 *  bundle never needs the full `qrcode` library.
 *  Owner directive 2026-12-28: QR is free on every tier; no entitlement
 *  gate, no watermark. Download links force `?download=1` so the browser
 *  attaches the file instead of navigating away.
 * -------------------------------------------------------------------------- */

function QrModal({ publicUrl, onClose }: { publicUrl: string; onClose: () => void }) {
  // `publicUrl` is already a /link/<slug> path. Both inline and download
  // endpoints are simply `${publicUrl}/qr`.
  const svgSrc = `${publicUrl}/qr?format=svg`;
  const pngDownload = `${publicUrl}/qr?format=png&download=1`;
  const svgDownload = `${publicUrl}/qr?format=svg&download=1`;
  const absoluteUrl = typeof window !== 'undefined'
    ? new URL(publicUrl, window.location.origin).toString()
    : publicUrl;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Link Page QR code"
      data-testid="link-page-qr-modal"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink-900/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white shadow-xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Your QR code</h2>
            <p className="text-[11px] text-ink-500 break-all">{absoluteUrl}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="link-page-qr-close"
            aria-label="Close QR"
            className="px-2 py-1 rounded-md text-xs font-semibold text-ink-600 hover:bg-ink-100"
          >
            ✕
          </button>
        </div>
        <div className="aspect-square w-full flex items-center justify-center rounded-lg bg-ink-50 overflow-hidden">
          {/*
            * Server-rendered SVG. An <img> element renders SVG natively
            * and respects CSP without `unsafe-inline`.
            */}
          <img
            src={svgSrc}
            alt="QR code for your NEX Link Page"
            data-testid="link-page-qr-image"
            className="w-full h-full p-4"
          />
        </div>
        <div className="flex gap-2">
          <a
            href={pngDownload}
            download
            data-testid="link-page-qr-download-png"
            className="flex-1 text-center px-3 py-2 rounded-md text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700"
          >
            Download PNG
          </a>
          <a
            href={svgDownload}
            download
            data-testid="link-page-qr-download-svg"
            className="flex-1 text-center px-3 py-2 rounded-md text-xs font-semibold bg-ink-100 text-ink-800 hover:bg-ink-200"
          >
            Download SVG
          </a>
        </div>
        <p className="text-[11px] text-ink-500">
          Scans always land on <span className="font-mono">{absoluteUrl}</span> — the canonical NEX Link Page URL.
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Toolbar section nav
 * -------------------------------------------------------------------------- */

function ToolbarTabs({ active, onChange }: { active: ToolbarSection; onChange: (s: ToolbarSection) => void }) {
  const sections: ReadonlyArray<{ id: ToolbarSection; label: string; icon: React.ReactNode }> = [
    { id: 'design',      label: 'Design',      icon: <IconPalette /> },
    { id: 'backgrounds', label: 'Backgrounds', icon: <IconImage /> },
    { id: 'profile',     label: 'Profile',     icon: <IconUser /> },
    { id: 'links',       label: 'Links',       icon: <IconLink /> },
    { id: 'location',    label: 'Location',    icon: <IconPin /> },
    { id: 'advanced',    label: 'More',        icon: <IconPlus /> },
  ];
  return (
    <div
      role="tablist"
      aria-label="Editor sections"
      // Owner directive 2026-12-30: tab strip sits on the cream
      // toolbar card — active tab lifts to white with a brand-500
      // underline, inactive tabs stay muted on the cream surface.
      className="flex border-b-2 border-brand-500/40 bg-stone-100"
    >
      {sections.map((s) => (
        <button
          key={s.id}
          role="tab"
          type="button"
          aria-selected={active === s.id}
          data-testid={`link-page-tab-${s.id}`}
          onClick={() => onChange(s.id)}
          className={`flex-1 flex flex-col items-center gap-1 py-3 text-[11px] font-semibold border-b-2 -mb-[2px] transition-colors
            ${active === s.id
              ? 'text-brand-700 border-brand-500 bg-white shadow-[inset_0_1px_0_rgba(255,114,0,0.15)]'
              : 'text-ink-500 border-transparent hover:text-brand-600 hover:bg-white/70'}`}
        >
          <span aria-hidden="true">{s.icon}</span>
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Design panel — themes + a note about tokens the owner controls
 * -------------------------------------------------------------------------- */

function DesignPanel({
  page,
  ownerTier,
  activeThemeId,
  onPickTheme,
  onPickFontFamily,
  onPickFontScale,
  onPickLinkLayout,
  onLockedLayoutAttempt,
  previewLayoutId,
  onPickButtonColor,
  onPickButtonColorShade,
  onPickButtonEffect,
  onLockedEffectAttempt,
  previewButtonEffect,
  onPickButtonAnimation,
  onLockedAnimationAttempt,
  previewButtonAnimation,
}: {
  page: LinkPage;
  ownerTier: LinkPageTier;
  activeThemeId: string;
  onPickTheme: (theme: LinkPageThemeDefinition) => void;
  /** null clears the override so the theme's own fontBody wins. */
  onPickFontFamily: (value: NonNullable<LinkPage['fontFamily']> | null) => void;
  /** null clears the override so the theme's own size tokens win. */
  onPickFontScale: (value: NonNullable<LinkPage['fontScale']> | null) => void;
  /** Persist the chosen link button layout. Null = clear override. */
  onPickLinkLayout: (layout: LinkLayout | null) => void;
  /** Called when a free owner clicks a paid layout — shows it in preview + opens upgrade modal. */
  onLockedLayoutAttempt: (layoutId: LinkLayout, layoutTier: LinkPageTier) => void;
  /** Non-null when the user is currently previewing a locked paid layout (not persisted). */
  previewLayoutId: LinkLayout | null;
  /** Persist the chosen button colour. Null = clear override (use theme palette). */
  onPickButtonColor: (color: LinkPageButtonColor | null) => void;
  /** Persist the chosen lighter/darker shade. Null = clear (no adjustment). */
  onPickButtonColorShade: (shade: number | null) => void;
  /** Persist the chosen button effect. Null = clear override (default 'flat'). */
  onPickButtonEffect: (effect: LinkPageButtonEffect | null) => void;
  /** Called when a free owner clicks a paid 3D effect — preview + upgrade modal. */
  onLockedEffectAttempt: (effect: LinkPageButtonEffect, effectTier: LinkPageTier) => void;
  /** Non-null when the user is currently previewing a locked paid effect (not persisted). */
  previewButtonEffect: LinkPageButtonEffect | null;
  /** Persist the chosen button animation. Null = clear (default 'none'). */
  onPickButtonAnimation: (animation: LinkPageButtonAnimation | null) => void;
  /** Called when a free owner clicks a paid animation — preview + upgrade modal. */
  onLockedAnimationAttempt: (animation: LinkPageButtonAnimation, animationTier: LinkPageTier) => void;
  /** Non-null when previewing a locked paid animation. */
  previewButtonAnimation: LinkPageButtonAnimation | null;
}) {
  const activeFamily = page.fontFamily ?? null;
  const activeScale = page.fontScale ?? null;
  return (
    <div>
      {/* Owner directive 2026-12-26 (consolidated): Background colour is
          picked in the Backgrounds panel. Design presets (Minimal /
          Clean / Bold / …) still bundle typography + button shape +
          padding + spacing but are now exposed as a single compact
          dropdown so there's only ONE place to pick a page colour.
          Locked presets keep the upgrade modal flow by routing the
          preview + opening the modal via onPickTheme. */}
      <label className="block" data-testid="link-page-design-preset">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-1">
          Design preset
        </span>
        <select
          value={activeThemeId}
          onChange={(e) => {
            const chosen = LINK_PAGE_THEMES.find((t) => t.id === e.target.value);
            if (chosen) onPickTheme(chosen);
          }}
          aria-label="Design preset"
          className="w-full px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
        >
          {LINK_PAGE_THEMES.map((t) => {
            const locked = !isThemeAllowed(t.id, ownerTier);
            return (
              <option key={t.id} value={t.id}>
                {locked ? '🔒 ' : ''}{t.label}
                {locked ? ` — requires ${t.tierRequired}` : ''}
              </option>
            );
          })}
        </select>
        <span className="mt-1 block text-[10px] text-ink-500 leading-snug">
          Typography, button shape and spacing. Change colour in Backgrounds.
        </span>
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-1">
            Font
          </span>
          <select
            data-testid="link-page-font-family"
            value={activeFamily ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onPickFontFamily(v === '' ? null : (v as NonNullable<LinkPage['fontFamily']>));
            }}
            aria-label="Font family"
            className="w-full px-2 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
          >
            <option value="">Theme</option>
            {LINK_PAGE_FONT_FAMILY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-1">
            Size
          </span>
          <select
            data-testid="link-page-font-scale"
            value={activeScale ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onPickFontScale(v === '' ? null : (v as NonNullable<LinkPage['fontScale']>));
            }}
            aria-label="Font size"
            className="w-full px-2 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
          >
            <option value="">Theme</option>
            {LINK_PAGE_FONT_SCALE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Owner directive 2026-12-26: Link Button Style picker. Free users
          get the 'stack' layout; paid tiers unlock pill/compact/icon-grid/
          card-grid in that progression. Clicking a locked tile opens the
          upgrade modal — the public renderer falls back to 'stack' for
          owners below the required tier so there's zero risk of a lapsed
          page leaking a paid layout. */}
      <div className="mt-4" data-testid="link-page-layout-picker">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-2">
          Link button style
        </span>
        <div className="grid grid-cols-2 gap-2">
          {LINK_LAYOUTS.map((opt) => {
            const allowed = isLinkLayoutAllowed(opt.id, ownerTier);
            // Preview override takes precedence so a free user clicking a
            // locked style sees the tile highlighted while they preview it.
            const effectiveSelected = previewLayoutId ?? page.linkLayout ?? 'stack';
            const active = effectiveSelected === opt.id;
            const previewing = !allowed && previewLayoutId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`link-page-layout-${opt.id}`}
                data-active={active ? 'true' : 'false'}
                data-locked={allowed ? 'false' : 'true'}
                data-previewing={previewing ? 'true' : 'false'}
                onClick={() => {
                  if (!allowed) {
                    onLockedLayoutAttempt(opt.id, opt.tierRequired);
                    return;
                  }
                  onPickLinkLayout(opt.id === 'stack' ? null : opt.id);
                }}
                aria-pressed={active}
                aria-label={`${opt.label}${allowed ? '' : ` — requires ${opt.tierRequired}`}`}
                className={`flex flex-col items-start gap-1.5 p-2 rounded-lg border text-left transition-colors
                  ${active
                    ? 'border-brand-500 bg-brand-500/10'
                    : 'border-ink-200 bg-white hover:bg-ink-50'}
                  ${allowed ? '' : 'opacity-70'}`}
              >
                <LayoutThumb shape={opt.thumbShape} id={opt.id} />
                <span className="block w-full">
                  <span className="flex items-center gap-1 w-full">
                    <span className="flex-1 min-w-0 text-[11px] font-bold text-ink-900 truncate">
                      {opt.label}
                    </span>
                    {!allowed && (
                      <span
                        data-testid={`link-page-layout-lock-${opt.id}`}
                        className="flex-none inline-flex items-center justify-center w-4 h-4 rounded-full bg-brand-500 text-white shadow-sm"
                        aria-hidden="true"
                      >
                        <IconLock size={9} />
                      </span>
                    )}
                  </span>
                  <span className="block text-[9px] text-ink-500 leading-tight">
                    {allowed ? opt.description : `Requires ${opt.tierRequired}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Owner directive 2026-12-30: the Button Colour picker is now a
          compact dropdown listing every colour in the sealed catalogue
          (previously a 5-column swatch grid that pushed its active ring
          against the cream rim). Below the dropdown, a lighter/darker
          scale bar nudges the applied colour via a CSS filter so the
          renderer never has to expand the catalogue to every HSL
          variant. All colour tokens stay free per the sealed pricing
          doctrine ("every colour is available on every tier"). */}
      <div className="mt-4" data-testid="link-page-button-color-picker">
        <label className="block">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-1">
            Button colour
          </span>
          <select
            data-testid="link-page-button-color-select"
            value={page.buttonColor ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onPickButtonColor(v === '' ? null : (v as LinkPageButtonColor));
            }}
            aria-label="Button colour"
            className="w-full px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
          >
            <option value="">Theme default</option>
            {LINK_PAGE_BUTTON_COLORS.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
        {/* Live preview swatch — shows the picked colour tinted by the
            current shade so the owner sees the end result without
            reading the phone preview. */}
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[10px] font-semibold text-ink-600">Preview</span>
          <span
            data-testid="link-page-button-color-swatch"
            className={`inline-block w-8 h-8 rounded-full border border-ink-200 ${
              page.buttonColor
                ? LINK_PAGE_BUTTON_COLORS.find((c) => c.id === page.buttonColor)?.swatch ?? 'bg-ink-200'
                : 'bg-ink-200'
            }`}
            style={
              page.buttonColorShade && page.buttonColorShade !== 0
                ? { filter: `brightness(${(100 + page.buttonColorShade) / 100})` }
                : undefined
            }
            aria-hidden="true"
          />
          <span className="text-[10px] text-ink-500">
            {page.buttonColor
              ? LINK_PAGE_BUTTON_COLORS.find((c) => c.id === page.buttonColor)?.label
              : 'From theme palette'}
          </span>
        </div>
        {/* Lighter / darker scale. Range input stores a signed integer
            in [−50, +50]. A 0 value writes null so legacy pages that
            never touched this field stay null. */}
        <label className="block mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700">
              Shade
            </span>
            <span className="text-[10px] text-ink-500 tabular-nums">
              {page.buttonColorShade && page.buttonColorShade !== 0
                ? (page.buttonColorShade > 0 ? `+${page.buttonColorShade}` : String(page.buttonColorShade))
                : '0'}
            </span>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            value={page.buttonColorShade ?? 0}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10);
              onPickButtonColorShade(Number.isFinite(n) && n !== 0 ? n : null);
            }}
            aria-label="Button colour shade — lighter or darker"
            data-testid="link-page-button-color-shade"
            className="w-full accent-brand-500"
          />
          <div className="flex items-center justify-between text-[10px] text-ink-500 leading-none">
            <span>Darker</span>
            <span>Base</span>
            <span>Lighter</span>
          </div>
        </label>
        <span className="mt-1 block text-[10px] text-ink-500 leading-snug">
          Overrides your theme&apos;s button colour. All colours are free.
        </span>
      </div>

      {/* Owner directive 2026-12-26: Button Effect picker. 'flat' is free;
          raised / deep / glow require Creator+. Clicking a locked tile
          previews the effect on the phone (so the owner SEES what paid
          unlocks) and opens the upgrade modal. Server-side the save is
          rejected with `button_effect_locked`. */}
      <div className="mt-4" data-testid="link-page-button-effect-picker">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-2">
          Button effect
        </span>
        <div className="grid grid-cols-2 gap-2">
          {LINK_PAGE_BUTTON_EFFECTS.map((opt) => {
            const allowed = isButtonEffectAllowed(opt.id, ownerTier);
            // `page.buttonEffect` is the persisted choice. 'flat' (or
            // null) collapses to the default "Flat" tile being active.
            const persisted = page.buttonEffect ?? 'flat';
            const effectiveSelected = previewButtonEffect ?? persisted;
            const active = effectiveSelected === opt.id;
            const previewing = !allowed && previewButtonEffect === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`link-page-button-effect-${opt.id}`}
                data-active={active ? 'true' : 'false'}
                data-locked={allowed ? 'false' : 'true'}
                data-previewing={previewing ? 'true' : 'false'}
                onClick={() => {
                  if (!allowed) {
                    onLockedEffectAttempt(opt.id, opt.tierRequired);
                    return;
                  }
                  onPickButtonEffect(opt.id === 'flat' ? null : opt.id);
                }}
                aria-pressed={active}
                aria-label={`${opt.label}${allowed ? '' : ` — requires ${opt.tierRequired}`}`}
                className={`relative flex flex-col items-start gap-1.5 p-2 rounded-lg border text-left transition-colors
                  ${active
                    ? 'border-brand-500 bg-brand-500/10'
                    : 'border-ink-200 bg-white hover:bg-ink-50'}
                  ${allowed ? '' : 'opacity-70'}`}
              >
                {/* Tile-local preview chip — shows what the effect does. */}
                <span
                  aria-hidden="true"
                  className={`block w-full h-6 rounded-md bg-ink-800 ${opt.classes}`}
                />
                {!allowed && (
                  <span
                    data-testid={`link-page-button-effect-lock-${opt.id}`}
                    className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-500 text-white shadow-sm"
                    aria-hidden="true"
                  >
                    <IconLock size={11} />
                  </span>
                )}
                <span className="block w-full">
                  <span className="block text-[11px] font-bold text-ink-900 truncate">
                    {opt.label}
                  </span>
                  <span className="block text-[9px] text-ink-500 leading-tight">
                    {allowed ? opt.description : `Requires ${opt.tierRequired}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Owner directive 2026-12-30: Button Animation dropdown. Subtle
          animations (float/pulse/bounce) are free; attention-grabbing
          ones (dance/wiggle/shake) require Creator+ and mirror the
          button-effect preview-on-lock pattern — clicking a locked
          option in the dropdown routes through onLockedAnimationAttempt
          so the owner still SEES the motion before the upgrade modal
          fires. */}
      <div className="mt-4" data-testid="link-page-button-animation-picker">
        <label className="block">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-700 mb-1">
            Button animation
          </span>
          <select
            data-testid="link-page-button-animation-select"
            value={(previewButtonAnimation ?? page.buttonAnimation ?? 'none')}
            onChange={(e) => {
              const id = e.target.value as LinkPageButtonAnimation;
              const def = LINK_PAGE_BUTTON_ANIMATIONS.find((a) => a.id === id);
              if (!def) return;
              const allowed = isButtonAnimationAllowed(id, ownerTier);
              if (!allowed) {
                onLockedAnimationAttempt(id, def.tierRequired);
                return;
              }
              onPickButtonAnimation(id === 'none' ? null : id);
            }}
            aria-label="Button animation"
            className="w-full px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
          >
            {LINK_PAGE_BUTTON_ANIMATIONS.map((a) => {
              const allowed = isButtonAnimationAllowed(a.id, ownerTier);
              return (
                <option key={a.id} value={a.id}>
                  {allowed ? '' : '🔒 '}{a.label}
                  {allowed ? '' : ` — requires ${a.tierRequired}`}
                </option>
              );
            })}
          </select>
        </label>
        <span className="mt-1 block text-[10px] text-ink-500 leading-snug">
          Adds subtle motion to every link button. Floating, pulse and bounce
          are free; the others need Creator+.
        </span>
      </div>
    </div>
  );
}

/**
 * Tiny SVG preview thumb — ~56px tall. Deliberately abstract (bars/dots)
 * rather than mocking the real theme so the picker reads as a layout
 * choice, not a theme choice.
 */
function LayoutThumb({ shape, id }: { shape: 'row' | 'two-col' | 'three-col'; id: LinkLayout }) {
  const box = 'rounded-[3px] bg-ink-800/70';
  if (id === 'icon-grid') {
    return (
      <div className="w-full h-12 rounded bg-ink-100 p-1.5 grid grid-cols-3 gap-1 content-center">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className="block aspect-square rounded-full bg-ink-800/70" />
        ))}
      </div>
    );
  }
  if (id === 'card-grid') {
    // Owner directive 2026-12-28: preview geometry must match the published
    // card-grid geometry — Square cards are rendered rounded-none at the
    // output, so the preview tiles are also rounded-none.
    return (
      <div className="w-full h-12 rounded bg-ink-100 p-1.5 grid grid-cols-2 gap-1 content-center">
        {Array.from({ length: 4 }).map((_, i) => (
          <span key={i} className="block aspect-square bg-ink-800/70" />
        ))}
      </div>
    );
  }
  if (id === 'compact') {
    return (
      <div className="w-full h-12 rounded bg-ink-100 p-1.5 grid grid-cols-2 gap-1 content-center">
        {Array.from({ length: 4 }).map((_, i) => (
          <span key={i} className={`block h-2.5 ${box}`} />
        ))}
      </div>
    );
  }
  if (id === 'pill') {
    return (
      <div className="w-full h-12 rounded bg-ink-100 p-1.5 flex flex-col justify-center gap-1">
        {Array.from({ length: 3 }).map((_, i) => (
          <span key={i} className="block h-2.5 rounded-full bg-ink-800/70" />
        ))}
      </div>
    );
  }
  // stack
  return (
    <div className="w-full h-12 rounded bg-ink-100 p-1.5 flex flex-col justify-center gap-1">
      {Array.from({ length: 3 }).map((_, i) => (
        <span key={i} className={`block h-2.5 ${box}`} />
      ))}
    </div>
  );
}


/* -------------------------------------------------------------------------- *
 *  Backgrounds panel — library dropdown + landscape thumbnails + staged
 *  selection with Apply/Cancel/Change/Remove + drag-to-position focal
 *  minimap + My Uploads collection.
 *
 *  Owner directive 2026-12-25: background is a separate concern from
 *  the theme palette and from page content. The panel never writes
 *  `themeId` and never touches `links[]`.
 *
 *  Pending-licence rows are only shown when `previewActive=true`, which
 *  is server-driven from `NX_LINK_PAGE_BG_PREVIEW_PENDING=1`. The public
 *  Link Page never sees pending rows — that gate lives in both the
 *  resolver (default `allowPendingPreview=false`) and in `publicCatalogue()`.
 * -------------------------------------------------------------------------- */

type UploadItem = {
  ref: string;
  url: string;
  width: number;
  height: number;
  mime: string;
  createdAt: string;
};

function BackgroundsPanel({
  page,
  catalogue,
  previewActive,
  ownerTier,
  staged,
  onStage,
  onApply,
  onCancel,
  onUploadComplete,
}: {
  page: LinkPage;
  catalogue: readonly PublicLibraryBackground[];
  previewActive: boolean;
  /** Owner's Link Page tier — used to gate the Pro-only video upload. */
  ownerTier: LinkPageTier;
  /** Current uncommitted selection shown in the phone preview, or null. */
  staged: LinkPageBackground | null;
  /** Stage a selection (no persistence). Phone preview updates immediately. */
  onStage: (bg: LinkPageBackground, uploadUrl?: string | null) => void;
  /** Persist the staged (or supplied) background to the server. */
  onApply: (bg: LinkPageBackground, uploadUrl?: string | null) => Promise<void> | void;
  /** Discard the staged selection — phone preview returns to committed state. */
  onCancel: () => void;
  /** Called when an upload has just been written; feeds a signed URL upward. */
  onUploadComplete?: (payload: { ref: string; url: string }) => void;
}) {
  const committed: LinkPageBackground = page.background ?? DEFAULT_BG_UI;
  // What the user has in front of them in the picker.
  const effective: LinkPageBackground = staged ?? committed;

  // Owner directive 2026-12-26: dropdown opens on business so the owner
  // sees the most workplace-ready images first. Browsers can switch to
  // any other collection, including 'all', via the select above.
  const [collection, setCollection] = useState<BackgroundCollection>('business');
  // Pagination inside a single collection — 10 per page, Prev/Next below
  // the grid. Owner directive 2026-12-26: "the library will show 10 and
  // then have next or previous page to view next backgrounds".
  const PAGE_SIZE = 10;
  const [page1Based, setPage1Based] = useState(1);
  useEffect(() => { setPage1Based(1); }, [collection]);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [videoUploadBusy, setVideoUploadBusy] = useState(false);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Fetch owner's active uploads for the "My Uploads" collection.
  const [uploads, setUploads] = useState<UploadItem[] | null>(null);
  const [uploadsError, setUploadsError] = useState<string | null>(null);

  // Load uploads on mount + whenever a new upload lands so the thumbnail
  // appears in My Uploads immediately.
  const refreshUploads = useCallback(async () => {
    try {
      const res = await fetch('/api/link-page/backgrounds/uploads', {
        credentials: 'same-origin',
      });
      if (!res.ok) {
        if (res.status === 403) {
          setUploadsError('Backgrounds are not enabled in this environment.');
        } else {
          setUploadsError('Could not load your uploads.');
        }
        setUploads([]);
        return;
      }
      const body = await res.json() as { ok: true; items: UploadItem[] };
      setUploadsError(null);
      setUploads(body.items);
    } catch {
      setUploadsError('Could not load your uploads.');
      setUploads([]);
    }
  }, []);

  useEffect(() => { void refreshUploads(); }, [refreshUploads]);

  const uploadsForCurrentView = useMemo(() => uploads ?? [], [uploads]);

  // Filter catalogue by selected collection. "uploads" is handled separately.
  const filteredLibrary = useMemo<PublicLibraryBackground[]>(() => {
    if (collection === 'uploads') return [];
    if (collection === 'all') return [...catalogue];
    // We only have the stripped shape here — filter by the stripped
    // `category` for semantic collections. For ireland/wallpapers we
    // match by id prefix which is a stable contract from the catalogue
    // generator ("ireland-*", "wall-*").
    if (collection === 'ireland') return catalogue.filter((r) => r.id.startsWith('ireland-'));
    if (collection === 'wallpapers') return catalogue.filter((r) => r.id.startsWith('wall-'));
    return catalogue.filter((r) => r.category === collection);
  }, [catalogue, collection]);

  const activeLibraryId = effective.kind === 'library' ? effective.ref : null;
  const activeUploadRef = effective.kind === 'upload' ? effective.ref : null;
  const hasStaged = staged !== null;

  // Owner directive 2026-12-26: no Apply/Cancel/Position controls.
  // A thumbnail click immediately stages for an instant preview and
  // persists to the server in the same gesture.
  async function pickLibrary(row: PublicLibraryBackground) {
    const bg: LinkPageBackground = {
      kind: 'library',
      ref: row.id,
      positionX: 50,
      positionY: 50,
    };
    onStage(bg);
    await onApply(bg, null);
  }

  async function pickUpload(item: UploadItem) {
    const bg: LinkPageBackground = {
      kind: 'upload',
      ref: item.ref,
      positionX: 50,
      positionY: 50,
    };
    onStage(bg, item.url);
    await onApply(bg, item.url);
  }

  async function pickColor(hex6: string) {
    // Six lowercase hex chars, no `#` prefix — matches BG_REF_PATTERN.
    const bg: LinkPageBackground = {
      kind: 'color',
      ref: hex6,
      positionX: 50,
      positionY: 50,
    };
    onStage(bg);
    await onApply(bg, null);
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^video\/(mp4|webm)$/.test(file.type)) {
      setVideoUploadError('Use an MP4 or WebM video up to 15 seconds.');
      return;
    }
    setVideoUploadError(null);
    setVideoUploadBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/link-page/backgrounds/uploads/video', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: 'upload_failed' }));
        const err = typeof body?.error === 'string' ? body.error : 'upload_failed';
        if (err === 'tier_required_pro') {
          setVideoUploadError('Video backgrounds are a Pro tier feature.');
        } else {
          setVideoUploadError(humaniseUploadError(err));
        }
        return;
      }
      const body = await res.json() as { ok: true; uploadRef: string; signedUrl: string | null };
      if (body.signedUrl && onUploadComplete) {
        onUploadComplete({ ref: body.uploadRef, url: body.signedUrl });
      }
      if (body.signedUrl) {
        onStage(
          { kind: 'video-upload', ref: body.uploadRef, positionX: 50, positionY: 50, posterRef: null },
          body.signedUrl,
        );
      }
      setCollection('uploads');
    } catch {
      setVideoUploadError('Could not upload. Try again.');
    } finally {
      setVideoUploadBusy(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setUploadError('Use a PNG, JPEG or WEBP image.');
      return;
    }
    setUploadError(null);
    setUploadBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/link-page/backgrounds/upload', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: 'upload_failed' }));
        const err = typeof body?.error === 'string' ? body.error : 'upload_failed';
        setUploadError(humaniseUploadError(err));
        return;
      }
      const body = await res.json() as { ok: true; uploadRef: string; signedUrl: string | null };
      if (body.signedUrl && onUploadComplete) {
        onUploadComplete({ ref: body.uploadRef, url: body.signedUrl });
      }
      // Stage the new upload (don't auto-apply — the owner opts in via Apply).
      if (body.signedUrl) {
        onStage(
          { kind: 'upload', ref: body.uploadRef, positionX: 50, positionY: 50 },
          body.signedUrl,
        );
      }
      // Refresh My Uploads list.
      await refreshUploads();
      setCollection('uploads');
    } catch {
      setUploadError('Could not upload. Try again.');
    } finally {
      setUploadBusy(false);
    }
  }

  return (
    <div data-testid="link-page-backgrounds-panel">
      <SectionLabel>Background</SectionLabel>
      <p className="text-[11px] text-ink-500 mb-3">
        Pick an image for the space behind your page. Backgrounds stay separate
        from your theme colours and your links.
      </p>

      {previewActive && (
        <div
          data-testid="link-page-bg-preview-banner"
          className="mb-3 rounded-lg border border-brand-500/30 bg-brand-500/10 px-3 py-2"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-brand-700">
            Private preview — pending licences
          </p>
          <p className="mt-0.5 text-[10px] text-brand-700 leading-snug">
            You are viewing the full library in owner-preview mode. These images
            do not appear on public Link Pages until their licences are confirmed.
          </p>
        </div>
      )}

      {/* Collection dropdown */}
      <label className="block mb-3">
        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-700">
          Choose Background Library
        </span>
        <select
          data-testid="link-page-bg-collection-select"
          value={collection}
          onChange={(e) => setCollection(e.target.value as BackgroundCollection)}
          className="mt-1 w-full px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-400"
          aria-label="Choose Background Library"
        >
          {BACKGROUND_COLLECTIONS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>

      {/* Thumbnail grid — landscape cards for library collections. */}
      {collection === 'uploads' ? (
        <MyUploadsGrid
          items={uploadsForCurrentView}
          activeRef={activeUploadRef}
          onPick={pickUpload}
          error={uploadsError}
          loading={uploads === null}
        />
      ) : collection === 'colors' ? (
        <SolidColorGrid
          activeHex={effective.kind === 'color' ? effective.ref : null}
          onPick={pickColor}
        />
      ) : filteredLibrary.length === 0 ? (
        <div
          data-testid="link-page-bg-empty"
          className="rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-4 py-6 text-center"
        >
          <p className="text-[11px] font-semibold text-ink-600">
            {previewActive ? 'No images in this collection yet' : 'Library coming soon'}
          </p>
          <p className="mt-1 text-[10px] text-ink-500 leading-relaxed">
            {previewActive
              ? 'Pick another collection from the dropdown.'
              : 'The curated photo library is being licence-reviewed before it goes public.'}
          </p>
        </div>
      ) : (
        (() => {
          const totalPages = Math.max(1, Math.ceil(filteredLibrary.length / PAGE_SIZE));
          const currentPage = Math.min(page1Based, totalPages);
          const start = (currentPage - 1) * PAGE_SIZE;
          const pageRows = filteredLibrary.slice(start, start + PAGE_SIZE);
          return (
            <>
              <div
                data-testid="link-page-bg-grid"
                className="grid grid-cols-2 gap-2"
              >
                {pageRows.map((row) => {
                  const selected = activeLibraryId === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => { void pickLibrary(row); }}
                      data-testid={`link-page-bg-thumb-${row.id}`}
                      aria-pressed={selected}
                      className={`group relative aspect-[16/10] overflow-hidden rounded-lg ring-2 transition
                        ${selected
                          ? 'ring-brand-500 shadow-md'
                          : 'ring-transparent hover:ring-brand-400'}`}
                      title={row.name}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={row.thumb}
                        alt={row.name}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <span className="absolute left-0 right-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-black/60 to-transparent text-[9px] font-semibold text-white truncate">
                        {row.name}
                      </span>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white text-brand-600 grid place-items-center text-[10px] font-black shadow"
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {totalPages > 1 && (
                <div
                  data-testid="link-page-bg-pager"
                  className="mt-3 flex items-center justify-between"
                >
                  <button
                    type="button"
                    data-testid="link-page-bg-prev"
                    onClick={() => setPage1Based((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="px-3 py-1.5 rounded-lg border border-ink-200 text-[11px] font-semibold text-ink-800 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-ink-50"
                  >
                    ← Previous
                  </button>
                  <span
                    data-testid="link-page-bg-page-indicator"
                    className="text-[10px] font-semibold text-ink-600"
                  >
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    data-testid="link-page-bg-next"
                    onClick={() => setPage1Based((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="px-3 py-1.5 rounded-lg border border-ink-200 text-[11px] font-semibold text-ink-800 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-ink-50"
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          );
        })()
      )}

      {/* Upload affordance — part of My Uploads but always reachable. */}
      <div className="mt-4 rounded-xl border border-ink-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-700">
            Personal upload
          </span>
          {effective.kind === 'upload' && (
            <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600">
              {hasStaged ? 'Staged' : 'Active'}
            </span>
          )}
        </div>
        <p className="mt-1 text-[10px] text-ink-500 leading-relaxed">
          Use your own photo as the background. PNG, JPEG or WEBP, up to 8 MB.
        </p>
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          disabled={uploadBusy}
          data-testid="link-page-bg-upload-trigger"
          className="mt-2 w-full px-3 py-2 rounded-lg bg-brand-500 text-white text-xs font-bold uppercase tracking-wider hover:bg-brand-600 disabled:opacity-60"
        >
          {uploadBusy ? 'Uploading…' : 'Upload photo'}
        </button>
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          data-testid="link-page-bg-upload-input"
          onChange={handleUpload}
        />
        {uploadError && (
          <p data-testid="link-page-bg-upload-error" className="mt-2 text-[10px] font-semibold text-rose-600">
            {uploadError}
          </p>
        )}
      </div>

      {/* Video background — Pro tier only. Owner directive 2026-12-28:
          reverses the 2026-12-25 "no video" seal and authorises paid video
          backgrounds. Non-Pro users see the affordance with a lock badge
          so the upgrade pathway is visible. The actual upload is gated at
          the API route — this UI gate is for UX clarity, not security. */}
      <div className="mt-3 rounded-xl border border-ink-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-700">
            Video background
          </span>
          <span className="text-[9px] font-bold uppercase tracking-widest rounded-full px-2 py-0.5 bg-gradient-to-r from-amber-400 to-brand-500 text-white shadow-sm">
            Pro
          </span>
        </div>
        <p className="mt-1 text-[10px] text-ink-500 leading-relaxed">
          Loop a short MP4 or WebM clip behind your page — up to 15 seconds, 20 MB.
          Plays muted with a poster-image fallback for reduced-motion visitors.
        </p>
        <button
          type="button"
          onClick={() => {
            if (ownerTier !== 'pro') {
              setVideoUploadError('Video backgrounds are a Pro tier feature.');
              return;
            }
            videoInputRef.current?.click();
          }}
          disabled={videoUploadBusy}
          data-testid="link-page-bg-video-upload-trigger"
          data-locked={ownerTier !== 'pro'}
          className={`mt-2 w-full px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider disabled:opacity-60 ${
            ownerTier === 'pro'
              ? 'bg-gradient-to-r from-amber-500 to-brand-600 text-white hover:from-amber-600 hover:to-brand-700'
              : 'bg-ink-100 text-ink-500 border border-dashed border-ink-300 hover:bg-ink-200'
          }`}
        >
          {videoUploadBusy
            ? 'Uploading…'
            : ownerTier === 'pro'
              ? 'Upload video'
              : 'Upgrade to Pro'}
        </button>
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm"
          className="hidden"
          data-testid="link-page-bg-video-upload-input"
          onChange={handleVideoUpload}
        />
        {videoUploadError && (
          <p
            data-testid="link-page-bg-video-upload-error"
            className="mt-2 text-[10px] font-semibold text-rose-600"
          >
            {videoUploadError}
          </p>
        )}
      </div>
    </div>
  );
}

function MyUploadsGrid({
  items,
  activeRef,
  onPick,
  error,
  loading,
}: {
  items: UploadItem[];
  activeRef: string | null;
  onPick: (item: UploadItem) => void;
  error: string | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div
        data-testid="link-page-bg-uploads-loading"
        className="rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-4 py-6 text-center"
      >
        <p className="text-[11px] text-ink-500">Loading your uploads…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div
        data-testid="link-page-bg-uploads-error"
        className="rounded-xl border border-dashed border-rose-200 bg-rose-50/50 px-4 py-6 text-center"
      >
        <p className="text-[11px] font-semibold text-rose-700">{error}</p>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div
        data-testid="link-page-bg-uploads-empty"
        className="rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-4 py-6 text-center"
      >
        <p className="text-[11px] font-semibold text-ink-600">No uploads yet</p>
        <p className="mt-1 text-[10px] text-ink-500 leading-relaxed">
          Use the Upload photo button below to add your first personal background.
        </p>
      </div>
    );
  }
  return (
    <div
      data-testid="link-page-bg-uploads-grid"
      className="grid grid-cols-2 gap-2"
    >
      {items.map((it) => {
        const selected = activeRef === it.ref;
        return (
          <button
            key={it.ref}
            type="button"
            onClick={() => onPick(it)}
            data-testid={`link-page-bg-upload-thumb-${it.ref}`}
            aria-pressed={selected}
            className={`group relative aspect-[16/10] overflow-hidden rounded-lg ring-2 transition
              ${selected
                ? 'ring-brand-500 shadow-md'
                : 'ring-transparent hover:ring-brand-400'}`}
            title="Personal upload"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={it.url}
              alt="Personal upload"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
            {selected && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white text-brand-600 grid place-items-center text-[10px] font-black shadow"
              >
                ✓
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * SolidColorGrid — swatch palette picker for the 'Solid colours'
 * collection. Owner directive 2026-12-26: "we need have more colors
 * to cover all main colors in color chart - we can have previous and
 * back - which will show next colors 9 each slide". No `#` prefix on
 * stored refs — the resolver prepends it at render time. All entries
 * are 6 lowercase hex chars; validator enforces.
 *
 * Layout: 6 pages × 9 swatches (3×3 grid per page). Organised by
 * colour family so visitors can quickly find a tone. Pagination lives
 * inside `SolidColorGrid` as local component state — no persistence.
 */
const SWATCHES_PER_PAGE = 9;
const SOLID_COLOR_SWATCHES: ReadonlyArray<{ hex6: string; label: string }> = [
  // Page 1 — Neutrals (white → black)
  { hex6: 'ffffff', label: 'White' },
  { hex6: 'f8f5ef', label: 'Off-white' },
  { hex6: 'e8ddc0', label: 'Cream' },
  { hex6: 'd6cfc0', label: 'Linen' },
  { hex6: 'c0c5cc', label: 'Silver' },
  { hex6: '94a3b8', label: 'Pebble' },
  { hex6: '334155', label: 'Slate' },
  { hex6: '0b0e1a', label: 'Ink' },
  { hex6: '000000', label: 'Black' },
  // Page 2 — Reds & Pinks
  { hex6: 'dc2626', label: 'Scarlet' },
  { hex6: 'ef4444', label: 'Red' },
  { hex6: 'be123c', label: 'Crimson' },
  { hex6: 'ff4e50', label: 'Rose' },
  { hex6: 'fb7185', label: 'Coral' },
  { hex6: 'f472b6', label: 'Pink' },
  { hex6: 'ec4899', label: 'Hot pink' },
  { hex6: 'd946ef', label: 'Fuchsia' },
  { hex6: 'fecaca', label: 'Blush' },
  // Page 3 — Oranges & Yellows
  { hex6: 'ff7200', label: 'NX orange' },
  { hex6: 'f97316', label: 'Tangerine' },
  { hex6: 'ffc107', label: 'Amber' },
  { hex6: 'fdba74', label: 'Peach' },
  { hex6: 'ffb089', label: 'Apricot' },
  { hex6: 'fde68a', label: 'Butter' },
  { hex6: 'fef08a', label: 'Lemon' },
  { hex6: 'd4a017', label: 'Mustard' },
  { hex6: 'eab308', label: 'Gold' },
  // Page 4 — Greens
  { hex6: 'a7f3d0', label: 'Mint' },
  { hex6: '84cc16', label: 'Lime' },
  { hex6: '22c55e', label: 'Green' },
  { hex6: '10b981', label: 'Emerald' },
  { hex6: '87a96b', label: 'Sage' },
  { hex6: '166534', label: 'Forest' },
  { hex6: '365314', label: 'Olive' },
  { hex6: '14532d', label: 'Pine' },
  { hex6: '4ade80', label: 'Moss' },
  // Page 5 — Teals & Blues
  { hex6: '1fb6a8', label: 'Teal' },
  { hex6: '0e7490', label: 'Deep teal' },
  { hex6: '06b6d4', label: 'Cyan' },
  { hex6: '67e8f9', label: 'Aqua' },
  { hex6: '60a5fa', label: 'Sky' },
  { hex6: '1d4ed8', label: 'Blue' },
  { hex6: '2563eb', label: 'Royal' },
  { hex6: '1e40af', label: 'Cobalt' },
  { hex6: '0c1b4d', label: 'Navy' },
  // Page 6 — Purples & Browns
  { hex6: 'c4b5fd', label: 'Lavender' },
  { hex6: 'a855f7', label: 'Purple' },
  { hex6: '8b5cf6', label: 'Violet' },
  { hex6: '701a75', label: 'Plum' },
  { hex6: '6366f1', label: 'Indigo' },
  { hex6: 'd2b48c', label: 'Tan' },
  { hex6: '713f12', label: 'Bronze' },
  { hex6: '78350f', label: 'Mocha' },
  { hex6: '451a03', label: 'Chocolate' },
];

function SolidColorGrid({
  activeHex,
  onPick,
}: {
  activeHex: string | null;
  onPick: (hex6: string) => void | Promise<void>;
}) {
  // Owner directive 2026-12-26: each swatch is a round button showing
  // the page colour, with the colour name printed underneath. 9 per
  // page (3×3) with Prev/Next pagination; a "Background Colors"
  // header sits above the grid.
  const pageCount = Math.max(1, Math.ceil(SOLID_COLOR_SWATCHES.length / SWATCHES_PER_PAGE));
  // Seed the current page from the active swatch so the selected
  // colour is always visible when the picker opens. Falls through to
  // page 0 (neutrals) when nothing is selected or the ref is not in
  // the swatch catalogue.
  const initialPage = (() => {
    if (!activeHex) return 0;
    const idx = SOLID_COLOR_SWATCHES.findIndex((s) => s.hex6 === activeHex);
    return idx >= 0 ? Math.floor(idx / SWATCHES_PER_PAGE) : 0;
  })();
  const [page, setPage] = useState(initialPage);
  const start = page * SWATCHES_PER_PAGE;
  const visible = SOLID_COLOR_SWATCHES.slice(start, start + SWATCHES_PER_PAGE);
  const atStart = page === 0;
  const atEnd = page >= pageCount - 1;
  return (
    <div data-testid="link-page-bg-colors">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-ink-700">
          Background Colors
        </h4>
        <span className="text-[10px] font-semibold text-ink-500">
          {page + 1} / {pageCount}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {visible.map((s) => {
          const selected = activeHex === s.hex6;
          return (
            <button
              key={s.hex6}
              type="button"
              onClick={() => { void onPick(s.hex6); }}
              data-testid={`link-page-bg-color-${s.hex6}`}
              aria-pressed={selected}
              title={s.label}
              className="group flex flex-col items-center gap-1 focus:outline-none"
            >
              <span
                aria-hidden="true"
                className={`relative block w-12 h-12 rounded-full ring-1 transition
                  ${selected
                    ? 'ring-2 ring-brand-500 shadow-md'
                    : 'ring-ink-200 group-hover:ring-brand-400'}`}
                style={{ backgroundColor: `#${s.hex6}` }}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white text-brand-600 grid place-items-center text-[8px] font-black shadow"
                  >
                    ✓
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-semibold leading-tight text-center truncate max-w-full
                  ${selected ? 'text-brand-700' : 'text-ink-700 group-hover:text-ink-900'}`}
              >
                {s.label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={atStart}
          data-testid="link-page-bg-colors-prev"
          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-brand-400"
        >
          ← Previous
        </button>
        <button
          type="button"
          onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          disabled={atEnd}
          data-testid="link-page-bg-colors-next"
          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-brand-400"
        >
          Next →
        </button>
      </div>
    </div>
  );
}

function humaniseUploadError(code: string): string {
  switch (code) {
    case 'background_feature_disabled': return 'Backgrounds are not enabled in this environment.';
    case 'rate_limited':                return 'Too many uploads — try again in a few minutes.';
    case 'bytes_empty':                 return 'That file is empty.';
    case 'bytes_too_large':             return 'That image is larger than 8 MB.';
    case 'mime_not_allowed':            return 'Use a PNG, JPEG or WEBP image.';
    case 'magic_mismatch':              return 'That file doesn’t look like a real image.';
    case 'dimensions_unreadable':       return 'Could not read that image.';
    case 'dimensions_too_small':        return 'Image must be at least 600×600.';
    case 'dimensions_too_large':        return 'Image dimensions are too large.';
    case 'storage_write_failed':        return 'Could not save the image. Try again.';
    default:                            return 'Upload failed.';
  }
}

/* -------------------------------------------------------------------------- *
 *  Profile panel — display name, intro, description, location, avatar URL
 * -------------------------------------------------------------------------- */

function ProfilePanel({
  page,
  onPatch,
}: {
  page: LinkPage;
  onPatch: (patch: Partial<Record<string, unknown>>) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLInputElement | null>(null);
  const heroFileRef = useRef<HTMLInputElement | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [heroBusy, setHeroBusy] = useState(false);

  const logoKind = page.logoKind ?? 'image';
  const hero = page.hero ?? { kind: 'none' as const, src: null, showName: true };

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setAvatarError('Use a PNG, JPEG or WEBP image.');
      return;
    }
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      await onPatch({ avatarOverride: dataUrl, logoKind: 'image' });
    } catch {
      setAvatarError('Could not read that image. Try another.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onPickLogoVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^video\/(mp4|webm)$/.test(file.type)) {
      setAvatarError('Use an MP4 or WEBM video.');
      return;
    }
    // Cap at ~900 KB raw so the data URL (~4/3 expansion) stays within
    // the 1.2 MB validator cap.
    if (file.size > 900_000) {
      setAvatarError('Video must be under 900 KB (keep it short — a few seconds).');
      return;
    }
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      await onPatch({ avatarOverride: dataUrl, logoKind: 'video' });
    } catch {
      setAvatarError('Could not read that video. Try another.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onPickHero(kind: 'image' | 'video', e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (kind === 'image' && !/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setHeroError('Use a PNG, JPEG or WEBP image.');
      return;
    }
    if (kind === 'video' && !/^video\/(mp4|webm)$/.test(file.type)) {
      setHeroError('Use an MP4 or WEBM video.');
      return;
    }
    if (file.size > 900_000) {
      setHeroError('Keep the hero media under 900 KB.');
      return;
    }
    setHeroError(null);
    setHeroBusy(true);
    try {
      const dataUrl = kind === 'image' ? await fileToDataUrl(file) : await fileToDataUrl(file);
      await onPatch({ hero: { kind, src: dataUrl, showName: hero.showName } });
    } catch {
      setHeroError('Could not read that file. Try another.');
    } finally {
      setHeroBusy(false);
    }
  }

  return (
    <div>
      <SectionLabel>Profile</SectionLabel>

      {/* Avatar uploader */}
      <div className="flex items-center gap-3 mb-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          data-testid="link-page-avatar-upload-trigger"
          aria-label="Upload a profile photo"
          className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-dashed border-ink-300 bg-ink-50 hover:border-brand-400 hover:bg-brand-50 grid place-items-center text-ink-500"
        >
          {page.avatarOverride ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={page.avatarOverride} alt="" className="w-full h-full object-cover" />
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          )}
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-ink-800">Profile photo</p>
          <p className="text-[10px] text-ink-500 leading-snug">
            Tap the circle to upload a logo or photo from your phone.
          </p>
          {page.avatarOverride && (
            <button
              type="button"
              onClick={() => onPatch({ avatarOverride: null })}
              data-testid="link-page-avatar-remove"
              className="mt-1 text-[10px] font-semibold text-rose-600"
            >
              Remove photo
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={onPickFile}
          data-testid="link-page-avatar-file"
          className="hidden"
        />
        <input
          ref={videoRef}
          type="file"
          accept="video/mp4,video/webm"
          onChange={onPickLogoVideo}
          data-testid="link-page-logo-video-file"
          className="hidden"
        />
      </div>

      {/* Owner directive 2026-12-30: logo-area can be an image OR a short
          video loop. The toggle picks the kind; the "Replace" button
          then opens the matching file picker. */}
      <div className="flex items-center gap-2 mb-2" data-testid="link-page-logo-kind">
        <span className="text-[10px] font-semibold text-ink-700 uppercase tracking-wider">Logo</span>
        <button
          type="button"
          onClick={() => onPatch({ logoKind: 'image' })}
          data-testid="link-page-logo-kind-image"
          aria-pressed={logoKind === 'image'}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${logoKind === 'image' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'}`}
        >
          Image
        </button>
        <button
          type="button"
          onClick={() => videoRef.current?.click()}
          data-testid="link-page-logo-kind-video"
          aria-pressed={logoKind === 'video'}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${logoKind === 'video' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'}`}
        >
          Video
        </button>
      </div>
      {avatarBusy && <p className="text-[10px] text-ink-500 mb-2">Processing photo…</p>}
      {avatarError && <p className="text-[10px] text-rose-600 mb-2" data-testid="link-page-avatar-error">{avatarError}</p>}

      <TextField
        label="Display name"
        value={page.displayName}
        onCommit={(v) => onPatch({ displayName: v })}
        testId="link-page-display-name"
        placeholder="e.g. Nex Guest"
      />
      <TextField
        label="Short description (intro, max 160)"
        value={page.intro ?? ''}
        onCommit={(v) => onPatch({ intro: v })}
        testId="link-page-intro"
        multiline
        placeholder="e.g. Photographer & designer sharing links below"
      />
      <TextField
        label="Long description (max 800)"
        value={page.description ?? ''}
        onCommit={(v) => onPatch({ description: v })}
        testId="link-page-description"
        multiline
        placeholder="e.g. A longer bio that appears below your links — who you are, what you do, how to reach you"
      />
      <TextField
        label="Location label (optional)"
        value={page.locationLabel ?? ''}
        onCommit={(v) => onPatch({ locationLabel: v })}
        testId="link-page-location"
        placeholder="e.g. Bali, Indonesia"
      />

      {/* Owner directive 2026-12-30: optional hero band at the very top
          of the public page. Owner can pick none / image / video and
          toggle whether the display name is overlaid on the band. */}
      <div className="mt-5 pt-4 border-t border-ink-100" data-testid="link-page-hero">
        <p className="text-[10px] font-semibold text-ink-700 uppercase tracking-wider mb-1.5">
          Top banner
        </p>
        <p className="text-[10px] text-ink-500 leading-snug mb-2">
          Shows above your photo. Pick an image or a short video — leave off to keep the page clean.
        </p>
        <div className="flex items-center gap-2 mb-2">
          <button
            type="button"
            onClick={() => onPatch({ hero: { kind: 'none', src: null, showName: hero.showName } })}
            data-testid="link-page-hero-kind-none"
            aria-pressed={hero.kind === 'none'}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${hero.kind === 'none' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'}`}
          >
            None
          </button>
          <button
            type="button"
            onClick={() => heroFileRef.current?.click()}
            data-testid="link-page-hero-kind-image"
            aria-pressed={hero.kind === 'image'}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${hero.kind === 'image' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'}`}
          >
            Image
          </button>
          <button
            type="button"
            onClick={() => {
              const el = document.querySelector<HTMLInputElement>('[data-testid="link-page-hero-video-file"]');
              el?.click();
            }}
            data-testid="link-page-hero-kind-video"
            aria-pressed={hero.kind === 'video'}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${hero.kind === 'video' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'}`}
          >
            Video
          </button>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-ink-700">
          <input
            type="checkbox"
            checked={hero.showName}
            onChange={(e) => onPatch({ hero: { kind: hero.kind, src: hero.src, showName: e.target.checked } })}
            data-testid="link-page-hero-showname"
          />
          Show my name on the banner
        </label>
        <input
          ref={heroFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => onPickHero('image', e)}
          data-testid="link-page-hero-image-file"
          className="hidden"
        />
        <input
          type="file"
          accept="video/mp4,video/webm"
          onChange={(e) => onPickHero('video', e)}
          data-testid="link-page-hero-video-file"
          className="hidden"
        />
        {heroBusy && <p className="text-[10px] text-ink-500 mt-1">Processing hero…</p>}
        {heroError && <p className="text-[10px] text-rose-600 mt-1" data-testid="link-page-hero-error">{heroError}</p>}
        {hero.src && hero.kind !== 'none' && (
          <button
            type="button"
            onClick={() => onPatch({ hero: { kind: 'none', src: null, showName: hero.showName } })}
            data-testid="link-page-hero-remove"
            className="mt-1 text-[10px] font-semibold text-rose-600"
          >
            Remove banner
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * PublishStateBand — the always-visible banner showing the public URL
 * state. One of three variants always renders:
 *  - `link-page-public-url`         when published AND slug present
 *  - `link-page-public-url-draft`   when slug present but not published
 *  - `link-page-public-url-pending` when no slug (guest or no username)
 *
 * Hoisted out of the Profile tab in 2026-12-24 so the e2e suite can
 * find these testids without having to click the Profile tab first.
 */
function PublishStateBand({
  page,
  publicUrl,
  isGuest,
}: {
  page: LinkPage;
  publicUrl: string | null;
  isGuest: boolean;
}) {
  if (publicUrl) {
    if (page.published) {
      return (
        <a
          href={publicUrl}
          target="_blank"
          rel="noreferrer"
          data-testid="link-page-public-url"
          className="flex items-center justify-between gap-2 w-full px-3.5 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
        >
          <span className="flex-1 min-w-0 text-xs font-semibold truncate">
            Live at <span className="font-mono">nex.com{publicUrl}</span>
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17L17 7M8 7h9v9" />
          </svg>
        </a>
      );
    }
    return (
      <div
        data-testid="link-page-public-url-draft"
        className="w-full px-3.5 py-2.5 rounded-lg border border-dashed border-ink-200 bg-ink-50 text-ink-600"
      >
        <span className="text-[10px] font-semibold uppercase tracking-wider mr-2">Not published yet</span>
        <span className="text-xs">
          Press <span className="font-semibold text-ink-800">Publish</span> to make your page live at{' '}
          <span className="font-mono text-ink-800">nex.com{publicUrl}</span>.
        </span>
      </div>
    );
  }
  // Owner directive 2026-12-24: no pending banner — guests should be
  // free to design without being nagged about claim. The full-screen
  // "Create page" view handles claim routing when the user is ready.
  void isGuest;
  return null;
}

/* -------------------------------------------------------------------------- *
 *  Location panel — paid Business+ feature (2026-12-26 directive)
 *
 *  Single primary location per page in v1. Owner enters lat/lng + address
 *  + optional label/description/hours + chooses printed-address visibility
 *  + flips an enable/disable toggle. A preview iframe uses the Google
 *  Maps `output=embed` URL (no API key) so the owner can confirm the pin
 *  is actually on the right building before enabling. No JS Maps SDK is
 *  loaded — the only Google asset is the embed iframe.
 *
 *  Below-tier owners (Free / Creator) see a locked overlay and the
 *  single "Upgrade" CTA. The editor never sends a `primaryLocation`
 *  patch on their behalf — the API would reject it with 403 anyway.
 * -------------------------------------------------------------------------- */

function DEFAULT_WEEKLY_HOURS(): WeeklyHours {
  const open: WeeklyHours['mon'] = { closed: false, open: '09:00', close: '17:00' };
  return {
    mon: open, tue: open, wed: open, thu: open, fri: open,
    sat: { closed: true },
    sun: { closed: true },
  };
}

/**
 * LocationPinMap — interactive pin placement on a free OSM map.
 *
 * Renders an OpenStreetMap-tile Leaflet map (loaded from CDN, no npm
 * install) with a draggable marker. The owner can drag the pin OR
 * click anywhere on the map to move it there. Either interaction
 * counts as explicit visual confirmation — the parent flips
 * `pinConfirmed` to true via `onPinMove`.
 *
 * If no coordinates are set yet, the map shows a world view and the
 * owner can click anywhere to drop the first pin. If Leaflet fails to
 * load (offline, CSP blocks CDN), a fallback helper message appears so
 * the owner isn't left with a silent empty box.
 */
function LocationPinMap({
  lat,
  lng,
  pinConfirmed,
  onPinMove,
  onConfirmHere,
}: {
  lat: number | null;
  lng: number | null;
  pinConfirmed: boolean;
  onPinMove: (lat: number, lng: number) => void;
  onConfirmHere: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Holds internal Leaflet instances across renders.
  const mapRef = useRef<ReturnType<LeafletLib['map']> | null>(null);
  const markerRef = useRef<ReturnType<LeafletLib['marker']> | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  // Keep the latest onPinMove reference available to Leaflet handlers
  // registered once at mount.
  const onPinMoveRef = useRef(onPinMove);
  useEffect(() => { onPinMoveRef.current = onPinMove; }, [onPinMove]);

  // One-time Leaflet initialisation when the container is mounted.
  useEffect(() => {
    let cancelled = false;
    void loadLeaflet().then((L) => {
      if (cancelled || !L || !containerRef.current) {
        if (!cancelled && !L) setStatus('unavailable');
        return;
      }
      const centre: [number, number] = lat !== null && lng !== null
        ? [lat, lng]
        : [0, 20];
      const zoom = lat !== null && lng !== null ? 16 : 2;
      const map = L.map(containerRef.current, { zoomControl: true }).setView(centre, zoom);
      L.tileLayer(OSM_TILE_URL, {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION,
      }).addTo(map);
      map.on('click', (e) => {
        const { lat: cLat, lng: cLng } = e.latlng;
        if (markerRef.current) {
          markerRef.current.setLatLng({ lat: cLat, lng: cLng });
        } else {
          const marker = L.marker([cLat, cLng], { draggable: true, title: 'Business pin' }).addTo(map);
          marker.on('dragend', () => {
            const ll = marker.getLatLng();
            onPinMoveRef.current(ll.lat, ll.lng);
          });
          markerRef.current = marker;
        }
        onPinMoveRef.current(cLat, cLng);
      });
      if (lat !== null && lng !== null) {
        const marker = L.marker([lat, lng], { draggable: true, title: 'Business pin' }).addTo(map);
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          onPinMoveRef.current(ll.lat, ll.lng);
        });
        markerRef.current = marker;
      }
      mapRef.current = map;
      setStatus('ready');
      // Force layout recompute — common Leaflet gotcha when the container
      // is inside a collapsed section at mount.
      setTimeout(() => { if (!cancelled) map.invalidateSize(); }, 50);
    });
    return () => {
      cancelled = true;
      if (markerRef.current) { markerRef.current.remove(); markerRef.current = null; }
      if (mapRef.current)    { mapRef.current.remove();    mapRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-once
  }, []);

  // Sync external coord changes (autocomplete pick, "Set my location")
  // onto the existing marker / map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === null || lng === null) return;
    map.setView([lat, lng], 16);
    if (markerRef.current) {
      markerRef.current.setLatLng({ lat, lng });
    }
  }, [lat, lng]);

  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-semibold text-ink-800">
        Drag the pin — or click the map — to set the exact spot
      </p>
      <div className="relative w-full aspect-[4/3] rounded-md overflow-hidden border border-ink-200 bg-ink-50">
        <div
          ref={containerRef}
          data-testid="link-page-location-pin-map"
          data-status={status}
          className="absolute inset-0"
        />
        {status === 'unavailable' && (
          <div
            data-testid="link-page-location-pin-map-unavailable"
            className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-ink-700 bg-white"
          >
            The map could not load. Check your connection, then use the
            address field or “Set my location” — you can still save once
            coordinates are set.
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={onConfirmHere}
          disabled={lat === null || lng === null}
          data-testid="link-page-location-confirm-pin"
          data-confirmed={pinConfirmed ? 'true' : 'false'}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-60 ${
            pinConfirmed
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-brand-500 text-white hover:bg-brand-600'
          }`}
        >
          {pinConfirmed ? 'Pin confirmed ✓' : 'Confirm pin here'}
        </button>
        {!pinConfirmed && lat !== null && lng !== null && (
          <span className="text-[11px] text-ink-500">
            Review the pin, then confirm.
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * AddressSearch — address input backed by Google Places Autocomplete
 * when an API key is provisioned, otherwise a plain text field.
 *
 * Owner directive 2026-12-26 (follow-up): "text field where google will
 * auto suggest 3 drop down". We cap the predictions at 3 regardless of
 * what the SDK returns. Session tokens group predict → details into a
 * single Google billing session.
 */
function AddressSearch({
  address,
  onAddressChange,
  onPickPrediction,
  places,
  placesReady,
  placesKeyPresent,
}: {
  address: string;
  onAddressChange: (next: string) => void;
  onPickPrediction: (formattedAddress: string, coords: { lat: number; lng: number }) => void;
  places: GooglePlacesClient | null;
  placesReady: boolean;
  placesKeyPresent: boolean;
}) {
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [showList, setShowList] = useState<boolean>(false);
  const sessionTokenRef = useRef<unknown>(null);
  const seqRef = useRef<number>(0);

  // Debounced predict on address change.
  useEffect(() => {
    if (!places) {
      setPredictions([]);
      return;
    }
    const q = address.trim();
    if (q.length < 2) {
      setPredictions([]);
      return;
    }
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = places.newSessionToken();
    }
    const mySeq = ++seqRef.current;
    const timer = window.setTimeout(async () => {
      const res = await places.predict(q, {
        sessionToken: sessionTokenRef.current,
        limit: 3,
      });
      // Discard stale responses — user typed faster than we fetched.
      if (mySeq !== seqRef.current) return;
      setPredictions(res);
      setShowList(res.length > 0);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [address, places]);

  async function pick(p: PlacePrediction) {
    if (!places) return;
    const details = await places.details(p.place_id, {
      sessionToken: sessionTokenRef.current,
    });
    // A session ends when getDetails is called with it — start fresh.
    sessionTokenRef.current = null;
    setShowList(false);
    setPredictions([]);
    if (!details) {
      // Fall back to the prediction text even if details failed.
      onAddressChange(p.description);
      return;
    }
    onPickPrediction(details.formatted_address ?? p.description, {
      lat: details.lat,
      lng: details.lng,
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="location-address" className="text-xs font-semibold text-ink-800">
        Address
      </label>
      <div className="relative">
        <input
          id="location-address"
          type="text"
          value={address}
          onChange={(e) => {
            onAddressChange(e.target.value);
            setShowList(true);
          }}
          onFocus={() => setShowList(predictions.length > 0)}
          onBlur={() => {
            // Delay so a click on the suggestion registers before the
            // list is hidden.
            window.setTimeout(() => setShowList(false), 120);
          }}
          placeholder={places
            ? 'Start typing your business address…'
            : 'Enter the business address'}
          autoComplete="off"
          data-testid="link-page-location-address"
          className="w-full rounded-md border border-ink-200 bg-white text-ink-900 placeholder-ink-400 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
        {showList && predictions.length > 0 && (
          <ul
            data-testid="link-page-location-address-suggestions"
            role="listbox"
            className="absolute z-20 mt-1 w-full rounded-md border border-ink-200 bg-white shadow-lg overflow-hidden"
          >
            {predictions.map((p) => (
              <li key={p.place_id}>
                <button
                  type="button"
                  data-testid={`link-page-location-address-option-${p.place_id}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(p)}
                  className="w-full text-left px-2.5 py-2 text-xs text-ink-800 hover:bg-ink-50"
                >
                  <span className="block font-semibold text-ink-900">
                    {p.structured_formatting?.main_text ?? p.description}
                  </span>
                  {p.structured_formatting?.secondary_text && (
                    <span className="block text-[10px] text-ink-500">
                      {p.structured_formatting.secondary_text}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {placesKeyPresent ? (
        <p className="text-[10px] text-ink-500">
          Suggestions powered by Google. Pick one to drop the pin automatically.
        </p>
      ) : placesReady ? (
        <p className="text-[10px] text-ink-500">
          Google suggestions are off — type the address, then tap “Set my location”.
        </p>
      ) : null}
    </div>
  );
}

function LocationPanel({
  page,
  ownerTier,
  onPatch,
  onLockedUpgrade,
}: {
  page: LinkPage;
  ownerTier: LinkPageTier;
  onPatch: (p: { primaryLocation?: LinkPageLocation | null }) => Promise<void> | void;
  onLockedUpgrade: () => void;
}) {
  // Owner directive 2026-12-26 (follow-up): Location editor is fully
  // interactive for ALL tiers. The paid gate fires only when the owner
  // actually clicks Save. The server-side 403 in PATCH /api/link-page
  // remains as defense-in-depth.
  const allowed = isLocationAllowed(ownerTier);
  const saved = page.primaryLocation ?? null;
  const [enabled, setEnabled] = useState<boolean>(saved?.enabled ?? false);
  const [label, setLabel] = useState<string>(saved?.label ?? '');
  const [address, setAddress] = useState<string>(saved?.address ?? '');
  const [description, setDescription] = useState<string>(saved?.description ?? '');
  // Coordinates come from autocomplete / geolocation / map interaction —
  // never typed by the owner directly.
  const [lat, setLat] = useState<number | null>(saved?.lat ?? null);
  const [lng, setLng] = useState<number | null>(saved?.lng ?? null);
  const [visibility, setVisibility] = useState<LocationAddressVisibility>(saved?.addressVisibility ?? 'full');
  const [publishHours, setPublishHours] = useState<boolean>(!!saved?.hours);
  const [hours, setHours] = useState<WeeklyHours>(saved?.hours ?? DEFAULT_WEEKLY_HOURS());
  const [hasParking, setHasParking] = useState<boolean | null>(saved?.hasParking ?? null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Owner-confirmed pin flag. Any coord source other than a direct map
  // interaction (drag or click) resets confirmation — the owner must
  // physically confirm on the map before save is unblocked. This is the
  // "never silently save an approximate location without owner
  // confirmation" guard.
  const [pinConfirmed, setPinConfirmed] = useState<boolean>(saved !== null && saved.lat !== null);

  // Google Places client — resolves to null when no API key is set, in
  // which case the field falls back to a plain address text input and
  // "Set my location" still works for coordinates but skips
  // reverse-geocoding.
  const [places, setPlaces] = useState<GooglePlacesClient | null>(null);
  const [placesReady, setPlacesReady] = useState<boolean>(false);
  const placesKeyPresent = !!googleMapsApiKey();
  useEffect(() => {
    let cancelled = false;
    void loadGooglePlaces().then((client) => {
      if (cancelled) return;
      setPlaces(client);
      setPlacesReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  const coordsValid = lat !== null && lng !== null;
  const canSave = coordsValid && pinConfirmed;
  const [locateError, setLocateError] = useState<string | null>(null);
  const [locating, setLocating] = useState<boolean>(false);

  /** Called by autocomplete, geolocation, or map click. Requires
   *  explicit map interaction to re-confirm. */
  function setCoordsNeedsConfirm(nextLat: number, nextLng: number) {
    setLat(nextLat);
    setLng(nextLng);
    setPinConfirmed(false);
  }
  /** Called when the owner drags the marker OR clicks the map OR hits
   *  the explicit "Confirm pin here" button. */
  function setCoordsConfirmed(nextLat: number, nextLng: number) {
    setLat(nextLat);
    setLng(nextLng);
    setPinConfirmed(true);
  }

  async function setMyLocation() {
    setLocateError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocateError(
        'Your browser does not support location. Please type the address or pick the pin on the map.',
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoordsNeedsConfirm(latitude, longitude);
        // Reverse-geocode only when the paid Places/Geocoder client is
        // available. Without the key we leave the address untouched so
        // the owner can type it manually.
        if (places) {
          try {
            const addr = await places.reverseGeocode(latitude, longitude);
            if (addr && !address.trim()) setAddress(addr);
          } catch {
            // best-effort — coordinates are still set
          }
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        // Distinct messages per W3C Geolocation error code.
        if (err.code === 1) {
          setLocateError(
            'You denied the browser’s location request. Enable location access for this site, or pick the pin on the map manually.',
          );
        } else if (err.code === 2) {
          setLocateError(
            'Your device could not determine your location right now. Type the address or pick the pin on the map manually.',
          );
        } else if (err.code === 3) {
          setLocateError(
            'Location request timed out. Try again, or pick the pin on the map manually.',
          );
        } else {
          setLocateError(err.message || 'Could not get your location.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function save() {
    setSaveError(null);
    // Save-time tier gate: free / creator owners see the upgrade modal
    // instead of a PATCH. Server-side 403 in route.ts remains the hard
    // enforcement.
    if (!allowed) {
      onLockedUpgrade();
      return;
    }
    if (!coordsValid) {
      setSaveError('Pick the pin on the map, choose an address suggestion, or tap “Set my location”.');
      return;
    }
    if (!pinConfirmed) {
      setSaveError('Confirm the pin on the map before saving.');
      return;
    }
    const payload: LinkPageLocation = {
      lat: lat,
      lng: lng,
      label: label.trim() || null,
      address: address.trim() || null,
      description: description.trim() || null,
      addressVisibility: visibility,
      hours: publishHours ? hours : null,
      hasParking,
      enabled,
    };
    setSaving(true);
    try {
      await onPatch({ primaryLocation: payload });
    } catch (e) {
      setSaveError((e as Error).message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function clearLocation() {
    setSaving(true);
    try {
      // If not entitled, simply clear local state — no PATCH (there's
      // nothing persisted for below-tier owners anyway).
      if (allowed) await onPatch({ primaryLocation: null });
      setEnabled(false);
      setLabel('');
      setAddress('');
      setDescription('');
      setLat(null);
      setLng(null);
      setVisibility('full');
      setPublishHours(false);
      setHours(DEFAULT_WEEKLY_HOURS());
      setHasParking(null);
      setPinConfirmed(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-testid="link-page-location-panel" className="flex flex-col gap-4">
      <SectionLabel>Location View</SectionLabel>

      {!allowed && (
        <div
          data-testid="link-page-location-free-notice"
          className="rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs text-ink-700"
        >
          <p>
            Fill out the Location details to see how your Location page will
            look. Saving to your public page is a <strong>Business+</strong> feature
            — when you tap Save you’ll be shown the upgrade options.
          </p>
        </div>
      )}

      <fieldset
        disabled={saving}
        className="flex flex-col gap-4"
      >
        <label className="flex items-center gap-2 text-xs font-semibold text-ink-800">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            data-testid="link-page-location-enabled"
            className="h-4 w-4 accent-brand-500"
          />
          <span>Show Location View on my public page</span>
        </label>

        <div className="flex flex-col gap-1">
          <label htmlFor="location-label" className="text-xs font-semibold text-ink-800">
            Business name
          </label>
          <input
            id="location-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Warung Lily"
            data-testid="link-page-location-label"
            className="w-full rounded-md border border-ink-200 bg-white text-ink-900 placeholder-ink-400 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <AddressSearch
          address={address}
          onAddressChange={setAddress}
          onPickPrediction={(addr, coords) => {
            setAddress(addr);
            setCoordsNeedsConfirm(coords.lat, coords.lng);
          }}
          places={places}
          placesReady={placesReady}
          placesKeyPresent={placesKeyPresent}
        />

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={setMyLocation}
            disabled={locating}
            data-testid="link-page-location-set-my-location"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 hover:bg-ink-50 disabled:opacity-60"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            {locating ? 'Finding…' : 'Set my location'}
          </button>
          {coordsValid && (
            <span
              data-testid="link-page-location-coords-set"
              className="text-[11px] text-ink-500"
            >
              Pin locked in.
            </span>
          )}
        </div>
        {locateError && (
          <p data-testid="link-page-location-locate-error" className="text-xs text-red-600">
            {locateError}
          </p>
        )}

        {/* Interactive adjustable pin — owner can drag the marker or
            click the map to place the pin, then taps "Confirm pin
            here" (or simply dragging/clicking counts as confirmation).
            Uses Leaflet + free OSM tiles — no paid API dependency. */}
        <LocationPinMap
          lat={lat}
          lng={lng}
          pinConfirmed={pinConfirmed}
          onPinMove={setCoordsConfirmed}
          onConfirmHere={() => {
            if (lat !== null && lng !== null) setPinConfirmed(true);
          }}
        />

        <div className="flex flex-col gap-1">
          <label htmlFor="location-description" className="text-xs font-semibold text-ink-800">
            Location description <span className="font-normal text-ink-500">(optional)</span>
          </label>
          <textarea
            id="location-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Tucked above Warung Lily — ring the bell for upstairs."
            rows={2}
            data-testid="link-page-location-description"
            className="w-full rounded-md border border-ink-200 bg-white text-ink-900 placeholder-ink-400 px-2 py-1.5 text-sm resize-none focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-ink-800">What can customers see?</p>
          {(['full', 'city', 'hidden'] as const).map((v) => (
            <label key={v} className="flex items-center gap-2 text-xs text-ink-800">
              <input
                type="radio"
                name="location-visibility"
                value={v}
                checked={visibility === v}
                onChange={() => setVisibility(v)}
                data-testid={`link-page-location-visibility-${v}`}
                className="h-3.5 w-3.5 accent-brand-500"
              />
              <span>
                {v === 'full'   && <>Full address — complete business address</>}
                {v === 'city'   && <>City only — last fragment, no street detail</>}
                {v === 'hidden' && <>Hide address — map pin only</>}
              </span>
            </label>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-ink-800">
            <input
              type="checkbox"
              checked={publishHours}
              onChange={(e) => setPublishHours(e.target.checked)}
              data-testid="link-page-location-hours-publish"
              className="h-4 w-4 accent-brand-500"
            />
            <span>Publish opening hours</span>
          </label>
          {publishHours && (
            <HoursEditor hours={hours} onChange={setHours} />
          )}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-ink-800">Parking available?</p>
          <div className="flex items-center gap-2 flex-wrap">
            {([
              { v: true,  label: 'Yes', testid: 'link-page-location-parking-yes' },
              { v: false, label: 'No',  testid: 'link-page-location-parking-no' },
              { v: null,  label: 'Not specified', testid: 'link-page-location-parking-unset' },
            ] as const).map((opt) => {
              const active = hasParking === opt.v;
              return (
                <button
                  key={String(opt.v)}
                  type="button"
                  onClick={() => setHasParking(opt.v)}
                  data-testid={opt.testid}
                  data-active={active ? 'true' : 'false'}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-500/10 text-ink-900'
                      : 'border-ink-200 bg-white text-ink-700 hover:bg-ink-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={save}
            // Button is clickable for below-tier owners so the save
            // handler can open the upgrade modal (the paid gate is a
            // modal, not a disabled button). For entitled owners we
            // only enforce the canSave checks.
            disabled={saving || (allowed && !canSave)}
            data-testid="link-page-location-save"
            className="px-4 py-2 rounded-lg bg-brand-500 text-white text-xs font-bold uppercase tracking-wider hover:bg-brand-600 disabled:opacity-60"
          >
            {saving
              ? 'Saving…'
              : !allowed
                ? 'Save — upgrade required'
                : 'Save location'}
          </button>
          {saved && (
            <button
              type="button"
              onClick={clearLocation}
              disabled={saving}
              data-testid="link-page-location-clear"
              className="px-3 py-2 rounded-lg border border-ink-200 text-xs font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-60"
            >
              Remove location
            </button>
          )}
        </div>
        {saveError && (
          <p data-testid="link-page-location-error" className="text-xs text-red-600">
            {saveError}
          </p>
        )}
      </fieldset>
    </div>
  );
}

const HOURS_EDITOR_DAYS: ReadonlyArray<{ key: keyof WeeklyHours; label: string }> = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

function HoursEditor({
  hours,
  onChange,
}: {
  hours: WeeklyHours;
  onChange: (h: WeeklyHours) => void;
}) {
  function patchDay(key: keyof WeeklyHours, next: WeeklyHours[keyof WeeklyHours]) {
    onChange({ ...hours, [key]: next });
  }
  return (
    <ul data-testid="link-page-location-hours-editor" className="flex flex-col gap-1">
      {HOURS_EDITOR_DAYS.map(({ key, label }) => {
        const d = hours[key];
        return (
          <li key={key} className="flex items-center gap-2 text-xs">
            <span className="w-10 font-semibold text-ink-700">{label}</span>
            <label className="flex items-center gap-1 text-ink-700">
              <input
                type="checkbox"
                checked={d.closed}
                onChange={(e) =>
                  patchDay(
                    key,
                    e.target.checked
                      ? { closed: true }
                      : { closed: false, open: '09:00', close: '17:00' },
                  )
                }
                data-testid={`link-page-location-hours-closed-${key}`}
                className="h-3.5 w-3.5 accent-brand-500"
              />
              <span>Closed</span>
            </label>
            {!d.closed && (
              <>
                <input
                  type="time"
                  value={d.open}
                  onChange={(e) =>
                    patchDay(key, { closed: false, open: e.target.value, close: d.close })
                  }
                  data-testid={`link-page-location-hours-open-${key}`}
                  className="rounded-md border border-ink-200 bg-white text-ink-900 px-1.5 py-1 text-xs focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <span className="text-ink-500">–</span>
                <input
                  type="time"
                  value={d.close}
                  onChange={(e) =>
                    patchDay(key, { closed: false, open: d.open, close: e.target.value })
                  }
                  data-testid={`link-page-location-hours-close-${key}`}
                  className="rounded-md border border-ink-200 bg-white text-ink-900 px-1.5 py-1 text-xs focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------------- *
 *  Links panel — add, edit, reorder, hide, delete
 * -------------------------------------------------------------------------- */

function LinksPanel({
  page,
  onAdd,
  onPatch,
  onRemove,
  onReorder,
  onToggleFeatured,
  lockedForLayoutPreview = false,
  onLockedLayoutUpgrade,
}: {
  page: LinkPage;
  onAdd: (input: {
    title: string;
    url: string;
    category: LinkEntry['category'];
    color?: LinkPageButtonColor | null;
  }) => Promise<unknown>;
  onPatch: (linkId: string, patch: Partial<LinkEntry>) => Promise<void>;
  onRemove: (linkId: string) => Promise<void>;
  onReorder: (fromIdx: number, toIdx: number) => Promise<void>;
  /** Click a link's star to feature it; click again to unfeature. Mutually
   *  exclusive — starring link A unfeatures whichever was featured. */
  onToggleFeatured: (linkId: string) => void;
  /** True when the owner is previewing a locked paid layout — owner directive
   *  2026-12-26 follow-up: gate URL entry until upgrade so the preview reveals
   *  what paid unlocks without letting a free owner commit new links under
   *  a layout they can't save. */
  lockedForLayoutPreview?: boolean;
  onLockedLayoutUpgrade?: () => void;
}) {
  return (
    <div>
      <SectionLabel>Links ({page.links.length})</SectionLabel>
      {lockedForLayoutPreview && (
        <div
          data-testid="link-page-links-locked-banner"
          className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-900"
        >
          <p className="font-semibold mb-1">Preview mode — upgrade to add links under this style</p>
          <p className="text-amber-800 mb-2">
            You can see what the paid layout looks like above. To add or edit links
            in this style you need to upgrade. Switch back to Simple stack to keep
            editing links on the free plan.
          </p>
          {onLockedLayoutUpgrade && (
            <button
              type="button"
              data-testid="link-page-links-locked-upgrade"
              onClick={onLockedLayoutUpgrade}
              className="px-2.5 py-1 rounded-md bg-amber-500 text-white text-[11px] font-bold uppercase tracking-wider hover:bg-amber-600"
            >
              Upgrade
            </button>
          )}
        </div>
      )}
      <ul className="flex flex-col gap-2 mb-3" role="list" data-testid="link-page-link-list">
        {page.links.map((link, idx) => (
          <li key={link.id}>
            <LinkRow
              link={link}
              featured={page.featuredLinkId === link.id}
              onToggleFeatured={() => onToggleFeatured(link.id)}
              onPatch={(p) => onPatch(link.id, p)}
              onDelete={() => onRemove(link.id)}
              onMoveUp={() => onReorder(idx, idx - 1)}
              onMoveDown={() => onReorder(idx, idx + 1)}
              canMoveUp={idx > 0}
              canMoveDown={idx < page.links.length - 1}
              disabled={lockedForLayoutPreview}
            />
          </li>
        ))}
      </ul>
      <AddLinkRow onAdd={onAdd} disabled={lockedForLayoutPreview} />
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Live preview — same design tokens as public LinkPageView.
 *
 *  Kept in-module so the editor's state flows directly into the
 *  rendered preview with no prop-drilling across files. We intentionally
 *  do NOT fire analytics beacons here (owner looking at own draft).
 * -------------------------------------------------------------------------- */

function LivePreview({
  page,
  theme,
  design,
  visibleLinks,
  uploadUrl = null,
  stagedBackground = null,
  stagedUploadUrl = null,
  allowPendingPreview = false,
  previewLayoutId = null,
  previewButtonColor = undefined,
  previewButtonEffect = undefined,
  previewButtonAnimation = undefined,
  ownerTier = 'free',
  shopProducts = [],
}: {
  page: LinkPage;
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  visibleLinks: readonly LinkEntry[];
  /** Freshly-uploaded signed URL to preview before the server round-trips it. */
  uploadUrl?: string | null;
  /** Uncommitted selection shown in the preview. Null → use page.background. */
  stagedBackground?: LinkPageBackground | null;
  /** Signed URL for the staged upload (if staged.kind === 'upload'). */
  stagedUploadUrl?: { ref: string; url: string } | null;
  /** Owner-only flag — forwarded to the resolver so pending rows render. */
  allowPendingPreview?: boolean;
  /** Ephemeral paid-layout preview — overrides persisted layout in the editor only. */
  previewLayoutId?: LinkLayout | null;
  /** Ephemeral button-colour preview — undefined = use page.buttonColor;
   *  null = preview the "clear" state (theme palette). */
  previewButtonColor?: LinkPageButtonColor | null | undefined;
  /** Ephemeral button-effect preview — undefined = use page.buttonEffect;
   *  null = preview 'flat'. */
  previewButtonEffect?: LinkPageButtonEffect | null | undefined;
  /** Ephemeral animation preview — undefined = use page.buttonAnimation;
   *  null = preview 'none'. */
  previewButtonAnimation?: LinkPageButtonAnimation | null | undefined;
  /** Owner's resolved tier — determines whether the paid effect preview
   *  downgrades to 'flat' in the mirror (defence in depth). */
  ownerTier?: 'free' | 'creator' | 'business' | 'pro';
  /** Owner directive 2026-12-30: live product inventory for Product
   *  Showcase preview. Pre-filtered server-side (published, not
   *  sold-out). Resolved to snapshots in order of
   *  `page.productShowcase.productIds`. */
  shopProducts?: readonly {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
    image: string | null;
  }[];
}) {
  const headerAlignClass =
    design.headerAlign === 'left'
      ? 'items-start text-left'
      : 'items-center text-center';
  // Staged selection takes visual precedence so clicking a thumbnail
  // updates the phone instantly without waiting for Apply.
  const effectivePage = stagedBackground
    ? { ...page, background: stagedBackground }
    : page;
  const effectiveUploadUrl = stagedBackground && stagedBackground.kind === 'upload'
    ? (stagedUploadUrl && stagedUploadUrl.ref === stagedBackground.ref ? stagedUploadUrl.url : null)
    : uploadUrl;
  // Shared renderer (BUILD 3): editor preview and public page must agree.
  const rendered = resolveBackground(effectivePage, {
    uploadResolver: effectiveUploadUrl ? () => effectiveUploadUrl : undefined,
    allowPendingPreview,
  });
  // Editor preview always shows the layout the owner is CURRENTLY looking
  // at — the ephemeral preview override wins so a free user clicking a
  // locked tile sees the paid layout in the phone. Server-side tier gating
  // still blocks actually saving a locked layout (403 layout_locked), and
  // the public page runs `resolveLinkLayout` so a lapsed owner never leaks
  // a paid layout.
  const effectiveLayout = previewLayoutId ?? page.linkLayout ?? 'stack';
  // Button chrome: staged preview wins (undefined = use persisted value);
  // when staged, we show the owner exactly what they just clicked WITHOUT
  // writing to the server. The persisted path is server-authoritative
  // (route-level 403 on paid effects). In the editor preview we still
  // render the paid effect so the owner can SEE what they would get —
  // the public page separately runs resolveButtonEffect.
  const effectiveButtonColor =
    previewButtonColor !== undefined ? previewButtonColor : (page.buttonColor ?? null);
  const effectiveButtonEffectStored =
    previewButtonEffect !== undefined ? previewButtonEffect : (page.buttonEffect ?? null);
  // In the editor the owner may *preview* a locked effect freely — the
  // Save path shows the upgrade modal. The ownerTier gate here only
  // engages if the effect was somehow persisted (defence in depth
  // against a saved-but-now-lapsed state).
  const effectiveButtonEffect = effectiveButtonEffectStored && isButtonEffectAllowed(
    effectiveButtonEffectStored,
    ownerTier,
  )
    ? effectiveButtonEffectStored
    : (previewButtonEffect !== undefined ? previewButtonEffect : resolveButtonEffect(effectiveButtonEffectStored, ownerTier));
  const colorChromeOverride = getButtonColorChrome(effectiveButtonColor);
  // Per-link solid colour cascade (owner directive 2026-12-26 Option A):
  //   link.color > page.buttonColor > theme palette.
  const resolvePreviewLinkChrome = (link: LinkEntry): ButtonColorChrome | null =>
    getButtonColorChrome(link.color ?? null) ?? colorChromeOverride;
  const buttonEffectClasses = effectiveButtonEffect
    ? getButtonEffectDefinition(effectiveButtonEffect).classes
    : '';
  // Owner directive 2026-12-30: resolve the active animation (free +
  // paid) with preview-on-lock. ownerTier gate is defence in depth —
  // the DesignPanel already prevents persisting a locked animation.
  const effectiveButtonAnimationStored =
    previewButtonAnimation !== undefined ? previewButtonAnimation : (page.buttonAnimation ?? null);
  const effectiveButtonAnimation = effectiveButtonAnimationStored && isButtonAnimationAllowed(
    effectiveButtonAnimationStored,
    ownerTier,
  )
    ? effectiveButtonAnimationStored
    : (previewButtonAnimation !== undefined
        ? previewButtonAnimation
        : resolveButtonAnimation(effectiveButtonAnimationStored, ownerTier));
  const buttonAnimationClass = effectiveButtonAnimation
    ? LINK_PAGE_BUTTON_ANIMATIONS.find((a) => a.id === effectiveButtonAnimation)?.className ?? ''
    : '';
  // Owner directive 2026-12-30: brightness shade applied via CSS filter.
  // Normalised at the single clamp site so an out-of-range stored value
  // never emits a broken filter string.
  const shade = normaliseButtonShade(page.buttonColorShade);
  const buttonFilter = buttonShadeFilter(shade);
  const buttonInlineStyle: React.CSSProperties | undefined = buttonFilter
    ? { filter: buttonFilter }
    : undefined;
  const bgClass = rendered.usedPaletteFallback ? theme.palette.background : '';
  return (
    <div
      data-testid="link-page-preview"
      data-bg-fallback={rendered.usedPaletteFallback ? 'palette' : 'image'}
      style={rendered.usedPaletteFallback ? undefined : rendered.style}
      className={`relative min-h-full w-full flex-1 ${bgClass} ${design.fontBody} flex flex-col items-center`}
    >
      {rendered.videoUrl && (
        <video
          data-testid="link-page-preview-video"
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
          data-testid="link-page-preview-scrim"
          className={`pointer-events-none absolute inset-0 ${rendered.scrimClass}`}
        />
      )}
      {/* Owner directive 2026-12-30: optional top-of-page hero band
          (image or video, full width). When the owner opts into
          showName the displayName is overlaid on the hero and the
          header-strip name is collapsed so the hero alone carries the
          brand. kind === 'none' or an absent hero falls through to the
          legacy header-only layout below. */}
      {page.hero && page.hero.kind !== 'none' && page.hero.src && (
        <div
          data-testid="link-page-preview-hero"
          className="relative w-full h-40 overflow-hidden"
        >
          {page.hero.kind === 'video' ? (
            <video
              data-testid="link-page-preview-hero-video"
              src={page.hero.src}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover motion-reduce:hidden"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={page.hero.src}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
              loading="eager"
              decoding="sync"
            />
          )}
          {page.hero.showName && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"
              />
              <h2
                className={`absolute inset-x-0 bottom-3 text-center px-4 ${design.headerFontClasses} ${design.headerExtraClasses} ${design.fontHeader} text-white drop-shadow-lg`}
                data-testid="link-page-preview-hero-name"
              >
                {page.displayName}
              </h2>
            </>
          )}
        </div>
      )}

      {/* Owner directive 2026-12-26: header content sits 15px below the
          iPhone earpiece/notch area so the avatar and name never collide
          visually with the chassis speaker cut-out. */}
      <div className={`relative w-full max-w-md px-5 ${design.headerPadTop} pb-6 flex flex-col ${headerAlignClass}`} style={{ marginTop: 15 }}>
        <div className={`relative ${design.avatarSize} ${design.avatarShape} ring-4 ${theme.palette.avatarRing} shadow-lg bg-white/5 overflow-hidden grid place-items-center`}>
          {page.avatarOverride ? (
            page.logoKind === 'video' ? (
              <video
                data-testid="link-page-preview-logo-video"
                src={page.avatarOverride}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-hidden="true"
                className="w-full h-full object-cover motion-reduce:hidden"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={page.avatarOverride} alt={page.displayName} className="w-full h-full object-cover" loading="eager" decoding="sync" />
            )
          ) : (
            <span className={`text-3xl font-black ${design.headerExtraClasses} ${theme.palette.headerText}`} aria-hidden="true">
              {previewInitials(page.displayName)}
            </span>
          )}
        </div>
        {/* When the hero renders its own name overlay, suppress the
            header-strip title so the brand only appears once. */}
        {!(page.hero && page.hero.kind !== 'none' && page.hero.src && page.hero.showName) && (
        <h2 className={`mt-4 ${design.headerFontClasses} ${design.headerExtraClasses} ${design.fontHeader} ${theme.palette.headerText}`}>
          {page.displayName}
        </h2>
        )}
        {page.locationLabel && (
          <p className={`mt-1 ${design.locationFontClasses} ${theme.palette.subtleText}`}>
            {page.locationLabel}
          </p>
        )}
        {page.intro && (
          <p className={`mt-2 max-w-xs ${design.introFontClasses} ${theme.palette.subtleText}`}>
            {page.intro}
          </p>
        )}
      </div>

      {/* Owner directive 2026-12-26 (follow-up 5): only ONE layout
          renders on the phone at a time — the one the owner currently
          has selected (or is previewing). The earlier 5-up catalog has
          been withdrawn; the Design-panel tiles remain the single place
          to see every layout side-by-side. */}
      <PreviewLinkList
        layout={effectiveLayout}
        visibleLinks={visibleLinks}
        theme={theme}
        design={design}
        buttonAdaptClass={rendered.buttonAdaptClass}
        resolveLinkChrome={resolvePreviewLinkChrome}
        buttonEffectClasses={buttonEffectClasses}
        buttonAnimationClass={buttonAnimationClass}
        buttonInlineStyle={buttonInlineStyle}
      />

      {/* Owner directive 2026-12-30: keyframes for the button-animation
          catalogue. Declared inline on the preview so Tailwind's purge
          pass never drops them (the class names are referenced from
          button-palette.ts). The public renderer ships the same block
          — the two surfaces agree pixel-for-pixel. */}
      <style>{`
        @keyframes nex-anim-float    { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
        @keyframes nex-anim-pulse    { 0%,100%{transform:scale(1)} 50%{transform:scale(1.03)} }
        @keyframes nex-anim-bounce   { 0%,70%,100%{transform:translateY(0)} 80%{transform:translateY(-6px)} 90%{transform:translateY(-2px)} }
        @keyframes nex-anim-dance    { 0%,100%{transform:translateX(0) rotate(0)} 25%{transform:translateX(-3px) rotate(-2deg)} 75%{transform:translateX(3px) rotate(2deg)} }
        @keyframes nex-anim-wiggle   { 0%,100%{transform:rotate(0)} 25%{transform:rotate(-2deg)} 75%{transform:rotate(2deg)} }
        @keyframes nex-anim-shake    { 0%,100%{transform:translateX(0)} 10%,30%,50%,70%,90%{transform:translateX(-2px)} 20%,40%,60%,80%{transform:translateX(2px)} }
        .nex-anim-float   { animation: nex-anim-float  3s ease-in-out infinite; }
        .nex-anim-pulse   { animation: nex-anim-pulse  2.4s ease-in-out infinite; }
        .nex-anim-bounce  { animation: nex-anim-bounce 2.8s ease-in-out infinite; }
        .nex-anim-dance   { animation: nex-anim-dance  1.8s ease-in-out infinite; }
        .nex-anim-wiggle  { animation: nex-anim-wiggle 0.9s ease-in-out infinite; }
        .nex-anim-shake   { animation: nex-anim-shake  0.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .nex-anim-float,.nex-anim-pulse,.nex-anim-bounce,.nex-anim-dance,.nex-anim-wiggle,.nex-anim-shake { animation: none !important; }
        }
      `}</style>

      {page.description && (
        <div className="relative w-full max-w-md px-5 pt-2">
          <p className={`text-center ${design.introFontClasses} ${theme.palette.subtleText}`}>
            {page.description}
          </p>
        </div>
      )}

      {/* Owner directive 2026-12-30: Product Showcase preview — builds
          snapshots from the owner's Shop inventory in the owner-selected
          order. Filters anything missing from the live Shop (deleted /
          unpublished / sold-out already removed server-side) so the
          phone shows what the public visitor will see. */}
      {page.productShowcase?.enabled
        && page.productShowcase.productIds.length > 0
        && shopProducts.length > 0
        && (() => {
          const byId = new Map(shopProducts.map((p) => [p.id, p]));
          const slug = page.publishedSlug ?? '';
          const base = slug ? `/${slug}/p/` : '/p/';
          const snapshots: LinkPageProductSnapshot[] = [];
          for (const id of page.productShowcase.productIds.slice(0, PRODUCT_SHOWCASE_MAX)) {
            const p = byId.get(id);
            if (!p) continue;
            snapshots.push({
              id: p.id,
              name: p.name,
              priceMinor: p.priceMinor,
              currency: p.currency as LinkPageProductSnapshot['currency'],
              image: p.image,
              href: `${base}${p.id}`,
            });
          }
          if (snapshots.length === 0) return null;
          return (
            <ProductShowcaseSurface
              style={page.productShowcase!.style}
              products={snapshots}
              theme={theme}
              design={design}
            />
          );
        })()}

      {/* Owner directive 2026-12-30: Social Footer preview — mirrors
          public rendering. Filters/sorts happen inside the surface. */}
      {page.socialFooter?.enabled && (
        <SocialFooterSurface
          footer={page.socialFooter}
          theme={theme}
          design={design}
        />
      )}

      <div className="relative mt-auto w-full max-w-md px-5 pt-8 pb-6 flex flex-col items-center">
        {/* Owner directive 2026-12-26: 16px, running orange glow, clickable
            to https://nexapp.id. Editor preview matches the public page so
            the owner sees exactly what the visitor will see. Opens in a
            new tab so the owner never navigates away from their editor. */}
        <a
          href="https://nexapp.id"
          target="_blank"
          rel="noopener noreferrer"
          className={`text-base font-bold uppercase tracking-[0.2em] ${theme.palette.headerText} hover:opacity-90 transition-opacity animate-nx-brand-glow`}
          data-testid="link-page-preview-madewith"
        >
          Nexapp.id
        </a>
      </div>
    </div>
  );
}

/**
 * Preview counterpart to `LinkList` in LinkPageView. Renders each of the
 * five layouts without the anchor click handler — the editor preview is
 * non-interactive by design (owner looking at their own draft).
 */
function PreviewLinkList({
  layout,
  visibleLinks,
  theme,
  design,
  buttonAdaptClass,
  resolveLinkChrome,
  buttonEffectClasses,
  buttonAnimationClass = '',
  buttonInlineStyle,
}: {
  layout: LinkLayout;
  visibleLinks: readonly LinkEntry[];
  theme: LinkPageThemeDefinition;
  design: LinkPageThemeDesign;
  buttonAdaptClass: string;
  /** Per-link cascade: link.color > page.buttonColor > theme palette. */
  resolveLinkChrome: (link: LinkEntry) => ButtonColorChrome | null;
  buttonEffectClasses: string;
  /** Owner-chosen animation class applied to every button (free + paid). */
  buttonAnimationClass?: string;
  /** CSS filter / brightness applied to every button container. */
  buttonInlineStyle?: React.CSSProperties;
}) {
  const containerTestId = `link-page-preview-list-${layout}`;

  // When the owner has not added any links yet, show three sample buttons so
  // they can see the SHAPE of the currently-selected layout. Samples carry a
  // distinct testid prefix so real-link assertions never collide with them.
  // Owner directive 2026-12-26: "phone should start with free link buttons
  // showing and change as the user selects other button types".
  const effectiveLinks: readonly LinkEntry[] =
    visibleLinks.length === 0 ? SAMPLE_PREVIEW_LINKS : visibleLinks;
  const isSample = visibleLinks.length === 0;
  const entryTestIdFor = (link: LinkEntry): string =>
    isSample
      ? `link-page-preview-sample-${layout}-${link.id}`
      : `link-page-preview-entry-${link.id}`;

  // Container padding has to accommodate the phone chassis inner width
  // (~280px on a 390px viewport). Stack + pill use px-5 like the public
  // page. Grid-based paid layouts tighten to px-3 so three/two-column
  // tiles have room to breathe without clipping inside the phone frame.
  const container = 'relative w-full max-w-md pb-4';
  const stackPadding = 'px-5';
  const gridPadding = 'px-3';

  if (layout === 'living-glass') {
    // Owner directive 2026-12-30 — Living Glass editor preview.
    // Mirrors the public renderer's variant selection and glass tokens so
    // what the owner sees in the preview is what the visitor will see.
    // Non-interactive by convention — uses <div> instead of <a>.
    type V = 'hero' | 'image' | 'compact' | 'list';
    const pick = (link: LinkEntry, isFirst: boolean): V => {
      if (isFirst) return 'hero';
      switch (link.category) {
        case 'video': case 'shop': case 'booking': return 'hero';
        case 'social': case 'music':               return 'compact';
        default:                                   return 'list';
      }
    };
    const span = (v: V): string => (v === 'compact' ? 'col-span-1' : 'col-span-2');
    const glassBase =
      'relative overflow-hidden bg-white/8 ring-1 ring-inset ring-white/15 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.25)] rounded-3xl text-white';
    return (
      <ul
        className={`${container} ${gridPadding} grid grid-cols-2 gap-3`}
        role="list"
        aria-label="Links preview"
        data-testid={containerTestId}
        data-layout={layout}
        data-sample={isSample || undefined}
      >
        {effectiveLinks.map((link, idx) => {
          const v = pick(link, idx === 0);
          const shared = `${glassBase} ${span(v)} min-w-0`;
          if (v === 'hero') {
            return (
              <li key={link.id} className={span(v)}>
                <div
                  data-testid={entryTestIdFor(link)}
                  className={`${glassBase} aspect-[16/10] w-full`}
                >
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h3 className="text-base font-semibold leading-tight line-clamp-2">{link.title}</h3>
                  </div>
                </div>
              </li>
            );
          }
          if (v === 'compact') {
            return (
              <li key={link.id} className={shared}>
                <div
                  data-testid={entryTestIdFor(link)}
                  className={`${glassBase} aspect-square w-full flex flex-col items-center justify-center gap-2 p-3`}
                >
                  <span className="grid place-items-center w-10 h-10 rounded-2xl bg-white/10">
                    <PreviewCategoryIcon category={link.category} />
                  </span>
                  <span className="text-xs font-semibold text-center leading-tight line-clamp-2 px-1">
                    {link.title}
                  </span>
                </div>
              </li>
            );
          }
          // list
          return (
            <li key={link.id} className={span(v)}>
              <div
                data-testid={entryTestIdFor(link)}
                className={`${glassBase} flex items-center gap-3 w-full px-4 py-3`}
              >
                <span className="flex-none grid place-items-center w-10 h-10 rounded-2xl bg-white/10">
                  <PreviewCategoryIcon category={link.category} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{link.title}</div>
                </div>
                <span className="flex-none opacity-60" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  if (layout === 'icon-grid') {
    // Owner directive 2026-12-30: round icon tiles are bigger (w-16
    // from w-11) so the layout reads as a confident grid rather than
    // tightly-packed dots. Caption length drives an auto-shrink rule —
    // very short titles render at the base [11px] / tight tracking;
    // longer titles step down to [9px] and may wrap onto a second
    // line, so a 14-character label never clips mid-word.
    return (
      <ul className={`${container} ${gridPadding} grid grid-cols-3 gap-3`} role="list" aria-label="Links preview" data-testid={containerTestId} data-layout={layout} data-sample={isSample || undefined}>
        {effectiveLinks.map((link) => {
          const titleLen = link.title.length;
          const captionCls =
            titleLen <= 8  ? 'text-[11px] font-semibold truncate w-full leading-tight'
            : titleLen <= 14 ? 'text-[10px] font-semibold w-full leading-tight line-clamp-2'
            :                   'text-[9px]  font-semibold w-full leading-tight line-clamp-2';
          return (
            <li key={link.id} className="min-w-0">
              <div
                data-testid={entryTestIdFor(link)}
                className={`group flex flex-col items-center gap-1.5 w-full py-2 ${buttonAdaptClass} ${buttonAnimationClass}`}
                style={buttonInlineStyle}
              >
                <span className={`grid place-items-center w-16 h-16 rounded-full ${design.buttonShadow} ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)}`}>
                  <PreviewCategoryIcon category={link.category} />
                </span>
                <span className={`text-center ${captionCls} ${theme.palette.headerText} break-words`}>{link.title}</span>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  if (layout === 'card-grid') {
    return (
      <ul className={`${container} ${gridPadding} grid grid-cols-2 gap-2`} role="list" aria-label="Links preview" data-testid={containerTestId} data-layout={layout} data-sample={isSample || undefined}>
        {effectiveLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <div data-testid={entryTestIdFor(link)} className={`group aspect-square flex flex-col items-center justify-center gap-1.5 w-full ${cardShapeClass(layout, design.buttonRadius)} ${design.buttonShadow} ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass} ${buttonAnimationClass}`} style={buttonInlineStyle}>
              <span className="grid place-items-center w-8 h-8 rounded-full bg-current/10">
                <PreviewCategoryIcon category={link.category} />
              </span>
              <span className={`text-[10px] font-semibold text-center px-1.5 truncate w-full leading-tight`}>{link.title}</span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (layout === 'compact') {
    return (
      <ul className={`${container} ${gridPadding} grid grid-cols-2 gap-1.5`} role="list" aria-label="Links preview" data-testid={containerTestId} data-layout={layout} data-sample={isSample || undefined}>
        {effectiveLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <div data-testid={entryTestIdFor(link)} className={`group flex items-center gap-1.5 w-full px-2 py-1.5 ${design.buttonRadius} ${design.buttonShadow} text-[10px] font-semibold ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass} ${buttonAnimationClass}`} style={buttonInlineStyle}>
              <span className="flex-none grid place-items-center w-5 h-5 rounded-full bg-current/10">
                <PreviewCategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 truncate">{link.title}</span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (layout === 'pill') {
    return (
      <ul className={`${container} ${stackPadding} flex flex-col ${design.linkGap}`} role="list" aria-label="Links preview" data-testid={containerTestId} data-layout={layout} data-sample={isSample || undefined}>
        {effectiveLinks.map((link) => (
          <li key={link.id} className="min-w-0">
            <div data-testid={entryTestIdFor(link)} className={`group relative flex items-center gap-2.5 w-full px-4 py-2.5 rounded-full ${design.buttonFontClasses} ${design.buttonShadow} ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass} ${buttonAnimationClass}`} style={buttonInlineStyle}>
              <span className="flex-none grid place-items-center w-6 h-6 rounded-full bg-current/10">
                <PreviewCategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 truncate">{link.title}</span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  // 'stack' — preserved verbatim from the previous editor preview so free
  // tier output is pixel-identical to before the layout system landed.
  return (
    <ul className={`${container} ${stackPadding} flex flex-col ${design.linkGap}`} role="list" aria-label="Links preview" data-testid={containerTestId} data-layout={layout} data-sample={isSample || undefined}>
      {effectiveLinks.map((link) => (
        <li key={link.id}>
          <div
            data-testid={entryTestIdFor(link)}
            className={`group relative flex items-center gap-3 w-full ${design.buttonPadding} ${design.buttonRadius} ${design.buttonFontClasses} ${design.buttonShadow} ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle, resolveLinkChrome(link), buttonEffectClasses)} ${buttonAdaptClass} ${buttonAnimationClass}`}
            style={buttonInlineStyle}
          >
            <span className={`flex-none grid place-items-center w-8 h-8 ${design.buttonRadius} bg-current/10`}>
              <PreviewCategoryIcon category={link.category} />
            </span>
            <span className="flex-1 min-w-0 text-center truncate">{link.title}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Three sample preview entries used ONLY as placeholders in the editor
 * preview when the owner hasn't added any links yet. They never persist,
 * never publish, never flow to the public page — the sample array is a
 * pure UI affordance so the owner can see the SHAPE of the currently
 * selected layout before committing to real content. Entry categories
 * cover a representative mix (website / social / shop) so icon variety
 * is visible across all five layouts.
 */
const SAMPLE_PREVIEW_LINKS: readonly LinkEntry[] = [
  {
    id: 'sample-1',
    title: 'Your Website',
    url: 'https://example.com',
    category: 'website',
    enabled: true,
    order: 0,
    createdAt: '1970-01-01T00:00:00.000Z',
    updatedAt: '1970-01-01T00:00:00.000Z',
  },
  {
    id: 'sample-2',
    title: 'Instagram',
    url: 'https://example.com',
    category: 'social',
    enabled: true,
    order: 1,
    createdAt: '1970-01-01T00:00:00.000Z',
    updatedAt: '1970-01-01T00:00:00.000Z',
  },
  {
    id: 'sample-3',
    title: 'Shop',
    url: 'https://example.com',
    category: 'shop',
    enabled: true,
    order: 2,
    createdAt: '1970-01-01T00:00:00.000Z',
    updatedAt: '1970-01-01T00:00:00.000Z',
  },
];

function previewInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'N';
}

function previewButtonClass(
  theme: LinkPageThemeDefinition,
  style: NonNullable<LinkEntry['style']> | LinkPageThemeDesign['defaultButtonStyle'],
  colorOverride: ButtonColorChrome | null,
  effectClasses: string,
): string {
  const chrome = colorOverride
    ? colorOverride[style]
    : previewThemePaletteFor(theme, style);
  return effectClasses ? `${chrome} ${effectClasses}` : chrome;
}

function previewThemePaletteFor(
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

function PreviewCategoryIcon({ category }: { category: LinkCategoryId }) {
  const label = getLinkCategoryDefinition(category).label;
  const common = {
    width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none' as const,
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
 *  Small shared leaves
 * -------------------------------------------------------------------------- */

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[10px] font-bold uppercase tracking-wider text-ink-500 mb-2">{children}</h2>;
}

function StatusLine({ status, pending }: { status: Status; pending: number }) {
  if (status.kind === 'busy' || pending > 0) return <span className="text-[10px] text-ink-500" data-testid="link-page-saving">Saving…</span>;
  if (status.kind === 'saved') return <span className="text-[10px] text-emerald-600">Saved</span>;
  if (status.kind === 'error') return <span className="text-[10px] text-rose-600" data-testid="link-page-error">{status.message}</span>;
  return <span className="text-[10px] text-ink-400">All changes saved</span>;
}

function TextField({
  label,
  value,
  onCommit,
  multiline,
  testId,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
  testId?: string;
  /** Hint text shown inside the empty field. Keep short and example-flavoured
   *  so the owner sees the shape of the expected value at a glance. */
  placeholder?: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => { setLocal(value); }, [value]);
  // Owner directive 2026-12-26 (follow-up 6): profile fields use white
  // background + near-black ink + a muted placeholder so the empty state
  // reads clearly and matches the rest of the toolbar form chrome.
  const baseInputClass = 'w-full rounded-md border border-ink-200 bg-white text-ink-900 placeholder-ink-400 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20';
  return (
    <label className="block mb-3">
      <span className="block text-[11px] font-semibold text-ink-600 mb-1">{label}</span>
      {multiline ? (
        <textarea
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          placeholder={placeholder}
          rows={2}
          className={baseInputClass}
        />
      ) : (
        <input
          type="text"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          placeholder={placeholder}
          className={baseInputClass}
        />
      )}
    </label>
  );
}

function LinkRow({
  link, featured, onToggleFeatured, onPatch, onDelete, onMoveUp, onMoveDown, canMoveUp, canMoveDown, disabled = false,
}: {
  link: LinkEntry;
  /** True when this link is currently the page's featured link. */
  featured: boolean;
  /** Toggle featured state for this link (mutually exclusive — handled by parent). */
  onToggleFeatured: () => void;
  onPatch: (patch: Partial<LinkEntry>) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** True when the Links panel is gated by a locked paid-layout preview. */
  disabled?: boolean;
}) {
  const [title, setTitle] = useState(link.title);
  const [url, setUrl] = useState(link.url);
  const [category, setCategory] = useState<LinkEntry['category']>(link.category);
  const [open, setOpen] = useState(false);
  const categoryLabel = useMemo(() => getLinkCategoryDefinition(link.category).label, [link.category]);
  useEffect(() => { setTitle(link.title); setUrl(link.url); setCategory(link.category); }, [link.title, link.url, link.category]);
  const activeColor = link.color ?? null;

  return (
    <div
      data-testid={`link-page-link-${link.id}`}
      data-featured={featured ? 'true' : 'false'}
      className={`border rounded-xl px-3 py-2 ${link.enabled ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 opacity-70'} ${featured ? 'ring-2 ring-amber-300 border-amber-400' : ''}`}
    >
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{link.title}</p>
          <p className="text-[10px] text-ink-500 truncate">{categoryLabel} · {link.url}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={featured ? 'Remove featured status' : 'Feature this link'}
            aria-pressed={featured}
            disabled={disabled}
            onClick={onToggleFeatured}
            title={featured ? 'Featured — click to unfeature' : 'Feature this link'}
            data-testid={`link-page-feature-${link.id}`}
            data-active={featured ? 'true' : 'false'}
            className={`p-1 text-base leading-none transition-colors disabled:opacity-30 ${featured ? 'text-amber-500' : 'text-ink-300 hover:text-amber-500'}`}
          >
            {featured ? '★' : '☆'}
          </button>
          <button type="button" aria-label="Move up"   disabled={disabled || !canMoveUp}   onClick={onMoveUp}   className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-up-${link.id}`}>↑</button>
          <button type="button" aria-label="Move down" disabled={disabled || !canMoveDown} onClick={onMoveDown} className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-down-${link.id}`}>↓</button>
          <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} className="text-[11px] font-semibold text-brand-600 disabled:opacity-40" data-testid={`link-page-edit-${link.id}`}>
            {open ? 'Done' : 'Edit'}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-2 pt-2 border-t border-ink-100">
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== link.title && onPatch({ title })} className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm" data-testid={`link-page-edit-title-${link.id}`} />
          </label>
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">URL</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => url !== link.url && onPatch({ url })} className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm" data-testid={`link-page-edit-url-${link.id}`} />
          </label>
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">Category</span>
            <select
              value={category}
              onChange={(e) => {
                const v = e.target.value as LinkEntry['category'];
                setCategory(v);
                onPatch({ category: v });
              }}
              data-testid={`link-page-edit-category-${link.id}`}
              className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm bg-white"
            >
              {LINK_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          {/* Per-link solid colour (owner directive 2026-12-26 Option A).
              All swatches free; absent = inherit page buttonColor / theme. */}
          <div className="mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">Button colour</span>
            <div className="grid grid-cols-7 gap-1.5" role="radiogroup" aria-label="Link button colour">
              <button
                type="button"
                role="radio"
                aria-checked={activeColor === null}
                data-testid={`link-page-link-color-${link.id}-inherit`}
                data-active={activeColor === null ? 'true' : 'false'}
                onClick={() => onPatch({ color: null })}
                aria-label="Inherit page colour"
                title="Inherit"
                className={`relative flex items-center justify-center w-full aspect-square rounded-md border-2 text-[8px] font-bold uppercase tracking-wider transition-colors
                  ${activeColor === null
                    ? 'border-brand-500 bg-brand-500/10 text-ink-900'
                    : 'border-ink-200 bg-white text-ink-500 hover:bg-ink-50'}`}
              >
                —
              </button>
              {LINK_PAGE_BUTTON_COLORS.map((c) => {
                const active = activeColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`link-page-link-color-${link.id}-${c.id}`}
                    data-active={active ? 'true' : 'false'}
                    onClick={() => onPatch({ color: c.id })}
                    aria-label={c.label}
                    title={c.label}
                    className={`relative flex items-center justify-center w-full aspect-square rounded-md border-2 transition-colors
                      ${active
                        ? 'border-brand-500 ring-2 ring-brand-400'
                        : 'border-ink-200 hover:border-ink-400'}`}
                  >
                    <span className={`block w-4 h-4 rounded-full ${c.swatch}`} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={link.enabled} onChange={(e) => onPatch({ enabled: e.target.checked })} data-testid={`link-page-toggle-${link.id}`} />
              <span>Visible on public page</span>
            </label>
            <button type="button" onClick={onDelete} className="text-[11px] font-semibold text-rose-600" data-testid={`link-page-delete-${link.id}`}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddLinkRow({
  onAdd,
  disabled = false,
}: {
  onAdd: (input: {
    title: string;
    url: string;
    category: LinkEntry['category'];
    color?: LinkPageButtonColor | null;
    style?: LinkEntry['style'];
  }) => Promise<unknown>;
  /** Owner directive 2026-12-26 follow-up: when the user is previewing a
   *  locked paid layout, URL entry is blocked until they upgrade. */
  disabled?: boolean;
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<LinkEntry['category']>('website');
  const [color, setColor] = useState<LinkPageButtonColor | null>(null);
  // Owner directive 2026-12-29: surface button fill (Solid vs Outline etc.)
  // at add-time so users see they can design colour, icon and rim BEFORE
  // leaving thinking it's locked. 'filled' = SOLID with auto-contrasting
  // text per `button-palette.ts` (e.g. amber-500 → text-amber-950,
  // red-600 → text-white, white → text-ink-900). 'outlined' = rim-only.
  const [style, setStyle] = useState<NonNullable<LinkEntry['style']>>('filled');
  const [working, setWorking] = useState(false);
  const [touchedUrl, setTouchedUrl] = useState(false);

  const trimmedUrl = url.trim();
  const trimmedTitle = title.trim();
  const urlError = trimmedUrl.length === 0
    ? null
    : (validateLinkUrl(trimmedUrl).ok ? null : 'Enter a valid https:// URL');
  const canSubmit = trimmedTitle.length > 0 && trimmedUrl.length > 0 && urlError === null && !working && !disabled;
  const showUrlError = touchedUrl && urlError !== null;

  // Preview chrome — reuses the single source of truth so the tile
  // the user sees is exactly what the live Link Page will render.
  const previewChrome = composeButtonChromeClass({
    themeId: 'classic',
    buttonStyle: style,
    buttonColor: color,
    buttonEffect: null,
    ownerTier: 'free',
  });

  const STYLE_OPTIONS: ReadonlyArray<{
    id: NonNullable<LinkEntry['style']>;
    label: string;
    hint: string;
  }> = [
    { id: 'filled',   label: 'Solid',   hint: 'Full colour + auto text' },
    { id: 'outlined', label: 'Outline', hint: 'Rim only, see-through' },
    { id: 'soft',     label: 'Soft',    hint: 'Tinted panel' },
    { id: 'glass',    label: 'Glass',   hint: 'Translucent' },
  ];

  return (
    <div
      className={`border-2 border-dashed border-ink-200 rounded-xl px-3 py-3 bg-ink-50/40 ${disabled ? 'opacity-50 pointer-events-none select-none' : ''}`}
      data-testid="link-page-add-row"
      aria-disabled={disabled}
    >
      <p className="text-[11px] font-bold text-ink-600 uppercase tracking-wider mb-2">Add a link</p>
      <label className="block mb-2">
        <span className="sr-only">Title</span>
        <input
          placeholder="e.g. My online shop"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="link-page-add-title"
          disabled={disabled}
          className="w-full rounded-md border border-ink-200 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-400"
        />
      </label>
      <label className="block mb-2">
        <span className="sr-only">URL</span>
        <input
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={getLinkCategoryDefinition(category).urlPlaceholder}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => setTouchedUrl(true)}
          data-testid="link-page-add-url"
          disabled={disabled}
          aria-invalid={showUrlError}
          aria-describedby={showUrlError ? 'link-page-add-url-error' : undefined}
          className={`w-full rounded-md border px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 ${showUrlError ? 'border-red-400 focus:ring-red-500/40' : 'border-ink-200 focus:ring-brand-500/40 focus:border-brand-400'}`}
        />
        {showUrlError && (
          <p id="link-page-add-url-error" className="mt-1 text-[11px] font-medium text-red-600" data-testid="link-page-add-url-error">
            {urlError}
          </p>
        )}
      </label>

      {/* Design-first panel — colour + fill + icon surfaced at add-time
          per owner directive 2026-12-29 so users do not think buttons
          are locked to one look. */}
      <div className="mb-2 rounded-lg border border-ink-200 bg-white/70 p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-bold text-ink-600 uppercase tracking-wider">Design your button</span>
          <span className="text-[9px] font-medium text-ink-400">Changeable later</span>
        </div>

        {/* Button fill style (Solid / Outline / Soft / Glass). */}
        <span className="block text-[10px] font-semibold text-ink-500 mb-1">Fill</span>
        <div className="grid grid-cols-4 gap-1.5 mb-2" role="radiogroup" aria-label="New link button fill style">
          {STYLE_OPTIONS.map((opt) => {
            const active = style === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`link-page-add-style-${opt.id}`}
                data-active={active ? 'true' : 'false'}
                onClick={() => setStyle(opt.id)}
                disabled={disabled}
                title={opt.hint}
                className={`flex flex-col items-center justify-center gap-1 rounded-md border-2 px-1.5 py-1.5 text-[10px] font-semibold transition-colors
                  ${active
                    ? 'border-brand-500 bg-brand-500/10 text-ink-900'
                    : 'border-ink-200 bg-white text-ink-600 hover:border-ink-400'}`}
              >
                <span
                  aria-hidden="true"
                  className={`${composeButtonChromeClass({ themeId: 'classic', buttonStyle: opt.id, buttonColor: color, buttonEffect: null, ownerTier: 'free' })} inline-block w-full h-4 rounded-sm`}
                />
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Per-link solid colour picker (owner directive 2026-12-26 Option A).
            All swatches free; inherit = use the page buttonColor / theme. */}
        <span className="block text-[10px] font-semibold text-ink-500 mb-1">Colour</span>
        <div className="grid grid-cols-7 gap-1.5 mb-2" role="radiogroup" aria-label="New link button colour">
          <button
            type="button"
            role="radio"
            aria-checked={color === null}
            data-testid="link-page-add-color-inherit"
            data-active={color === null ? 'true' : 'false'}
            onClick={() => setColor(null)}
            disabled={disabled}
            aria-label="Inherit page colour"
            title="Inherit"
            className={`relative flex items-center justify-center w-full aspect-square rounded-md border-2 text-[8px] font-bold uppercase tracking-wider transition-colors
              ${color === null
                ? 'border-brand-500 bg-brand-500/10 text-ink-900'
                : 'border-ink-200 bg-white text-ink-500 hover:bg-ink-50'}`}
          >
            —
          </button>
          {LINK_PAGE_BUTTON_COLORS.map((c) => {
            const active = color === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`link-page-add-color-${c.id}`}
                data-active={active ? 'true' : 'false'}
                onClick={() => setColor(c.id)}
                disabled={disabled}
                aria-label={c.label}
                title={c.label}
                className={`relative flex items-center justify-center w-full aspect-square rounded-md border-2 transition-colors
                  ${active
                    ? 'border-brand-500 ring-2 ring-brand-400'
                    : 'border-ink-200 hover:border-ink-400'}`}
              >
                <span className={`block w-4 h-4 rounded-full ${c.swatch}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>

        {/* Icon (category) — also drives the little glyph on the button. */}
        <span className="block text-[10px] font-semibold text-ink-500 mb-1">Icon</span>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as LinkEntry['category'])}
          data-testid="link-page-add-category"
          disabled={disabled}
          className="w-full rounded-md border border-ink-200 px-2 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        >
          {LINK_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>

        {/* Live preview — so users see solid vs rim + auto-contrast text
            before they commit. */}
        <div className="mt-2">
          <span className="block text-[10px] font-semibold text-ink-500 mb-1">Preview</span>
          <div
            data-testid="link-page-add-preview"
            className={`${previewChrome} w-full rounded-md px-3 py-2 text-sm font-semibold text-center truncate`}
          >
            {trimmedTitle.length > 0 ? trimmedTitle : 'Your button'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1" />
        <button
          type="button"
          disabled={!canSubmit}
          data-testid="link-page-add-submit"
          onClick={async () => {
            setWorking(true);
            await onAdd({
              title: trimmedTitle,
              url: trimmedUrl,
              category,
              style,
              ...(color !== null ? { color } : {}),
            });
            setWorking(false);
            setTitle('');
            setUrl('');
            setColor(null);
            setStyle('filled');
            setTouchedUrl(false);
          }}
          className="px-3.5 py-2 rounded-md bg-brand-600 text-white text-xs font-semibold shadow-sm disabled:opacity-50 disabled:shadow-none hover:bg-brand-700 transition-colors"
        >
          {working ? 'Adding…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 *  Toolbar icons — tiny inline SVGs, matches existing icon style.
 * -------------------------------------------------------------------------- */

function IconPalette() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c1 0 2-1 2-2v-1a2 2 0 0 1 2-2h2a4 4 0 0 0 4-4c0-5.5-4.5-10-10-10z" />
    </svg>
  );
}
function IconUser() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}
function IconLink() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" />
      <path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}
function IconImage() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}
function IconPin() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s-7-7.58-7-13a7 7 0 1 1 14 0c0 5.42-7 13-7 13z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}
function IconPlus() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- *
 *  AdvancedPanel — Wave 1 + Wave 2 editor UI (2026-12-28).
 *
 *  Edits: contact actions, booking availability, enquiry form,
 *  ecosystem badges, and compact add-row UI for testimonials + gallery.
 *  Stays deliberately minimal — richer drag-to-reorder lists can come
 *  later without reshaping the data contract.
 * -------------------------------------------------------------------------- */

function AdvancedPanel({
  page,
  onPatch,
  shopProducts = [],
}: {
  page: LinkPage;
  onPatch: (patch: Partial<Record<string, unknown>>) => Promise<void> | void;
  shopProducts?: readonly {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
    image: string | null;
  }[];
}) {
  const [contact, setContact] = useState<LinkPageContactActions>({
    phone: page.contactActions?.phone ?? '',
    email: page.contactActions?.email ?? '',
    whatsapp: page.contactActions?.whatsapp ?? '',
    sms: page.contactActions?.sms ?? '',
  });
  const [booking, setBooking] = useState<LinkPageBookingAvailability>({
    enabled: page.bookingAvailability?.enabled ?? false,
    bookingUrl: page.bookingAvailability?.bookingUrl ?? '',
    note: page.bookingAvailability?.note ?? '',
    leadTimeHours: page.bookingAvailability?.leadTimeHours ?? null,
  });
  const [enquiry, setEnquiry] = useState<LinkPageEnquiryForm>({
    enabled: page.enquiryForm?.enabled ?? false,
    prompt: page.enquiryForm?.prompt ?? '',
    recipientEmail: page.enquiryForm?.recipientEmail ?? '',
  });
  const [badges, setBadges] = useState<readonly LinkPageEcosystemBadgeId[]>(
    page.ecosystemBadges ?? [],
  );

  const [newTestimonial, setNewTestimonial] = useState({ quote: '', author: '', context: '' });
  const [newGallery, setNewGallery] = useState({ url: '', caption: '' });

  // Owner directive 2026-12-30 — Product Showcase + Social Footer editor
  // state. Showcase stores id references only; the renderer resolves
  // snapshots from the owner's Shop so there is no duplicate catalogue.
  const [showcase, setShowcase] = useState<LinkPageProductShowcase>({
    enabled: page.productShowcase?.enabled ?? false,
    style: page.productShowcase?.style ?? 'carousel',
    productIds: page.productShowcase?.productIds ?? [],
  });
  const [social, setSocial] = useState<LinkPageSocialFooter>({
    enabled: page.socialFooter?.enabled ?? false,
    heading: page.socialFooter?.heading ?? null,
    items: page.socialFooter?.items ?? [],
  });

  function patchShowcase(next: LinkPageProductShowcase) {
    setShowcase(next);
    void onPatch({ productShowcase: next });
  }
  function patchSocial(next: LinkPageSocialFooter) {
    setSocial(next);
    void onPatch({ socialFooter: next });
  }
  function toggleShowcaseProduct(id: string) {
    const exists = showcase.productIds.includes(id);
    const nextIds = exists
      ? showcase.productIds.filter((x) => x !== id)
      : [...showcase.productIds, id].slice(0, PRODUCT_SHOWCASE_MAX);
    patchShowcase({ ...showcase, productIds: nextIds });
  }
  function moveShowcaseProduct(id: string, dir: -1 | 1) {
    const ids = [...showcase.productIds];
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    patchShowcase({ ...showcase, productIds: ids });
  }
  function upsertSocialLink(platform: LinkPageSocialPlatform, url: string) {
    const existingIdx = social.items.findIndex((i) => i.platform === platform);
    const trimmed = url.trim();
    if (existingIdx >= 0) {
      const next = [...social.items];
      const existing = next[existingIdx]!;
      if (trimmed === '') {
        // Empty → remove the link so the public page doesn't render an empty chip.
        next.splice(existingIdx, 1);
      } else {
        next[existingIdx] = { ...existing, url: trimmed };
      }
      patchSocial({ ...social, items: next });
      return;
    }
    if (trimmed === '') return;
    const order = social.items.length;
    patchSocial({
      ...social,
      items: [
        ...social.items,
        {
          id: `s_${Math.random().toString(36).slice(2, 10)}`,
          platform,
          url: trimmed,
          enabled: true,
          order,
        },
      ],
    });
  }
  function toggleSocialLink(platform: LinkPageSocialPlatform) {
    const next = social.items.map((i) =>
      i.platform === platform ? { ...i, enabled: !i.enabled } : i,
    );
    patchSocial({ ...social, items: next });
  }

  function toggleBadge(id: LinkPageEcosystemBadgeId) {
    const next = badges.includes(id) ? badges.filter((b) => b !== id) : [...badges, id];
    setBadges(next);
    void onPatch({ ecosystemBadges: next });
  }

  return (
    <div className="flex flex-col gap-6" data-testid="advanced-panel">
      {/* Contact actions */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Contact actions</h3>
        <p className="text-xs text-ink-500 mb-3">
          Chips above the link list. Each is optional — leave blank to hide.
        </p>
        <div className="grid grid-cols-1 gap-2">
          <LabeledInput
            label="Phone"
            testid="advanced-contact-phone"
            value={contact.phone ?? ''}
            onChange={(v) => setContact({ ...contact, phone: v })}
            onBlur={() => void onPatch({ contactActions: contact })}
            placeholder="+62 812 3456 7890"
          />
          <LabeledInput
            label="WhatsApp"
            testid="advanced-contact-whatsapp"
            value={contact.whatsapp ?? ''}
            onChange={(v) => setContact({ ...contact, whatsapp: v })}
            onBlur={() => void onPatch({ contactActions: contact })}
            placeholder="+62 812 …"
          />
          <LabeledInput
            label="Email"
            testid="advanced-contact-email"
            value={contact.email ?? ''}
            onChange={(v) => setContact({ ...contact, email: v })}
            onBlur={() => void onPatch({ contactActions: contact })}
            placeholder="you@example.com"
          />
          <LabeledInput
            label="SMS"
            testid="advanced-contact-sms"
            value={contact.sms ?? ''}
            onChange={(v) => setContact({ ...contact, sms: v })}
            onBlur={() => void onPatch({ contactActions: contact })}
            placeholder="+62 812 …"
          />
        </div>
      </section>

      {/* Booking */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Booking</h3>
        <label className="flex items-center gap-2 mb-2 text-sm">
          <input
            type="checkbox"
            checked={booking.enabled}
            onChange={(e) => {
              const next = { ...booking, enabled: e.target.checked };
              setBooking(next);
              void onPatch({ bookingAvailability: next });
            }}
            data-testid="advanced-booking-enabled"
          />
          Show &quot;Book an appointment&quot; surface
        </label>
        <LabeledInput
          label="Booking URL"
          testid="advanced-booking-url"
          value={booking.bookingUrl ?? ''}
          onChange={(v) => setBooking({ ...booking, bookingUrl: v })}
          onBlur={() => void onPatch({ bookingAvailability: booking })}
          placeholder="https://cal.com/your-handle"
        />
        <LabeledInput
          label="Note"
          testid="advanced-booking-note"
          value={booking.note ?? ''}
          onChange={(v) => setBooking({ ...booking, note: v })}
          onBlur={() => void onPatch({ bookingAvailability: booking })}
          placeholder="e.g. Mon–Fri afternoons"
        />
      </section>

      {/* Testimonials — compact add */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Testimonials</h3>
        <p className="text-xs text-ink-500 mb-2">
          {page.testimonials?.length ?? 0} / 10 used.
        </p>
        <LabeledInput
          label="Quote"
          testid="advanced-testimonial-quote"
          value={newTestimonial.quote}
          onChange={(v) => setNewTestimonial({ ...newTestimonial, quote: v })}
        />
        <LabeledInput
          label="Author"
          testid="advanced-testimonial-author"
          value={newTestimonial.author}
          onChange={(v) => setNewTestimonial({ ...newTestimonial, author: v })}
        />
        <LabeledInput
          label="Context (optional)"
          testid="advanced-testimonial-context"
          value={newTestimonial.context}
          onChange={(v) => setNewTestimonial({ ...newTestimonial, context: v })}
        />
        <button
          type="button"
          data-testid="advanced-testimonial-add"
          disabled={!newTestimonial.quote.trim() || !newTestimonial.author.trim() || (page.testimonials?.length ?? 0) >= 10}
          onClick={() => {
            const now = new Date().toISOString();
            const next = [
              ...(page.testimonials ?? []),
              {
                id: `t_${Math.random().toString(36).slice(2, 10)}`,
                quote: newTestimonial.quote.trim(),
                author: newTestimonial.author.trim(),
                context: newTestimonial.context.trim() || null,
                order: page.testimonials?.length ?? 0,
                createdAt: now,
                updatedAt: now,
              },
            ];
            void onPatch({ testimonials: next });
            setNewTestimonial({ quote: '', author: '', context: '' });
          }}
          className="mt-2 px-3 py-1.5 bg-brand-600 text-white text-sm font-semibold rounded disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Add testimonial
        </button>
        {(page.testimonials ?? []).map((t) => (
          <div key={t.id} className="mt-2 p-2 bg-ink-50 rounded text-xs flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <p className="italic truncate">&ldquo;{t.quote}&rdquo;</p>
              <p className="text-ink-500">— {t.author}</p>
            </div>
            <button
              type="button"
              aria-label="Remove testimonial"
              onClick={() => {
                const next = (page.testimonials ?? []).filter((x) => x.id !== t.id);
                void onPatch({ testimonials: next });
              }}
              className="text-ink-500 hover:text-red-600 text-xs"
            >
              ✕
            </button>
          </div>
        ))}
      </section>

      {/* Gallery — compact add */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Gallery</h3>
        <p className="text-xs text-ink-500 mb-2">
          {page.gallery?.length ?? 0} / 12 used.
        </p>
        <LabeledInput
          label="Image URL"
          testid="advanced-gallery-url"
          value={newGallery.url}
          onChange={(v) => setNewGallery({ ...newGallery, url: v })}
          placeholder="https://..."
        />
        <LabeledInput
          label="Caption (optional)"
          testid="advanced-gallery-caption"
          value={newGallery.caption}
          onChange={(v) => setNewGallery({ ...newGallery, caption: v })}
        />
        <button
          type="button"
          data-testid="advanced-gallery-add"
          disabled={!newGallery.url.trim() || (page.gallery?.length ?? 0) >= 12}
          onClick={() => {
            const now = new Date().toISOString();
            const next = [
              ...(page.gallery ?? []),
              {
                id: `g_${Math.random().toString(36).slice(2, 10)}`,
                url: newGallery.url.trim(),
                caption: newGallery.caption.trim() || null,
                order: page.gallery?.length ?? 0,
                createdAt: now,
                updatedAt: now,
              },
            ];
            void onPatch({ gallery: next });
            setNewGallery({ url: '', caption: '' });
          }}
          className="mt-2 px-3 py-1.5 bg-brand-600 text-white text-sm font-semibold rounded disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Add image
        </button>
        {(page.gallery ?? []).map((g) => (
          <div key={g.id} className="mt-2 p-2 bg-ink-50 rounded text-xs flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.url} alt="" className="w-10 h-10 object-cover rounded" />
            <div className="flex-1 min-w-0 truncate">{g.caption ?? g.url}</div>
            <button
              type="button"
              aria-label="Remove image"
              onClick={() => {
                const next = (page.gallery ?? []).filter((x) => x.id !== g.id);
                void onPatch({ gallery: next });
              }}
              className="text-ink-500 hover:text-red-600 text-xs"
            >
              ✕
            </button>
          </div>
        ))}
      </section>

      {/* Enquiry form */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Enquiry form</h3>
        <label className="flex items-center gap-2 mb-2 text-sm">
          <input
            type="checkbox"
            checked={enquiry.enabled}
            onChange={(e) => {
              const next = { ...enquiry, enabled: e.target.checked };
              setEnquiry(next);
              void onPatch({ enquiryForm: next });
            }}
            data-testid="advanced-enquiry-enabled"
          />
          Show enquiry form on public page
        </label>
        <LabeledInput
          label="Prompt"
          testid="advanced-enquiry-prompt"
          value={enquiry.prompt ?? ''}
          onChange={(v) => setEnquiry({ ...enquiry, prompt: v })}
          onBlur={() => void onPatch({ enquiryForm: enquiry })}
        />
        <LabeledInput
          label="Recipient email"
          testid="advanced-enquiry-email"
          value={enquiry.recipientEmail ?? ''}
          onChange={(v) => setEnquiry({ ...enquiry, recipientEmail: v })}
          onBlur={() => void onPatch({ enquiryForm: enquiry })}
          placeholder="you@example.com"
        />
      </section>

      {/* Product Showcase — Owner directive 2026-12-30.
          Reuses the owner's existing NEX Shop products (listProductsByShop);
          there is NO duplicate catalogue in the Link Page record. */}
      <section data-testid="advanced-products">
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Product showcase</h3>
        <p className="text-xs text-ink-500 mb-2">
          Highlight products from your NEX Shop. {showcase.productIds.length} / {PRODUCT_SHOWCASE_MAX} selected.
        </p>
        <label className="flex items-center gap-2 mb-2 text-sm">
          <input
            type="checkbox"
            checked={showcase.enabled}
            onChange={(e) => patchShowcase({ ...showcase, enabled: e.target.checked })}
            data-testid="advanced-products-enabled"
          />
          Show products on public page
        </label>
        <div className="flex items-center gap-2 mb-3" role="radiogroup" aria-label="Product showcase style">
          {(['carousel', 'grid'] as LinkPageProductShowcaseStyle[]).map((s) => {
            const active = showcase.style === s;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`advanced-products-style-${s}`}
                data-active={active ? 'true' : 'false'}
                onClick={() => patchShowcase({ ...showcase, style: s })}
                className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors ${active ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-400'}`}
              >
                {s === 'carousel' ? 'Carousel (swipe)' : 'Grid (2-up)'}
              </button>
            );
          })}
        </div>
        {shopProducts.length === 0 ? (
          <p className="text-xs text-ink-500 italic" data-testid="advanced-products-empty">
            No products yet — add products in your Shop to enable this section.
          </p>
        ) : (
          <>
            {showcase.productIds.length > 0 && (
              <div className="mb-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 mb-1">Selected order</p>
                <ul className="flex flex-col gap-1" data-testid="advanced-products-selected">
                  {showcase.productIds.map((id, idx) => {
                    const p = shopProducts.find((x) => x.id === id);
                    if (!p) return null;
                    return (
                      <li key={id} className="flex items-center gap-2 p-1.5 bg-ink-50 rounded text-xs">
                        <span className="flex-1 min-w-0 truncate">{p.name}</span>
                        <button
                          type="button"
                          aria-label={`Move ${p.name} up`}
                          disabled={idx === 0}
                          onClick={() => moveShowcaseProduct(id, -1)}
                          data-testid={`advanced-products-up-${id}`}
                          className="px-1.5 py-0.5 border border-ink-200 rounded disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${p.name} down`}
                          disabled={idx === showcase.productIds.length - 1}
                          onClick={() => moveShowcaseProduct(id, 1)}
                          data-testid={`advanced-products-down-${id}`}
                          className="px-1.5 py-0.5 border border-ink-200 rounded disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => toggleShowcaseProduct(id)}
                          data-testid={`advanced-products-remove-${id}`}
                          className="px-1.5 py-0.5 text-rose-600 hover:text-rose-700"
                        >
                          ✕
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 mb-1">Shop products</p>
            <ul className="grid grid-cols-2 gap-2" data-testid="advanced-products-picker">
              {shopProducts.map((p) => {
                const picked = showcase.productIds.includes(p.id);
                const atCap = !picked && showcase.productIds.length >= PRODUCT_SHOWCASE_MAX;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      data-testid={`advanced-products-toggle-${p.id}`}
                      data-picked={picked ? 'true' : 'false'}
                      disabled={atCap}
                      onClick={() => toggleShowcaseProduct(p.id)}
                      className={`w-full flex items-center gap-2 p-1.5 border rounded text-left text-xs transition-colors ${picked ? 'border-brand-600 bg-brand-50' : 'border-ink-200 hover:border-ink-400 bg-white'} disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      {p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image} alt="" className="w-9 h-9 object-cover rounded flex-none" />
                      ) : (
                        <span aria-hidden="true" className="w-9 h-9 bg-ink-100 rounded flex-none" />
                      )}
                      <span className="flex-1 min-w-0 truncate">{p.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {/* Social Media Footer — Owner directive 2026-12-30.
          Eight pre-defined platforms + an open "Website" slot. Empty URL
          removes the chip; https:// is enforced by the server validator
          (WhatsApp accepts a raw phone number which is normalised). */}
      <section data-testid="advanced-social">
        <h3 className="text-sm font-semibold text-ink-700 mb-2">Social media footer</h3>
        <label className="flex items-center gap-2 mb-2 text-sm">
          <input
            type="checkbox"
            checked={social.enabled}
            onChange={(e) => patchSocial({ ...social, enabled: e.target.checked })}
            data-testid="advanced-social-enabled"
          />
          Show social row on public page
        </label>
        <LabeledInput
          label="Heading (optional)"
          testid="advanced-social-heading"
          value={social.heading ?? ''}
          onChange={(v) => setSocial({ ...social, heading: v })}
          onBlur={() => patchSocial(social)}
          placeholder="Find me elsewhere"
        />
        <div className="mt-2 flex flex-col gap-2">
          {SOCIAL_PLATFORM_ORDER.map((platform) => {
            const existing = social.items.find((i) => i.platform === platform);
            const url = existing?.url ?? '';
            const enabled = existing?.enabled ?? true;
            return (
              <div key={platform} className="flex items-center gap-2">
                <span className="w-7 h-7 grid place-items-center text-ink-600 flex-none" aria-hidden="true">
                  <SocialGlyph platform={platform} size={18} />
                </span>
                <label className="flex-1 min-w-0">
                  <span className="sr-only">{SOCIAL_PLATFORM_LABELS[platform]} URL</span>
                  <input
                    type="text"
                    defaultValue={url}
                    placeholder={platform === 'whatsapp' ? '+62 812 …' : `https://… (${SOCIAL_PLATFORM_LABELS[platform]})`}
                    onBlur={(e) => upsertSocialLink(platform, e.target.value)}
                    data-testid={`advanced-social-${platform}-url`}
                    className="w-full px-2 py-1.5 border border-ink-200 rounded text-sm focus:outline-none focus:border-brand-600"
                  />
                </label>
                {existing && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    data-testid={`advanced-social-${platform}-toggle`}
                    onClick={() => toggleSocialLink(platform)}
                    title={enabled ? 'Hide this link' : 'Show this link'}
                    className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors ${enabled ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-ink-500 border-ink-200'}`}
                  >
                    {enabled ? 'On' : 'Off'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Ecosystem badges */}
      <section>
        <h3 className="text-sm font-semibold text-ink-700 mb-2">NEX ecosystem badges</h3>
        <p className="text-xs text-ink-500 mb-2">
          Show links to your presence on other NEX surfaces.
        </p>
        <div className="flex flex-wrap gap-2">
          {LINK_PAGE_ECOSYSTEM_BADGES.map((b) => {
            const on = badges.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                data-testid={`advanced-badge-${b.id}`}
                onClick={() => toggleBadge(b.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors ${on ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-ink-700 border-ink-200 hover:border-ink-400'}`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function LabeledInput({
  label,
  testid,
  value,
  onChange,
  onBlur,
  placeholder,
}: {
  label: string;
  testid: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-500 mb-0.5">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        data-testid={testid}
        className="w-full px-2 py-1.5 border border-ink-200 rounded text-sm focus:outline-none focus:border-brand-600"
      />
    </label>
  );
}
function IconLock({ size = 14 }: { size?: number } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
