/**
 * NEX Link Page — isolated persistence module.
 *
 * Deliberately kept OUT of src/lib/data/store.ts to keep the Link Page
 * feature a self-contained module. Reasons:
 *   - The main store.ts has prior regression history around unrelated
 *     product-upload / status work; adding more top-level buckets is
 *     a bigger blast radius than needed.
 *   - A Link Page can be swapped to a Supabase-backed implementation
 *     independently of the core app store when the gate is cleared.
 *
 * Persistence model:
 *   - Pure in-memory Map + a flat JSON sidecar at data/link-pages.json.
 *   - Write-through debounced via a 50ms microtask tail so bursts of
 *     editor edits don't thrash disk.
 *   - Reads are synchronous once the module has loaded; callers must
 *     `await ensureLoaded()` once at the top of each request handler.
 *
 * Invariants enforced here (not in validation.ts):
 *   - One LinkPage per ownerUserId. `getOrCreateLinkPage` ensures this.
 *   - Link entries are renumbered 0..N-1 on every reorder/add/delete.
 *   - Published flag always has a `publishedAt` stamp when true, and
 *     captures `publishedSlug` at that moment.
 *   - Events are append-only. There is no event delete API by design;
 *     analytics are an audit log, not a mutable record.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  LinkEntry,
  LinkPage,
  LinkPageBookingAvailability,
  LinkPageContactActions,
  LinkPageEcosystemBadgeId,
  LinkPageEnquiryForm,
  LinkPageEvent,
  LinkPageEventKind,
  LinkPageGalleryItem,
  LinkPageLocation,
  LinkPageProductShowcase,
  LinkPageSocialFooter,
  LinkPageStats,
  LinkPageTestimonial,
} from './types.ts';
import type { LinkPageBackground } from './backgrounds/types.ts';
import type { LinkLayout, LinkPageFontFamily, LinkPageFontScale, LinkPageButtonColor, LinkPageButtonEffect, LinkPageButtonAnimation, LinkPageLogoKind, LinkPageHero } from './types.ts';
import { DEFAULT_BACKGROUND } from './backgrounds/types.ts';
import { DEFAULT_LINK_PAGE_THEME_ID, toStoredTheme } from './themes.ts';
import { resolvePersistenceMode } from './persistence-mode.ts';

interface LinkPageStore {
  /** Keyed by LinkPage.id. */
  pages: Record<string, LinkPage>;
  /** Index: ownerUserId → pageId for O(1) owner lookup. */
  ownerIndex: Record<string, string>;
  /** Index: publishedSlug → pageId (only published pages). */
  publishedIndex: Record<string, string>;
  /** All analytics events — newest last. */
  events: LinkPageEvent[];
}

const DATA_FILE = path.join(process.cwd(), 'data', 'link-pages.json');

let mem: LinkPageStore | null = null;
let loadPromise: Promise<LinkPageStore> | null = null;
let persistTimer: NodeJS.Timeout | null = null;

function emptyStore(): LinkPageStore {
  return { pages: {}, ownerIndex: {}, publishedIndex: {}, events: [] };
}

async function load(): Promise<LinkPageStore> {
  if (mem) return mem;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LinkPageStore>;
      mem = {
        pages: parsed.pages ?? {},
        ownerIndex: parsed.ownerIndex ?? {},
        publishedIndex: parsed.publishedIndex ?? {},
        events: Array.isArray(parsed.events) ? parsed.events : [],
      };
      // Rebuild indexes defensively — if a hand-edit broke them we
      // recover rather than serving stale lookups.
      rebuildIndexes(mem);
    } catch {
      mem = emptyStore();
    }
    return mem;
  })();
  return loadPromise;
}

function rebuildIndexes(s: LinkPageStore): void {
  s.ownerIndex = {};
  s.publishedIndex = {};
  for (const page of Object.values(s.pages)) {
    s.ownerIndex[page.ownerUserId] = page.id;
    if (page.published && page.publishedSlug) {
      s.publishedIndex[page.publishedSlug] = page.id;
    }
  }
}

