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
import type { LinkEntry, LinkPage } from '@/lib/link-page/types';
import type { LinkPageTier, LinkPageThemeDefinition, LinkPageThemeDesign } from '@/lib/link-page/themes';
import {
  LINK_PAGE_THEMES, isThemeAllowed, getThemeDefinition, DEFAULT_DESIGN,
  applyPageDesignOverrides,
  LINK_PAGE_FONT_FAMILY_OPTIONS, LINK_PAGE_FONT_SCALE_OPTIONS,
} from '@/lib/link-page/themes';
import { LINK_CATEGORIES, getLinkCategoryDefinition } from '@/lib/link-page/categories';
import type { LinkCategoryId, LinkPageBackground } from '@/lib/link-page/types';
import { validateLinkUrl } from '@/lib/link-page/validation';
import { publicCatalogue, resolveBackground } from '@/lib/link-page/backgrounds/resolve';
import { BACKGROUND_COLLECTIONS, type BackgroundCollection } from '@/lib/link-page/backgrounds/catalogue';
import type { PublicLibraryBackground } from '@/lib/link-page/backgrounds/types';
import PhoneFrame from '@/components/PhoneFrame';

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

type ToolbarSection = 'design' | 'backgrounds' | 'profile' | 'links';

/** Default background used when a legacy page record lacks the field. */
const DEFAULT_BG_UI: LinkPageBackground = { kind: 'none', ref: null, positionX: 50, positionY: 50 };

