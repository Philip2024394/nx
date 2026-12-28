/**
 * Contract test for /api/claim.
 *
 * The route handler imports `next/server`, which the Node test runner
 * cannot resolve without a Next build. Instead of trying to boot a
 * runtime, we read the route source and pin structural invariants that
 * Stage E (2026-12-26) relies on for the account-identity security
 * story:
 *
 *   1. The route imports `rotateSession` + `COOKIE_OPTS` from the
 *      canonical rotation primitive. If a future edit replaces this
 *      with an ad-hoc cookie mint the HMAC path can silently drift.
 *   2. `rotateSession(claimed.id, sid ?? null)` is called AFTER
 *      `claimGuest` resolves — i.e. only on real state transitions,
 *      not on the idempotent double-claim short-circuit at the top of
 *      the handler.
 *   3. The response sets the new signed cookie with `COOKIE_OPTS`
 *      flags so the cookie semantics match the middleware minter.
 *
 * These are the concrete guarantees underpinning Stage E · P4:
 * `docs/hire/stage-e-p4-account-identity-security.md`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROUTE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/claim/route.ts'),
  'utf8',
);

test('/api/claim imports rotateSession + COOKIE_OPTS from the canonical rotation primitive', () => {
  assert.match(
    ROUTE_SRC,
    /import\s+\{[^}]*\brotateSession\b[^}]*\}\s+from\s+['"]@\/lib\/session\/rotate['"]/,
    'route must import rotateSession from @/lib/session/rotate',
  );
  assert.match(
    ROUTE_SRC,
    /import\s+\{[^}]*\bCOOKIE_OPTS\b[^}]*\}\s+from\s+['"]@\/lib\/session\/rotate['"]/,
    'route must import COOKIE_OPTS from @/lib/session/rotate',
  );
});

test('/api/claim calls rotateSession(claimed.id, sid) only after claimGuest resolves', () => {
  const claimGuestCallIdx = ROUTE_SRC.indexOf('claimGuest(');
  const rotateCallIdx = ROUTE_SRC.indexOf('rotateSession(');
  assert.ok(claimGuestCallIdx > 0, 'claimGuest must be invoked');
  assert.ok(rotateCallIdx > 0, 'rotateSession must be invoked');
  assert.ok(
    rotateCallIdx > claimGuestCallIdx,
    'rotateSession must be called AFTER claimGuest — pre-claim sid should only be deleted once the state transition has succeeded',
  );
  // Must pass the CLAIMED user id (not the pre-claim visitor id) + the
  // pre-claim sid so the previous row is deleted.
  assert.match(
    ROUTE_SRC,
    /rotateSession\(\s*claimed\.id\s*,\s*sid\s*\?\?\s*null\s*\)/,
    'rotateSession must receive claimed.id + the pre-claim sid so the old sid row is deleted',
  );
});

test('/api/claim sets the rotated cookie on the response using COOKIE_OPTS', () => {
  // Response.cookies.set must carry the HMAC-signed value AND the
  // canonical flags, so cookie semantics stay aligned with the
  // middleware minter.
  assert.match(
    ROUTE_SRC,
    /response\.cookies\.set\(/,
    'the rotated signedCookie must be attached to the response via cookies.set',
  );
  for (const flag of [
    'name: COOKIE_OPTS.name',
    'httpOnly: COOKIE_OPTS.httpOnly',
    'sameSite: COOKIE_OPTS.sameSite',
    'secure: COOKIE_OPTS.secure',
    'path: COOKIE_OPTS.path',
    'maxAge: COOKIE_OPTS.maxAge',
  ]) {
    assert.ok(
      ROUTE_SRC.includes(flag),
      `response cookie must forward "${flag}" from the canonical COOKIE_OPTS`,
    );
  }
});

test('/api/claim short-circuits idempotent double-claim BEFORE rotation', () => {
  // Rotation must not run on an already-claimed visitor hitting POST
  // again (page refresh after a network blip). The guard must appear
  // earlier in the function body than the rotateSession call.
  const alreadyClaimedGuardIdx = ROUTE_SRC.indexOf("visitor.state === 'claimed'");
  const rotateCallIdx = ROUTE_SRC.indexOf('rotateSession(');
  assert.ok(alreadyClaimedGuardIdx > 0, 'idempotent double-claim guard must exist');
  assert.ok(
    alreadyClaimedGuardIdx < rotateCallIdx,
    'already-claimed guard must short-circuit BEFORE rotation so a refresh does not churn sids',
  );
});

test('/api/claim fails closed with 500 session_rotation_failed if rotation throws', () => {
  assert.match(
    ROUTE_SRC,
    /session_rotation_failed/,
    'rotation failure must surface as an explicit server error, not a silent success',
  );
});
