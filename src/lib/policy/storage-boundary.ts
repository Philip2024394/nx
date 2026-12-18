/**
 * Storage-boundary policy for NEX cost-containment doctrine.
 *
 * Every write intent in the system must declare:
 *   - the actor's account class (classifyAccount from subscription),
 *   - the resource being written (personal_message, personal_attachment,
 *     business_product, business_image, business_doc),
 *   - the storage destination the caller wants to write to
 *     (local_device, local_server_mock, cloud_business).
 *
 * This module turns that triple into an allow/deny decision + reason.
 * It is pure — no I/O, no globals — so every write handler can gate on
 * it with a single call and tests can exhaustively exercise the matrix.
 *
 * Current reality in this repo:
 *   - Supabase is NOT connected. Every write today lands in the local
 *     JSON mock (`data/store.json`), which this policy calls
 *     `local_server_mock`. The policy therefore ACCEPTS most writes
 *     today. The moment a future route is repointed at a real cloud
 *     bucket (`cloud_business`), the policy becomes the gate that
 *     prevents a free user's personal content from silently copying to
 *     that bucket.
 *
 * Rules implemented (mirroring the five mandatory rules):
 *   1. A `free_personal` account MAY NOT write ANY personal resource
 *      to `cloud_business`. This is the core rule — it is the one
 *      line that stops a route from accidentally subsidising
 *      unlimited free personal content hosting.
 *   2. A `free_personal` account MAY NOT write a business resource to
 *      `cloud_business` either — the paid entitlement is a prerequisite.
 *   3. A `paid_shop` account MAY write business resources to
 *      `cloud_business`.
 *   4. A `paid_shop` account's PERSONAL content is still classified
 *      separately — they can write personal to local destinations but
 *      their paid tier does not buy them unlimited personal cloud.
 *      So `paid_shop` + `personal_*` + `cloud_business` is denied too.
 *   5. `local_device` and `local_server_mock` destinations are
 *      allowed by this policy only in TRANSITIONAL mode. Byte-level
 *      caps and rate limits are OTHER policies — they compose with
 *      this one but are not duplicated here.
 *
 * Modes:
 *   - `transitional` (default): current deployment reality.
 *     `local_server_mock` is tolerated because every write today lands
 *     in `data/store.json` and there is no device-local layer yet.
 *     This is the mode route handlers use TODAY so that enforcement
 *     can be wired without breaking any flow.
 *   - `strict`: target architecture. `free_personal` + `personal_*` +
 *     `local_server_mock` is DENIED — free personal content MUST land
 *     on `local_device`. Tests run in strict mode to prove the policy
 *     already models the target state; migration of the runtime path
 *     from JSON to IndexedDB is a separate workstream, not a policy
 *     change. When that migration lands, callers flip to `strict` and
 *     the policy becomes the hard boundary with no code changes.
 */
import type { AccountClass } from './account-class.ts';

export type Resource =
  | 'personal_message'
  | 'personal_attachment'
  | 'personal_call_media'
  | 'business_product'
  | 'business_image'
  | 'business_doc';

export type StorageDestination =
  | 'local_device'       // IndexedDB, filesystem, device keychain
  | 'local_server_mock'  // current `data/store.json` — dev-only
  | 'cloud_business';    // future Supabase/managed storage for paid tier

export type PolicyMode = 'transitional' | 'strict';

export interface WriteIntent {
  accountClass: AccountClass;
  resource: Resource;
  destination: StorageDestination;
  /**
   * Policy stance. Defaults to `transitional` so wiring the policy
   * into routes TODAY does not require the device-local layer to exist
   * yet. Tests pass `strict` to prove the target architecture.
   */
  mode?: PolicyMode;
}

export type Decision =
  | { allow: true; reason: string }
  | { allow: false; code: DenyCode; reason: string };

export type DenyCode =
  | 'free_personal_cannot_cloud_write'
  | 'free_cannot_use_business_cloud'
  | 'paid_personal_cannot_cloud_write'
  | 'free_personal_server_not_permanent';

function isPersonal(r: Resource): boolean {
  return r === 'personal_message' || r === 'personal_attachment' || r === 'personal_call_media';
}

function isBusiness(r: Resource): boolean {
  return r === 'business_product' || r === 'business_image' || r === 'business_doc';
}

export function authorizeWrite(intent: WriteIntent): Decision {
  const { accountClass, resource, destination } = intent;
  const mode: PolicyMode = intent.mode ?? 'transitional';

  // `local_device` is the target destination for free personal content.
  // It is always allowed regardless of mode.
  if (destination === 'local_device') {
    return { allow: true, reason: `local_device permits ${resource} for ${accountClass}` };
  }

  // `local_server_mock` is the CURRENT deployment reality — every write
  // today lands in `data/store.json`. In strict mode (target state),
  // free personal content may NOT land there — it must live on the
  // device. In transitional mode we tolerate it so the policy can be
  // wired into routes before the IndexedDB layer exists.
  if (destination === 'local_server_mock') {
    if (mode === 'strict' && accountClass === 'free_personal' && isPersonal(resource)) {
      return {
        allow: false,
        code: 'free_personal_server_not_permanent',
        reason: `${resource} for free_personal must land on local_device; local_server_mock is a transitional path, not a permanent destination`,
      };
    }
    return { allow: true, reason: `local_server_mock permits ${resource} for ${accountClass} (mode=${mode})` };
  }

  // Everything below is destination === 'cloud_business'.

  // Rule 1 + Rule 4 — personal content never flows to cloud_business,
  // regardless of account class.
  if (isPersonal(resource)) {
    const code: DenyCode = accountClass === 'free_personal'
      ? 'free_personal_cannot_cloud_write'
      : 'paid_personal_cannot_cloud_write';
    return {
      allow: false,
      code,
      reason: `${resource} is personal content; cloud_business is for business records only`,
    };
  }

  // Rule 2 — free_personal cannot access business cloud entitlement.
  if (accountClass === 'free_personal' && isBusiness(resource)) {
    return {
      allow: false,
      code: 'free_cannot_use_business_cloud',
      reason: 'cloud_business requires an active paid shop plan',
    };
  }

  // Rule 3 — paid_shop may write business content to cloud_business.
  // (All business resources are enumerated above; the exhaustiveness
  // check below keeps this honest if new resources are added later.)
  if (accountClass === 'paid_shop' && isBusiness(resource)) {
    return { allow: true, reason: `${resource} permitted on cloud_business for paid_shop` };
  }

  // Defensive: if a new Resource is added without a branch, deny by
  // default rather than silently accept.
  return {
    allow: false,
    code: 'free_personal_cannot_cloud_write',
    reason: 'unclassified resource — deny by default',
  };
}

/**
 * Throwing form for route handlers that want fail-fast semantics.
 * Message is generic so error responses don't leak internal taxonomy
 * to clients — the structured code is surfaced via an exposed property.
 */
export class StorageBoundaryError extends Error {
  readonly code: DenyCode;
  constructor(code: DenyCode, reason: string) {
    super(reason);
    this.name = 'StorageBoundaryError';
    this.code = code;
  }
}

export function assertAuthorizedWrite(intent: WriteIntent): void {
  const d = authorizeWrite(intent);
  if (!d.allow) throw new StorageBoundaryError(d.code, d.reason);
}
