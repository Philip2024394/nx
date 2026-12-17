/**
 * Social-link URL normalisation and allow-lists.
 *
 * This lives in its own file (not inlined in /api/profile) so it can be
 * reused by other code paths (import scripts, admin tools, future
 * client-side pre-validation) and so it can be exercised by focused
 * tests without pulling the whole Next.js API route graph.
 *
 * Rendering responsibility is NOT in this module — only validation.
 * Whoever renders the URL still owns adding `rel="noopener noreferrer"`
 * and `target="_blank"` when opening in a new tab.
 */

export type SocialKey = 'instagram' | 'tiktok' | 'x' | 'facebook' | 'youtube';

/**
 * Per-platform host allow-list.
 *
 * Why not just "any https URL": each slot renders under a brand icon on
 * the owner's public profile. A permissive validator would let someone
 * store `https://evil.example/alex` under the Instagram icon and send
 * every profile visitor there in one click. We pin each slot to the
 * platform's own hostnames plus the small set of documented alt/short
 * hosts that platform operators themselves route through.
 *
 * The allow-lists are deliberately small and auditable, not generative.
 * They cover the common user paths (desktop host, www., mobile m., and
 * the first-party short-link each platform publishes), not every
 * internal subdomain a platform may use.
 */
export const ALLOWED_HOSTS: Record<SocialKey, readonly string[]> = {
  // Instagram: canonical host + www. subdomain. Mobile uses the same host.
  instagram: ['instagram.com', 'www.instagram.com'],
  // TikTok: canonical + www. + vm.tiktok.com (first-party short link from
  // the Share sheet) and vt.tiktok.com (older short-link variant).
  tiktok:    ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  // X / Twitter: both legacy twitter.com and current x.com (twitter.com
  // currently 301→x.com; we accept both so historical URLs pasted in
  // continue to work). t.co is the X-owned redirector surfaced in some
  // share flows.
  x:         ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 't.co'],
  // Facebook: canonical + www. + mobile (m.) + fb.com (official alias)
  // + fb.me (Meta's documented short-link host for Pages/Groups).
  facebook:  ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'fb.me'],
  // YouTube: canonical + www. + mobile + youtu.be (first-party short link).
  youtube:   ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
};

/**
 * Normalise one social-link field for the given platform.
 *
 * Returns:
 *   - `undefined`  → the caller passed `undefined` (field not being changed)
 *   - `null`       → the caller passed `null`, empty, whitespace, or a value
 *                    that failed validation. Treat as "clear this slot".
 *   - string URL   → the trimmed, fragment-stripped canonical URL.
 *
 * Requirements enforced:
 *   - protocol MUST be https (http dropped; javascript:/data:/file: dropped)
 *   - host MUST be an exact match to one of the allow-list hosts for
 *     the specified platform (prevents `instagram.com.evil.example`)
 *   - no embedded userinfo (no `https://user:pw@host/…`)
 *   - path must be more than just `/` (an icon that leads to the
 *     homepage of a platform is not a profile link)
 *   - length ≤ 300 (enforced by the API's zod schema too)
 *
 * Never throws. On any failure we return `null` so a user-facing form
 * can simply pass through all five fields and inspect the returned user
 * record to see which ones survived.
 */
export function normaliseSocialUrl(
  platform: SocialKey,
  v: string | null | undefined,
): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const t = v.trim();
  if (t === '') return null;
  if (t.length > 300) return null;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  // HTTPS-only. http: lets a platform-named icon open an insecure page;
  // javascript:/data:/file: are obviously not acceptable here.
  if (u.protocol !== 'https:') return null;
  // No embedded credentials.
  if (u.username !== '' || u.password !== '') return null;
  const host = u.hostname.toLowerCase();
  if (!ALLOWED_HOSTS[platform].includes(host)) return null;
  // A path of just "/" or empty is pointless for a profile link.
  if (u.pathname === '' || u.pathname === '/') return null;
  // Canonical-ish form: drop fragment, keep path + query.
  u.hash = '';
  return u.toString();
}