function persistSoon(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(async () => {
    persistTimer = null;
    if (!mem) return;
    try {
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(mem, null, 2), 'utf8');
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[link-page] persist failed:', (e as Error).message);
    }
  }, 50);
}

/** Call at the top of each request handler. Idempotent. */
export async function ensureLoaded(): Promise<void> {
  // Persistence mode guard — fails LOUDLY when a production boot would
  // otherwise silently default to the JSON sidecar. Caches the resolved
  // mode after the first successful check so we don't re-parse env on
  // every request.
  const mode = resolvePersistenceMode();
  if (mode === 'supabase') {
    // Supabase adapter wiring is scheduled but not yet connected. Refuse
    // to boot rather than silently serving the JSON sidecar in prod.
    throw new Error(
      'link_page_supabase_adapter_not_wired: ' +
      'NX_LINK_PAGE_ADAPTER=supabase is set but the Supabase-backed ' +
      'Link Page store is not yet connected. Apply migration 0012 and ' +
      'wire the adapter before enabling this mode.',
    );
  }
  await load();
}

/* -------------------------------------------------------------------------- */
/* Guest-draft expiry (v5.2 §6)                                                */
/* -------------------------------------------------------------------------- */

const SEVENTY_TWO_HOURS_MS = 72 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * v5.2 §6 empty-draft predicate. Seven user-authored fields must all be
 * pristine for a draft to count as empty. The display name is compared
 * against `ownerDefaultDisplayName` because the store seeds a
 * placeholder ("Your NEX page") on create — that placeholder must not
 * disqualify a truly empty draft.
 */
export function isEmptyLinkPageDraft(
  page: LinkPage,
  ownerDefaultDisplayName: string,
): boolean {
  const defaultName = ownerDefaultDisplayName || 'Your NEX page';
  return (
    page.displayName === defaultName &&
    (page.intro ?? '') === '' &&
    (page.description ?? '') === '' &&
    (page.locationLabel ?? '') === '' &&
    (page.avatarOverride ?? '') === '' &&
    page.theme.id === DEFAULT_LINK_PAGE_THEME_ID &&
    page.links.length === 0
  );
}

/** Delete by pageId — releases the publishedIndex entry if any. */
export function deleteLinkPage(pageId: string): boolean {
  if (!mem) return false;
  const page = mem.pages[pageId];
  if (!page) return false;
  if (page.publishedSlug) delete mem.publishedIndex[page.publishedSlug];
  delete mem.ownerIndex[page.ownerUserId];
  delete mem.pages[pageId];
  persistSoon();
  return true;
}

/**
 * Lazy sweep (v5.2 §6). Mirrors the `sweepExpiredInvitations` pattern in
 * `src/lib/data/store.ts:840-855` — called at the top of each mutating
 * handler. Drops unpublished empty drafts older than 72h and unpublished
 * non-empty drafts older than 30d. Published pages are NEVER swept.
 *
 * Returns the number of pages removed, for optional audit emit.
 */
export function sweepExpiredLinkPageDrafts(
  ownerDefaultDisplayName: string,
  nowMs: number = Date.now(),
): number {
  if (!mem) return 0;
  let removed = 0;
  for (const page of Object.values(mem.pages)) {
    if (page.published) continue;
    const ageMs = nowMs - Date.parse(page.updatedAt);
    if (!Number.isFinite(ageMs)) continue;
    const empty = isEmptyLinkPageDraft(page, ownerDefaultDisplayName);
    const over72h = ageMs > SEVENTY_TWO_HOURS_MS;
    const over30d = ageMs > THIRTY_DAYS_MS;
    if ((empty && over72h) || over30d) {
      delete mem.ownerIndex[page.ownerUserId];
      delete mem.pages[page.id];
      removed++;
    }
  }
  if (removed > 0) persistSoon();
  return removed;
}

/* -------------------------------------------------------------------------- */
/* Monotonic client-sequence (v5.2 §4)                                         */
/* -------------------------------------------------------------------------- */

export interface ClientSeqResult {
  /** True when the incoming seq advanced past the server's current. */
  accepted: boolean;
  /** Server's current lastClientSeq (null = never written). */
  current: number | null;
}

