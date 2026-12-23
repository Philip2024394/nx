/**
 * NEX Live — demo-mode gating.
 *
 * The demo overlay (seeded creators, posts and incoming Connect requests
 * labelled as demonstration content) is activated ONLY when the
 * `NEX_LIVE_DEMO` environment variable is explicitly set to `'1'`.
 *
 * Production safety:
 *   - The flag is read at request time (never baked into client bundles).
 *   - Cloudflare Pages / production environments MUST NOT set this flag.
 *   - Even if the flag is set, demo creators exist ONLY in
 *     `src/lib/live/demo/registry.ts` — never in `data/store.json` /
 *     `nex_users`. A demo identity therefore cannot be mistaken for a
 *     real claimed account because `getUser(demo_*)` always returns null
 *     in the real user store; the overlay is additive only.
 */
export function isDemoEnabled(): boolean {
  return process.env.NEX_LIVE_DEMO === '1';
}

/** Demo identifier prefix. Any id starting with this is demo-only. */
export const DEMO_PREFIX = 'demo_';

export function isDemoId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(DEMO_PREFIX);
}
