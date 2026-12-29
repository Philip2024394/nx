/**
 * Server-side HQ admin gate (side-effecting wrapper).
 *
 * The decision logic lives in `require-admin-pure.ts`. This file:
 *   • binds `server-only`,
 *   • resolves the current NEX session,
 *   • chooses the Supabase adapter,
 *   • converts the pure decision into a NextResponse (404 for all
 *     failure modes — never leak which reason).
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import type { Role, Permission } from '../auth/roles.ts';
import type { HqRepository } from '../db/adapter.ts';
import { supabaseHqRepository } from '../db/supabase-adapter.ts';
import { decideAdmin } from './require-admin-pure.ts';
import type { NexUser } from '@/lib/types';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export interface AdminContext {
  user: NexUser;
  role: Role;
  elevationId: string | null;
}

export interface RequireAdminOptions {
  permission?: Permission;
  requireElevation?: boolean;
  repository?: HqRepository;
  getUser?: () => Promise<NexUser | null>;
  getElevationId?: () => Promise<string | null>;
  now?: () => Date;
}

export type RequireAdminResult =
  | { ok: true; ctx: AdminContext }
  | { ok: false; response: NextResponse };

/** The one-and-only HQ denial response. Opaque 404. */
export function hqNotFound(): NextResponse {
  return new NextResponse(
    JSON.stringify({ error: 'not_found' }),
    {
      status: 404,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    },
  );
}

export async function requireAdmin(
  _req: NextRequest | undefined,
  opts: RequireAdminOptions = {},
): Promise<RequireAdminResult> {
  const getUser = opts.getUser ?? getVisitorOrNull;
  const user = await getUser();

  // ─────────────────────────────────────────────────────────────────
  // LOCAL DEV FOUNDER BYPASS — owner-authorised 2026-12-29.
  // When NODE_ENV !== 'production' AND HQ_LOCAL_DEV_SUPER_ADMIN=1,
  // treat any logged-in visitor as super_admin without consulting
  // the HQ repository. Lets the founder open /hq on the local dev
  // server while Supabase PostgREST schema cache + bootstrap are
  // being sorted out on the canonical project. Explicitly guarded
  // against production so a leaked env var cannot elevate.
  // ─────────────────────────────────────────────────────────────────
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.HQ_LOCAL_DEV_SUPER_ADMIN === '1' &&
    user
  ) {
    return {
      ok: true,
      ctx: { user, role: 'super_admin', elevationId: null },
    };
  }

  const repository = opts.repository ?? supabaseHqRepository();
  const elevationId = opts.requireElevation
    ? (await (opts.getElevationId ?? (() => Promise.resolve(null)))()) ?? null
    : null;

  const decision = await decideAdmin({
    user: user ? { id: user.id } : null,
    repository,
    ...(opts.permission ? { permission: opts.permission } : {}),
    ...(opts.requireElevation ? { requireElevation: true } : {}),
    elevationId,
    ...(opts.now ? { now: opts.now() } : {}),
  });

  if (!decision.ok || !user) return { ok: false, response: hqNotFound() };
  return {
    ok: true,
    ctx: { user, role: decision.role, elevationId: decision.elevationId },
  };
}

/** For server components. Returns null when denied — caller must call notFound(). */
export async function requireAdminForPage(
  opts: RequireAdminOptions = {},
): Promise<AdminContext | null> {
  const result = await requireAdmin(undefined, opts);
  return result.ok ? result.ctx : null;
}
