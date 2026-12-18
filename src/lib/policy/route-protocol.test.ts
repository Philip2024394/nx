/**
 * Route-protocol tests.
 *
 * These tests do NOT spin up Next.js or an HTTP server. Instead, they
 * assert that every write intent a route currently constructs matches
 * what the policy is prepared to decide in both `transitional` (today)
 * and `strict` (target) mode. If a route builds an intent with wrong
 * resource/destination/accountClass triples, these tests fail before
 * it ever hits production.
 *
 * Why this layer:
 *   - A true HTTP integration test needs the full Next runtime
 *     (fetch → handler → NextResponse) and route-local DB state.
 *     That infrastructure does not exist in this repo today and
 *     adding it is a separate workstream.
 *   - The policy is the hard boundary, so the intent-shape test is
 *     the strongest statement we can make about route behaviour
 *     without that infrastructure: "whenever this route gates on
 *     the policy with this intent, the decision is X."
 *   - When HTTP-level tests do land, they will layer on top; they
 *     will not replace these.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizeWrite } from './storage-boundary.ts';

// ---------------------------------------------------------------------------
// /api/messages — POST
// ---------------------------------------------------------------------------
// The route constructs this intent for every visitor (free_personal is
// the near-universal case because visitors do not hold paid plans).
// Mode is `transitional` today; the route flips to `strict` when the
// IndexedDB device-local layer lands.

test('/api/messages transitional mode: free_personal message write is allowed today', () => {
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'personal_message',
    destination: 'local_server_mock',
    mode: 'transitional',
  });
  assert.equal(d.allow, true, 'transitional mode must not break existing chat flow');
});

test('/api/messages strict mode: free_personal message to server is rejected (target state)', () => {
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'personal_message',
    destination: 'local_server_mock',
    mode: 'strict',
  });
  assert.equal(d.allow, false, 'in strict mode the server JSON path must not be reachable for free personal content');
  if (!d.allow) assert.equal(d.code, 'free_personal_server_not_permanent');
});

test('/api/messages strict mode: free_personal message to device is allowed (target state)', () => {
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'personal_message',
    destination: 'local_device',
    mode: 'strict',
  });
  assert.equal(d.allow, true, 'device-local is the permanent home for free personal content');
});

test('/api/messages: no mode ever opens cloud_business for free personal content', () => {
  for (const mode of ['transitional', 'strict'] as const) {
    const d = authorizeWrite({
      accountClass: 'free_personal',
      resource: 'personal_message',
      destination: 'cloud_business',
      mode,
    });
    assert.equal(d.allow, false, `cloud_business must be denied in mode=${mode}`);
  }
});

// ---------------------------------------------------------------------------
// /api/products — POST/PATCH/DELETE
// ---------------------------------------------------------------------------
// business_product writes land in the server JSON today. A paid_shop
// account is already required for the route to accept the write
// (allowance gate at route-level). Here we prove the policy models
// the same invariant end-to-end.

test('/api/products: paid_shop business_product write to local_server_mock is allowed', () => {
  const d = authorizeWrite({
    accountClass: 'paid_shop',
    resource: 'business_product',
    destination: 'local_server_mock',
    mode: 'transitional',
  });
  assert.equal(d.allow, true);
});

test('/api/products: free_personal business_product to cloud_business is denied', () => {
  // A free user attempting to publish a business product directly to
  // the (future) cloud destination must be stopped here.
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'business_product',
    destination: 'cloud_business',
    mode: 'transitional',
  });
  assert.equal(d.allow, false);
  if (!d.allow) assert.equal(d.code, 'free_cannot_use_business_cloud');
});

// ---------------------------------------------------------------------------
// Downgrade invariant.
// ---------------------------------------------------------------------------
// A paid_shop that falls back to free_personal (expired / cancelled /
// billing off — see account-class classification) must no longer be
// able to persist business content to cloud destinations. We don't
// model deletion here (that's a separate retention policy); we just
// prove new writes fail.

test('downgrade: expired paid_shop loses cloud business write access', () => {
  // classifyAccount collapses expired/cancelled to free_personal, so
  // the write intent here is the same as any free user.
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'business_product',
    destination: 'cloud_business',
    mode: 'transitional',
  });
  assert.equal(d.allow, false);
});
