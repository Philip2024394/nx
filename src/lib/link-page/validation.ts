/**
 * NEX Link Page — input validation.
 *
 * All editor + API inputs flow through these validators. Rules:
 *   - URLs must be https:// (or http:// on localhost for dev only).
 *     We never allow javascript:, data:, mailto:, tel: in link targets
 *     so a hostile page can't smuggle script execution into a public
 *     page rendered on nex.com.
 *   - Title, intro, description have length caps that match the UI.
 *   - Slugs for publish are resolved from NexUser.slug — we do NOT
 *     accept a free-text slug on the editor save. Callers that need
 *     to validate a slug reuse the NexUser slug validator.
 *
 * Returning a plain `{ ok, value } | { ok: false, reason }` lets API
 * handlers map a single `reason` string into a 400 without any zod
 * runtime dependency — the codebase already avoids pulling zod into
 * places that don't need it.
 */
import type {
  LinkCategoryId,
  LinkButtonStyle,
  LinkLayout,
  LinkPageBookingAvailability,
  LinkPageContactActions,
  LinkPageEcosystemBadgeId,
  LinkPageEnquiryForm,
  LinkPageFontFamily,
  LinkPageFontScale,
  LinkPageGalleryItem,
  LinkPageLocation,
  LinkPageTestimonial,
  LocationAddressVisibility,
  WeekdayHours,
  WeeklyHours,
} from './types.ts';
import type { LinkPageBackground, LinkPageBackgroundKind } from './backgrounds/types.ts';
import type { LinkPageButtonColor, LinkPageButtonEffect } from './button-palette.ts';
import {
  LINK_PAGE_BUTTON_COLORS,
  LINK_PAGE_BUTTON_EFFECTS,
  LINK_PAGE_BUTTON_ANIMATIONS,
  BUTTON_SHADE_MIN,
  BUTTON_SHADE_MAX,
  type LinkPageButtonAnimation,
} from './button-palette.ts';
import type {
  LinkPageHero,
  LinkPageLogoKind,
  LinkPageProductShowcase,
  LinkPageProductShowcaseStyle,
  LinkPageSocialFooter,
  LinkPageSocialLink,
  LinkPageSocialPlatform,
} from './types.ts';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

const LINK_CATEGORY_IDS: readonly LinkCategoryId[] = [
  'website', 'social', 'music', 'video',
  'shop', 'contact', 'booking', 'other',
];

const LINK_BUTTON_STYLES: readonly LinkButtonStyle[] = [
  'filled', 'outlined', 'soft', 'glass',
];

const MAX_TITLE = 80;
const MAX_INTRO = 160;
const MAX_DESCRIPTION = 800;
const MAX_LOCATION = 60;
const MAX_URL = 2048;
const MAX_LINKS_PER_PAGE = 50;

/**
 * Validate a public-facing URL used as a link destination.
 * Rejects non-http(s) schemes to avoid script smuggling.
 */
export function validateLinkUrl(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') return { ok: false, reason: 'url_required' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, reason: 'url_required' };
  if (trimmed.length > MAX_URL) return { ok: false, reason: 'url_too_long' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'url_invalid' };
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme === 'https:') return { ok: true, value: parsed.toString() };
  if (scheme === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
    return { ok: true, value: parsed.toString() };
  }
  return { ok: false, reason: 'url_scheme_not_allowed' };
}

/** Validate a link title — required, 1..80 chars after trim. */
export function validateLinkTitle(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') return { ok: false, reason: 'title_required' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, reason: 'title_required' };
  if (trimmed.length > MAX_TITLE) return { ok: false, reason: 'title_too_long' };
  return { ok: true, value: trimmed };
}

/** Validate a link category id against the sealed preset list. */
export function validateLinkCategory(raw: unknown): ValidationResult<LinkCategoryId> {
  if (typeof raw !== 'string') return { ok: false, reason: 'category_required' };
  if (!(LINK_CATEGORY_IDS as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'category_unknown' };
  }
  return { ok: true, value: raw as LinkCategoryId };
}

/** Validate a button style — optional, falls back to theme default. */
export function validateLinkStyle(raw: unknown): ValidationResult<LinkButtonStyle | undefined> {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string') return { ok: false, reason: 'style_invalid' };
  if (!(LINK_BUTTON_STYLES as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'style_unknown' };
  }
  return { ok: true, value: raw as LinkButtonStyle };
}

/** Validate optional intro field — <= 160 chars or null. */
export function validateIntro(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'intro_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > MAX_INTRO) return { ok: false, reason: 'intro_too_long' };
  return { ok: true, value: trimmed };
}

/** Validate optional description field — <= 800 chars or null. */
export function validateDescription(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'description_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > MAX_DESCRIPTION) return { ok: false, reason: 'description_too_long' };
  return { ok: true, value: trimmed };
}

/** Validate optional location label — <= 60 chars or null. */
export function validateLocationLabel(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'location_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > MAX_LOCATION) return { ok: false, reason: 'location_too_long' };
  return { ok: true, value: trimmed };
}

/** Validate a display name — required, 1..80 chars. */
export function validateDisplayName(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') return { ok: false, reason: 'display_name_required' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, reason: 'display_name_required' };
  if (trimmed.length > MAX_TITLE) return { ok: false, reason: 'display_name_too_long' };
  return { ok: true, value: trimmed };
}

