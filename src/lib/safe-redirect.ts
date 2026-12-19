/**
 * Safe local-path validator for post-action redirects.
 *
 * Owner directive 2026-12-19 (Packages guest journey): `/claim` honours a
 * `?return=` query parameter so a guest redirected from `/packages`
 * lands back on `/packages` after claiming. This MUST NOT become an
 * open-redirect: a hostile link could send a user to `/claim?return=https://evil.example`
 * and, after a legitimate claim, bounce them off-site with a trusted
 * referer. The validator below allows ONLY unambiguously same-origin
 * relative paths; everything else is rejected and the caller falls back
 * to its hard-coded default destination.
 *
 * Owner directive 2026-12-19 (hardening pass): the first version used
 * string probes against the raw input. An independent reviewer flagged
 * three plausible bypass vectors:
 *   - Triple percent-encoding (`/%25255Cevil` → `/%255Cevil` → `/%5Cevil`
 *     → `/\evil`)
 *   - Unicode slash/backslash lookalikes (`U+FF0F`, `U+FF3C` and friends)
 *   - Multi-stage decoding by any downstream component that re-decodes
 * This file now runs each check at every decode level up to three passes
 * AND performs a final WHATWG-URL origin check against a local base, so
 * any parser-visible origin shift is rejected regardless of encoding.
 *
 * Rejected shapes (non-exhaustive — rules in `isSafeLocalPath`):
 *   - Absolute URLs:            `https://evil.example/path`
 *   - Protocol-relative:        `//evil.example/path`
 *   - Backslash tricks:         `/\\evil.example` (parsed as `//evil...`
 *                                by some URL stacks on Windows)
 *   - Percent-encoded variants: `%5C`, `%2F%2F` — at any depth up to 3
 *   - Unicode lookalikes:       `U+FF0F` fullwidth solidus, `U+FF3C`
 *                                fullwidth reverse solidus, and a handful
 *                                of other glyphs that some normalisers
 *                                collapse to `/` or `\`
 *   - Control characters:       any of \x00–\x1f or \x7f
 *   - Malformed percent escape: `decodeURIComponent` throws
 *   - Empty / oversize strings
 *   - Non-string values         (query parsers may deliver arrays)
 *
 * Rationale for the backslash check: `new URL('/\\evil', 'https://site')`
 * resolves to `https://evil/` in Node >= 20 because the WHATWG URL parser
 * treats `\` as a path separator. The server-side regex MUST reject it
 * before the browser ever sees it.
 */

// Base used only as an opaque anchor for the WHATWG URL origin check.
// A local path is "safe" iff it resolves against this base to a URL
// whose origin is exactly this base.
const INTERNAL_BASE = 'https://nex.local';
const INTERNAL_BASE_ORIGIN = 'https://nex.local';

// Glyphs some renderers/normalisers collapse to "/". If any of these
// appear ANYWHERE in the value the reviewer's "fullwidth solidus"
// vector is in play — reject.
const UNICODE_SLASH_LOOKALIKES = /[\u2044\u2215\u2f03\u29f8\uff0f]/;
// And lookalikes for "\" (reverse solidus).
const UNICODE_BACKSLASH_LOOKALIKES = /[\u2216\u29f9\uff3c]/;

/**
 * Apply the raw-shape rules at one decoding level. Returns `true` when
 * the value should be REJECTED. The validator runs this once on the
 * original input and again after each decodeURIComponent pass.
 */
function shapeRejects(v: string): boolean {
  if (v.length === 0) return true;
  if (!v.startsWith('/')) return true;
  if (v.startsWith('//')) return true;
  if (v.startsWith('/\\')) return true;
  // Reject a literal backslash ANYWHERE in the decoded value. URLs do
  // not legitimately contain `\`; browsers never produce one; the
  // WHATWG parser treats embedded backslashes as path separators.
  // Rejecting at any position is cheap defence-in-depth and covers
  // middle-of-path encodings (`/foo/%5Cbar`) that string-probe-only
  // checks catch today.
  if (v.includes('\\')) return true;
  if (/[\x00-\x1f\x7f]/.test(v)) return true;
  if (UNICODE_SLASH_LOOKALIKES.test(v)) return true;
  if (UNICODE_BACKSLASH_LOOKALIKES.test(v)) return true;
  return false;
}

export function isSafeLocalPath(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > 512) return false;
  if (shapeRejects(value)) return false;

  // Multi-stage percent-decode. Three passes is enough for the
  // triple-encoding vector the reviewer flagged — each pass re-checks
  // the shape rules so that `%25255Cevil` (level-3 backslash) collapses
  // to `/\evil` on the final pass and is rejected.
  let decoded = value;
  for (let i = 0; i < 3; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return false; // malformed percent escape
    }
    if (next === decoded) break;
    if (shapeRejects(next)) return false;
    decoded = next;
  }

  // Structural origin check. Any value that the WHATWG URL parser
  // resolves off-origin is rejected regardless of how it got there.
  // Catches hosts the string probes miss (e.g. the raw value `/.`
  // stays local but an exotic parser quirk that promoted the path to
  // an authority would not).
  try {
    const resolved = new URL(value, INTERNAL_BASE);
    if (resolved.origin !== INTERNAL_BASE_ORIGIN) return false;
  } catch {
    return false;
  }

  return true;
}

/** Return the value if it is a safe local path, else null. */
export function toSafeLocalPath(value: unknown): string | null {
  return isSafeLocalPath(value) ? value : null;
}
