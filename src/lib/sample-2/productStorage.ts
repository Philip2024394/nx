/**
 * Sample 2 — owner product store.
 *
 * Slice B of the sample-2 owner-upload workstream (owner-authorised
 * 2026-12-30). Companion to {@link ./ownerStorage.ts}; same single-owner,
 * per-browser, demo-only model.
 *
 * Doctrine split (owner-sealed 2026-12-30):
 *   • Textual product metadata lives in **localStorage** under
 *     {@link SAMPLE2_PRODUCTS_KEY}. Sync read/write.
 *   • Product **images** live in **IndexedDB** behind a small adapter
 *     interface ({@link Sample2ImageStore}) so tests can swap in an
 *     in-memory backend. Async.
 *   • When the owner has saved at least one product the customer
 *     surfaces see **only** owner products. When the list is empty the
 *     static {@link SAMPLE_2_PRODUCTS} catalogue is used as a fallback
 *     (sealed rule (c), 2026-12-30).
 *
 * This module intentionally does not touch Supabase, server APIs, any
 * production entity, or the shared {@link ownerStorage} identity record.
 */

import {
  PANEL_PRO_GRADIENT,
  PANEL_SPECIALIST_GRADIENT,
  PANEL_STANDARD_GRADIENT,
  SAMPLE_2_PRODUCTS,
  findSample2Product,
  type Sample2Category,
  type Sample2Product,
  type Sample2Stock,
} from './catalogue.ts';
import { DEPARTMENTS, type DepartmentId } from '../products/catalogue/departments.ts';
import {
  DEFAULT_COMMERCIAL_MODES,
  sanitiseCommercialModes,
  type CommercialModes,
} from '../commerce/commercial-modes.ts';

/* ─── Keys + schema ──────────────────────────────────────────────── */

export const SAMPLE2_PRODUCTS_KEY = 'nex-sample-2-products-v1' as const;
export const SAMPLE2_PRODUCTS_CHANGE_EVENT = 'nex-sample-2-products-change';
export const SAMPLE2_IMAGE_DB_NAME = 'nex-sample-2-images' as const;
export const SAMPLE2_IMAGE_DB_VERSION = 1 as const;
export const SAMPLE2_IMAGE_STORE_NAME = 'images' as const;
export const SAMPLE2_PRODUCTS_SCHEMA_VERSION = 1 as const;

/* ─── Types ──────────────────────────────────────────────────────── */

export interface Sample2OwnerProduct {
  /** Schema version — reserved for future migrations. */
  v: typeof SAMPLE2_PRODUCTS_SCHEMA_VERSION;
  slug: string;
  name: string;
  tagline: string;
  /** Price in pence (£). */
  priceMinor: number;
  /**
   * Legacy display tier used only to pick the panel background gradient
   * (standard/pro/specialist). Not surfaced in the owner UI any more —
   * owner-sealed 2026-12-30 replaced user-facing "category" with the NX
   * Shop 30-department taxonomy below. Kept so historical records load.
   */
  category: Sample2Category;
  /** NX Shop department id (30-department sealed taxonomy). */
  department?: DepartmentId;
  /** Sub-category id within the chosen department. */
  categoryId?: string;
  features: readonly string[];
  description: string;
  stock: Sample2Stock;
  /** True iff a main-image blob is stored under {@link mainImageKey} in the image store. */
  hasImage: boolean;
  /**
   * Number of thumbnail images stored under
   * `${slug}:thumb:0..thumbnails-1`. 0–4 per the owner-sealed
   * 2026-12-31 media layout.
   */
  thumbnails?: number;
  /** True iff a short-form video blob is stored under {@link videoKey}. */
  hasVideo?: boolean;
  /**
   * Commercial-modes vector — owner-sealed 2027-01-01. Optional on load
   * for backward compatibility; absent records resolve to retail-only
   * via {@link DEFAULT_COMMERCIAL_MODES}.
   */
  commercialModes?: CommercialModes;
  createdAt: number;
  updatedAt: number;
}

export interface Sample2ProductInput {
  slug?: string;
  name: string;
  tagline: string;
  priceMinor: number;
  category: Sample2Category;
  /** NX Shop department id. Required for new saves. */
  department?: DepartmentId | '';
  /** Sub-category id within the chosen department. Required for new saves. */
  categoryId?: string;
  features: readonly string[];
  description: string;
  stock: Sample2Stock;
  /**
   * Commercial-modes vector. Optional — when omitted the product is
   * saved as retail-only (backward-compatible default).
   */
  commercialModes?: CommercialModes;
}