/**
 * Validate an avatarOverride value.
 *
 * Accepts three shapes:
 *   - null / empty string → cleared avatar
 *   - https:// URL (<= MAX_URL)
 *   - data:image/(png|jpeg|jpg|webp);base64,... (<= MAX_AVATAR_DATAURL)
 *
 * The data-URL path is a deliberate pragmatic choice (2026-12-25):
 * profile images are stored inline on the page record so we don't need
 * a new storage bucket or upload endpoint. Clients MUST resize before
 * sending — the cap is low enough to prevent casual abuse but high
 * enough for a 384×384 JPEG at 82% quality.
 */
const MAX_AVATAR_DATAURL = 256_000;
// Owner directive 2026-12-30: the logo slot now also accepts a short
// video (mp4 / webm) so an owner can mount a looping avatar. The video
// cap is higher than the image cap because an 8-10s clip at phone
// resolution easily exceeds 256 KB, but still well under the record-size
// budget. The route handler + client-side compressor keep uploads small.
const MAX_AVATAR_VIDEO_DATAURL = 1_200_000;
const AVATAR_IMAGE_DATAURL_PREFIX = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const AVATAR_VIDEO_DATAURL_PREFIX = /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/;

export function validateAvatarOverride(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'avatar_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };

  if (trimmed.startsWith('data:')) {
    // Allow image data-URLs (legacy behaviour) OR video data-URLs
    // (2026-12-30). The MIME prefix is the discriminator; the paired
    // `logoKind` field on the page only tells the renderer which
    // element to mount.
    if (AVATAR_IMAGE_DATAURL_PREFIX.test(trimmed)) {
      if (trimmed.length > MAX_AVATAR_DATAURL) {
        return { ok: false, reason: 'avatar_too_large' };
      }
      return { ok: true, value: trimmed };
    }
    if (AVATAR_VIDEO_DATAURL_PREFIX.test(trimmed)) {
      if (trimmed.length > MAX_AVATAR_VIDEO_DATAURL) {
        return { ok: false, reason: 'avatar_too_large' };
      }
      return { ok: true, value: trimmed };
    }
    return { ok: false, reason: 'avatar_dataurl_invalid' };
  }

  // https URL path.
  if (trimmed.length > MAX_URL) return { ok: false, reason: 'avatar_url_too_long' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'avatar_url_invalid' };
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme === 'https:') return { ok: true, value: parsed.toString() };
  if (scheme === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
    return { ok: true, value: parsed.toString() };
  }
  return { ok: false, reason: 'avatar_scheme_not_allowed' };
}

/**
 * Validate a background selection payload.
 *
 * Accepts three shapes:
 *   - null / undefined → reset to the none/palette fallback
 *   - { kind: 'none' } → explicit reset (ref/position ignored)
 *   - { kind: 'library' | 'upload', ref, positionX, positionY }
 *
 * `ref` is a stable slug (library) OR an upload row id (upload). Both
 * must be short-ish ASCII strings — we don't accept arbitrary URLs. The
 * renderer looks up the actual URL via the catalogue / signed-URL path,
 * so a page record never carries a raw image URL.
 */
const BG_REF_MAX = 120;
const BG_REF_PATTERN = /^[A-Za-z0-9_\-]+$/;
const BG_COLOR_PATTERN = /^[0-9a-f]{6}$/;
const BG_KINDS: readonly LinkPageBackgroundKind[] = ['none', 'library', 'upload', 'color', 'video-upload'];

export function validateBackgroundChoice(raw: unknown): ValidationResult<LinkPageBackground> {
  if (raw === null || raw === undefined) {
    return { ok: true, value: { kind: 'none', ref: null, positionX: 50, positionY: 50 } };
  }
  if (typeof raw !== 'object') return { ok: false, reason: 'background_invalid' };
  const r = raw as Record<string, unknown>;
  const kind = r.kind;
  if (typeof kind !== 'string' || !(BG_KINDS as readonly string[]).includes(kind)) {
    return { ok: false, reason: 'background_kind_invalid' };
  }
  if (kind === 'none') {
    return { ok: true, value: { kind: 'none', ref: null, positionX: 50, positionY: 50 } };
  }
  const refRaw = r.ref;
  if (typeof refRaw !== 'string' || refRaw.length === 0) {
    return { ok: false, reason: 'background_ref_required' };
  }
  if (refRaw.length > BG_REF_MAX || !BG_REF_PATTERN.test(refRaw)) {
    return { ok: false, reason: 'background_ref_invalid' };
  }
  if (kind === 'color' && !BG_COLOR_PATTERN.test(refRaw)) {
    return { ok: false, reason: 'background_ref_invalid' };
  }
  const x = r.positionX;
  const y = r.positionY;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 100) {
    return { ok: false, reason: 'background_position_x_invalid' };
  }
  if (typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > 100) {
    return { ok: false, reason: 'background_position_y_invalid' };
  }
  // posterRef is only meaningful when kind='video-upload'. Nullable — when
  // absent the renderer falls back to a neutral palette scrim.
  let posterRef: string | null = null;
  if (kind === 'video-upload') {
    const pr = r.posterRef;
    if (pr !== undefined && pr !== null) {
      if (typeof pr !== 'string') return { ok: false, reason: 'background_ref_invalid' };
      if (pr.length > BG_REF_MAX || !BG_REF_PATTERN.test(pr)) {
        return { ok: false, reason: 'background_ref_invalid' };
      }
      posterRef = pr;
    }
  }
  const base = {
    kind: kind as 'library' | 'upload' | 'color' | 'video-upload',
    ref: refRaw,
    positionX: x,
    positionY: y,
  };
  return {
    ok: true,
    value: kind === 'video-upload' ? { ...base, posterRef } : base,
  };
}

