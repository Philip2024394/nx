/**
 * NEX Link Page — canonical origin resolver.
 *
 * Owner directive 2026-12-28: public NEX URLs must resolve to the
 * sealed canonical domain `https://nexapp.id`. For long-lived
 * physical artefacts (QR codes, print materials, business cards)
 * this is a hard requirement — a scanned code that lands somewhere
 * other than the canonical page is permanently broken.
 *
 * Trust rules:
 *   1. The canonical origin is NEVER derived from an incoming HTTP
 *      request's `req.url` or `Host` header. A forged or preview
 *      hostname could otherwise poison a QR with a non-canonical
 *      destination.
 *   2. Configuration precedence:
 *        a. `NEX_PUBLIC_BASE_URL`  — explicit per-environment override
 *        b. `NODE_ENV === 'production'` → `https://nexapp.id`
 *        c. otherwise (dev / test / preview without env) →
 *           `http://localhost:3000`
 *      Dev defaults intentionally do NOT silently fall back to the
 *      production domain — scanning a dev-generated QR must make it
 *      obvious the artefact is not a production asset.
 *   3. The env value is shape-validated. A malformed value falls
 *      through to the compile-time default rather than being emitted.
 */

const PROD_DEFAULT = 'https://nexapp.id';
const DEV_DEFAULT = 'http://localhost:3000';

/**
 * Returns the canonical origin for public NEX Link Page URLs. Never
 * reads request state. Safe to call from any runtime.
 *
 * @param env optional override for tests — must not be used in
 *            production code paths (defaults to `process.env`).
 */
export interface CanonicalOriginEnv {
  NEX_PUBLIC_BASE_URL?: string | undefined;
  NODE_ENV?: string | undefined;
}

export function getLinkPageCanonicalOrigin(
  env: CanonicalOriginEnv = process.env,
): string {
  const explicit = normaliseOrigin(env.NEX_PUBLIC_BASE_URL);
  if (explicit) return explicit;
  if (env.NODE_ENV === 'production') return PROD_DEFAULT;
  return DEV_DEFAULT;
}

/** Exposed for tests + docs. Not for runtime branching. */
export const NEX_LINK_PAGE_PRODUCTION_ORIGIN = PROD_DEFAULT;

function normaliseOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  // Strip any path / query / hash — origin only.
  return `${u.protocol}//${u.host}`;
}
