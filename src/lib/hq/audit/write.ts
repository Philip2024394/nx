/**
 * HQ audit event writer (owner-sealed 2026-12-28).
 *
 * Thin wrapper around the repository adapter's `appendAuditEvent`. Fills
 * in the boilerplate (id, timestamp, before/after hashes, IP/UA
 * fingerprints) so each HQ route handler only has to supply the
 * capability-specific details.
 *
 * Two surfaces:
 *
 *   • `appendHqAuditEvent` — fail-soft. Audit write failures are logged
 *     but do NOT roll back the caller's mutation. Used for secondary
 *     audit rows where losing the row is observable in logs but losing
 *     the business write silently drops owner data (bootstrap/redeem
 *     pattern).
 *
 *   • `appendHqAuditEventStrict` — fail-closed. Throws on write failure.
 *     Used for audit rows that must be transactionally reliable with
 *     respect to the protected operation — e.g. the pre-tx
 *     `message.send_as_requested_by_hq` row. If this throws, the caller
 *     MUST abort before invoking the protected business write, so the
 *     operation cannot be reported as successful without its audit
 *     trail (Claude B Stage 1 finding #6, owner correction pass
 *     2026-12-28).
 */
import 'server-only';
import { randomUUID, createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { supabaseHqRepository } from '../db/supabase-adapter';
import type { AuditEvent } from './events';
import type { Role } from '../auth/roles';
import { fingerprintIp, fingerprintUa } from '../../server/error-logger-pure';

export interface AppendHqAuditInput {
  req?: NextRequest;
  actorNexId: string;
  actorRole: Role;
  action: AuditEvent['action'];
  target: { table: string; id: string };
  elevationId?: string | null;
  beforeHash?: string | null;
  afterHash?: string | null;
  details?: Record<string, unknown>;
}

function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

function buildEvent(input: AppendHqAuditInput): AuditEvent {
  const ip =
    input.req?.headers.get('cf-connecting-ip') ??
    input.req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ua = input.req?.headers.get('user-agent') ?? undefined;
  return {
    id: randomUUID(),
    at: new Date().toISOString(),
    actorNexId: input.actorNexId,
    actorRoleAtTime: input.actorRole === 'visitor' ? null : input.actorRole,
    action: input.action,
    target: input.target,
    beforeHash: input.beforeHash ?? null,
    afterHash: input.afterHash ?? null,
    ipHash: fingerprintIp(ip ?? undefined),
    uaHash: fingerprintUa(ua ?? undefined),
    elevationId: input.elevationId ?? null,
    details: input.details ?? {},
  };
}

export async function appendHqAuditEvent(input: AppendHqAuditInput): Promise<void> {
  try {
    const repo = supabaseHqRepository();
    const evt = buildEvent(input);
    await repo.appendAuditEvent(evt);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[hq-audit] write failed', input.action, err);
  }
}

/**
 * Error raised by `appendHqAuditEventStrict` when the audit row cannot
 * be committed. Callers that use the strict variant MUST let this throw
 * propagate — the protected business write must NOT run.
 */
export class HqAuditWriteError extends Error {
  public readonly action: string;
  public readonly reason: unknown;
  constructor(action: string, reason: unknown) {
    super(`hq_audit_write_failed: ${action}`);
    this.name = 'HqAuditWriteError';
    this.action = action;
    this.reason = reason;
  }
}

/**
 * Fail-closed audit writer. Use this for pre-transaction audit rows
 * whose presence is a load-bearing contract for reconciliation (i.e.
 * the `requested` verb of the three-verb send-as lifecycle). On write
 * failure this throws `HqAuditWriteError`; the caller must respond
 * with a 500 BEFORE invoking the protected operation.
 */
export async function appendHqAuditEventStrict(
  input: AppendHqAuditInput,
): Promise<{ id: string }> {
  const evt = buildEvent(input);
  try {
    const repo = supabaseHqRepository();
    await repo.appendAuditEvent(evt);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[hq-audit] strict write failed', input.action, err);
    throw new HqAuditWriteError(input.action, err);
  }
  return { id: evt.id };
}

export function hashRecord(value: unknown): string {
  return sha256(JSON.stringify(value));
}