/**
 * Validate an owner-chosen font-family override.
 *
 * Accepts:
 *   - null / undefined / '' → clear override (theme wins)
 *   - one of the sealed `LinkPageFontFamily` ids
 *
 * Owner directive 2026-12-26 — "user has the option to select font".
 * Enum-only so the renderer can map to a known Tailwind utility safely.
 */
const LINK_PAGE_FONT_FAMILIES: readonly LinkPageFontFamily[] = ['sans', 'serif', 'mono', 'display'];
const LINK_PAGE_FONT_SCALES: readonly LinkPageFontScale[] = ['xs', 'sm', 'md', 'lg', 'xl'];

export function validateFontFamily(raw: unknown): ValidationResult<LinkPageFontFamily | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'font_family_invalid' };
  if (!(LINK_PAGE_FONT_FAMILIES as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'font_family_invalid' };
  }
  return { ok: true, value: raw as LinkPageFontFamily };
}

export function validateFontScale(raw: unknown): ValidationResult<LinkPageFontScale | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'font_scale_invalid' };
  if (!(LINK_PAGE_FONT_SCALES as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'font_scale_invalid' };
  }
  return { ok: true, value: raw as LinkPageFontScale };
}

const LINK_LAYOUTS_SET: readonly LinkLayout[] = [
  'stack', 'pill', 'compact', 'icon-grid', 'card-grid', 'living-glass',
];

/**
 * Validate an owner-chosen link button layout.
 *
 * Accepts:
 *   - null / undefined / '' → clear override (renderer falls back to 'stack').
 *   - one of the sealed `LinkLayout` ids.
 *
 * Tier gating (paid-only layouts) is NOT the validator's concern —
 * route-level entitlement is enforced by the API handler using
 * `isLinkLayoutAllowed()` so the validator stays a single-responsibility
 * shape check. Unknown strings return `layout_invalid`.
 */
export function validateLinkLayout(raw: unknown): ValidationResult<LinkLayout | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'layout_invalid' };
  if (!(LINK_LAYOUTS_SET as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'layout_invalid' };
  }
  return { ok: true, value: raw as LinkLayout };
}

const BUTTON_COLOR_IDS: readonly string[] = LINK_PAGE_BUTTON_COLORS.map((c) => c.id);
const BUTTON_EFFECT_IDS: readonly string[] = LINK_PAGE_BUTTON_EFFECTS.map((e) => e.id);
const BUTTON_ANIMATION_IDS: readonly string[] = LINK_PAGE_BUTTON_ANIMATIONS.map((a) => a.id);

/**
 * Validate an owner-chosen button colour token.
 *
 * Accepts null/undefined/'' as a clear (renderer falls back to the
 * theme's own palette). Unknown strings return `button_color_invalid`.
 *
 * Colour has no tier gate — every token in `LINK_PAGE_BUTTON_COLORS`
 * is available on every tier per owner directive 2026-12-26.
 */
export function validateButtonColor(raw: unknown): ValidationResult<LinkPageButtonColor | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'button_color_invalid' };
  if (!BUTTON_COLOR_IDS.includes(raw)) return { ok: false, reason: 'button_color_invalid' };
  return { ok: true, value: raw as LinkPageButtonColor };
}

/**
 * Validate an owner-chosen button 3D effect token.
 *
 * Accepts null/undefined/'' as a clear (renderer falls back to 'flat').
 * Unknown strings return `button_effect_invalid`.
 *
 * Tier gating (3D effects require Creator+) is NOT the validator's
 * concern — route-level entitlement is enforced by the API handler
 * using `isButtonEffectAllowed()` so this stays a single-responsibility
 * shape check.
 */
export function validateButtonEffect(raw: unknown): ValidationResult<LinkPageButtonEffect | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'button_effect_invalid' };
  if (!BUTTON_EFFECT_IDS.includes(raw)) return { ok: false, reason: 'button_effect_invalid' };
  return { ok: true, value: raw as LinkPageButtonEffect };
}

/**
 * Validate an owner-chosen button brightness shade.
 *
 * Signed integer in [BUTTON_SHADE_MIN, BUTTON_SHADE_MAX] (−50…+50).
 * null / undefined collapse to null (renderer treats as 0). Non-integer
 * numbers are rounded; out-of-range values are rejected (no silent
 * clamping on the wire — the renderer's `normaliseButtonShade` is the
 * single clamp site). Owner directive 2026-12-30.
 */
