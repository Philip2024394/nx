/**
 * Pure core of the HQ admin gate.
 *
 * No `server-only`, no Supabase, no Next imports. Takes a repository +
 * session-resolver as injected dependencies and returns a shaped
 * decision. The side-effecting wrapper in `require-admin.ts` composes
 * this with the real NEX session + Supabase adapter and returns a
 * NextResponse.
 *
 * This file is directly unit-testable from `node --test`.
 */
import type { Role, Permission } from '../auth/roles.ts';
import { hasPermission } from '../auth/roles.ts';
import { checkElevation, DEFAULT_POLICY, touch } from '../auth/elevation.ts';
import type { HqRepository } from '../db/adapter.ts';

export interface PureAdminInput {
  user: { id: string } | null;
  repository: HqRepository;
  permission?: Permission;
  requireElevation?: boolean;
  elevationId?: string | null;
  now?: Date;
}

export type PureAdminDecision =
  | { ok: true; role: Role; elevationId: string | null }
  | { ok: false; reason: 'anon' | 'visitor' | 'permission' | 'no_elevation' | 'elevation_invalid' | 'internal' };

export async function resolveRoleFromGrants(
  repo: HqRepository,
  nexId: string,
): Promise<Role> {
  const grants = await repo.listGrantsFor(nexId);
  const active = grants.filter((g) => !g.revokedAt);
  if (active.some((g) => g.role === 'super_admin')) return 'super_admin';
  if (active.some((g) => g.role === 'admin')) return 'admin';
  if (active.some((g) => g.role === 'support')) return 'support';
  return 'visitor';
}

export async function decideAdmin(input: PureAdminInput): Promise<PureAdminDecision> {
  try {
    if (!input.user) return { ok: false, reason: 'anon' };
    const role = await resolveRoleFromGrants(input.repository, input.user.id);
    if (role === 'visitor') return { ok: false, reason: 'visitor' };
    if (input.permission && !hasPermission(role, input.permission)) {
      return { ok: false, reason: 'permission' };
    }
    if (input.requireElevation) {
      const id = input.elevationId ?? null;
      if (!id) return { ok: false, reason: 'no_elevation' };
      const rec = await input.repository.getElevation(id);
      if (!rec || rec.nexId !== input.user.id) {
        return { ok: false, reason: 'elevation_invalid' };
      }
      const now = input.now ?? new Date();
      const status = checkElevation(rec, now, DEFAULT_POLICY);
      if (!status.ok) return { ok: false, reason: 'elevation_invalid' };
      await input.repository.saveElevation(touch(rec, now));
      return { ok: true, role, elevationId: id };
    }
    return { ok: true, role, elevationId: null };
  } catch {
    return { ok: false, reason: 'internal' };
  }
}
