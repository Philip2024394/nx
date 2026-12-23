/**
 * NEX Link Page — partitioned audit ring buffer (v5.2 §7).
 *
 * Design rules sealed in v5.2:
 *   1. **Closed allow-list of fields**. No `details` / `extra` /
 *      `metadata` / `context` / `payload` free-form bags — those are
 *      value-smuggling vectors (see HQ `src/lib/hq/audit/events.ts:42`
 *      for the anti-pattern this module deliberately does NOT inherit).
 *   2. **Helper-owned derivation**. Callers pass a typed `patch`
 *      object; the helper derives `fieldsPatched = Object.keys(patch)`
 *      internally. Callers cannot write "k=v" strings into the audit
 *      trail.
 *   3. **Partitioned by kind**. Operations, rate-limit hits, sequencing
 *      rejections, and identity transitions go to separate rings so
 *      a burst of rate-limit hits cannot evict a claim-transfer event.
 *   4. **sessionRef, not session id**. Web Crypto SHA-256 of the raw
 *      session id — PII-safe but still joinable within a window.
 *   5. **Synchronous append-and-trim**. Once the sessionRef is hashed,
 *      appending to the ring is pure in-memory, bounded by the partition
 *      cap. No await between hash and append.
 *
 * This module is Node-only — it is NOT safe to import from
 * `src/middleware.ts` (Edge runtime). See v5.2 D-V51-3: mint-SID
 * rate-limit audit emit is deferred to the first Node-side touch.
 */

type OperationKind =
  | 'patch_header'
  | 'add_link'
  | 'patch_link'
  | 'delete_link'
  | 'reorder_links'
  | 'publish'
  | 'unpublish';

type RateLimitKind = 'rate_limit_hit';
type SequencingKind = 'stale_write_rejected';
type IdentityKind = 'claim_transferred' | 'guest_created' | 'mint_sid_rate_limited';

export type LinkPageAuditPartition =
  | 'operations'
  | 'rate_limits'
  | 'sequencing'
  | 'identity';

/**
 * Closed schema. Every optional field is in the allow-list; nothing
 * else is permitted. Unknown fields on the input object are IGNORED
 * (TypeScript's structural typing allows passing extras at the call
 * site — the emit helper copies only the whitelisted fields).
 */
export interface LinkPageAuditEvent {
  readonly at: string; // ISO timestamp
  readonly partition: LinkPageAuditPartition;
  readonly kind: OperationKind | RateLimitKind | SequencingKind | IdentityKind;
  readonly sessionRef: string;
  readonly ownerUserId: string | null;
  readonly linkId?: string;
  readonly fieldsPatched?: readonly string[];
  readonly incomingSeq?: number;
  readonly currentSeq?: number | null;
  readonly rateLimitKey?: string;
  readonly publishedSlug?: string;
  readonly fromVisitorId?: string;
  readonly toUserId?: string;
}

/** Per-partition ring buffer. */
interface PartitionBuffer {
  cap: number;
  events: LinkPageAuditEvent[];
}

const DEFAULT_CAP = 500;

const rings: Record<LinkPageAuditPartition, PartitionBuffer> = {
  operations: { cap: DEFAULT_CAP, events: [] },
  rate_limits: { cap: DEFAULT_CAP, events: [] },
  sequencing: { cap: DEFAULT_CAP, events: [] },
  identity: { cap: DEFAULT_CAP, events: [] },
};

/**
 * Web Crypto SHA-256 → first 16 base16 chars. Deliberately coarse so
 * the audit buffer cannot be used to identify a session longer than
 * the server-process lifetime; the mapping cannot be reversed without
 * the raw sid, and a prefix match is sufficient for cross-event
 * correlation within a session.
 */
async function sessionRefFromSid(sid: string): Promise<string> {
  const data = new TextEncoder().encode(sid);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 8; i++) hex += (bytes[i]! < 16 ? '0' : '') + bytes[i]!.toString(16);
  return hex;
}

