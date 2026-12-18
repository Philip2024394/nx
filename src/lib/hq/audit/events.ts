/**
 * Append-only audit event schema.
 *
 * Validated with zod (already a NEX dependency). Every mutation on an
 * HQ-privileged table must emit one of these. The runtime writer lives
 * in `db/adapter.ts` as the `appendAuditEvent` method; this file owns
 * the shape and validation.
 */
import { z } from 'zod';

export const AUDIT_ACTIONS = [
  'grant_super_admin',
  'grant_admin',
  'grant_support',
  'revoke_grant',
  'suspend_user',
  'restore_user',
  'redact_message',
  'reset_mfa',
  'refresh_fx',
  'acknowledge_alert',
  'extend_rollback_sla',
  'seal_cutover',
] as const;

export const AuditEventSchema = z.object({
  id: z.string().min(1),
  at: z.string().datetime(),
  actorNexId: z.string().nullable(), // null only for the bootstrap grant
  actorRoleAtTime: z.enum(['super_admin', 'admin', 'support', 'visitor']).nullable(),
  action: z.enum(AUDIT_ACTIONS),
  target: z.object({
    table: z.string(),
    id: z.string(),
  }),
  beforeHash: z.string().nullable(),
  afterHash: z.string().nullable(),
  ipHash: z.string().nullable(),
  uaHash: z.string().nullable(),
  elevationId: z.string().nullable(),
  // Free-form details — never includes raw PII. Callers must redact.
  details: z.record(z.unknown()).default({}),
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;

/** Throws ZodError on bad shape. */
export function parseAuditEvent(x: unknown): AuditEvent {
  return AuditEventSchema.parse(x);
}

/** Non-throwing variant. */
export function safeParseAuditEvent(x: unknown) {
  return AuditEventSchema.safeParse(x);
}
