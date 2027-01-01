/**
 * M-1 contract tests for /api/messages (source-pinning).
 *
 * Mirrors the pattern in `src/app/api/health/route.test.ts`: the route
 * handler imports `next/server` and Supabase, which the Node test
 * runner cannot resolve without a Next build. Instead of booting a
 * runtime, we read the route source and pin the M-1 invariants.
 *
 * Friends Chat architecture doctrine (owner-sealed 2026-12-29):
 *   Rule #4: Subscription tier NEVER blocks personal friend-to-friend
 *            communication.
 *
 * Pinned M-1 invariants for this route:
 *
 *   T-1a. `resolveTier` is NOT imported and NOT called.
 *   T-1b. `tier_requires_relay` response code is gone.
 *   T-1c. `tier_unavailable` response code is gone.
 *   T-1d. `gateActive` variable is gone.
 *   T-1e. The M-1 marker comment is present so the removal is
 *         discoverable by readers.
 *
 * Boundary regression (must SURVIVE M-1):
 *
 *   T-3a. `checkSameOrigin` CSRF gate is still in place.
 *   T-3b. `forbidden_origin` 403 branch is still in place.
 *   T-3c. `message_too_long` 413 branch is still in place.
 *   T-3d. `inline_attachment_not_supported` 413 branch is still in place.
 *   T-3e. `storage_boundary` authorizeWrite gate is still in place.
 *   T-3f. Per-visitor rate-limit call is still in place.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const MESSAGES_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/messages/route.ts'),
  'utf8',
);

test('T-1a: /api/messages does not import resolveTier', () => {
  assert.doesNotMatch(
    MESSAGES_SRC,
    /\bresolveTier\b/,
    'tier gate must be removed — no import and no call',
  );
});

test('T-1b: /api/messages has no tier_requires_relay branch', () => {
  assert.doesNotMatch(
    MESSAGES_SRC,
    /tier_requires_relay/,
    'the 403 tier gate must be gone (Rule #4)',
  );
});

test('T-1c: /api/messages has no tier_unavailable branch', () => {
  assert.doesNotMatch(
    MESSAGES_SRC,
    /tier_unavailable/,
    'the 503 lookup-failed branch must be gone',
  );
});

test('T-1d: /api/messages has no gateActive variable', () => {
  assert.doesNotMatch(
    MESSAGES_SRC,
    /\bgateActive\b/,
    'gate activation variable must be gone',
  );
});

test('T-1e: /api/messages carries the M-1 marker comment', () => {
  assert.match(
    MESSAGES_SRC,
    /M-1 \(owner-sealed 2026-12-29\)/,
    'M-1 marker comment documents the removal for readers',
  );
});

test('T-3a: /api/messages still calls checkSameOrigin', () => {
  assert.match(
    MESSAGES_SRC,
    /checkSameOrigin\s*\(\s*req\s*\)/,
    'CSRF same-origin check must remain',
  );
});

test('T-3b: /api/messages still returns forbidden_origin', () => {
  assert.match(
    MESSAGES_SRC,
    /forbidden_origin/,
    'cross-origin 403 branch must remain',
  );
});

test('T-3c: /api/messages still enforces message_too_long', () => {
  assert.match(
    MESSAGES_SRC,
    /message_too_long/,
    '413 body-too-long branch must remain',
  );
});

test('T-3d: /api/messages still rejects inline attachments', () => {
  assert.match(
    MESSAGES_SRC,
    /inline_attachment_not_supported/,
    '413 inline-attachment branch must remain',
  );
});

test('T-3e: /api/messages still calls authorizeWrite', () => {
  assert.match(
    MESSAGES_SRC,
    /authorizeWrite\s*\(/,
    'storage-boundary gate must remain (non-tier authority)',
  );
});

test('T-3f: /api/messages still enforces per-visitor rate limit', () => {
  assert.match(
    MESSAGES_SRC,
    /allow\s*\(\s*`msg:\$\{visitor\.id\}`/,
    'rate-limit gate must remain',
  );
});
