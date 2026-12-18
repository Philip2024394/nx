/**
 * Server-controlled Terms of Service and Privacy Policy versions.
 *
 * WHY THIS MODULE EXISTS
 * The acceptance flow records which exact revision of each legal page the
 * user consented to. If we let the client decide which version string to
 * send, a malicious or stale client could claim consent to any arbitrary
 * revision (including a future one that hasn't been published yet, or a
 * past one with weaker language). Therefore:
 *
 *   1. The current version of each document is defined HERE, server-side.
 *   2. The /api/claim handler reads these constants directly — it does
 *      NOT accept version strings from the request body for storage.
 *   3. The client (ClaimForm) may receive the current version strings
 *      embedded in the page (so the UI can show "You are about to accept
 *      v1.0.0"), but anything the client sends BACK is validated against
 *      these constants and rejected on mismatch. This closes the gap
 *      where a stale page could silently record consent to an outdated
 *      revision.
 *
 * WHEN TO BUMP
 *   Edit `src/app/terms/page.tsx` or `src/app/privacy/page.tsx` in a way
 *   that changes the *substantive* terms (not a typo fix) → bump the
 *   corresponding version string here in the same commit. Existing
 *   `acceptedTermsVersion` / `acceptedPrivacyVersion` rows on claimed
 *   users will no longer equal the current version — a future
 *   re-acceptance flow can detect this gap. (That flow is NOT in scope
 *   for this change per the owner's "do not implement auto downgrade /
 *   re-acceptance" instruction.)
 */

/**
 * Current Terms of Service version. Semver-shaped for readability; the
 * code compares exact strings so any bump is a hard mismatch.
 */
export const TERMS_VERSION = '1.0.0' as const;

/**
 * Current Privacy Policy version. Same comparison rules as TERMS_VERSION.
 */
export const PRIVACY_VERSION = '1.0.0' as const;

/**
 * Narrow string literal types so the compiler catches drift between the
 * constants and anything that claims to store "the current version".
 */
export type TermsVersion = typeof TERMS_VERSION;
export type PrivacyVersion = typeof PRIVACY_VERSION;
