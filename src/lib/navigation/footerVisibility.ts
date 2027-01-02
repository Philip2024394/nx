/**
 * footerVisibility — single source of truth for whether the shared
 * NX chrome footer (`<GlobalFooter>`) is rendered on a given chassis
 * route.
 *
 * Owner policy (sealed 2027-01-01):
 *   Default: every signed-in chassis page shows the shared footer.
 *   Exceptions: immersive / focused experiences opt out.
 *
 * Classification is explicit rather than fallback-based — an unknown
 * first URL segment stays OFF so that:
 *   1. Public creator pages `/[slug]` and `/[slug]/live` never
 *      silently inherit the footer.
 *   2. A new NX route that someone adds tomorrow must register its
 *      segment here on purpose, which is the intended friction (no
 *      silent "I forgot to add the footer" bug can recur, and no
 *      silent "I forgot to hide the footer on a public surface"
 *      regression either).
 *
 * The test file `footerVisibility.test.ts` asserts the full audited
 * YES/NO table, so edits that regress any row fail CI.
 */

const SHOW_BY_FIRST_SEGMENT = new Set<string>([
  'me',
  'inbox',
  'nex-directory',
  'packages',
  'billing',
  'offers',
  'promo',
  'support',
  'find-friends',
  'invite',
  'how-nex-works',
  'terms',
  'privacy',
  'legal',
  'hire',
  'my-hires',
  'work-orders',
  'shop',
  'creator',
  'call-centre',
  'live',
  'link-page',
  'chat',
  // NEX City — sealed 2027-01-01: the shopping-discovery destination
  // wears the shared NX chrome footer so the visitor can hop back to
  // Chat / Notifications / Profile without losing their place.
  'nex-city',
  // Find It — sealed 2027-01-01: the customer-facing request dashboard
  // + category picker + detail pages are internal NX surfaces, so they
  // get the shared chrome footer (Chat / Notifications / Profile).
  'find-it',
  // NEX Socials — sealed 2027-01-02: the four-intent social-discovery
  // destination (Business · Dating · Friendship · Activities). The
  // home + onboarding + list-style pages wear the shared chrome
  // footer; the full-screen floating-profile experience under
  // `/socials/discover` opts out via the OVERRIDES table below so
  // the universe can own the full viewport.
  'socials',
  // My Profile — sealed 2027-01-02: three-tab profile surface
  // (Profile / Socials / Shop) with its own avatar per tab. Wears
  // the shared chrome footer so the user can hop back to Chat /
  // Notifications without losing edits.
  'profile',
]);

// Intentionally OMITTED from the set above (so they stay OFF without a
// separate override rule): `checkout`, `claim`, `welcome`, `install`,
// `dev`, plus any unknown first segment (e.g. public creator slugs).

const OVERRIDES: Array<[RegExp, boolean]> = [
  // Call stages — CallControlBar owns the bottom, footer hidden.
  [/^\/call-centre\/(video|voice|camera)(\/|$)/, false],
  // Live feed itself — vertical snap feed + product rail own the
  // bottom; footer must not double-stack.
  [/^\/live\/?$/, false],
  // Live sub-pages ARE signed-in NX surfaces and get the footer.
  [/^\/live\/(how-it-works|notifications)\/?$/, true],
  // Open chat thread — composer owns the bottom.
  [/^\/chat\/[^/]+/, false],
  // Sample-2 preview surfaces default to sample-isolated (no NX
  // chrome) per owner directive "keep the sample experience
  // self-contained".
  [/^\/link-page\/sample-2(\/|$)/, false],
  // Narrow carve-outs inside sample-2 that ARE signed-in NX
  // settings / menu surfaces.
  [/^\/link-page\/sample-2\/(chat\/settings|menu)\/?$/, true],
  // NEX Socials — the floating-profile universe is an immersive
  // full-viewport experience; footer hidden so the depth-layered
  // drifting cards own the full screen.
  [/^\/socials\/discover(\/|$)/, false],
];

export function shouldShowFooter(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const firstSeg = pathname.split('/').filter(Boolean)[0] ?? '';
  let show = SHOW_BY_FIRST_SEGMENT.has(firstSeg);
  for (const [re, v] of OVERRIDES) if (re.test(pathname)) show = v;
  return show;
}
