/**
 * Unit tests for the pure predicates in `session-identity.ts`.
 *
 * `requireClaimedHireActor()` is deliberately excluded from this file — it
 * depends on cookie resolution via `getOrCreateVisitor` and is better
 * exercised by an integration spec that can seed a session. The route-edge
 * behaviour (401 for guests, 401 for transient, 200+ for claimed) is also
 * covered end-to-end by the migration-contract + rpc tests which run with
 * Supabase unbound.
 *
 * Scope of this file:
 *   • `isClaimed` — simple predicate
 *   • `rejectSelfPair` — same-party detection used by accept + review routes
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Import from the pure contract module — `session-identity.ts` itself
// imports `next/server` which the Node test runner cannot resolve when
// invoked outside Next. Session-identity re-exports these names so the
// route-handler import surface stays unchanged.
const { isClaimed, rejectSelfPair } = await import('./http-contract.ts');

// ---------------------------------------------------------------------------
// isClaimed
// ---------------------------------------------------------------------------

test('isClaimed returns true only for the canonical "claimed" state', () => {
  assert.equal(isClaimed('claimed'), true);
});

test('isClaimed rejects guest / deleted / unknown states', () => {
  assert.equal(isClaimed('guest'), false);
  assert.equal(isClaimed('deleted'), false);
  // Undefined / null — a defensive check against ad-hoc call sites that
  // may not have narrowed the NexUser shape yet. MUST be false; silently
  // treating these as claimed would be a Hire-write escalation bug.
  assert.equal(isClaimed(undefined), false);
  assert.equal(isClaimed(null), false);
});

// ---------------------------------------------------------------------------
// rejectSelfPair
// ---------------------------------------------------------------------------

test('rejectSelfPair returns null when the parties differ', () => {
  assert.equal(rejectSelfPair('user_a', 'user_b'), null);
});

test('rejectSelfPair flags same non-empty id with 409 self_party_forbidden', () => {
  const fail = rejectSelfPair('user_a', 'user_a');
  assert.ok(fail !== null, 'should surface a failure object');
  assert.equal(fail!.ok, false);
  assert.equal(fail!.code, 'self_party_forbidden');
  assert.equal(fail!.status, 409);
  // Message must be non-empty so the client can surface it verbatim.
  assert.ok(fail!.message.length > 0);
});

test('rejectSelfPair does NOT false-positive on two empty strings', () => {
  // Empty ids are a separate validation failure (handled upstream by
  // zod). Collapsing "both empty" into self-party would mask the real
  // bug and misroute the 400/409 distinction.
  assert.equal(rejectSelfPair('', ''), null);
  assert.equal(rejectSelfPair('user_a', ''), null);
  assert.equal(rejectSelfPair('', 'user_b'), null);
});

test('rejectSelfPair is case-sensitive — ids are opaque strings', () => {
  // Hire ids are server-generated uuids; two ids differing only in case
  // should be treated as different. This test pins the contract so a
  // future "normalise for comparison" refactor can be caught.
  assert.equal(rejectSelfPair('USER_A', 'user_a'), null);
});