export default function LinkPageEditor({
  initialPage,
  ownerSlug,
  ownerTier,
  isGuest,
  backgroundCatalogue,
  backgroundPreviewActive = false,
}: Props) {
  const [page, setPage] = useState<LinkPage>(initialPage);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);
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

  async function addLink(input: { title: string; url: string; category: LinkEntry['category'] }) {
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
    <div data-testid="link-page-editor" className="min-h-screen bg-ink-50">
      {/* Top bar — slim, image-editor chrome. Sticky on scroll.
          Owner directive 2026-12-25: title is "Links Page" (no Back,
          no status readout). The sole header control is a Home icon
          on the right that returns to the NEX directory (/me). */}
      <header className="sticky top-0 z-20 bg-white border-b border-ink-100 shadow-sm">
        <div className="flex items-center gap-3 px-4 py-2.5 max-w-[1600px] mx-auto">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ink-900 truncate">Links Page</p>
          </div>
          <Link
            href="/me"
            aria-label="Back to NEX directory"
            data-testid="link-page-home"
            className="inline-flex items-center justify-center w-9 h-9 rounded-md text-ink-700 hover:bg-ink-100 hover:text-brand-700 transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
        </div>
      </header>

      {/* Publish-state band — always visible when the page is claimed
          or published. Lives above the canvas so its testids
          (`link-page-public-url`, `link-page-public-url-draft`,
          `link-page-public-url-pending`) are never hidden inside a
          tab the e2e suite hasn't activated. */}
      <div className="max-w-[1600px] mx-auto px-4 pt-4">
        <PublishStateBand page={page} publicUrl={publicUrl} isGuest={isGuest} />
      </div>

      {/* Studio canvas: centre phone + right toolbar. On smaller screens
          the layout stacks (phone on top, toolbar below). */}
      <div className="max-w-[1600px] mx-auto px-4 py-6 lg:grid lg:grid-cols-[1fr_360px] lg:gap-6">

        {/* Phone preview — dominant centre element. */}
        <div className="flex justify-center lg:sticky lg:top-20 lg:self-start">
          <div className="w-full max-w-[400px]">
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
              />
            </PhoneFrame>
          </div>
        </div>

        {/* Right toolbar — sectioned vertical editing panel. */}
        <aside
          data-testid="link-page-toolbar"
          className="mt-6 lg:mt-0 rounded-2xl bg-white border border-ink-100 shadow-sm overflow-hidden"
        >
          <ToolbarTabs active={activeSection} onChange={setActiveSection} />

          <div className="p-4">
            {activeSection === 'design' && (
              <DesignPanel
                page={page}
                ownerTier={ownerTier}
                activeThemeId={activeThemeId}
                onPickTheme={(t) => {
                  const locked = !isThemeAllowed(t.id, ownerTier);
                  if (locked) {
                    setPreviewThemeId(t.id);
                  } else {
                    setPreviewThemeId(null);
                    void patchHeader({ themeId: t.id });
                  }
                }}
                onPickFontFamily={(value) => { void patchHeader({ fontFamily: value }); }}
                onPickFontScale={(value) => { void patchHeader({ fontScale: value }); }}
              />
            )}
            {activeSection === 'backgrounds' && (
              <BackgroundsPanel
                page={page}
                catalogue={backgroundCatalogue ?? publicCatalogue()}
                previewActive={backgroundPreviewActive}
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
              />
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
          className="w-full max-w-sm px-6 py-3 rounded-full bg-orange-500 text-white text-sm font-bold uppercase tracking-wider shadow-md hover:bg-orange-600 active:bg-orange-700 transition-colors"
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
  onClose: () => void;
  onCopy: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  const canCopy = Boolean(publicUrl);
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
            />
          </div>
        </div>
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
  ];
  return (
    <div role="tablist" aria-label="Editor sections" className="flex border-b border-ink-100 bg-ink-50">
      {sections.map((s) => (
        <button
          key={s.id}
          role="tab"
          type="button"
          aria-selected={active === s.id}
          data-testid={`link-page-tab-${s.id}`}
          onClick={() => onChange(s.id)}
          className={`flex-1 flex flex-col items-center gap-1 py-3 text-[11px] font-semibold border-b-2 transition-colors
            ${active === s.id
              ? 'text-brand-700 border-brand-600 bg-white'
              : 'text-ink-500 border-transparent hover:text-ink-700 hover:bg-white/60'}`}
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
}: {
  page: LinkPage;
  ownerTier: LinkPageTier;
  activeThemeId: string;
  onPickTheme: (theme: LinkPageThemeDefinition) => void;
  /** null clears the override so the theme's own fontBody wins. */
  onPickFontFamily: (value: NonNullable<LinkPage['fontFamily']> | null) => void;
  /** null clears the override so the theme's own size tokens win. */
  onPickFontScale: (value: NonNullable<LinkPage['fontScale']> | null) => void;
}) {
  const activeFamily = page.fontFamily ?? null;
  const activeScale = page.fontScale ?? null;
  return (
    <div>
      <SectionLabel>Theme</SectionLabel>
      <p className="text-[11px] text-ink-500 mb-3">
        Each theme is a complete design — background, typography, button shape and spacing all change together.
      </p>
      {/* Owner directive 2026-12-26: themes render as round buttons
          carrying the theme's own palette, with the name + description
          printed directly underneath. No border card, no container
          chrome — just the swatch and the text, the same visual pattern
          as the solid-colour grid. */}
      <div className="grid grid-cols-3 gap-3" data-testid="link-page-theme-grid">
        {LINK_PAGE_THEMES.map((t) => {
          const locked = !isThemeAllowed(t.id, ownerTier);
          const selected = activeThemeId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onPickTheme(t)}
              data-testid={`link-page-theme-${t.id}`}
              title={t.label}
              className="group flex flex-col items-center gap-1.5 focus:outline-none"
            >
              <span
                aria-hidden="true"
                className={`relative block w-12 h-12 rounded-full ring-1 transition ${t.palette.background}
                  ${selected
                    ? 'ring-2 ring-brand-500 shadow-md'
                    : 'ring-ink-200 group-hover:ring-brand-300'}`}
              >
                {locked && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 grid place-items-center text-sm"
                  >
                    🔒
                  </span>
                )}
                {selected && !locked && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white text-brand-600 grid place-items-center text-[8px] font-black shadow"
                  >
                    ✓
                  </span>
                )}
              </span>
              <span
                className={`text-xs font-semibold leading-tight text-center
                  ${selected ? 'text-brand-700' : 'text-ink-800 group-hover:text-ink-900'}`}
              >
                {t.label}
              </span>
              <span className="text-[10px] font-normal text-ink-500 leading-snug text-center line-clamp-2">
                {locked ? `Requires ${t.tierRequired} · preview only` : t.description}
              </span>
            </button>
          );
        })}
      </div>
      {/* Owner directive 2026-12-26: font and size are dropdown menus.
          "Theme" is the no-override value — the theme's own fontBody /
          size tokens win. Picking any other value persists the choice
          via patchHeader so the public page renders with the override. */}
      <div className="mt-4 grid grid-cols-2 gap-2">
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
            className="w-full px-2 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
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
            className="w-full px-2 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
          >
            <option value="">Theme</option>
            {LINK_PAGE_FONT_SCALE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-4 text-[10px] text-ink-400 leading-relaxed">
        Custom accent/text colour pickers and background-media upload are
        reserved for a separate release — no new storage or migration this round.
      </p>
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
  staged,
  onStage,
  onApply,
  onCancel,
  onUploadComplete,
}: {
  page: LinkPage;
  catalogue: readonly PublicLibraryBackground[];
  previewActive: boolean;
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
          className="mb-3 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
            Private preview — pending licences
          </p>
          <p className="mt-0.5 text-[10px] text-orange-800 leading-snug">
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
          className="mt-1 w-full px-3 py-2 rounded-lg border border-ink-200 bg-white text-xs font-semibold text-ink-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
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
                          ? 'ring-orange-500 shadow-md'
                          : 'ring-transparent hover:ring-orange-300'}`}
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
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white text-orange-600 grid place-items-center text-[10px] font-black shadow"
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
          className="mt-2 w-full px-3 py-2 rounded-lg bg-orange-500 text-white text-xs font-bold uppercase tracking-wider hover:bg-orange-600 disabled:opacity-60"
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
                ? 'ring-orange-500 shadow-md'
                : 'ring-transparent hover:ring-orange-300'}`}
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
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white text-orange-600 grid place-items-center text-[10px] font-black shadow"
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
 * collection. Owner directive 2026-12-26: "user must have option
 * backgrounds just standard color option" + "we can fit more colors".
 * No `#` prefix on stored refs — the resolver prepends it at render
 * time. All entries are 6 lowercase hex chars; validator enforces.
 */
const SOLID_COLOR_SWATCHES: ReadonlyArray<{ hex6: string; label: string }> = [
  // Neutrals / warm
  { hex6: 'ffffff', label: 'White' },
  { hex6: 'f5f1e8', label: 'Warm sand' },
  { hex6: 'e8ddc0', label: 'Cream' },
  { hex6: 'd6cfc0', label: 'Linen' },
  { hex6: '94a3b8', label: 'Pebble' },
  { hex6: '334155', label: 'Slate' },
  { hex6: '0b0e1a', label: 'Ink' },
  { hex6: '000000', label: 'Black' },
  // Warm / brand
  { hex6: 'ff7200', label: 'NX orange' },
  { hex6: 'ffc107', label: 'Amber' },
  { hex6: 'fde68a', label: 'Butter' },
  { hex6: 'ff4e50', label: 'Rose' },
  { hex6: 'be123c', label: 'Crimson' },
  { hex6: 'f472b6', label: 'Pink' },
  { hex6: 'a855f7', label: 'Purple' },
  { hex6: '6366f1', label: 'Indigo' },
  // Cool
  { hex6: '60a5fa', label: 'Sky' },
  { hex6: '1d4ed8', label: 'Blue' },
  { hex6: '0e7490', label: 'Deep teal' },
  { hex6: '1fb6a8', label: 'Teal' },
  { hex6: '7adfbb', label: 'Mint' },
  { hex6: '22c55e', label: 'Green' },
  { hex6: '365314', label: 'Olive' },
  { hex6: '713f12', label: 'Bronze' },
];

function SolidColorGrid({
  activeHex,
  onPick,
}: {
  activeHex: string | null;
  onPick: (hex6: string) => void | Promise<void>;
}) {
  // Owner directive 2026-12-26: each swatch is a round button showing
  // the page colour, with the colour name printed underneath.
  return (
    <div
      data-testid="link-page-bg-colors"
      className="grid grid-cols-4 gap-2"
    >
      {SOLID_COLOR_SWATCHES.map((s) => {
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
              className={`relative block w-10 h-10 rounded-full ring-1 transition
                ${selected
                  ? 'ring-2 ring-orange-500 shadow-md'
                  : 'ring-ink-200 group-hover:ring-orange-300'}`}
              style={{ backgroundColor: `#${s.hex6}` }}
            >
              {selected && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white text-orange-600 grid place-items-center text-[8px] font-black shadow"
                >
                  ✓
                </span>
              )}
            </span>
            <span
              className={`text-[10px] font-semibold leading-tight text-center truncate max-w-full
                ${selected ? 'text-orange-700' : 'text-ink-700 group-hover:text-ink-900'}`}
            >
              {s.label}
            </span>
          </button>
        );
      })}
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
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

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
      await onPatch({ avatarOverride: dataUrl });
    } catch {
      setAvatarError('Could not read that image. Try another.');
    } finally {
      setAvatarBusy(false);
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
      </div>
      {avatarBusy && <p className="text-[10px] text-ink-500 mb-2">Processing photo…</p>}
      {avatarError && <p className="text-[10px] text-rose-600 mb-2" data-testid="link-page-avatar-error">{avatarError}</p>}

      <TextField label="Display name" value={page.displayName} onCommit={(v) => onPatch({ displayName: v })} testId="link-page-display-name" />
      <TextField label="Short description (intro, max 160)" value={page.intro ?? ''} onCommit={(v) => onPatch({ intro: v })} testId="link-page-intro" multiline />
      <TextField label="Long description (max 800)" value={page.description ?? ''} onCommit={(v) => onPatch({ description: v })} testId="link-page-description" multiline />
      <TextField label="Location label (optional)" value={page.locationLabel ?? ''} onCommit={(v) => onPatch({ locationLabel: v })} testId="link-page-location" />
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
 *  Links panel — add, edit, reorder, hide, delete
 * -------------------------------------------------------------------------- */

function LinksPanel({
  page,
  onAdd,
  onPatch,
  onRemove,
  onReorder,
}: {
  page: LinkPage;
  onAdd: (input: { title: string; url: string; category: LinkEntry['category'] }) => Promise<unknown>;
  onPatch: (linkId: string, patch: Partial<LinkEntry>) => Promise<void>;
  onRemove: (linkId: string) => Promise<void>;
  onReorder: (fromIdx: number, toIdx: number) => Promise<void>;
}) {
  return (
    <div>
      <SectionLabel>Links ({page.links.length})</SectionLabel>
      <ul className="flex flex-col gap-2 mb-3" role="list" data-testid="link-page-link-list">
        {page.links.map((link, idx) => (
          <li key={link.id}>
            <LinkRow
              link={link}
              onPatch={(p) => onPatch(link.id, p)}
              onDelete={() => onRemove(link.id)}
              onMoveUp={() => onReorder(idx, idx - 1)}
              onMoveDown={() => onReorder(idx, idx + 1)}
              canMoveUp={idx > 0}
              canMoveDown={idx < page.links.length - 1}
            />
          </li>
        ))}
      </ul>
      <AddLinkRow onAdd={onAdd} />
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
  const bgClass = rendered.usedPaletteFallback ? theme.palette.background : '';
  return (
    <div
      data-testid="link-page-preview"
      data-bg-fallback={rendered.usedPaletteFallback ? 'palette' : 'image'}
      style={rendered.usedPaletteFallback ? undefined : rendered.style}
      className={`relative min-h-full w-full ${bgClass} ${design.fontBody} flex flex-col items-center`}
    >
      {!rendered.usedPaletteFallback && rendered.scrimClass && (
        <span
          aria-hidden="true"
          data-testid="link-page-preview-scrim"
          className={`pointer-events-none absolute inset-0 ${rendered.scrimClass}`}
        />
      )}
      <div className={`relative w-full max-w-md px-5 ${design.headerPadTop} pb-6 flex flex-col ${headerAlignClass}`}>
        <div className={`relative ${design.avatarSize} ${design.avatarShape} ring-4 ${theme.palette.avatarRing} shadow-lg bg-white/5 overflow-hidden grid place-items-center`}>
          {page.avatarOverride ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={page.avatarOverride} alt={page.displayName} className="w-full h-full object-cover" loading="eager" decoding="sync" />
          ) : (
            <span className={`text-3xl font-black ${design.headerExtraClasses} ${theme.palette.headerText}`} aria-hidden="true">
              {previewInitials(page.displayName)}
            </span>
          )}
        </div>
        <h2 className={`mt-4 ${design.headerFontClasses} ${design.headerExtraClasses} ${design.fontHeader} ${theme.palette.headerText}`}>
          {page.displayName}
        </h2>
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

      <ul className={`relative w-full max-w-md px-5 pb-4 flex flex-col ${design.linkGap}`} role="list" aria-label="Links preview">
        {visibleLinks.length === 0 && (
          <li>
            <div className={`${design.buttonRadius} border-2 border-dashed px-4 py-6 text-center ${theme.palette.subtleText} border-current/20`}>
              <p className="text-xs font-semibold">Nothing here yet</p>
              <p className="mt-1 text-[11px] opacity-80">Add a link in the Links tab →</p>
            </div>
          </li>
        )}
        {visibleLinks.map((link) => (
          <li key={link.id}>
            <div
              data-testid={`link-page-preview-entry-${link.id}`}
              className={`group relative flex items-center gap-3 w-full ${design.buttonPadding} ${design.buttonRadius} ${design.buttonFontClasses} ${design.buttonShadow} ${previewButtonClass(theme, link.style ?? design.defaultButtonStyle)} ${rendered.buttonAdaptClass}`}
            >
              <span className={`flex-none grid place-items-center w-8 h-8 ${design.buttonRadius} bg-current/10`}>
                <PreviewCategoryIcon category={link.category} />
              </span>
              <span className="flex-1 min-w-0 text-center truncate">{link.title}</span>
            </div>
          </li>
        ))}
      </ul>

      {page.description && (
        <div className="relative w-full max-w-md px-5 pt-2">
          <p className={`text-center ${design.introFontClasses} ${theme.palette.subtleText}`}>
            {page.description}
          </p>
        </div>
      )}

      <div className="relative w-full max-w-md px-5 pt-8 pb-6 flex flex-col items-center">
        <span className={`text-[9px] font-bold uppercase tracking-[0.2em] ${theme.palette.subtleText} opacity-70`}>
          Nexapp.id
        </span>
      </div>
    </div>
  );
}

function previewInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'N';
}