export interface Sample2ProductValidationIssue {
  field:
    | 'slug'
    | 'name'
    | 'tagline'
    | 'priceMinor'
    | 'category'
    | 'department'
    | 'categoryId'
    | 'features'
    | 'description'
    | 'stock';
  message: string;
}

export const SAMPLE2_PRODUCT_LIMITS = {
  slugMax: 60,
  nameMin: 2,
  nameMax: 80,
  taglineMax: 80,
  priceMin: 1,
  priceMax: 999_999,
  featuresMax: 8,
  featureMax: 80,
  descriptionMax: 800,
  imageBytesMax: 2_500_000, // ~2.5MB per image data URL
  thumbnailsMax: 4, // 4 extra photos besides the main hero
  thumbnailBytesMax: 1_000_000, // thumbnails are smaller square crops
  videoBytesMax: 25_000_000, // 20s short-form video data URL
} as const;

/* ─── Media key helpers ──────────────────────────────────────────── */

/** Image-store key for the main hero photo. */
export function mainImageKey(slug: string): string {
  return slug;
}

/** Image-store key for thumbnail at `index` (0–3). */
export function thumbnailKey(slug: string, index: number): string {
  return `${slug}:thumb:${index}`;
}

/** Image-store key for the short-form product video. */
export function videoKey(slug: string): string {
  return `${slug}:video`;
}

/* ─── Environment helpers ────────────────────────────────────────── */

function isBrowser(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function emitChange(): void {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(new CustomEvent(SAMPLE2_PRODUCTS_CHANGE_EVENT));
  } catch {
    /* ignore */
  }
}

/* ─── Slug derivation ────────────────────────────────────────────── */

export function slugifySample2Product(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SAMPLE2_PRODUCT_LIMITS.slugMax);
  return base.length > 0 ? base : 'product';
}

/* ─── Validation ─────────────────────────────────────────────────── */

const STOCK_VALUES: ReadonlyArray<Sample2Stock> = [
  'in_stock',
  'low_stock',
  'made_to_order',
];

const CATEGORY_VALUES: ReadonlyArray<Sample2Category> = [
  'standard',
  'pro',
  'specialist',
];

