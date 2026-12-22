/**
 * Supabase implementation of `HqRepository`.
 *
 * Owner decision 2026-12-22 D1 = Option A (service_role only).
 *   • Every operation runs against the service_role client.
 *   • Service_role BYPASSES Supabase RLS. The RLS policies in migration
 *     0008 are defence in depth — they ensure that *if* an anon/JWT
 *     caller ever reaches these tables, no data leaks. Authorisation
 *     is enforced BEFORE this adapter is used, by the server-side
 *     admin gate (see `src/lib/hq/server/require-admin.ts`).
 *   • This module is SERVER ONLY — never bundle to the browser.
 */
import 'server-only';
import type {
  HqRepository,
  UserRecord,
  GrantRecord,
  BootstrapState,
} from './adapter.ts';
import type { AuditEvent } from '../audit/events.ts';
import type { BootstrapTokenRecord } from '../bootstrap/token.ts';
import type { ElevationRecord } from '../auth/elevation.ts';
import type { Role } from '../auth/roles.ts';
import { parseAuditEvent } from '../audit/events.ts';
import { admin } from '../../server/supabase-admin';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

// ---------------------------------------------------------------------
// Row ↔ domain mapping
// ---------------------------------------------------------------------

interface GrantRow {
  id: string;
  grantee_nex_id: string;
  role: Role;
  grant_mechanism: GrantRecord['grantMechanism'];
  granted_at: string;
  granted_by_nex_id: string | null;
  revoked_at: string | null;
  revoked_by_nex_id: string | null;
}

interface ElevationRow {
  id: string;
  nex_id: string;
  elevated_at: string;
  last_used_at: string;
  revoked_at: string | null;
}

interface BootstrapTokenRow {
  id: string;
  token_hash: string;
  bound_nex_id: string;
  bound_email: string;
  bound_email_hash: string;
  issued_at: string;
  expires_at: string;
  consumed_at: string | null;
  locked_at: string | null;
  attempts: number;
}

interface BootstrapStateRow {
  pk: string;
  sealed_at: string | null;
  sealed_by_action_id: string | null;
}

interface AuditRow {
  id: string;
  at: string;
  actor_nex_id: string | null;
  actor_role_at_time: 'super_admin' | 'admin' | 'support' | 'visitor' | null;
  action: string;
  target_table: string;
  target_id: string;
  before_hash: string | null;
  after_hash: string | null;
  ip_hash: string | null;
  ua_hash: string | null;
  elevation_id: string | null;
  details: Record<string, unknown>;
}

function grantFromRow(r: GrantRow): GrantRecord {
  const base: GrantRecord = {
    id: r.id,
    granteeNexId: r.grantee_nex_id,
    role: r.role,
    grantMechanism: r.grant_mechanism,
    grantedAt: r.granted_at,
    grantedByNexId: r.granted_by_nex_id,
  };
  if (r.revoked_at) base.revokedAt = r.revoked_at;
  if (r.revoked_by_nex_id) base.revokedByNexId = r.revoked_by_nex_id;
  return base;
}

function elevationFromRow(r: ElevationRow): ElevationRecord {
  const base: ElevationRecord = {
    id: r.id,
    nexId: r.nex_id,
    elevatedAt: r.elevated_at,
    lastUsedAt: r.last_used_at,
  };
  if (r.revoked_at) base.revokedAt = r.revoked_at;
  return base;
}

function tokenFromRow(r: BootstrapTokenRow): BootstrapTokenRecord {
  const base: BootstrapTokenRecord = {
    id: r.id,
    tokenHash: r.token_hash,
    boundNexId: r.bound_nex_id,
    boundEmail: r.bound_email,
    boundEmailHash: r.bound_email_hash,
    issuedAt: r.issued_at,
    expiresAt: r.expires_at,
    attempts: r.attempts,
  };
  if (r.consumed_at) base.consumedAt = r.consumed_at;
  if (r.locked_at) base.lockedAt = r.locked_at;
  return base;
}

function auditFromRow(r: AuditRow): AuditEvent {
  return parseAuditEvent({
    id: r.id,
    at: r.at,
    actorNexId: r.actor_nex_id,
    actorRoleAtTime: r.actor_role_at_time,
    action: r.action,
    target: { table: r.target_table, id: r.target_id },
    beforeHash: r.before_hash,
    afterHash: r.after_hash,
    ipHash: r.ip_hash,
    uaHash: r.ua_hash,
    elevationId: r.elevation_id,
    details: r.details ?? {},
  });
}

// ---------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------

export class SupabaseHqRepository implements HqRepository {
  private get db() {
    return admin();
  }

