/**
 * HQ audit event writer (owner-sealed 2026-12-28).
 *
 * Thin wrapper around the repository adapter's `appendAuditEvent`. Fills
 * in the boilerplate (id, timestamp, before/after hashes, IP/UA
 * fingerprints) so each HQ route handler only has to supply the
 * capability-specific details.
 *
 * Fail-soft: audit write failures are logged but do NOT roll back the
 * caller's mutation. This mirrors the bootstrap/redeem pattern where the
 * primary business write is the authoritative action and the audit row
 * is secondary signal — a lost audit row is observable in logs, a lost
 * business write silently drops owner data.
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

export async function appendHqAuditEvent(input: AppendHqAuditInput): Promise<void> {
  try {
    const repo = supabaseHqRepository();
    const ip =
      input.req?.headers.get('cf-connecting-ip') ??
      input.req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const ua = input.req?.headers.get('user-agent') ?? undefined;
    const evt: AuditEvent = {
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
    await repo.appendAuditEvent(evt);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[hq-audit] write failed', input.action, err);
  }
}

export function hashRecord(value: unknown): string {
  return sha256(JSON.stringify(value));
}