export function validateSample2ProductInput(
  input: Sample2ProductInput,
): Sample2ProductValidationIssue[] {
  const issues: Sample2ProductValidationIssue[] = [];
  const L = SAMPLE2_PRODUCT_LIMITS;

  const name = input.name.trim();
  if (name.length < L.nameMin) {
    issues.push({ field: 'name', message: `Please enter at least ${L.nameMin} characters.` });
  } else if (name.length > L.nameMax) {
    issues.push({ field: 'name', message: `Please use at most ${L.nameMax} characters.` });
  }

  if (input.tagline.trim().length > L.taglineMax) {
    issues.push({ field: 'tagline', message: `Please use at most ${L.taglineMax} characters.` });
  }

  if (
    !Number.isFinite(input.priceMinor) ||
    !Number.isInteger(input.priceMinor) ||
    input.priceMinor < L.priceMin ||
    input.priceMinor > L.priceMax
  ) {
    issues.push({
      field: 'priceMinor',
      message: `Please enter a whole-pence price between ${L.priceMin} and ${L.priceMax}.`,
    });
  }

  if (!CATEGORY_VALUES.includes(input.category)) {
    issues.push({ field: 'category', message: 'Please choose a category.' });
  }

  const dept = input.department && input.department.length > 0
    ? DEPARTMENTS.find((d) => d.id === input.department)
    : undefined;
  if (!dept) {
    issues.push({ field: 'department', message: 'Please choose a department.' });
  } else if (
    !input.categoryId ||
    !dept.categories.some((c) => c.id === input.categoryId)
  ) {
    issues.push({ field: 'categoryId', message: 'Please choose a category.' });
  }

  if (!STOCK_VALUES.includes(input.stock)) {
    issues.push({ field: 'stock', message: 'Please choose a stock state.' });
  }

  if (!Array.isArray(input.features)) {
    issues.push({ field: 'features', message: 'Features must be a list.' });
  } else {
    const trimmed = input.features.map((f) => (typeof f === 'string' ? f.trim() : ''));
    if (trimmed.length > L.featuresMax) {
      issues.push({
        field: 'features',
        message: `Please provide at most ${L.featuresMax} features.`,
      });
    }
    for (const f of trimmed) {
      if (f.length > L.featureMax) {
        issues.push({
          field: 'features',
          message: `Each feature must be at most ${L.featureMax} characters.`,
        });
        break;
      }
    }
  }

  if (input.description.trim().length > L.descriptionMax) {
    issues.push({
      field: 'description',
      message: `Please use at most ${L.descriptionMax} characters.`,
    });
  }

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

/* ─── Shape guards ───────────────────────────────────────────────── */

function isOwnerProduct(p: unknown): p is Sample2OwnerProduct {
  if (!p || typeof p !== 'object') return false;
  const r = p as Record<string, unknown>;
  // department / categoryId are optional: records written before the
  // 2026-12-30 NX taxonomy switch did not carry them; load them anyway
  // so the edit screen can prompt the owner to pick values.
  const deptOk =
    r.department === undefined ||
    (typeof r.department === 'string' &&
      DEPARTMENTS.some((d) => d.id === r.department));
  const catIdOk = r.categoryId === undefined || typeof r.categoryId === 'string';
  const thumbsOk =
    r.thumbnails === undefined ||
    (typeof r.thumbnails === 'number' &&
      Number.isInteger(r.thumbnails) &&
      r.thumbnails >= 0 &&
      r.thumbnails <= SAMPLE2_PRODUCT_LIMITS.thumbnailsMax);
  const hasVideoOk = r.hasVideo === undefined || typeof r.hasVideo === 'boolean';
  // commercialModes is optional and is re-sanitised at load time by
  // ownerProductToSample2Product / loadEffectiveSample2Product, so we
  // accept any object/undefined here and leave validation to the lib.
  const modesOk =
    r.commercialModes === undefined ||
    (typeof r.commercialModes === 'object' && r.commercialModes !== null);
  return (
    modesOk &&
    r.v === SAMPLE2_PRODUCTS_SCHEMA_VERSION &&
    typeof r.slug === 'string' &&
    typeof r.name === 'string' &&
    typeof r.tagline === 'string' &&
    typeof r.priceMinor === 'number' &&
    typeof r.category === 'string' &&
    CATEGORY_VALUES.includes(r.category as Sample2Category) &&
    deptOk &&
    catIdOk &&
    thumbsOk &&
    hasVideoOk &&
    Array.isArray(r.features) &&
    r.features.every((x) => typeof x === 'string') &&
    typeof r.description === 'string' &&
    typeof r.stock === 'string' &&
    STOCK_VALUES.includes(r.stock as Sample2Stock) &&
    typeof r.hasImage === 'boolean' &&
    typeof r.createdAt === 'number' &&
    typeof r.updatedAt === 'number'
  );
}

/* ─── Metadata read / write (sync, localStorage) ─────────────────── */

function readRaw(storage: Storage): Sample2OwnerProduct[] {
  const raw = storage.getItem(SAMPLE2_PRODUCTS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isOwnerProduct);
  } catch {
    return [];
  }
}

function writeRaw(storage: Storage, products: Sample2OwnerProduct[]): void {
  storage.setItem(SAMPLE2_PRODUCTS_KEY, JSON.stringify(products));
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  return isBrowser() ? window.localStorage : null;
}

export function listSample2OwnerProducts(storage?: Storage): Sample2OwnerProduct[] {
  const s = resolveStorage(storage);
  if (!s) return [];
  return readRaw(s);
}

export function hasSample2OwnerProducts(storage?: Storage): boolean {
  return listSample2OwnerProducts(storage).length > 0;
}

export function getSample2OwnerProduct(
  slug: string,
  storage?: Storage,
): Sample2OwnerProduct | null {
  return listSample2OwnerProducts(storage).find((p) => p.slug === slug) ?? null;
}

/**
 * Persist a product. If `slug` matches an existing record, it is updated
 * (createdAt preserved, updatedAt bumped); otherwise a new record is
 * appended. Returns the saved record.
 *
 * Throws (with `.issues`) on validation failure, and on slug collisions
 * when attempting to create a new record under an existing slug without
 * supplying `originalSlug`.
 */
