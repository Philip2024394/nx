/**
 * NEX Link Page — Background Library feature flag.
 *
 * Default: OFF. The owner directive is explicit: "Do not flip the
 * production feature flag." The flag is held in an environment
 * variable rather than a config constant so tests + local dev can
 * opt in without editing source and committing.
 *
 * Enabled when `process.env.NX_LINK_PAGE_BACKGROUNDS === '1'`.
 *
 * Any surface that gates on the feature MUST call `isBackgroundLibraryEnabled()`
 * rather than reading the env var directly, so a future replacement (eg
 * entitlement-driven) is a single-file change.
 */
export function isBackgroundLibraryEnabled(): boolean {
  // Deliberate: read at call-time, not module-load-time, so tests that
  // set the variable before calling the resolver observe the change.
  return process.env.NX_LINK_PAGE_BACKGROUNDS === '1';
}

/**
 * Test seam: swap the predicate. The exported `isBackgroundLibraryEnabled`
 * returned from this module remains the production reader; this helper
 * exists for unit tests that don't want to touch `process.env`.
 *
 * Do NOT call this from production code paths.
 */
let overrideFn: (() => boolean) | null = null;

export function __setBackgroundFlagForTests(fn: (() => boolean) | null): void {
  overrideFn = fn;
}

export function isBackgroundLibraryEnabledInternal(): boolean {
  if (overrideFn) return overrideFn();
  return isBackgroundLibraryEnabled();
}

/**
 * Owner-only pending-asset preview flag.
 *
 * Default: OFF. When set to '1', the OWNER'S editor at /me/link-page may
 * display pending-licence catalogue rows so the owner can browse the
 * full library. The flag MUST NOT affect `publicCatalogue()` or the
 * public Link Page at /link/[slug] — those always strip pending rows.
 *
 * Only call this from server-side editor plumbing — never from the
 * public page path and never from an API that serves customer data.
 */
export function isBackgroundOwnerPreviewEnabled(): boolean {
  return process.env.NX_LINK_PAGE_BG_PREVIEW_PENDING === '1';
}

let previewOverrideFn: (() => boolean) | null = null;

export function __setBackgroundPreviewFlagForTests(fn: (() => boolean) | null): void {
  previewOverrideFn = fn;
}

export function isBackgroundOwnerPreviewEnabledInternal(): boolean {
  if (previewOverrideFn) return previewOverrideFn();
  return isBackgroundOwnerPreviewEnabled();
}