function appendToPartition(event: LinkPageAuditEvent): void {
  const ring = rings[event.partition];
  ring.events.push(event);
  if (ring.events.length > ring.cap) {
    ring.events.splice(0, ring.events.length - ring.cap);
  }
}

/* -------------------------------------------------------------------------- */
/* Operation emit — helper OWNS fieldsPatched derivation                       */
/* -------------------------------------------------------------------------- */

export interface EmitOperationInput {
  sid: string;
  ownerUserId: string | null;
  kind: OperationKind;
  /** Helper derives fieldsPatched = Object.keys(patch). Values never read. */
  patch?: object;
  linkId?: string;
  publishedSlug?: string;
}

export async function emitLinkPageOperation(input: EmitOperationInput): Promise<void> {
  const sessionRef = await sessionRefFromSid(input.sid);
  const fieldsPatched = input.patch ? Object.keys(input.patch) : undefined;
  const event: LinkPageAuditEvent = {
    at: new Date().toISOString(),
    partition: 'operations',
    kind: input.kind,
    sessionRef,
    ownerUserId: input.ownerUserId,
    ...(input.linkId !== undefined ? { linkId: input.linkId } : {}),
    ...(fieldsPatched !== undefined ? { fieldsPatched } : {}),
    ...(input.publishedSlug !== undefined ? { publishedSlug: input.publishedSlug } : {}),
  };
  appendToPartition(event);
}

/* -------------------------------------------------------------------------- */
/* Rate-limit + sequencing + identity emit                                     */
/* -------------------------------------------------------------------------- */

export interface EmitRateLimitInput {
  sid: string;
  ownerUserId: string | null;
  rateLimitKey: string;
}

export async function emitLinkPageRateLimit(input: EmitRateLimitInput): Promise<void> {
  const sessionRef = await sessionRefFromSid(input.sid);
  appendToPartition({
    at: new Date().toISOString(),
    partition: 'rate_limits',
    kind: 'rate_limit_hit',
    sessionRef,
    ownerUserId: input.ownerUserId,
    rateLimitKey: input.rateLimitKey,
  });
}

export interface EmitStaleWriteInput {
  sid: string;
  ownerUserId: string | null;
  incomingSeq: number;
  currentSeq: number | null;
}

export async function emitLinkPageStaleWrite(input: EmitStaleWriteInput): Promise<void> {
  const sessionRef = await sessionRefFromSid(input.sid);
  appendToPartition({
    at: new Date().toISOString(),
    partition: 'sequencing',
    kind: 'stale_write_rejected',
    sessionRef,
    ownerUserId: input.ownerUserId,
    incomingSeq: input.incomingSeq,
    currentSeq: input.currentSeq,
  });
}

export interface EmitIdentityInput {
  sid: string;
  kind: IdentityKind;
  ownerUserId?: string | null;
  fromVisitorId?: string;
  toUserId?: string;
}

export async function emitLinkPageIdentity(input: EmitIdentityInput): Promise<void> {
  const sessionRef = await sessionRefFromSid(input.sid);
  appendToPartition({
    at: new Date().toISOString(),
    partition: 'identity',
    kind: input.kind,
    sessionRef,
    ownerUserId: input.ownerUserId ?? null,
    ...(input.fromVisitorId !== undefined ? { fromVisitorId: input.fromVisitorId } : {}),
    ...(input.toUserId !== undefined ? { toUserId: input.toUserId } : {}),
  });
}

/* -------------------------------------------------------------------------- */
/* Readback (test harness + future HQ surface)                                 */
/* -------------------------------------------------------------------------- */

export function __readPartition(p: LinkPageAuditPartition): readonly LinkPageAuditEvent[] {
  return rings[p].events;
}

export function __resetAuditForTests(): void {
  for (const p of ['operations', 'rate_limits', 'sequencing', 'identity'] as const) {
    rings[p].events = [];
  }
}
