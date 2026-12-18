/**
 * HQ repository interface.
 *
 * Deliberately narrow: only the operations the HQ gates need. Each
 * implementation (memory mock, future Supabase) must satisfy this
 * interface and nothing more.
 *
 * The runtime consumers will receive an adapter via dependency
 * injection, never directly importing a concrete implementation. This
 * keeps the choice of DB role model (v4 §2.1 Options A/B/C) outside the
 * consuming code.
 */
import type { AuditEvent } from '../audit/events.ts';
import type { BootstrapTokenRecord } from '../bootstrap/token.ts';
import type { ElevationRecord } from '../auth/elevation.ts';
import type { Role } from '../auth/roles.ts';

export interface UserRecord {
  nexId: string;
  role: Role;
  createdAt: string;
  suspendedAt?: string;
}

export interface GrantRecord {
  id: string;
  granteeNexId: string;
  role: Role;
  grantMechanism: 'bootstrap' | 'admin_grant' | 'mfa_reset';
  grantedAt: string;
  grantedByNexId: string | null;   // null only for bootstrap
  revokedAt?: string;
  revokedByNexId?: string;
}

export interface BootstrapState {
  sealedAt: string | null;
  sealedByActionId: string | null;
}

export interface HqRepository {
  // Users
  getUser(nexId: string): Promise<UserRecord | null>;
  listGrantsFor(nexId: string): Promise<GrantRecord[]>;

  // Elevations
  getElevation(id: string): Promise<ElevationRecord | null>;
  saveElevation(rec: ElevationRecord): Promise<void>;

  // Bootstrap
  getBootstrapTokenByHash(hash: string): Promise<BootstrapTokenRecord | null>;
  getBootstrapState(): Promise<BootstrapState>;

  // Audit (append-only; no updateAudit / deleteAudit methods by design)
  appendAuditEvent(evt: AuditEvent): Promise<void>;
  listAuditEvents(filter?: { since?: string; action?: string }): Promise<AuditEvent[]>;

  // Atomic bootstrap transaction. Implementations MUST perform all four
  // writes as a single logical unit (DB transaction in production,
  // all-or-nothing map updates in memory mock).
  commitBootstrap(input: {
    grant: GrantRecord;
    audit: AuditEvent;
    tokenRecord: BootstrapTokenRecord; // with consumedAt set
    seal: BootstrapState;              // with sealedAt + sealedByActionId set
  }): Promise<void>;
}
