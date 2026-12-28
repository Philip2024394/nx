/**
 * Unit tests for the pure helpers exported by
 * src/app/api/hire/enquiries/[id]/route.ts (Stage E · P2).
 *
 * The route handler itself imports `next/server`, which the Node test
 * runner cannot resolve. We pin the behaviour of the exported pure
 * helpers (the UUID regex + the error→status mapper). A regression in
 * either silently widens the attack surface: wrong UUID gate lets
 * malformed ids reach the admin client; wrong status mapping buckets a
 * `not_participant` row-exists signal as a generic 400.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
// Helpers moved out of route.ts into ./_errors.ts so Next.js's
// App-Router route-type check stays green on `next build`.
import {
  READ_ENQUIRY_UUID_RE,
  mapReadErrorToStatus,
} from './_errors.ts';

test('READ_ENQUIRY_UUID_RE accepts canonical lowercase UUIDs', () => {
  assert.ok(READ_ENQUIRY_UUID_RE.test('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'));
});

test('READ_ENQUIRY_UUID_RE accepts uppercase UUIDs', () => {
  assert.ok(READ_ENQUIRY_UUID_RE.test('AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'));
});

test('READ_ENQUIRY_UUID_RE rejects a bare slug', () => {
  assert.equal(READ_ENQUIRY_UUID_RE.test('not-a-uuid'), false);
});

test('READ_ENQUIRY_UUID_RE rejects a UUID with trailing garbage', () => {
  assert.equal(
    READ_ENQUIRY_UUID_RE.test(
      'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee-and-more',
    ),
    false,
  );
});

test('mapReadErrorToStatus: supabase_not_bound → 503', () => {
  assert.equal(mapReadErrorToStatus('supabase_not_bound'), 503);
});

test('mapReadErrorToStatus: not_participant → 403', () => {
  assert.equal(mapReadErrorToStatus('not_participant'), 403);
});

test('mapReadErrorToStatus: unknown codes default to 400 (not 500)', () => {
  // Defaulting to 500 would conceal server bugs behind a scary status;
  // defaulting to 400 forces the caller to inspect the body. The RPC
  // layer surfaces its own codes verbatim so any unexpected string here
  // is a client-input or data-shape issue, which 400 describes.
  assert.equal(mapReadErrorToStatus('some_unknown_code'), 400);
});

test('mapReadErrorToStatus: empty string defaults to 400', () => {
  assert.equal(mapReadErrorToStatus(''), 400);
});

// ---------------------------------------------------------------------------
// Source-level contract: the route must consult requireClaimedHireActor
// BEFORE touching the admin client, and must apply the participant check
// via readHireEnquiryForActor (not inline, which could drift from the
// server-authoritative rule).
// ---------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROUTE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/hire/enquiries/[id]/route.ts'),
  'utf8',
);

test('GET route rejects malformed enquiry ids BEFORE invoking the auth gate', () => {
  const uuidGuardIdx = ROUTE_SRC.indexOf('READ_ENQUIRY_UUID_RE.test(id)');
  const authIdx = ROUTE_SRC.indexOf('requireClaimedHireActor()');
  assert.ok(uuidGuardIdx > 0, 'UUID guard must exist');
  assert.ok(authIdx > 0, 'auth gate must exist');
  assert.ok(
    uuidGuardIdx < authIdx,
    'malformed ids must be rejected before the auth gate to avoid leaking the gate as a probe oracle',
  );
});

test('GET route requires a claimed Hire actor (no bare HMAC guest reads)', () => {
  assert.match(ROUTE_SRC, /requireClaimedHireActor\(\)/);
  assert.match(ROUTE_SRC, /respondHireActorFailure\(actor\)/);
});

test('GET route gates access via readHireEnquiryForActor (not an inline check)', () => {
  // Inline participant checks have historically drifted from the
  // authoritative rule. The route must defer to the RPC wrapper, which
  // is the single source of truth.
  assert.match(
    ROUTE_SRC,
    /readHireEnquiryForActor\(\s*\{[^}]*actorUserId:\s*actor\.visitor\.id/,
  );
});

test('GET route returns 404 for a missing enquiry (null result), not a generic 400', () => {
  assert.match(ROUTE_SRC, /hire_enquiry_not_found/);
  assert.match(ROUTE_SRC, /status:\s*404/);
});

test('GET route enforces same-origin CSRF check before any state-exposing work', () => {
  const originIdx = ROUTE_SRC.indexOf('checkSameOrigin(req)');
  const uuidGuardIdx = ROUTE_SRC.indexOf('READ_ENQUIRY_UUID_RE.test(id)');
  assert.ok(originIdx > 0, 'same-origin check must exist');
  assert.ok(
    originIdx < uuidGuardIdx,
    'same-origin must be checked before any enquiry-id handling',
  );
});