export function saveSample2OwnerProduct(
  input: Sample2ProductInput,
  options: {
    now?: () => number;
    storage?: Storage;
    /** When editing, the current slug of the record being edited. */
    originalSlug?: string;
  } = {},
): Sample2OwnerProduct {
  const issues = validateSample2ProductInput(input);
  if (issues.length > 0) {
    const err = new Error(`Invalid product: ${issues.map((i) => i.field).join(', ')}`);
    (err as Error & { issues?: Sample2ProductValidationIssue[] }).issues = issues;
    throw err;
  }

  const storage = resolveStorage(options.storage);
  if (!storage) {
    throw new Error('No storage available (SSR or privacy mode).');
  }
  const now = (options.now ?? Date.now)();

  const current = readRaw(storage);
  const originalSlug = options.originalSlug?.trim();
  const slug = slugifySample2Product(
    input.slug && input.slug.trim().length > 0 ? input.slug : input.name,
  );

  // Slug collision when creating OR when renaming to an existing slug.
  const collision = current.find((p) => p.slug === slug && p.slug !== originalSlug);
  if (collision) {
    const err = new Error(`Slug "${slug}" is already in use.`);
    (err as Error & { issues?: Sample2ProductValidationIssue[] }).issues = [
      { field: 'slug', message: 'A product with that slug already exists.' },
    ];
    throw err;
  }

  const existing = originalSlug
    ? current.find((p) => p.slug === originalSlug) ?? null
    : current.find((p) => p.slug === slug) ?? null;

  // Commercial modes — sanitise the incoming vector (or fall back to the
  // existing saved vector, or retail-only default). Sanitisation is
  // defensive so a malformed UI submission can never corrupt the record.
  const incomingModes =
    input.commercialModes !== undefined
      ? sanitiseCommercialModes(input.commercialModes)
      : existing?.commercialModes
        ? sanitiseCommercialModes(existing.commercialModes)
        : { ...DEFAULT_COMMERCIAL_MODES };

  const next: Sample2OwnerProduct = {
    v: SAMPLE2_PRODUCTS_SCHEMA_VERSION,
    slug,
    name: input.name.trim(),
    tagline: input.tagline.trim(),
    priceMinor: Math.round(input.priceMinor),
    category: input.category,
    department: input.department && input.department.length > 0
      ? (input.department as DepartmentId)
      : undefined,
    categoryId: input.categoryId && input.categoryId.length > 0
      ? input.categoryId
      : undefined,
    features: input.features
      .map((f) => f.trim())
      .filter((f) => f.length > 0),
    description: input.description.trim(),
    stock: input.stock,
    hasImage: existing?.hasImage ?? false,
    thumbnails: existing?.thumbnails ?? 0,
    hasVideo: existing?.hasVideo ?? false,
    commercialModes: incomingModes,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  let out: Sample2OwnerProduct[];
  if (existing) {
    out = current.map((p) => (p.slug === existing.slug ? next : p));
  } else {
    out = [...current, next];
  }

  writeRaw(storage, out);
  emitChange();
  return next;
}

export function deleteSample2OwnerProduct(
  slug: string,
  options: { storage?: Storage } = {},
): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  const current = readRaw(storage);
  const next = current.filter((p) => p.slug !== slug);
  if (next.length === current.length) return;
  writeRaw(storage, next);
  emitChange();
}

export function clearAllSample2OwnerProducts(
  options: { storage?: Storage } = {},
): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  storage.removeItem(SAMPLE2_PRODUCTS_KEY);
  emitChange();
}

/** Mark hasImage=true/false on a saved record. Used after image store writes. */
export function setSample2OwnerProductHasImage(
  slug: string,
  hasImage: boolean,
  options: { storage?: Storage; now?: () => number } = {},
): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  const current = readRaw(storage);
  const idx = current.findIndex((p) => p.slug === slug);
  if (idx < 0) return;
  const now = (options.now ?? Date.now)();
  const updated: Sample2OwnerProduct[] = current.map((p, i) =>
    i === idx ? { ...p, hasImage, updatedAt: now } : p,
  );
  writeRaw(storage, updated);
  emitChange();
}