export function validateButtonColorShade(raw: unknown): ValidationResult<number | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, reason: 'button_color_shade_invalid' };
  }
  const n = Math.round(raw);
  if (n < BUTTON_SHADE_MIN || n > BUTTON_SHADE_MAX) {
    return { ok: false, reason: 'button_color_shade_out_of_range' };
  }
  return { ok: true, value: n };
}

/**
 * Validate an owner-chosen button animation token.
 *
 * Accepts null/undefined/'' as a clear (renderer falls back to 'none').
 * Unknown strings return `button_animation_invalid`. Tier gating is the
 * route handler's concern (uses `isButtonAnimationAllowed`). Owner
 * directive 2026-12-30.
 */
export function validateButtonAnimation(
  raw: unknown,
): ValidationResult<LinkPageButtonAnimation | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'button_animation_invalid' };
  if (!BUTTON_ANIMATION_IDS.includes(raw)) return { ok: false, reason: 'button_animation_invalid' };
  return { ok: true, value: raw as LinkPageButtonAnimation };
}

/**
 * Validate the logo media kind discriminator.
 *
 * Accepts 'image' / 'video' / null / undefined / '' only. Unknown
 * strings return `logo_kind_invalid`. Null = default behaviour (image).
 * Owner directive 2026-12-30.
 */
export function validateLogoKind(raw: unknown): ValidationResult<LinkPageLogoKind | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'logo_kind_invalid' };
  if (raw !== 'image' && raw !== 'video') return { ok: false, reason: 'logo_kind_invalid' };
  return { ok: true, value: raw };
}

/**
 * Validate a hero section payload.
 *
 * Shape:
 *   null / undefined  → clear hero
 *   { kind: 'none', src: null|string, showName: boolean }
 *   { kind: 'image'|'video', src: https-url | data-url, showName: boolean }
 *
 * The src uses the same sealed shapes as `validateAvatarOverride` —
 * https URL OR a data-URL whose MIME is image/* OR video/* . The data-URL
 * cap is intentionally higher than the avatar cap because a hero image
 * / short video is bigger than a 384px profile crop; it is still small
 * enough that an owner pastes a short clip, not a full movie. Owner
 * directive 2026-12-30.
 */
const MAX_HERO_DATAURL = 1_200_000;
const HERO_IMAGE_DATAURL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const HERO_VIDEO_DATAURL = /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/;

export function validateHero(raw: unknown): ValidationResult<LinkPageHero | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object') return { ok: false, reason: 'hero_invalid' };
  const r = raw as Record<string, unknown>;
  const kindRaw = r.kind;
  if (kindRaw !== 'none' && kindRaw !== 'image' && kindRaw !== 'video') {
    return { ok: false, reason: 'hero_kind_invalid' };
  }
  const showName = r.showName === true;
  if (kindRaw === 'none') {
    return { ok: true, value: { kind: 'none', src: null, showName } };
  }
  const srcRaw = r.src;
  if (typeof srcRaw !== 'string' || srcRaw.trim().length === 0) {
    return { ok: false, reason: 'hero_src_required' };
  }
  const src = srcRaw.trim();
  if (src.startsWith('data:')) {
    if (src.length > MAX_HERO_DATAURL) return { ok: false, reason: 'hero_too_large' };
    const pattern = kindRaw === 'image' ? HERO_IMAGE_DATAURL : HERO_VIDEO_DATAURL;
    if (!pattern.test(src)) return { ok: false, reason: 'hero_dataurl_invalid' };
    return { ok: true, value: { kind: kindRaw, src, showName } };
  }
  if (src.length > MAX_URL) return { ok: false, reason: 'hero_url_too_long' };
  let parsed: URL;
  try {
    parsed = new URL(src);
  } catch {
    return { ok: false, reason: 'hero_url_invalid' };
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme !== 'https:'
      && !(scheme === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
    return { ok: false, reason: 'hero_scheme_not_allowed' };
  }
  return { ok: true, value: { kind: kindRaw, src: parsed.toString(), showName } };
}

/**
 * Validate an owner-chosen featured-link id.
 *
 * Accepts:
 *   - null / undefined / '' → clear featured (no featured link rendered).
 *   - string → shape-valid link id. Pure shape check — ownership is
 *     verified at the route level by looking the id up in the caller's
 *     own `page.links`. The validator is single-responsibility.
 *
 * Shape rules: short-ish ASCII id so we don't accept arbitrary payloads
 * that could balloon the record. Matches the `newId()` format used by
 * `store.ts` (`lk_<time><rand>`).
 */
const FEATURED_LINK_ID_MAX = 80;
const FEATURED_LINK_ID_PATTERN = /^[A-Za-z0-9_\-]+$/;

export function validateFeaturedLinkId(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'featured_link_id_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > FEATURED_LINK_ID_MAX) return { ok: false, reason: 'featured_link_id_invalid' };
  if (!FEATURED_LINK_ID_PATTERN.test(trimmed)) return { ok: false, reason: 'featured_link_id_invalid' };
  return { ok: true, value: trimmed };
}

/* -------------------------------------------------------------------------- *
 *  Location View validation (2026-12-26)
 *
 *  Tier gating (Business+) is NOT enforced here — that is a route-level
 *  entitlement check in `src/app/api/link-page/route.ts` using
 *  `isLocationAllowed()`. Keep this validator a pure shape check so the
 *  same function works for the editor, the API and future admin tools.
 * -------------------------------------------------------------------------- */

