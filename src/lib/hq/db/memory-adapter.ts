/**
 * In-memory implementation of HqRepository — for unit tests and local
 * integration-test harnesses only. Never used at runtime.
 *
 * Mimics the atomicity guarantees of a real DB:
 *   - `commitBootstrap` applies all four writes together; on any
 *     validation failure, nothing is written.
 *   - `appendAuditEvent` refuses update/delete (no API surface for them).
 */
import type {
  HqRepository, UserRecord, GrantRecord, BootstrapState,
} from './adapter.ts';
import type { AuditEvent } from '../audit/events.ts';
import type { BootstrapTokenRecord } from '../bootstrap/token.ts';
import type { ElevationRecord } from '../auth/elevation.ts';
import { parseAuditEvent } from '../audit/events.ts';

export class MemoryHqRepository implements HqRepository {
  users = new Map<string, UserRecord>();
  grants = new Map<string, GrantRecord>();
  grantsByUser = new Map<string, Set<string>>(); // nexId -> grant ids
  elevations = new Map<string, ElevationRecord>();
  bootstrapTokens = new Map<string, BootstrapTokenRecord>(); // keyed by tokenHash
  auditEvents: AuditEvent[] = [];
  bootstrapState: BootstrapState = { sealedAt: null, sealedByActionId: null };

  // Seeders — NOT part of the interface; test-only.
  seedUser(u: UserRecord) { this.users.set(u.nexId, u); }
  seedBootstrapToken(r: BootstrapTokenRecord) { this.bootstrapTokens.set(r.tokenHash, r); }

  async getUser(nexId: string) { return this.users.get(nexId) ?? null; }

  async listGrantsFor(nexId: string) {
    const ids = this.grantsByUser.get(nexId) ?? new Set();
    return [...ids].map((id) => this.grants.get(id)!).filter(Boolean);
  }

  async getElevation(id: string) { return this.elevations.get(id) ?? null; }
  async saveElevation(rec: ElevationRecord) { this.elevations.set(rec.id, rec); }

  async getBootstrapTokenByHash(hash: string) {
    return this.bootstrapTokens.get(hash) ?? null;
  }

  async getBootstrapState() { return this.bootstrapState; }

  async appendAuditEvent(evt: AuditEvent) {
    const parsed = parseAuditEvent(evt); // throws on bad shape
    this.auditEvents.push(parsed);
  }

  async listAuditEvents(filter?: { since?: string; action?: string }) {
    return this.auditEvents.filter((e) => {
      if (filter?.since && e.at < filter.since) return false;
      if (filter?.action && e.action !== filter.action) return false;
      return true;
    });
  }

  async commitBootstrap(input: {
    grant: GrantRecord;
    audit: AuditEvent;
    tokenRecord: BootstrapTokenRecord;
    seal: BootstrapState;
  }) {
    // Validate audit first; throws on bad shape — nothing written.
    const parsedAudit = parseAuditEvent(input.audit);
    if (this.bootstrapState.sealedAt) {
      throw new Error('bootstrap_already_sealed');
    }
    if (!input.tokenRecord.consumedAt) {
      throw new Error('token_not_consumed');
    }
    if (!input.seal.sealedAt || !input.seal.sealedByActionId) {
      throw new Error('seal_incomplete');
    }
    // All validations pass — commit atomically.
    this.grants.set(input.grant.id, input.grant);
    const set = this.grantsByUser.get(input.grant.granteeNexId) ?? new Set<string>();
    set.add(input.grant.id);
    this.grantsByUser.set(input.grant.granteeNexId, set);
    this.auditEvents.push(parsedAudit);
    this.bootstrapTokens.set(input.tokenRecord.tokenHash, input.tokenRecord);
    this.bootstrapState = { ...input.seal };
  }
}