/** Update the thumbnails count (0–4) on a saved record. */
export function setSample2OwnerProductThumbnails(
  slug: string,
  thumbnails: number,
  options: { storage?: Storage; now?: () => number } = {},
): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  const current = readRaw(storage);
  const idx = current.findIndex((p) => p.slug === slug);
  if (idx < 0) return;
  const bounded = Math.max(
    0,
    Math.min(SAMPLE2_PRODUCT_LIMITS.thumbnailsMax, Math.round(thumbnails)),
  );
  const now = (options.now ?? Date.now)();
  const updated: Sample2OwnerProduct[] = current.map((p, i) =>
    i === idx ? { ...p, thumbnails: bounded, updatedAt: now } : p,
  );
  writeRaw(storage, updated);
  emitChange();
}

/** Mark hasVideo=true/false on a saved record. */
export function setSample2OwnerProductHasVideo(
  slug: string,
  hasVideo: boolean,
  options: { storage?: Storage; now?: () => number } = {},
): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  const current = readRaw(storage);
  const idx = current.findIndex((p) => p.slug === slug);
  if (idx < 0) return;
  const now = (options.now ?? Date.now)();
  const updated: Sample2OwnerProduct[] = current.map((p, i) =>
    i === idx ? { ...p, hasVideo, updatedAt: now } : p,
  );
  writeRaw(storage, updated);
  emitChange();
}

/** Subscribe to owner-product changes. Returns an unsubscribe fn. */
export function subscribeSample2ProductsChanges(fn: () => void): () => void {
  if (!isBrowser()) return () => {};
  const onLocal = () => fn();
  const onStorage = (e: StorageEvent) => {
    if (e.key === SAMPLE2_PRODUCTS_KEY) fn();
  };
  window.addEventListener(SAMPLE2_PRODUCTS_CHANGE_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SAMPLE2_PRODUCTS_CHANGE_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

/* ─── Image store (async, IDB + injectable test backend) ─────────── */

export interface Sample2ImageStore {
  put(slug: string, dataUrl: string): Promise<void>;
  get(slug: string): Promise<string | null>;
  delete(slug: string): Promise<void>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
}

/** Map-backed image store — intended for unit tests and SSR fallback. */
export function makeInMemorySample2ImageStore(): Sample2ImageStore {
  const map = new Map<string, string>();
  return {
    async put(slug, dataUrl) {
      map.set(slug, dataUrl);
    },
    async get(slug) {
      return map.has(slug) ? (map.get(slug) as string) : null;
    },
    async delete(slug) {
      map.delete(slug);
    },
    async clear() {
      map.clear();
    },
    async keys() {
      return Array.from(map.keys());
    },
  };
}

/** Thin promise wrapper over an IDBRequest. */
function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openImagesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SAMPLE2_IMAGE_DB_NAME, SAMPLE2_IMAGE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SAMPLE2_IMAGE_STORE_NAME)) {
        db.createObjectStore(SAMPLE2_IMAGE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Browser IndexedDB-backed image store. Returns the in-memory store when
 * IndexedDB is not available (SSR, privacy mode) so callers never need
 * to special-case the environment.
 */
export function getDefaultSample2ImageStore(): Sample2ImageStore {
  if (typeof indexedDB === 'undefined') {
    return makeInMemorySample2ImageStore();
  }
  return {
    async put(slug, dataUrl) {
      const db = await openImagesDb();
      try {
        const tx = db.transaction(SAMPLE2_IMAGE_STORE_NAME, 'readwrite');
        await idbRequest(tx.objectStore(SAMPLE2_IMAGE_STORE_NAME).put(dataUrl, slug));
        await new Promise<void>((res, rej) => {
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error);
        });
      } finally {
        db.close();
      }
    },
    async get(slug) {
      const db = await openImagesDb();
      try {
        const tx = db.transaction(SAMPLE2_IMAGE_STORE_NAME, 'readonly');
        const value = await idbRequest<unknown>(
          tx.objectStore(SAMPLE2_IMAGE_STORE_NAME).get(slug),
        );
        return typeof value === 'string' ? value : null;
      } finally {
        db.close();
      }
    },
    async delete(slug) {
      const db = await openImagesDb();
      try {
        const tx = db.transaction(SAMPLE2_IMAGE_STORE_NAME, 'readwrite');
        await idbRequest(tx.objectStore(SAMPLE2_IMAGE_STORE_NAME).delete(slug));
        await new Promise<void>((res, rej) => {
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error);
        });
      } finally {
        db.close();
      }
    },
    async clear() {
      const db = await openImagesDb();
      try {
        const tx = db.transaction(SAMPLE2_IMAGE_STORE_NAME, 'readwrite');
        await idbRequest(tx.objectStore(SAMPLE2_IMAGE_STORE_NAME).clear());
        await new Promise<void>((res, rej) => {
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error);
        });
      } finally {
        db.close();
      }
    },
    async keys() {
      const db = await openImagesDb();
      try {
        const tx = db.transaction(SAMPLE2_IMAGE_STORE_NAME, 'readonly');
        const keys = await idbRequest(
          tx.objectStore(SAMPLE2_IMAGE_STORE_NAME).getAllKeys(),
        );
        return (keys as IDBValidKey[]).filter((k): k is string => typeof k === 'string');
      } finally {
        db.close();
      }
    },
  };
}

