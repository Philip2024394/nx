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