const MAX_LOCATION_ADDRESS = 200;
const MAX_LOCATION_LABEL = 80;
const MAX_LOCATION_DESCRIPTION = 400;
const ADDRESS_VISIBILITIES: readonly LocationAddressVisibility[] = ['full', 'city', 'hidden'];
const WEEKDAY_KEYS: readonly (keyof WeeklyHours)[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateLatitude(raw: unknown): ValidationResult<number> {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, reason: 'location_lat_invalid' };
  }
  if (raw < -90 || raw > 90) return { ok: false, reason: 'location_lat_out_of_range' };
  return { ok: true, value: raw };
}

function validateLongitude(raw: unknown): ValidationResult<number> {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, reason: 'location_lng_invalid' };
  }
  if (raw < -180 || raw > 180) return { ok: false, reason: 'location_lng_out_of_range' };
  return { ok: true, value: raw };
}

function validateAddressVisibility(raw: unknown): ValidationResult<LocationAddressVisibility> {
  if (typeof raw !== 'string') return { ok: false, reason: 'location_visibility_invalid' };
  if (!(ADDRESS_VISIBILITIES as readonly string[]).includes(raw)) {
    return { ok: false, reason: 'location_visibility_invalid' };
  }
  return { ok: true, value: raw as LocationAddressVisibility };
}

function validateOptionalString(
  raw: unknown,
  max: number,
  invalidReason: string,
  tooLongReason: string,
): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: invalidReason };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > max) return { ok: false, reason: tooLongReason };
  return { ok: true, value: trimmed };
}

function validateWeekdayHours(raw: unknown, key: string): ValidationResult<WeekdayHours> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: `location_hours_${key}_invalid` };
  }
  const r = raw as Record<string, unknown>;
  if (r.closed === true) return { ok: true, value: { closed: true } };
  if (r.closed !== false) return { ok: false, reason: `location_hours_${key}_invalid` };
  if (typeof r.open !== 'string' || !HHMM_PATTERN.test(r.open)) {
    return { ok: false, reason: `location_hours_${key}_open_invalid` };
  }
  if (typeof r.close !== 'string' || !HHMM_PATTERN.test(r.close)) {
    return { ok: false, reason: `location_hours_${key}_close_invalid` };
  }
  return { ok: true, value: { closed: false, open: r.open, close: r.close } };
}

function validateWeeklyHours(raw: unknown): ValidationResult<WeeklyHours | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object') return { ok: false, reason: 'location_hours_invalid' };
  const r = raw as Record<string, unknown>;
  const result: Partial<WeeklyHours> = {};
  for (const k of WEEKDAY_KEYS) {
    const day = validateWeekdayHours(r[k], k);
    if (!day.ok) return day;
    result[k] = day.value;
  }
  return { ok: true, value: result as WeeklyHours };
}

/**
 * Validate a complete LinkPageLocation payload. Accepts:
 *   - null → the owner has cleared the location entirely.
 *   - object → full validated location.
 */
export function validateLocation(raw: unknown): ValidationResult<LinkPageLocation | null> {
  if (raw === null) return { ok: true, value: null };
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'location_invalid' };
  const r = raw as Record<string, unknown>;

  const lat = validateLatitude(r.lat);
  if (!lat.ok) return lat;
  const lng = validateLongitude(r.lng);
  if (!lng.ok) return lng;

  const address = validateOptionalString(
    r.address, MAX_LOCATION_ADDRESS, 'location_address_invalid', 'location_address_too_long',
  );
  if (!address.ok) return address;

  const label = validateOptionalString(
    r.label, MAX_LOCATION_LABEL, 'location_label_invalid', 'location_label_too_long',
  );
  if (!label.ok) return label;

  const description = validateOptionalString(
    r.description, MAX_LOCATION_DESCRIPTION, 'location_description_invalid', 'location_description_too_long',
  );
  if (!description.ok) return description;

  const visibility = validateAddressVisibility(r.addressVisibility);
  if (!visibility.ok) return visibility;

  const hours = validateWeeklyHours(r.hours);
  if (!hours.ok) return hours;

  if (typeof r.enabled !== 'boolean') return { ok: false, reason: 'location_enabled_invalid' };

  // hasParking is tri-state: null (not stated) | true | false.
  let hasParking: boolean | null;
  if (r.hasParking === undefined || r.hasParking === null) {
    hasParking = null;
  } else if (r.hasParking === true || r.hasParking === false) {
    hasParking = r.hasParking;
  } else {
    return { ok: false, reason: 'location_parking_invalid' };
  }

  return {
    ok: true,
    value: {
      lat: lat.value,
      lng: lng.value,
      address: address.value,
      label: label.value,
      description: description.value,
      addressVisibility: visibility.value,
      hours: hours.value,
      hasParking,
      enabled: r.enabled,
    },
  };
}

/* -------------------------------------------------------------------------- *
 *  Wave 1 / Wave 2 capability validators (2026-12-28)
 * -------------------------------------------------------------------------- */

