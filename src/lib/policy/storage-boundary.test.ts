import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  authorizeWrite, assertAuthorizedWrite, StorageBoundaryError,
  type Resource, type StorageDestination,
} from './storage-boundary.ts';
import type { AccountClass } from './account-class.ts';

const CLASSES: AccountClass[] = ['free_personal', 'paid_shop'];
const PERSONAL: Resource[] = ['personal_message', 'personal_attachment', 'personal_call_media'];
const BUSINESS: Resource[] = ['business_product', 'business_image', 'business_doc'];
const LOCAL: StorageDestination[] = ['local_device', 'local_server_mock'];

// ---------------------------------------------------------------------------
// Rule 1 — free_personal + personal content + cloud_business → DENY
// ---------------------------------------------------------------------------
test('rule 1: free_personal cannot cloud-write any personal resource', () => {
  for (const resource of PERSONAL) {
    const d = authorizeWrite({ accountClass: 'free_personal', resource, destination: 'cloud_business' });
    assert.equal(d.allow, false, `expected deny for ${resource}`);
    if (!d.allow) assert.equal(d.code, 'free_personal_cannot_cloud_write');
  }
});

// ---------------------------------------------------------------------------
// Rule 2 — free_personal + business content + cloud_business → DENY
// ---------------------------------------------------------------------------
test('rule 2: free_personal cannot cloud-write any business resource', () => {
  for (const resource of BUSINESS) {
    const d = authorizeWrite({ accountClass: 'free_personal', resource, destination: 'cloud_business' });
    assert.equal(d.allow, false, `expected deny for ${resource}`);
    if (!d.allow) assert.equal(d.code, 'free_cannot_use_business_cloud');
  }
});

// ---------------------------------------------------------------------------
// Rule 3 — paid_shop + business content + cloud_business → ALLOW
// ---------------------------------------------------------------------------
test('rule 3: paid_shop may cloud-write business resources', () => {
  for (const resource of BUSINESS) {
    const d = authorizeWrite({ accountClass: 'paid_shop', resource, destination: 'cloud_business' });
    assert.equal(d.allow, true, `expected allow for ${resource}`);
  }
});

// ---------------------------------------------------------------------------
// Rule 4 — paid_shop + personal content + cloud_business → DENY
//   (paid tier buys BUSINESS storage, not unlimited personal cloud)
// ---------------------------------------------------------------------------
test('rule 4: paid_shop still cannot cloud-write personal resources', () => {
  for (const resource of PERSONAL) {
    const d = authorizeWrite({ accountClass: 'paid_shop', resource, destination: 'cloud_business' });
    assert.equal(d.allow, false, `expected deny for ${resource}`);
    if (!d.allow) assert.equal(d.code, 'paid_personal_cannot_cloud_write');
  }
});

