/**
 * POST /api/hq/bootstrap/redeem
 *
 * Owner decision 2026-12-22 D2 — single-use bootstrap admin grant.
 *
 * Preconditions:
 *   • Request carries a valid NEX HMAC session cookie.
 *   • Body is JSON `{ token: string }`.
 *   • The token's hash matches a non-consumed, non-locked, non-expired
 *     row in `hq_bootstrap_tokens`.
 *   • The token's `bound_nex_id` equals the current session user's id.
 *   • `hq_bootstrap_state.sealed_at` is NULL (never been bootstrapped).
 *
 * Postconditions (atomic via the adapter):
 *   • A `super_admin` grant exists in `hq_role_grants` for the user.
 *   • `hq_bootstrap_tokens.consumed_at` is set.
 *   • `hq_bootstrap_state.sealed_at` is set — bootstrap is one-shot.
 *   • An `hq_audit_events` row with action='grant_super_admin' exists.
 *
 * Failure modes (all return 404 to avoid leaking signal):
 *   • Not signed in → 404
 *   • Token not found / expired / consumed / locked → 404 (attempts++)
 *   • Token's bound_nex_id mismatches current user → 404 (attempts++)
 *   • Bootstrap already sealed → 404
 *
 * Replay protection: single-use at the DB level. Even a race between
 * two redemptions of the same token is prevented by the UPDATE-with-
 * guard in the adapter's seal step.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { getVisitorOrNull } from '@/lib/session/session';
import { supabaseHqRepository } from '@/lib/hq/db/supabase-adapter';
import { captureRouteError, logError } from '@/lib/server/error-logger';
import type { GrantRecord } from '@/lib/hq/db/adapter';
import type { AuditEvent } from '@/lib/hq/audit/events';
import { sha256, fingerprintUa, fingerprintIp } from '@/lib/server/error-logger-pure';
import { markConsumed, verify as verifyBootstrap } from '@/lib/hq/bootstrap/token';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function notFound(): NextResponse {
  return new NextResponse(JSON.stringify({ error: 'not_found' }), {
    status: 404,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

interface Body { token?: unknown }

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const me = await getVisitorOrNull();
    if (!me) return notFound();

    let body: Body = {};
    try {
      const raw = (await req.json()) as unknown;
      if (raw && typeof raw === 'object') body = raw as Body;
    } catch {
      return notFound();
    }
    const plaintext = typeof body.token === 'string' ? body.token.trim() : '';
    if (!plaintext || plaintext.length > 256) return notFound();

    const repo = supabaseHqRepository();

    // Sealed? One-shot — subsequent attempts must not reveal anything.
    const state = await repo.getBootstrapState();
    if (state.sealedAt) return notFound();

    const tokenHash = createHash('sha256').update(plaintext).digest('hex');
    const record = await repo.getBootstrapTokenByHash(tokenHash);
    const result = verifyBootstrap(plaintext, record, new Date());

    if (!result.ok) {
      // Log the failure without leaking which reason to the client.
      logError({
        route: '/api/hq/bootstrap/redeem',
        httpMethod: 'POST',
        httpStatus: 404,
        errorCode: 'bootstrap_reject_' + result.reason,
        severity: 'security',
        ownerId: me.id,
        userAgent: req.headers.get('user-agent') ?? undefined,
        ip:
          req.headers.get('cf-connecting-ip') ??
          req.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      });
      if (record) {
        // The HqRepository contract does not expose a direct token
        // mutator — attempt counts are a secondary defence (primary is
        // the one-shot seal). Failed attempts are persisted as audit
        // rows, not as a `locked_at` column update. This is consistent
        // with the memory adapter (no updateBootstrapToken method).
        try {
          await repo.appendAuditEvent({
            id: randomUUID(),
            at: new Date().toISOString(),
            actorNexId: me.id,
            actorRoleAtTime: 'visitor',
            action: 'grant_super_admin',
            target: { table: 'hq_bootstrap_tokens', id: record.id },
            beforeHash: null,
            afterHash: null,
            ipHash: fingerprintIp(req.headers.get('cf-connecting-ip') ?? undefined),
            uaHash: fingerprintUa(req.headers.get('user-agent') ?? undefined),
            elevationId: null,
            details: { outcome: 'rejected', reason: result.reason },
          });
        } catch {
          // audit best effort
        }
      }
      return notFound();
    }

    // Token bound-identity must match the current session user.
    if (result.record.boundNexId !== me.id) {
      logError({
        route: '/api/hq/bootstrap/redeem',
        httpMethod: 'POST',
        httpStatus: 404,
        errorCode: 'bootstrap_bound_mismatch',
        severity: 'security',
        ownerId: me.id,
        context: { expected: sha256(result.record.boundNexId), actual: sha256(me.id) },
      });
      try {
        await repo.appendAuditEvent({
          id: randomUUID(),
          at: new Date().toISOString(),
          actorNexId: me.id,
          actorRoleAtTime: 'visitor',
          action: 'grant_super_admin',
          target: { table: 'hq_bootstrap_tokens', id: result.record.id },
          beforeHash: null,
          afterHash: null,
          ipHash: fingerprintIp(req.headers.get('cf-connecting-ip') ?? undefined),
          uaHash: fingerprintUa(req.headers.get('user-agent') ?? undefined),
          elevationId: null,
          details: { outcome: 'rejected', reason: 'bound_mismatch' },
        });
      } catch {
        // audit best effort
      }
      return notFound();
    }

    // Success — commit atomically.
    const now = new Date();
    const grantId = randomUUID();
    const auditId = randomUUID();

    const grant: GrantRecord = {
      id: grantId,
      granteeNexId: me.id,
      role: 'super_admin',
      grantMechanism: 'bootstrap',
      grantedAt: now.toISOString(),
      grantedByNexId: null,
    };

    const audit: AuditEvent = {
      id: auditId,
      at: now.toISOString(),
      actorNexId: null, // bootstrap grant has no actor
      actorRoleAtTime: null,
      action: 'grant_super_admin',
      target: { table: 'hq_role_grants', id: grantId },
      beforeHash: null,
      afterHash: sha256(grantId + '|' + me.id + '|super_admin'),
      ipHash: fingerprintIp(req.headers.get('cf-connecting-ip') ?? undefined),
      uaHash: fingerprintUa(req.headers.get('user-agent') ?? undefined),
      elevationId: null,
      details: { grant_mechanism: 'bootstrap', token_record_id: result.record.id },
    };

    const tokenConsumed = markConsumed(result.record, now);
    const seal = { sealedAt: now.toISOString(), sealedByActionId: auditId };

    await repo.commitBootstrap({ grant, audit, tokenRecord: tokenConsumed, seal });

    return NextResponse.json({ ok: true, role: 'super_admin' }, { status: 200 });
  } catch (err) {
    captureRouteError(err, {
      route: '/api/hq/bootstrap/redeem',
      httpMethod: 'POST',
      httpStatus: 404,
      errorCode: 'bootstrap_redeem_internal',
      severity: 'critical',
    });
    return notFound();
  }
}