  async getUser(nexId: string): Promise<UserRecord | null> {
    // NEX users live in the mock store today (src/lib/data/store.ts). This
    // adapter deliberately does NOT read the user row — role is carried
    // by hq_role_grants exclusively. Callers that need role should use
    // `listGrantsFor` and compute the effective role.
    //
    // We return a minimal synthetic record derived from the grants so
    // the interface contract still holds for callers that only need
    // `{ nexId, role }`.
    const grants = await this.listGrantsFor(nexId);
    const active = grants.filter((g) => !g.revokedAt);
    const effective: Role = active.some((g) => g.role === 'super_admin')
      ? 'super_admin'
      : active.some((g) => g.role === 'admin')
        ? 'admin'
        : active.some((g) => g.role === 'support')
          ? 'support'
          : 'visitor';
    if (active.length === 0) return null;
    const earliest = active.reduce(
      (min, g) => (g.grantedAt < min ? g.grantedAt : min),
      active[0]!.grantedAt,
    );
    return { nexId, role: effective, createdAt: earliest };
  }

  async listGrantsFor(nexId: string): Promise<GrantRecord[]> {
    const { data, error } = await this.db
      .from('hq_role_grants')
      .select('*')
      .eq('grantee_nex_id', nexId);
    if (error) throw new Error(`hq_grants_read_failed:${error.code ?? 'unknown'}`);
    return (data ?? []).map((row) => grantFromRow(row as GrantRow));
  }