function previewButtonClass(theme: LinkPageThemeDefinition, style: NonNullable<LinkEntry['style']> | LinkPageThemeDesign['defaultButtonStyle']): string {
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
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
  testId?: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => { setLocal(value); }, [value]);
  return (
    <label className="block mb-3">
      <span className="block text-[11px] font-semibold text-ink-600 mb-1">{label}</span>
      {multiline ? (
        <textarea
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          rows={2}
          className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      ) : (
        <input
          type="text"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      )}
    </label>
  );
}

function LinkRow({
  link, onPatch, onDelete, onMoveUp, onMoveDown, canMoveUp, canMoveDown,
}: {
  link: LinkEntry;
  onPatch: (patch: Partial<LinkEntry>) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const [title, setTitle] = useState(link.title);
  const [url, setUrl] = useState(link.url);
  const [category, setCategory] = useState<LinkEntry['category']>(link.category);
  const [open, setOpen] = useState(false);
  const categoryLabel = useMemo(() => getLinkCategoryDefinition(link.category).label, [link.category]);
  useEffect(() => { setTitle(link.title); setUrl(link.url); setCategory(link.category); }, [link.title, link.url, link.category]);

  return (
    <div
      data-testid={`link-page-link-${link.id}`}
      className={`border rounded-xl px-3 py-2 ${link.enabled ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 opacity-70'}`}
    >
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{link.title}</p>
          <p className="text-[10px] text-ink-500 truncate">{categoryLabel} · {link.url}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Move up"   disabled={!canMoveUp}   onClick={onMoveUp}   className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-up-${link.id}`}>↑</button>
          <button type="button" aria-label="Move down" disabled={!canMoveDown} onClick={onMoveDown} className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-down-${link.id}`}>↓</button>
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-[11px] font-semibold text-brand-600" data-testid={`link-page-edit-${link.id}`}>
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
}: {
  onAdd: (input: { title: string; url: string; category: LinkEntry['category'] }) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<LinkEntry['category']>('website');
  const [working, setWorking] = useState(false);
  const [touchedUrl, setTouchedUrl] = useState(false);

  const trimmedUrl = url.trim();
  const trimmedTitle = title.trim();
  const urlError = trimmedUrl.length === 0
    ? null
    : (validateLinkUrl(trimmedUrl).ok ? null : 'Enter a valid https:// URL');
  const canSubmit = trimmedTitle.length > 0 && trimmedUrl.length > 0 && urlError === null && !working;
  const showUrlError = touchedUrl && urlError !== null;

  return (
    <div className="border-2 border-dashed border-ink-200 rounded-xl px-3 py-3 bg-ink-50/40" data-testid="link-page-add-row">
      <p className="text-[11px] font-bold text-ink-600 uppercase tracking-wider mb-2">Add a link</p>
      <label className="block mb-2">
        <span className="sr-only">Title</span>
        <input
          placeholder="e.g. My online shop"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="link-page-add-title"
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
      <div className="flex items-center gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as LinkEntry['category'])}
          data-testid="link-page-add-category"
          className="flex-1 rounded-md border border-ink-200 px-2 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        >
          {LINK_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button
          type="button"
          disabled={!canSubmit}
          data-testid="link-page-add-submit"
          onClick={async () => {
            setWorking(true);
            await onAdd({ title: trimmedTitle, url: trimmedUrl, category });
            setWorking(false);
            setTitle('');
            setUrl('');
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
