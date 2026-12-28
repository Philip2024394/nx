/**
 * HQ Managed Accounts permission wrapper (owner-sealed 2026-12-28).
 *
 * Composes `requireAdmin` with:
 *   1. A permission check (`hasPermission(role, perm)`).
 *   2. An HQ-managed target check — the subject NexUser must have
 *      `managedByHq===true` AND `accountOwner==='hq'`. Without this, the
 *      HQ permissions would reach regular user accounts and that is NEVER
 *      authorised.
 *
 * All failure modes collapse to an opaque `not_found` response to mirror
 * the existing HQ gate — never leak which guard failed.
 *
 * Caller shape:
 *   const gate = await requireHqPermission(req, {
 *     permission: 'hq:products:write',
 *     targetUserId: shopUserId,   // omit when operation has no user target
 *   });
 *   if (!gate.ok) return gate.response;
 *   const ctx = gate.ctx; // { user, role, elevationId, target }
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin, hqNotFound } from './require-admin';
import type { AdminContext } from './require-admin';
import type { Permission } from '../auth/roles';
import { getHqManagedUser } from '../accounts/store';
import type { NexUser } from '../../types';
import { appendHqAuditEvent } from '../audit/write';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export interface HqGateOptions {
  permission: Permission;
  /** When supplied, the target NexUser must be HQ-managed. */
  targetUserId?: string;
  requireElevation?: boolean;
}

export interface HqGateContext extends AdminContext {
  target: NexUser | null;
}

export type HqGateResult =
  | { ok: true; ctx: HqGateContext }
  | { ok: false; response: NextResponse };

export async function requireHqPermission(
  req: NextRequest | undefined,
  opts: HqGateOptions,
): Promise<HqGateResult> {
  const adminResult = await requireAdmin(req, {
    permission: opts.permission,
    ...(opts.requireElevation ? { requireElevation: true } : {}),
  });
  if (!adminResult.ok) return { ok: false, response: adminResult.response };

  let target: NexUser | null = null;
  if (opts.targetUserId) {
    target = await getHqManagedUser(opts.targetUserId);
    if (!target) {
      // Target either doesn't exist or isn't HQ-managed. Either way we
      // return opaque not_found — never leak which case happened.
      return { ok: false, response: hqNotFound() };
    }
  }

  return { ok: true, ctx: { ...adminResult.ctx, target } };
}

export { appendHqAuditEvent };