/* ─── Effective-product resolver (owner-first, static fallback) ──── */

/**
 * Map an owner-authored product to the public {@link Sample2Product}
 * shape. Attaches a category-based gradient so owner products that have
 * not yet got an image still look native next to static entries.
 */
export function ownerProductToSample2Product(
  p: Sample2OwnerProduct,
  imageDataUrl: string | null,
  extras: {
    thumbnailDataUrls?: readonly string[];
    videoDataUrl?: string | null;
  } = {},
): Sample2Product {
  const gradient =
    p.category === 'pro'
      ? PANEL_PRO_GRADIENT
      : p.category === 'specialist'
        ? PANEL_SPECIALIST_GRADIENT
        : PANEL_STANDARD_GRADIENT;
  return {
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
    priceMinor: p.priceMinor,
    category: p.category,
    features: p.features,
    description: p.description,
    stock: p.stock,
    gradient,
    imageDataUrl,
    thumbnailDataUrls: extras.thumbnailDataUrls,
    videoDataUrl: extras.videoDataUrl ?? null,
    commercialModes: p.commercialModes
      ? sanitiseCommercialModes(p.commercialModes)
      : { ...DEFAULT_COMMERCIAL_MODES },
  };
}

/**
 * Resolve the single effective product for a slug. Rule (c):
 *   • If the owner has any products saved, the static catalogue is
 *     ignored entirely — only owner slugs resolve, image hydrated from
 *     the image store.
 *   • Otherwise falls back to the static catalogue (no image).
 */
export async function loadEffectiveSample2Product(
  slug: string,
  options: { storage?: Storage; imageStore?: Sample2ImageStore } = {},
): Promise<Sample2Product | null> {
  const owners = listSample2OwnerProducts(options.storage);
  if (owners.length > 0) {
    const owner = owners.find((p) => p.slug === slug);
    if (!owner) return null;
    const store = options.imageStore ?? getDefaultSample2ImageStore();
    const dataUrl = owner.hasImage ? await store.get(mainImageKey(slug)) : null;
    const thumbCount = owner.thumbnails ?? 0;
    const thumbs: string[] = [];
    for (let i = 0; i < thumbCount; i++) {
      const t = await store.get(thumbnailKey(slug, i));
      if (t) thumbs.push(t);
    }
    const video = owner.hasVideo ? await store.get(videoKey(slug)) : null;
    return ownerProductToSample2Product(owner, dataUrl, {
      thumbnailDataUrls: thumbs,
      videoDataUrl: video,
    });
  }
  return findSample2Product(slug);
}

/**
 * Resolve the effective catalogue (list). Rule (c): owner-only when any
 * exist, else static defaults. Images are hydrated in parallel.
 */
export async function loadEffectiveSample2Catalogue(
  options: { storage?: Storage; imageStore?: Sample2ImageStore } = {},
): Promise<Sample2Product[]> {
  const owners = listSample2OwnerProducts(options.storage);
  if (owners.length === 0) return [...SAMPLE_2_PRODUCTS];
  const store = options.imageStore ?? getDefaultSample2ImageStore();
  return Promise.all(
    owners.map(async (p) => {
      const dataUrl = p.hasImage ? await store.get(mainImageKey(p.slug)) : null;
      // Catalogue tiles only need the hero image; thumbnails + video are
      // fetched on-demand by the detail page to keep list hydration light.
      return ownerProductToSample2Product(p, dataUrl);
    }),
  );
}