const MAX_CONTACT_PHONE = 32;
const MAX_CONTACT_EMAIL = 254;
const MAX_BOOKING_NOTE = 160;
const MAX_LEAD_TIME_HOURS = 24 * 14;
const MAX_TESTIMONIAL_QUOTE = 400;
const MAX_TESTIMONIAL_AUTHOR = 80;
const MAX_TESTIMONIAL_CONTEXT = 80;
const MAX_TESTIMONIALS = 10;
const MAX_GALLERY_ITEMS = 12;
const MAX_GALLERY_CAPTION = 160;
const MAX_ENQUIRY_PROMPT = 160;

const ECOSYSTEM_BADGE_IDS: readonly LinkPageEcosystemBadgeId[] = [
  'shop', 'chat', 'live', 'hire', 'creator',
];

const PHONE_SHAPE = /^\+?[0-9 ()\-.]{4,32}$/;
const EMAIL_SHAPE = /^[^\s@]{1,64}@[^\s@]{1,189}\.[^\s@]{2,}$/;

/** Validate a phone-like string. Empty/null → null (cleared). */
export function validatePhoneLike(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'phone_invalid' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > MAX_CONTACT_PHONE) return { ok: false, reason: 'phone_too_long' };
  if (!PHONE_SHAPE.test(trimmed)) return { ok: false, reason: 'phone_invalid' };
  return { ok: true, value: trimmed };
}

/** Validate an email. Empty/null → null (cleared). */
export function validateEmail(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'email_invalid' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > MAX_CONTACT_EMAIL) return { ok: false, reason: 'email_too_long' };
  if (!EMAIL_SHAPE.test(trimmed)) return { ok: false, reason: 'email_invalid' };
  return { ok: true, value: trimmed };
}

export function validateContactActions(
  raw: unknown,
): ValidationResult<LinkPageContactActions | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'contact_actions_invalid' };
  }
  const o = raw as Record<string, unknown>;
  const phone = validatePhoneLike(o.phone);
  if (!phone.ok) return phone;
  const email = validateEmail(o.email);
  if (!email.ok) return email;
  const whatsapp = validatePhoneLike(o.whatsapp);
  if (!whatsapp.ok) return whatsapp;
  const sms = validatePhoneLike(o.sms);
  if (!sms.ok) return sms;
  // All null → store as null so legacy pages remain legacy.
  if (!phone.value && !email.value && !whatsapp.value && !sms.value) {
    return { ok: true, value: null };
  }
  return {
    ok: true,
    value: {
      phone: phone.value,
      email: email.value,
      whatsapp: whatsapp.value,
      sms: sms.value,
    },
  };
}

export function validateBookingAvailability(
  raw: unknown,
): ValidationResult<LinkPageBookingAvailability | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'booking_invalid' };
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') return { ok: false, reason: 'booking_invalid' };
  let bookingUrl: string | null = null;
  if (o.bookingUrl !== null && o.bookingUrl !== undefined && o.bookingUrl !== '') {
    const r = validateLinkUrl(o.bookingUrl);
    if (!r.ok) return { ok: false, reason: 'booking_url_invalid' };
    bookingUrl = r.value;
  }
  let note: string | null = null;
  if (o.note !== null && o.note !== undefined && o.note !== '') {
    if (typeof o.note !== 'string') return { ok: false, reason: 'booking_note_invalid' };
    const trimmed = o.note.trim();
    if (trimmed.length > MAX_BOOKING_NOTE) return { ok: false, reason: 'booking_note_too_long' };
    note = trimmed || null;
  }
  let leadTimeHours: number | null = null;
  if (o.leadTimeHours !== null && o.leadTimeHours !== undefined) {
    const n = Number(o.leadTimeHours);
    if (!Number.isFinite(n) || n < 0 || n > MAX_LEAD_TIME_HOURS) {
      return { ok: false, reason: 'booking_lead_time_invalid' };
    }
    leadTimeHours = Math.floor(n);
  }
  return { ok: true, value: { enabled: o.enabled, bookingUrl, note, leadTimeHours } };
}

export function validateTestimonialDraft(
  raw: unknown,
): ValidationResult<{ quote: string; author: string; context: string | null }> {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'testimonial_invalid' };
  const o = raw as Record<string, unknown>;
  if (typeof o.quote !== 'string') return { ok: false, reason: 'testimonial_quote_required' };
  const quote = o.quote.trim();
  if (!quote) return { ok: false, reason: 'testimonial_quote_required' };
  if (quote.length > MAX_TESTIMONIAL_QUOTE) return { ok: false, reason: 'testimonial_quote_too_long' };
  if (typeof o.author !== 'string') return { ok: false, reason: 'testimonial_author_required' };
  const author = o.author.trim();
  if (!author) return { ok: false, reason: 'testimonial_author_required' };
  if (author.length > MAX_TESTIMONIAL_AUTHOR) return { ok: false, reason: 'testimonial_author_too_long' };
  let context: string | null = null;
  if (o.context !== null && o.context !== undefined && o.context !== '') {
    if (typeof o.context !== 'string') return { ok: false, reason: 'testimonial_context_invalid' };
    const trimmed = o.context.trim();
    if (trimmed.length > MAX_TESTIMONIAL_CONTEXT) return { ok: false, reason: 'testimonial_context_too_long' };
    context = trimmed || null;
  }
  return { ok: true, value: { quote, author, context } };
}