/**
 * Compare-and-advance. Returns `accepted:false` without mutating when
 * `incoming <= current`. Caller returns 409 `stale_write` with echo in
 * that case. Returns `accepted:true` and advances `lastClientSeq` to
 * `incoming` otherwise. Synchronous — no await between read and write.
 *
 * `incoming === undefined` means the caller is a pre-CAS legacy client
 * (or a guest that just arrived) — we accept and seed from 1.
 */
export function consumeClientSeq(
  ownerUserId: string,
  incoming: number | undefined,
): ClientSeqResult {
  if (!mem) return { accepted: false, current: null };
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return { accepted: false, current: null };
  const current = page.lastClientSeq;
  if (incoming === undefined) {
    // Legacy / no-seq caller: accept and seed/advance by 1.
    page.lastClientSeq = (current ?? 0) + 1;
    return { accepted: true, current: page.lastClientSeq };
  }
  if (!Number.isFinite(incoming) || incoming < 0) {
    return { accepted: false, current };
  }
  if (current !== null && incoming <= current) {
    return { accepted: false, current };
  }
  page.lastClientSeq = incoming;
  return { accepted: true, current: incoming };
}

function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}${rand}`;
}

/** Return the LinkPage for an owner, or null if none exists yet. */
export function getLinkPageByOwner(ownerUserId: string): LinkPage | null {
  if (!mem) return null;
  const pageId = mem.ownerIndex[ownerUserId];
  if (!pageId) return null;
  return mem.pages[pageId] ?? null;
}

/** Return a published LinkPage by its captured slug, or null. */
export function getPublishedLinkPageBySlug(slug: string): LinkPage | null {
  if (!mem) return null;
  const pageId = mem.publishedIndex[slug];
  if (!pageId) return null;
  const page = mem.pages[pageId];
  if (!page || !page.published) return null;
  return page;
}

export interface CreateLinkPageInput {
  ownerUserId: string;
  displayName: string;
}

/**
 * Create a Link Page for an owner, or return the existing one. Safe to
 * call on every editor-open; never creates duplicates.
 */
export function getOrCreateLinkPage(input: CreateLinkPageInput): LinkPage {
  if (!mem) throw new Error('link-page store not loaded');
  const existing = getLinkPageByOwner(input.ownerUserId);
  if (existing) return existing;
  const now = new Date().toISOString();
  const page: LinkPage = {
    id: newId('lp'),
    ownerUserId: input.ownerUserId,
    publishedSlug: null,
    displayName: input.displayName,
    intro: null,
    description: null,
    locationLabel: null,
    avatarOverride: null,
    theme: toStoredTheme(DEFAULT_LINK_PAGE_THEME_ID),
    background: { ...DEFAULT_BACKGROUND },
    links: [],
    published: false,
    publishedAt: null,
    unpublishedAt: null,
    createdAt: now,
    updatedAt: now,
    lastClientSeq: null,
  };
  mem.pages[page.id] = page;
  mem.ownerIndex[page.ownerUserId] = page.id;
  persistSoon();
  return page;
}

export interface UpdateLinkPagePatch {
  displayName?: string;
  intro?: string | null;
  description?: string | null;
  locationLabel?: string | null;
  avatarOverride?: string | null;
  themeId?: string;
  background?: LinkPageBackground;
  fontFamily?: LinkPageFontFamily | null;
  fontScale?: LinkPageFontScale | null;
  /**
   * Owner-chosen link button layout. `null` clears the override so the
   * renderer falls back to the free-tier default ('stack'). Link data
   * is untouched — reorders, titles and URLs survive a layout change.
   */
  linkLayout?: LinkLayout | null;
  /**
   * Primary business location (Business+ feature, 2026-12-26). Pass
   * `null` to clear. Passing a full object overwrites the saved
   * location. Entitlement is a route-level concern — the store does
   * not gate here.
   */
  primaryLocation?: LinkPageLocation | null;
  /**
   * Owner-chosen link-button colour token. `null` clears the override
   * so the renderer falls back to the active theme's palette.
   * Available to every tier — no gate.
   */
  buttonColor?: LinkPageButtonColor | null;
  /**
   * Owner-chosen 3D depth treatment. `null` clears (renderer falls
   * back to 'flat'). Entitlement is a route-level concern — paid
   * effects (raised / deep / glow) require Creator+ tier.
   */
  buttonEffect?: LinkPageButtonEffect | null;
  /**
   * Owner-chosen button brightness shade — signed integer in [−50, +50].
   * `null` clears to 0 (no adjustment). Free on every tier.
   */
  buttonColorShade?: number | null;
  /**
   * Owner-chosen button animation. `null` clears to 'none'. Entitlement
   * is a route-level concern — the fancy animations ('dance', 'wiggle',
   * 'shake') require Creator+ tier.
   */
  buttonAnimation?: LinkPageButtonAnimation | null;
  /**
   * Owner-chosen logo media kind ('image' | 'video'). `null` clears to
   * 'image' (default). See `LinkPage.logoKind`. Owner directive 2026-12-30.
   */
  logoKind?: LinkPageLogoKind | null;
  /**
   * Owner-chosen top-of-page hero section. `null` clears (no hero band).
   * Owner directive 2026-12-30.
   */
  hero?: LinkPageHero | null;
  /**
   * Owner-chosen featured link reference. `null` clears (no featured
   * surface rendered). Ownership — the referenced id must belong to
   * this owner's own `links` — is a route-level concern; the store
   * trusts the caller because `updateLinkPage` is scoped by
   * `ownerUserId` already. Not entitlement-gated.
   */
  featuredLinkId?: string | null;
  /**
   * Wave 1 / Wave 2 capability patches (2026-12-28). Each is independent
   * — the API handler composes them into a single PATCH so the editor
   * can save any subset in one request. Pass `null` to clear.
   */
  contactActions?: LinkPageContactActions | null;
  bookingAvailability?: LinkPageBookingAvailability | null;
  testimonials?: readonly LinkPageTestimonial[] | null;
  gallery?: readonly LinkPageGalleryItem[] | null;
  enquiryForm?: LinkPageEnquiryForm | null;
  ecosystemBadges?: readonly LinkPageEcosystemBadgeId[] | null;
  /**
   * Product Showcase (owner directive 2026-12-30). References-by-id into
   * the owner's own NEX Shop. Pass `null` to clear. Not entitlement-
   * gated at the store; the public renderer collapses limits at render
   * time if the owner's tier changes.
   */
  productShowcase?: LinkPageProductShowcase | null;
  /**
   * Social Media Footer (owner directive 2026-12-30). Pass `null` to
   * clear. Items are owner-authored URLs rendered as recognised brand
   * icon chips below the product showcase.
   */
  socialFooter?: LinkPageSocialFooter | null;
}

/** Patch header/profile fields. Returns the updated page. */
export function updateLinkPage(
  ownerUserId: string,
  patch: UpdateLinkPagePatch,
): LinkPage | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  if (patch.displayName !== undefined) page.displayName = patch.displayName;
  if (patch.intro !== undefined) page.intro = patch.intro;
  if (patch.description !== undefined) page.description = patch.description;
  if (patch.locationLabel !== undefined) page.locationLabel = patch.locationLabel;
  if (patch.avatarOverride !== undefined) page.avatarOverride = patch.avatarOverride;
  if (patch.themeId !== undefined) page.theme = toStoredTheme(patch.themeId);
  if (patch.background !== undefined) page.background = patch.background;
  if (patch.fontFamily !== undefined) page.fontFamily = patch.fontFamily;
  if (patch.fontScale !== undefined) page.fontScale = patch.fontScale;
  if (patch.linkLayout !== undefined) page.linkLayout = patch.linkLayout;
  if (patch.primaryLocation !== undefined) page.primaryLocation = patch.primaryLocation;
  if (patch.buttonColor !== undefined) page.buttonColor = patch.buttonColor;
  if (patch.buttonEffect !== undefined) page.buttonEffect = patch.buttonEffect;
  if (patch.buttonColorShade !== undefined) page.buttonColorShade = patch.buttonColorShade;
  if (patch.buttonAnimation !== undefined) page.buttonAnimation = patch.buttonAnimation;
  if (patch.logoKind !== undefined) page.logoKind = patch.logoKind;
  if (patch.hero !== undefined) page.hero = patch.hero;
  if (patch.featuredLinkId !== undefined) page.featuredLinkId = patch.featuredLinkId;
  if (patch.contactActions !== undefined) page.contactActions = patch.contactActions;
  if (patch.bookingAvailability !== undefined) page.bookingAvailability = patch.bookingAvailability;
  if (patch.testimonials !== undefined) page.testimonials = patch.testimonials;
  if (patch.gallery !== undefined) page.gallery = patch.gallery;
  if (patch.enquiryForm !== undefined) page.enquiryForm = patch.enquiryForm;
  if (patch.ecosystemBadges !== undefined) page.ecosystemBadges = patch.ecosystemBadges;
  if (patch.productShowcase !== undefined) page.productShowcase = patch.productShowcase;
  if (patch.socialFooter !== undefined) page.socialFooter = patch.socialFooter;
  page.updatedAt = new Date().toISOString();
  persistSoon();
  return page;
}

export interface NewLinkInput {
  title: string;
  url: string;
  category: LinkEntry['category'];
  style?: LinkEntry['style'];
  color?: LinkPageButtonColor | null;
}

/** Append a link to the end of the owner's page. */
export function appendLink(
  ownerUserId: string,
  input: NewLinkInput,
): LinkEntry | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  const now = new Date().toISOString();
  const entry: LinkEntry = {
    id: newId('lk'),
    title: input.title,
    url: input.url,
    category: input.category,
    style: input.style,
    ...(input.color !== undefined ? { color: input.color } : {}),
    enabled: true,
    order: page.links.length,
    createdAt: now,
    updatedAt: now,
  };
  page.links.push(entry);
  page.updatedAt = now;
  persistSoon();
  return entry;
}

export interface LinkPatch {
  title?: string;
  url?: string;
  category?: LinkEntry['category'];
  style?: LinkEntry['style'];
  color?: LinkPageButtonColor | null;
  enabled?: boolean;
}

export function updateLink(
  ownerUserId: string,
  linkId: string,
  patch: LinkPatch,
): LinkEntry | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  const idx = page.links.findIndex((l) => l.id === linkId);
  if (idx === -1) return null;
  const target = page.links[idx]!;
  if (patch.title !== undefined) target.title = patch.title;
  if (patch.url !== undefined) target.url = patch.url;
  if (patch.category !== undefined) target.category = patch.category;
  if (patch.style !== undefined) target.style = patch.style;
  if (patch.color !== undefined) target.color = patch.color;
  if (patch.enabled !== undefined) target.enabled = patch.enabled;
  target.updatedAt = new Date().toISOString();
  page.updatedAt = target.updatedAt;
  persistSoon();
  return target;
}

export function deleteLink(ownerUserId: string, linkId: string): boolean {
  if (!mem) return false;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return false;
  const before = page.links.length;
  page.links = page.links.filter((l) => l.id !== linkId);
  if (page.links.length === before) return false;
  page.links.forEach((l, i) => { l.order = i; });
  // Featured-link integrity: if the deleted link was featured, clear the
  // dangling reference so the public page never renders a broken
  // featured surface. The owner can feature a different link afterwards.
  if (page.featuredLinkId === linkId) {
    page.featuredLinkId = null;
  }
  page.updatedAt = new Date().toISOString();
  persistSoon();
  return true;
}

/**
 * Reorder links. Accepts an array of link ids in the desired order;
 * any ids missing from the input keep their relative order at the
 * tail — a partial reorder never silently drops a row.
 */
export function reorderLinks(
  ownerUserId: string,
  orderedIds: readonly string[],
): LinkEntry[] | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  const byId = new Map(page.links.map((l) => [l.id, l] as const));
  const next: LinkEntry[] = [];
  const seen = new Set<string>();
  for (const id of orderedIds) {
    const entry = byId.get(id);
    if (entry && !seen.has(id)) {
      next.push(entry);
      seen.add(id);
    }
  }
  for (const entry of page.links) {
    if (!seen.has(entry.id)) next.push(entry);
  }
  next.forEach((l, i) => { l.order = i; });
  page.links = next;
  page.updatedAt = new Date().toISOString();
  persistSoon();
  return page.links;
}

/**
 * Publish or unpublish. Capturing the slug at publish time makes
 * the public URL stable even if the owner renames their NexUser.slug
 * mid-session — see types.ts contract.
 */
export function publishLinkPage(
  ownerUserId: string,
  slug: string,
): LinkPage | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  // If the owner previously published under a different slug, release
  // that index before re-claiming.
  if (page.publishedSlug && page.publishedSlug !== slug) {
    delete mem.publishedIndex[page.publishedSlug];
  }
  page.publishedSlug = slug;
  page.published = true;
  page.publishedAt = new Date().toISOString();
  page.unpublishedAt = null;
  page.updatedAt = page.publishedAt;
  mem.publishedIndex[slug] = page.id;
  persistSoon();
  return page;
}

export function unpublishLinkPage(ownerUserId: string): LinkPage | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  if (page.publishedSlug) delete mem.publishedIndex[page.publishedSlug];
  page.published = false;
  page.unpublishedAt = new Date().toISOString();
  page.updatedAt = page.unpublishedAt;
  persistSoon();
  return page;
}

/* -------------------------------------------------------------------------- */
/* Analytics                                                                   */
/* -------------------------------------------------------------------------- */

export interface RecordEventInput {
  pageId: string;
  ownerUserId: string;
  kind: LinkPageEventKind;
  linkId: string | null;
  viewerUserId: string;
}

/**
 * Append a pageview or click. We do not deduplicate or rate-limit
 * here; callers that need uniqueness (eg "unique viewer") derive it
 * at stats-read time from viewerUserId.
 */
export function recordLinkPageEvent(input: RecordEventInput): LinkPageEvent | null {
  if (!mem) return null;
  if (!mem.pages[input.pageId]) return null;
  const event: LinkPageEvent = {
    id: newId('lpe'),
    pageId: input.pageId,
    ownerUserId: input.ownerUserId,
    kind: input.kind,
    linkId: input.linkId,
    viewerUserId: input.viewerUserId,
    occurredAt: new Date().toISOString(),
  };
  mem.events.push(event);
  persistSoon();
  return event;
}

/**
 * Compute stats for an owner's page. Returns null if no page exists.
 * Deliberately simple: no aggregation table, no time buckets. If this
 * ever starts walking a non-trivial number of events we'll promote
 * it to Supabase with proper aggregation.
 */
export function computeLinkPageStats(ownerUserId: string): LinkPageStats | null {
  if (!mem) return null;
  const page = getLinkPageByOwner(ownerUserId);
  if (!page) return null;
  const events = mem.events.filter((e) => e.pageId === page.id);
  let totalViews = 0;
  let totalClicks = 0;
  const uniqueViewerSet = new Set<string>();
  const perLink = new Map<string, number>();
  let since: string | null = null;
  for (const e of events) {
    if (since === null || e.occurredAt < since) since = e.occurredAt;
    if (e.kind === 'pageview') {
      totalViews++;
      uniqueViewerSet.add(e.viewerUserId);
    } else if (e.kind === 'click' && e.linkId) {
      totalClicks++;
      perLink.set(e.linkId, (perLink.get(e.linkId) ?? 0) + 1);
    }
  }
  return {
    pageId: page.id,
    totalViews,
    uniqueViewers: uniqueViewerSet.size,
    totalClicks,
    perLink: Array.from(perLink.entries()).map(([linkId, clicks]) => ({ linkId, clicks })),
    since,
  };
}

/** Test seam — wipe memory. Dev + test only; API handlers never call this. */
export function __resetForTests(): void {
  mem = emptyStore();
  loadPromise = Promise.resolve(mem);
}