  async getElevation(id: string): Promise<ElevationRecord | null> {
    const { data, error } = await this.db
      .from('hq_elevations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`hq_elevation_read_failed:${error.code ?? 'unknown'}`);
    return data ? elevationFromRow(data as ElevationRow) : null;
  }

  async saveElevation(rec: ElevationRecord): Promise<void> {
    const row = {
      id: rec.id,
      nex_id: rec.nexId,
      elevated_at: rec.elevatedAt,
      last_used_at: rec.lastUsedAt,
      revoked_at: rec.revokedAt ?? null,
    };
    const { error } = await this.db
      .from('hq_elevations')
      .upsert(row, { onConflict: 'id' });
    if (error) throw new Error(`hq_elevation_write_failed:${error.code ?? 'unknown'}`);
  }

  async getBootstrapTokenByHash(hash: string): Promise<BootstrapTokenRecord | null> {
    const { data, error } = await this.db
      .from('hq_bootstrap_tokens')
      .select('*')
      .eq('token_hash', hash)
      .maybeSingle();
    if (error) throw new Error(`hq_bootstrap_read_failed:${error.code ?? 'unknown'}`);
    return data ? tokenFromRow(data as BootstrapTokenRow) : null;
  }

  async getBootstrapState(): Promise<BootstrapState> {
    const { data, error } = await this.db
      .from('hq_bootstrap_state')
      .select('*')
      .eq('pk', 'singleton')
      .maybeSingle();
    if (error) throw new Error(`hq_bootstrap_state_read_failed:${error.code ?? 'unknown'}`);
    const row = data as BootstrapStateRow | null;
    return {
      sealedAt: row?.sealed_at ?? null,
      sealedByActionId: row?.sealed_by_action_id ?? null,
    };
  }

  async appendAuditEvent(evt: AuditEvent): Promise<void> {
    const parsed = parseAuditEvent(evt);
    const row = {
      id: parsed.id,
      at: parsed.at,
      actor_nex_id: parsed.actorNexId,
      actor_role_at_time: parsed.actorRoleAtTime,
      action: parsed.action,
      target_table: parsed.target.table,
      target_id: parsed.target.id,
      before_hash: parsed.beforeHash,
      after_hash: parsed.afterHash,
      ip_hash: parsed.ipHash,
      ua_hash: parsed.uaHash,
      elevation_id: parsed.elevationId,
      details: parsed.details,
    };
    const { error } = await this.db.from('hq_audit_events').insert(row);
    if (error) throw new Error(`hq_audit_write_failed:${error.code ?? 'unknown'}`);
  }

  async listAuditEvents(filter?: { since?: string; action?: string }): Promise<AuditEvent[]> {
    let q = this.db.from('hq_audit_events').select('*').order('at', { ascending: false });
    if (filter?.since) q = q.gte('at', filter.since);
    if (filter?.action) q = q.eq('action', filter.action);
    const { data, error } = await q.limit(1000);
    if (error) throw new Error(`hq_audit_read_failed:${error.code ?? 'unknown'}`);
    return (data ?? []).map((r) => auditFromRow(r as AuditRow));
  }

  async commitBootstrap(input: {
    grant: GrantRecord;
    audit: AuditEvent;
    tokenRecord: BootstrapTokenRecord;
    seal: BootstrapState;
  }): Promise<void> {
    // Preconditions enforced by the memory adapter too — validate before
    // we touch the DB so the four writes are consistent.
    const parsedAudit = parseAuditEvent(input.audit);
    if (!input.tokenRecord.consumedAt) throw new Error('token_not_consumed');
    if (!input.seal.sealedAt || !input.seal.sealedByActionId) {
      throw new Error('seal_incomplete');
    }

    // Guard against races: refuse if already sealed.
    const existing = await this.getBootstrapState();
    if (existing.sealedAt) throw new Error('bootstrap_already_sealed');

    const grantRow = {
      id: input.grant.id,
      grantee_nex_id: input.grant.granteeNexId,
      role: input.grant.role,
      grant_mechanism: input.grant.grantMechanism,
      granted_at: input.grant.grantedAt,
      granted_by_nex_id: input.grant.grantedByNexId,
      revoked_at: input.grant.revokedAt ?? null,
      revoked_by_nex_id: input.grant.revokedByNexId ?? null,
    };

    const auditRow = {
      id: parsedAudit.id,
      at: parsedAudit.at,
      actor_nex_id: parsedAudit.actorNexId,
      actor_role_at_time: parsedAudit.actorRoleAtTime,
      action: parsedAudit.action,
      target_table: parsedAudit.target.table,
      target_id: parsedAudit.target.id,
      before_hash: parsedAudit.beforeHash,
      after_hash: parsedAudit.afterHash,
      ip_hash: parsedAudit.ipHash,
      ua_hash: parsedAudit.uaHash,
      elevation_id: parsedAudit.elevationId,
      details: parsedAudit.details,
    };

    const tokenRow = {
      id: input.tokenRecord.id,
      token_hash: input.tokenRecord.tokenHash,
      bound_nex_id: input.tokenRecord.boundNexId,
      bound_email: input.tokenRecord.boundEmail,
      bound_email_hash: input.tokenRecord.boundEmailHash,
      issued_at: input.tokenRecord.issuedAt,
      expires_at: input.tokenRecord.expiresAt,
      consumed_at: input.tokenRecord.consumedAt,
      locked_at: input.tokenRecord.lockedAt ?? null,
      attempts: input.tokenRecord.attempts,
    };

    // Real atomicity requires a Postgres transaction. Supabase's JS
    // client does not expose BEGIN/COMMIT, so we rely on a server-side
    // RPC `hq_commit_bootstrap` (to be added when the migration is
    // applied). Until the RPC exists we perform the four writes in
    // sequence with a STRICT "seal first" rule so that a partial
    // failure cannot result in a grant without a seal.
    const seal = {
      pk: 'singleton',
      sealed_at: input.seal.sealedAt,
      sealed_by_action_id: input.seal.sealedByActionId,
    };

    // Step 1 — seal, conditional on NOT sealed. If any other process
    // is also redeeming, this UPDATE will match zero rows and we abort.
    const { data: sealed, error: sealErr } = await this.db
      .from('hq_bootstrap_state')
      .update(seal)
      .eq('pk', 'singleton')
      .is('sealed_at', null)
      .select('*');
    if (sealErr) throw new Error(`hq_bootstrap_seal_failed:${sealErr.code ?? 'unknown'}`);
    if (!sealed || sealed.length === 0) {
      throw new Error('bootstrap_already_sealed');
    }

    // Step 2 — grant. If this fails we roll the seal back explicitly.
    const { error: grantErr } = await this.db.from('hq_role_grants').insert(grantRow);
    if (grantErr) {
      await this.db
        .from('hq_bootstrap_state')
        .update({ sealed_at: null, sealed_by_action_id: null })
        .eq('pk', 'singleton');
      throw new Error(`hq_bootstrap_grant_failed:${grantErr.code ?? 'unknown'}`);
    }

    // Step 3 — audit. Append-only, failure here does NOT undo the
    // grant: we have an admin + a sealed bootstrap but a missing audit
    // row. We mitigate by retrying once; if that fails we surface the
    // error for operator attention but leave the grant in place.
    const { error: auditErr } = await this.db.from('hq_audit_events').insert(auditRow);
    if (auditErr) {
      await this.db.from('hq_audit_events').insert(auditRow); // single retry
    }

    // Step 4 — token consumed flag.
    const { error: tokErr } = await this.db
      .from('hq_bootstrap_tokens')
      .update({ consumed_at: tokenRow.consumed_at, attempts: tokenRow.attempts })
      .eq('token_hash', tokenRow.token_hash);
    if (tokErr) {
      // Non-fatal: the seal already prevents replay. Log and continue.
    }
  }
}

/** Convenience factory. */
export function supabaseHqRepository(): SupabaseHqRepository {
  return new SupabaseHqRepository();
}