// ---------------------------------------------------------------------------
// Rule 5 — local destinations always allowed (byte caps are a separate policy)
// ---------------------------------------------------------------------------
test('rule 5: local destinations never denied by this policy', () => {
  for (const accountClass of CLASSES) {
    for (const resource of [...PERSONAL, ...BUSINESS]) {
      for (const destination of LOCAL) {
        const d = authorizeWrite({ accountClass, resource, destination });
        assert.equal(d.allow, true, `expected allow for ${accountClass}/${resource}/${destination}`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Throwing form — route handlers that want fail-fast semantics.
// ---------------------------------------------------------------------------
test('assertAuthorizedWrite throws with structured code on deny', () => {
  try {
    assertAuthorizedWrite({ accountClass: 'free_personal', resource: 'personal_message', destination: 'cloud_business' });
    assert.fail('expected throw');
  } catch (err) {
    assert.ok(err instanceof StorageBoundaryError);
    assert.equal(err.code, 'free_personal_cannot_cloud_write');
  }
});

test('assertAuthorizedWrite does not throw on allow', () => {
  assertAuthorizedWrite({ accountClass: 'free_personal', resource: 'personal_message', destination: 'local_server_mock' });
  assertAuthorizedWrite({ accountClass: 'paid_shop', resource: 'business_product', destination: 'cloud_business' });
});

// ---------------------------------------------------------------------------
// Scenario specifically called out in the directive: the "free account
// accidentally starting to write personal content to Supabase" case.
// ---------------------------------------------------------------------------
test('scenario: a free user POSTing a 2 MB photo attachment cannot be routed to cloud_business', () => {
  // The route might one day be tempted to tee personal attachments to
  // Supabase Storage for "cloud backup". This test proves the policy
  // refuses that intent before it reaches any client call.
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'personal_attachment',
    destination: 'cloud_business',
  });
  assert.equal(d.allow, false);
  if (!d.allow) {
    assert.equal(d.code, 'free_personal_cannot_cloud_write');
    assert.match(d.reason, /personal/i);
  }
});

// ---------------------------------------------------------------------------
// Scenario: upgrading a free user to paid_shop must NOT silently start
// uploading their existing personal content. The policy is stateless but
// the invariant holds because the paid class still fails rule 4.
// ---------------------------------------------------------------------------
test('scenario: free→paid upgrade does not open a cloud path for personal content', () => {
  const before = authorizeWrite({ accountClass: 'free_personal', resource: 'personal_message', destination: 'cloud_business' });
  const after  = authorizeWrite({ accountClass: 'paid_shop',     resource: 'personal_message', destination: 'cloud_business' });
  assert.equal(before.allow, false);
  assert.equal(after.allow,  false);
});

// ---------------------------------------------------------------------------
// Strict mode — target architecture.
//
// In strict mode, free_personal + personal_* + local_server_mock must
// DENY. Free personal content lives on the device. The server JSON
// store is a transitional path, not a permanent destination.
// ---------------------------------------------------------------------------
test('strict mode: free_personal cannot write personal content to local_server_mock', () => {
  for (const resource of PERSONAL) {
    const d = authorizeWrite({ accountClass: 'free_personal', resource, destination: 'local_server_mock', mode: 'strict' });
    assert.equal(d.allow, false, `expected deny for ${resource} in strict mode`);
    if (!d.allow) assert.equal(d.code, 'free_personal_server_not_permanent');
  }
});

test('strict mode: free_personal CAN write personal content to local_device', () => {
  for (const resource of PERSONAL) {
    const d = authorizeWrite({ accountClass: 'free_personal', resource, destination: 'local_device', mode: 'strict' });
    assert.equal(d.allow, true, `expected allow for ${resource} on local_device in strict mode`);
  }
});

test('strict mode: paid_shop business → local_server_mock still allowed (business migration is a separate workstream)', () => {
  for (const resource of BUSINESS) {
    const d = authorizeWrite({ accountClass: 'paid_shop', resource, destination: 'local_server_mock', mode: 'strict' });
    assert.equal(d.allow, true, `expected allow for paid_shop ${resource} in strict mode`);
  }
});

test('strict mode: cloud rules unchanged (free still cannot cloud-write, paid business still may)', () => {
  // Rule 1 still holds in strict mode.
  const freePersonalCloud = authorizeWrite({ accountClass: 'free_personal', resource: 'personal_message', destination: 'cloud_business', mode: 'strict' });
  assert.equal(freePersonalCloud.allow, false);
  // Rule 3 still holds in strict mode.
  const paidBizCloud = authorizeWrite({ accountClass: 'paid_shop', resource: 'business_product', destination: 'cloud_business', mode: 'strict' });
  assert.equal(paidBizCloud.allow, true);
});

test('transitional mode is the default when mode omitted', () => {
  // Omitting mode must behave as transitional so that a route wired
  // without passing a mode does not silently flip into strict and
  // start rejecting writes that today legitimately land in
  // data/store.json.
  const d = authorizeWrite({ accountClass: 'free_personal', resource: 'personal_message', destination: 'local_server_mock' });
  assert.equal(d.allow, true);
});

// ---------------------------------------------------------------------------
// Scenario: the IndexedDB migration lands. The route starts calling
// with mode: 'strict'. Any accidental fallback to local_server_mock
// for free personal content must now fail — the policy catches it.
// ---------------------------------------------------------------------------
test('scenario: strict-mode route with accidental server fallback is caught', () => {
  // Imagine the client tried to persist a message locally, the
  // IndexedDB write failed, and a fallback path tried to POST it to
  // the server. In strict mode the server-side policy call rejects.
  const d = authorizeWrite({
    accountClass: 'free_personal',
    resource: 'personal_attachment',
    destination: 'local_server_mock',
    mode: 'strict',
  });
  assert.equal(d.allow, false);
  if (!d.allow) {
    assert.equal(d.code, 'free_personal_server_not_permanent');
    assert.match(d.reason, /transitional/i);
  }
});
