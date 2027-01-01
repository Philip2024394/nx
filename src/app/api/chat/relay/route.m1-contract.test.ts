/**
 * M-1 contract tests for /api/chat/relay (source-pinning).
 *
 * Mirrors `src/app/api/health/route.test.ts`: route handlers can't be
 * booted without a Next build, so we pin M-1 invariants at the source
 * level.
 *
 * Friends Chat architecture doctrine (owner-sealed 2026-12-29):
 *   Rule #2: Relay / DO = delivery acceleration, live notification,
 *            reconnect assistance — NOT the source of truth.
 *   Rule #4: Subscription tier NEVER blocks personal friend-to-friend
 *            communication.
 *
 * Pinned M-1 invariants for this route:
 *
 *   T-2a. `resolveTier` is NOT imported and NOT called.
 *   T-2b. `persistenceTarget` is NOT imported and NOT called.
 *   T-2c. `use_transactional_path` 409 branch is gone.
 *   T-2d. The SSE open-frame does NOT leak tier via `tier=` interpolation.
 *   T-2e. The M-1 marker comment is present so the removal is
 *         discoverable by readers.
 *
 * Boundary regression (must SURVIVE M-1):
 *
 *   T-2f. `getVisitorOrNull` authentication is still required at both
 *         GET and POST entry.
 *   T-2g. `unauthorized` 401 branch is still present.
 *   T-2h. `envelope_too_large` 413 cap is still enforced on publish.
 *   T-2i. `missing_fields` 400 branch is still present.
 *   T-2j. `senderUserId` is still server-stamped from `visitor.id`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const RELAY_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/chat/relay/route.ts'),
  'utf8',
);

test('T-2a: /api/chat/relay does not import or call resolveTier', () => {
  assert.doesNotMatch(
    RELAY_SRC,
    /\bresolveTier\b/,
    'resolveTier must be gone end-to-end (import + both call sites)',
  );
});

test('T-2b: /api/chat/relay does not import or call persistenceTarget', () => {
  assert.doesNotMatch(
    RELAY_SRC,
    /\bpersistenceTarget\b/,
    'persistenceTarget dispatcher must be gone — no more paid/free split',
  );
});

test('T-2c: /api/chat/relay POST no longer returns use_transactional_path', () => {
  assert.doesNotMatch(
    RELAY_SRC,
    /use_transactional_path/,
    'the 409 tier-split branch must be gone (Rule #4)',
  );
});

test('T-2d: /api/chat/relay GET open-frame does not leak tier', () => {
  // Must have an open-frame comment, but without `tier=` interpolation.
  assert.match(
    RELAY_SRC,
    /encode\(`\s*:\s*open\\n\\n`\)/,
    'open-frame must be a plain `: open` comment',
  );
  assert.doesNotMatch(
    RELAY_SRC,
    /tier=\$\{tier\}/,
    'open-frame must not interpolate tier into SSE',
  );
});

test('T-2e: /api/chat/relay carries the M-1 marker comment', () => {
  assert.match(
    RELAY_SRC,
    /M-1 \(owner-sealed 2026-12-29\)/,
    'M-1 marker comment documents the removal for readers',
  );
});

test('T-2f: /api/chat/relay still authenticates at GET and POST', () => {
  // getVisitorOrNull must be imported and called at least twice
  // (once in GET, once in POST).
  assert.match(
    RELAY_SRC,
    /from '@\/lib\/session\/session'/,
    'session module must still be imported',
  );
  const matches = RELAY_SRC.match(/getVisitorOrNull\s*\(\s*\)/g) ?? [];
  assert.ok(
    matches.length >= 2,
    `getVisitorOrNull must be called at GET and POST entry (found ${matches.length})`,
  );
});

test('T-2g: /api/chat/relay still returns 401 unauthorized for guests', () => {
  assert.match(
    RELAY_SRC,
    /error:\s*'unauthorized'/,
    'unauthorized 401 branch must remain',
  );
  assert.match(
    RELAY_SRC,
    /status:\s*401/,
    '401 status must remain',
  );
});

test('T-2h: /api/chat/relay still caps envelope size', () => {
  assert.match(
    RELAY_SRC,
    /envelope_too_large/,
    '413 cap for oversized ciphertext must remain',
  );
});

test('T-2i: /api/chat/relay still rejects missing_fields', () => {
  assert.match(
    RELAY_SRC,
    /missing_fields/,
    '400 missing-fields branch must remain',
  );
});

test('T-2j: /api/chat/relay POST still server-stamps senderUserId', () => {
  assert.match(
    RELAY_SRC,
    /senderUserId:\s*visitor\.id/,
    'senderUserId must be server-stamped from the session visitor',
  );
});