export function validateTestimonialsPatch(
  raw: unknown,
): ValidationResult<readonly LinkPageTestimonial[] | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (!Array.isArray(raw)) return { ok: false, reason: 'testimonials_invalid' };
  if (raw.length > MAX_TESTIMONIALS) return { ok: false, reason: 'testimonials_too_many' };
  const now = new Date().toISOString();
  const out: LinkPageTestimonial[] = [];
  for (const row of raw) {
    const d = validateTestimonialDraft(row);
    if (!d.ok) return d;
    const r = row as Record<string, unknown>;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : `t_${Math.random().toString(36).slice(2, 10)}`,
      quote: d.value.quote,
      author: d.value.author,
      context: d.value.context,
      order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : out.length,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
      updatedAt: now,
    });
  }
  return { ok: true, value: out };
}

export function validateGalleryItemDraft(
  raw: unknown,
): ValidationResult<{ url: string; caption: string | null }> {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'gallery_invalid' };
  const o = raw as Record<string, unknown>;
  const u = validateLinkUrl(o.url);
  if (!u.ok) return { ok: false, reason: 'gallery_url_invalid' };
  let caption: string | null = null;
  if (o.caption !== null && o.caption !== undefined && o.caption !== '') {
    if (typeof o.caption !== 'string') return { ok: false, reason: 'gallery_caption_invalid' };
    const trimmed = o.caption.trim();
    if (trimmed.length > MAX_GALLERY_CAPTION) return { ok: false, reason: 'gallery_caption_too_long' };
    caption = trimmed || null;
  }
  return { ok: true, value: { url: u.value, caption } };
}

export function validateGalleryPatch(
  raw: unknown,
): ValidationResult<readonly LinkPageGalleryItem[] | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (!Array.isArray(raw)) return { ok: false, reason: 'gallery_invalid' };
  if (raw.length > MAX_GALLERY_ITEMS) return { ok: false, reason: 'gallery_too_many' };
  const now = new Date().toISOString();
  const out: LinkPageGalleryItem[] = [];
  for (const row of raw) {
    const d = validateGalleryItemDraft(row);
    if (!d.ok) return d;
    const r = row as Record<string, unknown>;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : `g_${Math.random().toString(36).slice(2, 10)}`,
      url: d.value.url,
      caption: d.value.caption,
      order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : out.length,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
      updatedAt: now,
    });
  }
  return { ok: true, value: out };
}

export function validateEnquiryForm(
  raw: unknown,
): ValidationResult<LinkPageEnquiryForm | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'enquiry_invalid' };
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') return { ok: false, reason: 'enquiry_invalid' };
  let prompt: string | null = null;
  if (o.prompt !== null && o.prompt !== undefined && o.prompt !== '') {
    if (typeof o.prompt !== 'string') return { ok: false, reason: 'enquiry_prompt_invalid' };
    const trimmed = o.prompt.trim();
    if (trimmed.length > MAX_ENQUIRY_PROMPT) return { ok: false, reason: 'enquiry_prompt_too_long' };
    prompt = trimmed || null;
  }
  const email = validateEmail(o.recipientEmail);
  if (!email.ok) return email;
  return { ok: true, value: { enabled: o.enabled, prompt, recipientEmail: email.value } };
}

export function validateEcosystemBadges(
  raw: unknown,
): ValidationResult<readonly LinkPageEcosystemBadgeId[] | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (!Array.isArray(raw)) return { ok: false, reason: 'ecosystem_badges_invalid' };
  const out: LinkPageEcosystemBadgeId[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== 'string') return { ok: false, reason: 'ecosystem_badges_invalid' };
    if (!ECOSYSTEM_BADGE_IDS.includes(v as LinkPageEcosystemBadgeId)) {
      return { ok: false, reason: 'ecosystem_badge_unknown' };
    }
    if (seen.has(v)) continue;
    seen.add(v);
    out.push(v as LinkPageEcosystemBadgeId);
  }
  return { ok: true, value: out };
}

/* -------------------------------------------------------------------------- *
 *  Product Showcase + Social Footer (owner directive 2026-12-30)
 * -------------------------------------------------------------------------- */

const PRODUCT_SHOWCASE_STYLES: readonly LinkPageProductShowcaseStyle[] = ['carousel', 'grid'];
const MAX_PRODUCT_SHOWCASE_IDS = 24;
const PRODUCT_ID_MAX = 80;
const PRODUCT_ID_PATTERN = /^[A-Za-z0-9_\-]+$/;

