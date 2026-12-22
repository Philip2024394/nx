/**
 * HQ layout bare-passthrough — anonymous callers must see no HQ branding.
 *
 * Owner V11 verification 2026-12-22: after the layout fix (hq/layout.tsx
 * now runs requireAdminForPage and returns a bare {children} passthrough
 * on denial, paired with hq/not-found.tsx), confirm in a real browser
 * that:
 *   • No response body contains the string "NEX HQ".
 *   • No response body contains the HQ nav link set (Users, Geo, Funnel,
 *     Errors, Audit).
 *   • No response body contains the admin chrome marker (header, nav).
 *
 * This is the response-body form of the opaque-denial rule: the layout
 * must not leak the fact that /hq exists even when a nested page calls
 * notFound().
 */
import { test, expect } from '@playwright/test';

const HQ_PATHS = [
  '/hq',
  '/hq/users',
  '/hq/geo',
  '/hq/funnel',
  '/hq/errors',
  '/hq/audit',
  '/hq/does-not-exist-abcdef',
];

const FORBIDDEN_FRAGMENTS = [
  'NEX HQ',
  'hq-shell',
  '>Users<',
  '>Geo<',
  '>Funnel<',
  '>Errors<',
  '>Audit<',
];

for (const path of HQ_PATHS) {
  test(`anonymous GET ${path} — body contains no HQ branding`, async ({ request }) => {
    const res = await request.get(path, { failOnStatusCode: false });
    const body = await res.text();
    for (const fragment of FORBIDDEN_FRAGMENTS) {
      expect(body, `${path} leaks "${fragment}"`).not.toContain(fragment);
    }
  });
}
