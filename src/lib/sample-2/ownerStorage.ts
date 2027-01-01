/**
 * Sample 2 — owner profile store.
 *
 * Slice A of the sample-2 owner-upload workstream. Namespaced,
 * localStorage-only identity for the single demo owner per browser.
 *
 * Doctrine (owner-sealed 2026-12-30):
 *   • Single demo owner per browser — no multi-tenant model.
 *   • No real PII in the demo. Validators enforce short, demo-grade
 *     strings and placeholders encourage obviously-fake values.
 *   • Images (including a possible logo) live in IndexedDB, added in a
 *     later slice — this store deals only with small textual metadata.
 *   • Must not touch Supabase, server APIs, or any production entity.
 *
 * Future slices will add product CRUD, taxonomy and image handling in
 * sibling modules; keep this file focused on owner identity alone so
 * the surface stays reviewable.
 */

import {
  sanitiseCapabilities,
  type CommercialCapability,
} from '../commerce/commercial-modes.ts';

export const SAMPLE2_OWNER_KEY = 'nex-sample-2-owner-v1' as const;
export const SAMPLE2_OWNER_CHANGE_EVENT = 'nex-sample-2-owner-change';

/** Current on-disk schema version. Bump + add a migrator when shape changes. */
export const SAMPLE2_OWNER_SCHEMA_VERSION = 1 as const;

export interface Sample2OwnerAddress {
  street: string;
  city: string;
  country: string;
}

export interface Sample2OwnerProfile {
  /** Schema version — reserved for future migrations. */
  v: typeof SAMPLE2_OWNER_SCHEMA_VERSION;
  businessName: string;
  ownerName: string;
  /** Demo-only. Validators discourage real PII. */
  email: string;
  phone: string;
  address: Sample2OwnerAddress;
  /** URL-safe identifier derived from businessName; always normalised. */
  slug: string;
  about: string;
  /**
   * Commercial capabilities — owner-sealed 2027-01-01. Optional for
   * back-compat; absent → [] (business has not classified itself).
   * HQ may read but should not invent values; owner controls this list.
   */
  commercialCapabilities?: CommercialCapability[];
  createdAt: number;
  updatedAt: number;
}

/** Everything an edit form writes. Timestamps + schema version are managed here. */
export interface Sample2OwnerProfileInput {
  businessName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: Sample2OwnerAddress;
  about: string;
  /** Optional override; blank/missing re-derives from businessName. */
  slug?: string;
  /**
   * Commercial capabilities — multi-select classification of the
   * business. Sanitised on save (unknown values dropped). Empty array
   * is legal: the business has not classified itself yet.
   */
  commercialCapabilities?: CommercialCapability[];
}

/* ─── Limits (shared with the form for consistent client validation) ── */

export const SAMPLE2_OWNER_LIMITS = {
  businessNameMax: 80,
  ownerNameMax: 80,
  emailMax: 120,
  phoneMax: 40,
  streetMax: 120,
  cityMax: 80,
  countryMax: 80,
  slugMax: 60,
  aboutMax: 400,
} as const;

/* ─── Environment helpers ─────────────────────────────────────────── */

function isBrowser(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function emitChange(): void {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(new CustomEvent(SAMPLE2_OWNER_CHANGE_EVENT));
  } catch {
    /* ignore — CustomEvent may be unavailable in very old browsers */
  }
}

/* ─── Slug derivation ─────────────────────────────────────────────── */

/**
 * Slugify a free-text string to a URL-safe form.
 *
 * Rules: lowercased, ascii-letter/digit runs joined by hyphens,
 * trimmed, max {@link SAMPLE2_OWNER_LIMITS.slugMax} characters.
 * Empty input yields `"sample-owner"` so we never persist a blank slug.
 */
export function slugifySample2Owner(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SAMPLE2_OWNER_LIMITS.slugMax);
  return base.length > 0 ? base : 'sample-owner';
}

/* ─── Validation ──────────────────────────────────────────────────── */

export interface Sample2OwnerValidationIssue {
  field:
    | 'businessName'
    | 'ownerName'
    | 'email'
    | 'phone'
    | 'address.street'
    | 'address.city'
    | 'address.country'
    | 'slug'
    | 'about';
  message: string;
}

/**
 * Validate a profile input. Returns an empty array when the input is
 * acceptable for save. Mandatory fields are {businessName, ownerName,
 * country}; everything else is optional and only length-checked.
 */
export function validateSample2OwnerInput(
  input: Sample2OwnerProfileInput,
): Sample2OwnerValidationIssue[] {
  const issues: Sample2OwnerValidationIssue[] = [];
  const L = SAMPLE2_OWNER_LIMITS;

  function require(field: Sample2OwnerValidationIssue['field'], value: string, min: number, max: number) {
    const v = value.trim();
    if (v.length < min) {
      issues.push({ field, message: `Please enter at least ${min} characters.` });
    } else if (v.length > max) {
      issues.push({ field, message: `Please use at most ${max} characters.` });
    }
  }

  function optional(field: Sample2OwnerValidationIssue['field'], value: string, max: number) {
    if (value.trim().length > max) {
      issues.push({ field, message: `Please use at most ${max} characters.` });
    }
  }

  require('businessName', input.businessName, 2, L.businessNameMax);
  require('ownerName', input.ownerName, 2, L.ownerNameMax);
  require('address.country', input.address.country, 2, L.countryMax);

  optional('email', input.email, L.emailMax);
  optional('phone', input.phone, L.phoneMax);
  optional('address.street', input.address.street, L.streetMax);
  optional('address.city', input.address.city, L.cityMax);
  optional('about', input.about, L.aboutMax);

  if (input.slug !== undefined && input.slug.trim().length > 0) {
    const s = input.slug.trim();
    if (s.length > L.slugMax) {
      issues.push({ field: 'slug', message: `Please use at most ${L.slugMax} characters.` });
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) {
      issues.push({
        field: 'slug',
        message: 'Use lowercase letters, numbers and single hyphens.',
      });
    }
  }

  return issues;
}