export function validateProductShowcase(
  raw: unknown,
): ValidationResult<LinkPageProductShowcase | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'product_showcase_invalid' };
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') return { ok: false, reason: 'product_showcase_invalid' };
  const styleRaw = o.style;
  if (typeof styleRaw !== 'string' || !PRODUCT_SHOWCASE_STYLES.includes(styleRaw as LinkPageProductShowcaseStyle)) {
    return { ok: false, reason: 'product_showcase_style_invalid' };
  }
  if (!Array.isArray(o.productIds)) return { ok: false, reason: 'product_showcase_ids_invalid' };
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of o.productIds) {
    if (typeof v !== 'string') return { ok: false, reason: 'product_showcase_id_invalid' };
    const trimmed = v.trim();
    if (trimmed.length === 0 || trimmed.length > PRODUCT_ID_MAX) {
      return { ok: false, reason: 'product_showcase_id_invalid' };
    }
    if (!PRODUCT_ID_PATTERN.test(trimmed)) {
      return { ok: false, reason: 'product_showcase_id_invalid' };
    }
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_PRODUCT_SHOWCASE_IDS) break;
  }
  return {
    ok: true,
    value: {
      enabled: o.enabled,
      style: styleRaw as LinkPageProductShowcaseStyle,
      productIds: out,
    },
  };
}

const SOCIAL_PLATFORM_IDS: readonly LinkPageSocialPlatform[] = [
  'instagram', 'facebook', 'tiktok', 'youtube',
  'linkedin', 'x', 'pinterest', 'whatsapp', 'website',
];
const MAX_SOCIAL_LINKS = 16;
const MAX_SOCIAL_HEADING = 60;

function validateSocialUrl(raw: unknown, platform: LinkPageSocialPlatform): ValidationResult<string> {
  if (typeof raw !== 'string') return { ok: false, reason: 'social_url_required' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, reason: 'social_url_required' };
  if (trimmed.length > MAX_URL) return { ok: false, reason: 'social_url_too_long' };
  let parsed: URL;
  try {
    // WhatsApp accepts phone-like inputs; we normalise to https://wa.me/<digits>.
    if (platform === 'whatsapp' && !/^https?:\/\//i.test(trimmed)) {
      const digits = trimmed.replace(/[^\d]/g, '');
      if (!digits) return { ok: false, reason: 'social_url_invalid' };
      return { ok: true, value: `https://wa.me/${digits}` };
    }
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'social_url_invalid' };
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme !== 'https:'
      && !(scheme === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
    return { ok: false, reason: 'social_url_scheme_not_allowed' };
  }
  return { ok: true, value: parsed.toString() };
}

export function validateSocialFooter(
  raw: unknown,
): ValidationResult<LinkPageSocialFooter | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'social_footer_invalid' };
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') return { ok: false, reason: 'social_footer_invalid' };
  let heading: string | null = null;
  if (o.heading !== null && o.heading !== undefined && o.heading !== '') {
    if (typeof o.heading !== 'string') return { ok: false, reason: 'social_heading_invalid' };
    const trimmed = o.heading.trim();
    if (trimmed.length > MAX_SOCIAL_HEADING) return { ok: false, reason: 'social_heading_too_long' };
    heading = trimmed || null;
  }
  if (!Array.isArray(o.items)) return { ok: false, reason: 'social_items_invalid' };
  const items: LinkPageSocialLink[] = [];
  const seen = new Set<string>();
  for (const v of o.items) {
    if (typeof v !== 'object' || v === null) return { ok: false, reason: 'social_item_invalid' };
    const i = v as Record<string, unknown>;
    if (typeof i.id !== 'string' || i.id.length === 0 || i.id.length > 80) {
      return { ok: false, reason: 'social_item_id_invalid' };
    }
    if (typeof i.platform !== 'string'
        || !SOCIAL_PLATFORM_IDS.includes(i.platform as LinkPageSocialPlatform)) {
      return { ok: false, reason: 'social_platform_unknown' };
    }
    const url = validateSocialUrl(i.url, i.platform as LinkPageSocialPlatform);
    if (!url.ok) return url;
    if (typeof i.enabled !== 'boolean') return { ok: false, reason: 'social_item_invalid' };
    const order = typeof i.order === 'number' && Number.isFinite(i.order) ? i.order : items.length;
    if (seen.has(i.id)) continue;
    seen.add(i.id);
    items.push({
      id: i.id,
      platform: i.platform as LinkPageSocialPlatform,
      url: url.value,
      enabled: i.enabled,
      order,
    });
    if (items.length >= MAX_SOCIAL_LINKS) break;
  }
  items.sort((a, b) => a.order - b.order);
  return { ok: true, value: { enabled: o.enabled, heading, items } };
}

export const LINK_PAGE_LIMITS = {
  MAX_TITLE,
  MAX_INTRO,
  MAX_DESCRIPTION,
  MAX_LOCATION,
  MAX_URL,
  MAX_LINKS_PER_PAGE,
  MAX_AVATAR_DATAURL,
  BG_REF_MAX,
  MAX_LOCATION_ADDRESS,
  MAX_LOCATION_LABEL,
  MAX_LOCATION_DESCRIPTION,
  MAX_CONTACT_PHONE,
  MAX_CONTACT_EMAIL,
  MAX_BOOKING_NOTE,
  MAX_LEAD_TIME_HOURS,
  MAX_TESTIMONIAL_QUOTE,
  MAX_TESTIMONIAL_AUTHOR,
  MAX_TESTIMONIAL_CONTEXT,
  MAX_TESTIMONIALS,
  MAX_GALLERY_ITEMS,
  MAX_GALLERY_CAPTION,
  MAX_ENQUIRY_PROMPT,
} as const;
