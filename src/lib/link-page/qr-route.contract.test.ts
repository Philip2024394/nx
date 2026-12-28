/**
 * Contract test for /link/[slug]/qr.
 *
 * Owner directive 2026-12-28: QR codes are long-lived physical
 * artefacts (print, business cards, signage). A QR that encodes a
 * non-canonical origin is permanently broken for the owner. The
 * route is NOT allowed to derive the encoded origin from `req.url`
 * or the `Host` header — a forged or preview hostname would
 * otherwise poison every QR generated against that deployment.
 *
 * Rather than boot a full Next runtime, we pin structural invariants
 * on the route source. Any future edit that reintroduces a
 * request-derived origin, or removes the canonical-origin import,
 * will break this test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROUTE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/link/[slug]/qr/route.ts'),
  'utf8',
);

test('QR route imports the canonical-origin helper', () => {
  assert.match(
    ROUTE_SRC,
    /from ['"]@\/lib\/link-page\/canonical-origin['"]/,
    'QR route must import getLinkPageCanonicalOrigin from the canonical module',
  );
  assert.match(ROUTE_SRC, /getLinkPageCanonicalOrigin\s*\(/);
});

test('QR route does not derive an origin from req.url or Host header', () => {
  // The route must not compose `${protocol}//${host}` from the request —
  // that would enable Host-header poisoning of physical QR artefacts.
  const forbiddenOriginComposition =
    /\$\{\s*u\.protocol\s*\}\s*\/\/\s*\$\{\s*u\.host\s*\}/;
  assert.doesNotMatch(
    ROUTE_SRC,
    forbiddenOriginComposition,
    'QR route must not compose origin from req.url components',
  );
  assert.doesNotMatch(
    ROUTE_SRC,
    /req\.headers\.get\(\s*['"]host['"]\s*\)/i,
    'QR route must not read the Host header for origin derivation',
  );
  assert.doesNotMatch(
    ROUTE_SRC,
    /['"]https:\/\/nx\.app['"]/,
    'QR route must not reference the deprecated nx.app fallback',
  );
});

test('QR route passes the canonical origin to the QR builder', () => {
  // `origin` must come from `getLinkPageCanonicalOrigin()` (checked
  // above) and be forwarded to both builder calls.
  assert.match(
    ROUTE_SRC,
    /const\s+origin\s*=\s*getLinkPageCanonicalOrigin\s*\(\s*\)/,
  );
  assert.match(ROUTE_SRC, /buildLinkPageQrSvg\(\s*\{\s*origin\s*,\s*slug\s*\}\s*\)/);
  assert.match(ROUTE_SRC, /buildLinkPageQrPng\(\s*\{\s*origin\s*,\s*slug\s*\}\s*\)/);
});

test('QR route is pinned to the Node runtime (PNG path needs Buffer)', () => {
  assert.match(ROUTE_SRC, /export\s+const\s+runtime\s*=\s*['"]nodejs['"]/);
});
