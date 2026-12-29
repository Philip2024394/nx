/**
 * NEX ID lifecycle audit events (owner-sealed 2026-12-29).
 *
 * Every identity transition — guest creation, claim, reset, delete,
 * suspend, restore — writes a row to `hq_audit_events` so that
 * `/hq/registrations` has a durable, queryable source of truth that is
 * independent of the device-local JSON store.
 *
 * Design:
 *   - Fail-soft. Audit write errors are logged and swallowed. A
 *     downstream Supabase outage must never block a visitor from
 *     getting a NEX ID.
 *   - Env-aware. In environments where the service-role is not
 *     configured (local dev without Supabase keys) the helper no-ops
 *     silently. Production has the key, so the row lands.
 *   - No PII. `actorNexId` is the public NEX ID itself (already
 *     treated as non-credential). `details` carries a short source
 *     tag, prior/new state label, and an opaque sid fingerprint —
 *     never the raw sid or any user-entered value.
 *
 * Call sites (all in `src/lib/data/store.ts`):
 *   - createGuestUserForSid → nex_id.created
 *   - claimGuest            → nex_id.claimed
 *   - resetAccount          → nex_id.reset
 *   - deleteAccount         → nex_id.deleted
 *   - (future) suspendUser  → nex_id.suspended
 *   - (future) restoreUser  → nex_id.restored
 */
// NOTE: no `import 'server-only'` here. This module is imported by
// `src/lib/data/store.ts`, which is also pulled into node --test
// contexts. The server-only enforcement is preserved by the DYNAMIC
// import of `./write` below (write.ts has `'server-only'` at the top).
// When a client bundle reaches this module, the `admin()` call and
// Supabase writes still fail at the `./write` boundary — the top-level
// import is removed only to keep unit tests importable.
import { createHash, randomUUID } from 'node:crypto';
import type { AuditEvent } from './events';

type NexIdLifecycleAction =
  | 'nex_id.created'
  | 'nex_id.claimed'
  | 'nex_id.reset'
  | 'nex_id.deleted'
  | 'nex_id.suspended'
  | 'nex_id.restored';

export interface EmitRegistrationEventInput {
  action: NexIdLifecycleAction;
  nexId: string;
  /** Tag the registration path — e.g. 'guest_middleware', 'claim_api',
   *  'account_reset_api', 'account_delete_api'. Short constant strings
   *  only — never user input. */
  source: string;
  priorState?: 'guest' | 'claimed' | 'suspended' | 'deleted' | null;
  newState?: 'guest' | 'claimed' | 'suspended' | 'deleted' | null;
  /** Opaque sid fingerprint for correlation — the raw sid never
   *  leaves this module. */
  sid?: string | null;
  /** Any additional non-PII tags. */
  extra?: Record<string, unknown>;
}

function fingerprintSid(sid: string | null | undefined): string | null {
  if (!sid) return null;
  return createHash('sha256').update(sid).digest('hex').slice(0, 16);
}

/**
 * Fail-soft emitter. Resolves quickly; never throws into the caller.
 * If Supabase is not configured in this environment, logs once-per-
 * process at debug level and returns.
 */
export async function emitRegistrationEvent(
  input: EmitRegistrationEventInput,
): Promise<void> {
  // Env check up-front so dev doesn't log a stack trace per guest.
  if (!process.env.NEX_SUPABASE_SERVICE_ROLE) return;

  try {
    const mod = await import('./write');
    const details: Record<string, unknown> = {
      source: input.source,
      ...(input.priorState !== undefined ? { prior_state: input.priorState } : {}),
      ...(input.newState !== undefined ? { new_state: input.newState } : {}),
      ...(input.sid ? { sid_fingerprint: fingerprintSid(input.sid) } : {}),
      ...(input.extra ?? {}),
    };
    await mod.appendHqAuditEvent({
      actorNexId: input.nexId,
      actorRole: 'visitor',
      action: input.action,
      target: { table: 'users', id: input.nexId },
      details,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[registration-events] emit failed', input.action, err);
  }
}

/**
 * Build-but-don't-write variant — useful for tests to assert the
 * event shape without touching Supabase.
 */
export function buildRegistrationEventPreview(
  input: EmitRegistrationEventInput,
): Pick<AuditEvent, 'action' | 'actorNexId' | 'target' | 'details'> {
  return {
    action: input.action,
    actorNexId: input.nexId,
    target: { table: 'users', id: input.nexId },
    details: {
      source: input.source,
      ...(input.priorState !== undefined ? { prior_state: input.priorState } : {}),
      ...(input.newState !== undefined ? { new_state: input.newState } : {}),
      ...(input.sid ? { sid_fingerprint: fingerprintSid(input.sid) } : {}),
      ...(input.extra ?? {}),
    },
  };
}

// internal helper exported for test assertions
export const __testing = { fingerprintSid, randomUUID };
