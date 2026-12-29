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
  // HQ Managed Accounts (owner-sealed 2026-12-28). Every action has a
  // dedicated verb so the audit log can be filtered per capability. The
  // target.table/id names the HQ-managed NexUser, Message, Product, or
  // FeedPost row that was mutated; details.account_user_id names the
  // HQ-managed account speaking / being edited when it isn't the target.
  'account.profile.updated_by_hq',
  'account.avatar.uploaded_by_hq',
  'account.suspended_by_hq',
  'account.restored_by_hq',
  'message.sent_as_user_by_hq',
  // Workstream B — three-verb send-as lifecycle (owner-sealed 2026-12-28).
  // `requested` is written by the NX server before calling
  // hq_send_as_managed; `completed` is written INSIDE the RPC
  // transaction so it commits atomically with the message;
  // `failed` is written by the NX server after the RPC returns
  // non-success. All three share a `details.operation_id` key that
  // joins back to hq_operations.
  'message.send_as_requested_by_hq',
  'message.send_as_completed_by_hq',
  'message.send_as_failed_by_hq',
  'message.redacted_by_hq',
  'product.created_by_hq',
  'product.updated_by_hq',
  'product.deleted_by_hq',
  // Shop-level basics (currency + delivery + pickup), owner-sealed
  // 2026-12-29. Mutates the HQ-managed NexUser's `shopProfile` field via
  // /api/hq/shops/<shopUserId>/settings; target is the user row.
  'shop.settings.updated_by_hq',
  'post.created_by_hq',
  'post.published_by_hq',
  'post.deleted_by_hq',
  // NEX ID lifecycle (owner-sealed 2026-12-29). Every identity transition
  // writes one of these so /hq/registrations has a durable, query-able
  // source of truth that is independent of the device-local store. The
  // `target` is always `{ table: 'users', id: <nexId> }`. `details` carries
  // the registration source, prior/new state, and sid fingerprint — never
  // raw PII.
  'nex_id.created',
  'nex_id.claimed',
  'nex_id.reset',
  'nex_id.deleted',
  'nex_id.suspended',
  'nex_id.restored',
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
