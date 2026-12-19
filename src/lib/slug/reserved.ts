/**
 * Reserved slug blocklist.
 *
 * A user's claimed slug becomes their public shop URL via the catch-all
 * `app/[slug]/page.tsx` route. Next.js resolves STATIC segments before
 * catch-alls, so if a user claims a slug that collides with an existing
 * top-level route (e.g. `claim`, `packages`, `me`), their shop URL is
 * permanently shadowed — visiting `/their-slug` never reaches their
 * page. Worse, brand/admin-impersonation slugs like `admin`, `nex`, `hq`
 * invite phishing against other users.
 *
 * This module is the single source of truth for reserved slugs. Both the
 * request-time Zod validator (defensive, friendly error) AND the store
 * writer (authoritative, defence-in-depth) call `isReservedSlug` before
 * allowing a claim. Enforcing in BOTH places is deliberate:
 *   - The validator path gives the client a distinguishable error.
 *   - The store path guarantees that even a caller that bypasses the
 *     validator (future internal utility, dev harness, migration script)
 *     cannot plant a reserved slug on a user row.
 *
 * Membership lookup is O(1) via a Set. Comparison is already lowercase
 * because the Zod regex enforces `[a-z0-9-]`, but we still call
 * `toLowerCase()` here so this helper is safe to reuse in future paths
 * (e.g. an admin tool or migration) that do not pre-normalise.
 */

const RESERVED = new Set<string>([
  // ── Current top-level app routes (as of 2026-12-19) ──
  // Any addition under `src/app/` that creates a new top-level route
  // segment MUST also be appended here. These collide with the catch-all.
  'api',
  'checkout',
  'claim',
  'inbox',
  'me',
  'offers',
  'packages',
  'plans',
  'privacy',
  'shop',
  'terms',

  // ── Platform / brand identity ──
  // Prevent arbitrary users from squatting NEX's own identity words.
  'nex',
  'nexapp',
  'nex-app',
  'nex-native',
  'nex-admin',
  'nex-hq',
  'nex-support',
  'nex-team',

  // ── Admin-impersonation vectors ──
  // These names invite social-engineering ("message @admin to reset").
  'admin',
  'administrator',
  'hq',
  'root',
  'system',
  'support',
  'moderator',
  'mod',
  'staff',
  'team',
  'official',
  'owner',

  // ── Likely-future / common navigational routes ──
  // Reserving these now prevents a later route addition from breaking
  // an already-claimed shop URL. Cheap insurance; easy to shorten later.
  'login',
  'signin',
  'sign-in',
  'logout',
  'signout',
  'sign-out',
  'signup',
  'sign-up',
  'register',
  'auth',
  'oauth',
  'account',
  'accounts',
  'profile',
  'profiles',
  'settings',
  'preferences',
  'dashboard',
  'help',
  'docs',
  'documentation',
  'about',
  'contact',
  'home',
  'index',
  'www',
  'main',
  'legal',
  'tos',
  'terms-of-service',
  'privacy-policy',
  'cookies',
  'search',
  'status',
  'health',
  'ping',
  'robots',
  'sitemap',
  'cart',
  'basket',
  'order',
  'orders',
  'billing',
  'pay',
  'payment',
  'pricing',
  'users',
  'user',
  'messages',
  'conversations',
  'quotes',
  'notifications',
]);

/**
 * True if `slug` is reserved and must not be claimable by a user.
 * Case-insensitive; callers do not need to pre-normalise.
 */
export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(slug.toLowerCase());
}

/**
 * Snapshot of the reserved set (defensive copy). Exposed for tests and
 * for a future HQ page that wants to display the list.
 */
export function reservedSlugsSnapshot(): string[] {
  return Array.from(RESERVED).sort();
}
