/**
 * NEX City permission boundary.
 *
 * Doctrine: only HQ may create/edit city environments, assets, and
 * merchant placements. Businesses write to their own records through
 * the existing shop / Sample 2 flows and NEVER through this module.
 *
 * This file is intentionally thin: it adds a `requireCityManager`
 * wrapper around the existing HQ auth model so the separation is
 * visible at every write site without duplicating the auth stack.
 */
import type { Permission, Role } from '../hq/auth/roles.ts';
import { hasPermission } from '../hq/auth/roles.ts';

/**
 * Extended permission set for NEX City. Kept local (not added to the
 * HQ role matrix yet) so Phase 2.a ships without editing the HQ auth
 * model. When Phase 8 authors migration 0052, these permissions move
 * into the main `PERMISSIONS` tuple in `src/lib/hq/auth/roles.ts`.
 */
export const CITY_PERMISSIONS = [
  'city:environments:manage',
  'city:assets:upload',
  'city:placements:approve',
] as const;
export type CityPermission = (typeof CITY_PERMISSIONS)[number];

/**
 * Which HQ roles get which city capabilities. `super_admin` gets
 * everything by construction; `admin` gets full city management
 * because the existing 20 operational HQ accounts already operate at
 * admin level; `support` can approve placements but not upload assets
 * or edit environments; visitors get nothing.
 */
const CITY_ROLE_GRANTS: Record<Role, ReadonlyArray<CityPermission>> = {
  visitor: [],
  support: ['city:placements:approve'],
  admin: ['city:environments:manage', 'city:assets:upload', 'city:placements:approve'],
  super_admin: [...CITY_PERMISSIONS],
};

export function hasCityPermission(role: Role, perm: CityPermission): boolean {
  return CITY_ROLE_GRANTS[role].includes(perm);
}

/**
 * Throws a generic error if the caller lacks the named city permission.
 * Mirrors `assertPermission` in the HQ auth model — never leak which
 * permission was missing to the browser.
 */
export function assertCityPermission(role: Role, perm: CityPermission): void {
  if (!hasCityPermission(role, perm)) {
    throw new Error('city_permission_denied');
  }
}

/**
 * Convenience predicate — a role qualifies as a "City Manager" if it
 * holds the full environment-management capability. Used by UI gates
 * that decide whether to show the `/hq/city-environments` entry.
 */
export function isCityManager(role: Role): boolean {
  return hasCityPermission(role, 'city:environments:manage');
}

/**
 * Sanity re-export so route handlers that already use HQ permissions
 * can keep one import site. Does not add new behaviour.
 */
export function roleHasHqPermission(role: Role, perm: Permission): boolean {
  return hasPermission(role, perm);
}
