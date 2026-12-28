/**
 * HQ role + permission model (declarative, isolated).
 *
 * Not yet wired to any route. Imported only by tests and by future HQ
 * API handlers behind the explicit feature gate.
 *
 * Roles are a closed set — adding one requires a migration + a
 * super-admin grant. Permissions are a closed enum — adding one requires
 * code review and an entry in `ROLE_PERMISSIONS`.
 */

export const ROLES = ['visitor', 'support', 'admin', 'super_admin'] as const;
export type Role = typeof ROLES[number];

export const PERMISSIONS = [
  // Read-only HQ surfaces
  'hq:dashboard:view',
  'hq:users:list',
  'hq:users:read',
  'hq:messages:list',
  'hq:audit:read',
  // Mutations
  'hq:users:suspend',
  'hq:users:restore',
  'hq:messages:redact',
  // Grant / revoke admin privileges
  'hq:grants:issue',
  'hq:grants:revoke',
  // FX + alerts
  'hq:fx:refresh',
  'hq:alerts:acknowledge',
  // HQ Managed Accounts (owner-sealed 2026-12-28). All eight permissions
  // apply ONLY to NexUser rows flagged `managedByHq=true, accountOwner='hq'`.
  // Every route that uses one of these MUST also verify the target row is
  // HQ-managed, otherwise the permission is a no-op.
  'hq:messages:send_as',
  'hq:products:write',
  'hq:products:delete',
  'hq:posts:write',
  'hq:posts:publish',
  'hq:posts:delete',
  'hq:users:profile:edit',
  'hq:users:avatar:upload',
  // HQ operations ledger reconciliation (Workstream B, 2026-12-28).
  // Read-only operator surface that distinguishes confirmed success,
  // confirmed failure and uncertain outcomes of send-as operations.
  // Never mutates DB state — new attempts go through the normal
  // hq:messages:send_as path with a NEW operation_id.
  'hq:audit:reconcile',
] as const;
export type Permission = typeof PERMISSIONS[number];

/**
 * Permission matrix. `super_admin` has every permission by construction.
 * Lower roles have an explicit subset — never a wildcard.
 */
export const ROLE_PERMISSIONS: Record<Role, ReadonlyArray<Permission>> = {
  visitor: [],
  support: [
    'hq:dashboard:view',
    'hq:users:list',
    'hq:users:read',
    'hq:messages:list',
    'hq:audit:read',
    'hq:alerts:acknowledge',
  ],
  admin: [
    'hq:dashboard:view',
    'hq:users:list',
    'hq:users:read',
    'hq:messages:list',
    'hq:audit:read',
    'hq:users:suspend',
    'hq:users:restore',
    'hq:messages:redact',
    'hq:fx:refresh',
    'hq:alerts:acknowledge',
    // HQ Managed Accounts — admins can operate the 20 operational accounts.
    'hq:messages:send_as',
    'hq:products:write',
    'hq:products:delete',
    'hq:posts:write',
    'hq:posts:publish',
    'hq:posts:delete',
    'hq:users:profile:edit',
    'hq:users:avatar:upload',
    'hq:audit:reconcile',
  ],
  super_admin: [...PERMISSIONS],
};

export function hasPermission(role: Role, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(perm);
}

export function assertPermission(role: Role, perm: Permission): void {
  if (!hasPermission(role, perm)) {
    // Error shape deliberately generic — callers must not leak which
    // permission was missing to the browser.
    throw new Error('hq_permission_denied');
  }
}

export function isRole(x: unknown): x is Role {
  return typeof x === 'string' && (ROLES as readonly string[]).includes(x);
}
