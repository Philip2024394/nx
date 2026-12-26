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
import type { LinkCategoryId, LinkButtonStyle, LinkPageFontFamily, LinkPageFontScale } from './types.ts';
import type { LinkPageBackground, LinkPageBackgroundKind } from './backgrounds/types.ts';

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
const AVATAR_DATAURL_PREFIX = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;

export function validateAvatarOverride(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, reason: 'avatar_invalid' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_AVATAR_DATAURL) {
      return { ok: false, reason: 'avatar_too_large' };
    }
    if (!AVATAR_DATAURL_PREFIX.test(trimmed)) {
      return { ok: false, reason: 'avatar_dataurl_invalid' };
    }
    return { ok: true, value: trimmed };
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
const BG_KINDS: readonly LinkPageBackgroundKind[] = ['none', 'library', 'upload', 'color'];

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
  return {
    ok: true,
    value: { kind: kind as 'library' | 'upload' | 'color', ref: refRaw, positionX: x, positionY: y },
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

export const LINK_PAGE_LIMITS = {
  MAX_TITLE,
  MAX_INTRO,
  MAX_DESCRIPTION,
  MAX_LOCATION,
  MAX_URL,
  MAX_LINKS_PER_PAGE,
  MAX_AVATAR_DATAURL,
  BG_REF_MAX,
} as const;
