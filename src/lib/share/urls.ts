/**
 * Canonical URL helpers for the NEX Share feature.
 *
 * Shop URL      : {base}/{slug}
 * Product URL   : {base}/{slug}/p/{productId}
 *
 * The product URL embeds `product.id` directly — Products don't have a
 * dedicated slug field (see `src/lib/types.ts` → Product). This is honest:
 * one URL per product, server-side-resolved, server-side-gated. A guessed
 * or stale product id returns 404 at the route level.
 *
 * Base URL resolution order (never guesses, never invents):
 *   1. `NEX_PUBLIC_BASE_URL` env var (set in `.env.example`, used as the
 *      canonical for production share links).
 *   2. Caller-supplied origin (server components passing `req.headers`).
 *   3. `window.location.origin` on the client.
 *   4. `http://localhost:3000` fallback for dev tooling / tests.
 *
 * All helpers return absolute URLs. Callers that want a path-only form
 * (e.g. for internal `<Link>` hrefs) should use `shopPath` / `productPath`.
 */

export function envBaseUrl(): string | null {
  const v = process.env.NEX_PUBLIC_BASE_URL;
  if (!v) return null;
  return stripTrailingSlash(v);
}

export function baseUrl(explicitOrigin?: string | null): string {
  const env = envBaseUrl();
  if (env) return env;
  if (explicitOrigin) return stripTrailingSlash(explicitOrigin);
  if (typeof window !== 'undefined' && window.location?.origin) {
    return stripTrailingSlash(window.location.origin);
  }
  return 'http://localhost:3000';
}

export function shopPath(slug: string): string {
  return `/${encodeSlug(slug)}`;
}

export function productPath(slug: string, productId: string): string {
  return `/${encodeSlug(slug)}/p/${encodeURIComponent(productId)}`;
}

export function canonicalShopUrl(slug: string, explicitOrigin?: string | null): string {
  return `${baseUrl(explicitOrigin)}${shopPath(slug)}`;
}

export function canonicalProductUrl(
  slug: string,
  productId: string,
  explicitOrigin?: string | null,
): string {
  return `${baseUrl(explicitOrigin)}${productPath(slug, productId)}`;
}

// Slugs are already URL-safe in the data model (see /lib/data/store.ts
// slug validation), but encodeURIComponent is defensive against any stray
// character that might survive migration.
function encodeSlug(slug: string): string {
  return encodeURIComponent(slug);
}

function stripTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
}