/* ─── Shape guards ────────────────────────────────────────────────── */

function isAddress(a: unknown): a is Sample2OwnerAddress {
  if (!a || typeof a !== 'object') return false;
  const r = a as Record<string, unknown>;
  return (
    typeof r.street === 'string' &&
    typeof r.city === 'string' &&
    typeof r.country === 'string'
  );
}

function isProfile(p: unknown): p is Sample2OwnerProfile {
  if (!p || typeof p !== 'object') return false;
  const r = p as Record<string, unknown>;
  // commercialCapabilities is optional (sanitiser coerces on save).
  const capsOk =
    r.commercialCapabilities === undefined ||
    Array.isArray(r.commercialCapabilities);
  return (
    capsOk &&
    r.v === SAMPLE2_OWNER_SCHEMA_VERSION &&
    typeof r.businessName === 'string' &&
    typeof r.ownerName === 'string' &&
    typeof r.email === 'string' &&
    typeof r.phone === 'string' &&
    isAddress(r.address) &&
    typeof r.slug === 'string' &&
    typeof r.about === 'string' &&
    typeof r.createdAt === 'number' &&
    typeof r.updatedAt === 'number'
  );
}

/* ─── Read / write ────────────────────────────────────────────────── */

/**
 * Low-level JSON read scoped to this module. Exported only for the test
 * harness that passes a custom storage; the UI should use {@link loadSample2Owner}.
 */
export function readSample2OwnerRaw(storage?: Storage): Sample2OwnerProfile | null {
  const s = storage ?? (isBrowser() ? window.localStorage : null);
  if (!s) return null;
  try {
    const raw = s.getItem(SAMPLE2_OWNER_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isProfile(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Load the owner profile. Returns null when none exists or the stored blob is invalid. */
export function loadSample2Owner(): Sample2OwnerProfile | null {
  return readSample2OwnerRaw();
}

/** Did the browser ever complete the owner setup? Cheap check used by guards. */
export function hasSample2Owner(): boolean {
  return loadSample2Owner() !== null;
}

/**
 * Persist the owner profile. Fills in `createdAt`/`updatedAt` and
 * re-derives the slug when none is supplied. Throws when validation
 * fails so callers can surface issues to the form.
 *
 * Returns the profile as stored (with timestamps + canonical slug).
 */
export function saveSample2Owner(
  input: Sample2OwnerProfileInput,
  options: { now?: () => number; storage?: Storage } = {},
): Sample2OwnerProfile {
  const issues = validateSample2OwnerInput(input);
  if (issues.length > 0) {
    const err = new Error(`Invalid owner profile: ${issues.map((i) => i.field).join(', ')}`);
    (err as Error & { issues?: Sample2OwnerValidationIssue[] }).issues = issues;
    throw err;
  }

  const now = (options.now ?? Date.now)();
  const storage = options.storage ?? (isBrowser() ? window.localStorage : null);
  if (!storage) {
    throw new Error('No storage available (SSR or privacy mode).');
  }

  const existing = readSample2OwnerRaw(storage);
  const slug = slugifySample2Owner(
    input.slug && input.slug.trim().length > 0 ? input.slug : input.businessName,
  );

  // Commercial capabilities — sanitise incoming, fall back to the
  // previously saved list when the form did not include the field.
  const caps =
    input.commercialCapabilities !== undefined
      ? sanitiseCapabilities(input.commercialCapabilities)
      : existing?.commercialCapabilities
        ? sanitiseCapabilities(existing.commercialCapabilities)
        : [];

  const next: Sample2OwnerProfile = {
    v: SAMPLE2_OWNER_SCHEMA_VERSION,
    businessName: input.businessName.trim(),
    ownerName: input.ownerName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: {
      street: input.address.street.trim(),
      city: input.address.city.trim(),
      country: input.address.country.trim(),
    },
    slug,
    about: input.about.trim(),
    commercialCapabilities: caps,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  storage.setItem(SAMPLE2_OWNER_KEY, JSON.stringify(next));
  emitChange();
  return next;
}

/** Remove the owner profile entirely. Intended for the demo "reset" button. */
export function clearSample2Owner(options: { storage?: Storage } = {}): void {
  const storage = options.storage ?? (isBrowser() ? window.localStorage : null);
  if (!storage) return;
  storage.removeItem(SAMPLE2_OWNER_KEY);
  emitChange();
}

/**
 * Subscribe to owner-profile changes — fires on same-tab writes and on
 * cross-tab `storage` events for this key. Returns an unsubscribe fn.
 */
export function subscribeSample2OwnerChanges(fn: () => void): () => void {
  if (!isBrowser()) return () => {};
  const onLocal = () => fn();
  const onStorage = (e: StorageEvent) => {
    if (e.key === SAMPLE2_OWNER_KEY) fn();
  };
  window.addEventListener(SAMPLE2_OWNER_CHANGE_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SAMPLE2_OWNER_CHANGE_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}
