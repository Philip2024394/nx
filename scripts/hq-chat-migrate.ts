/**
 * NX chat-plane C-2 data migration (owner-sealed 2026-12-28, Workstream B).
 *
 * Reads the JSON store at `data/store.json` and emits one of:
 *
 *   • `--dry-run` — validates every row against the Supabase schema
 *     invariants (participant FK, status enum, UUID shape, row counts,
 *     orphan messages, blocked/declined states) and prints a report
 *     WITHOUT emitting SQL or touching the database.
 *
 *   • `--emit-sql` — writes SQL batches to stdout (or the --out file)
 *     in the correct dependency order:
 *         1. users           (with HQ-managed columns from 0040)
 *         2. conversations   (FK: users)
 *         3. messages        (FK: conversations + users)
 *     Reactions are not persisted as a top-level table in the JSON
 *     store today — the `message.reactions` blob is denormalised. The
 *     emitter therefore walks each message's `reactions` map and emits
 *     `message_reactions` rows (migrations/0014).
 *
 *   • `--reverse --from <sql|supabase-dump>` — reverse-recovery mode
 *     that reads a schema-shaped dump back into JSON-store shape, so
 *     the owner can recover from a bad apply within the safety
 *     window. STUBBED: the full reverse mode is gated behind a
 *     subsequent owner authorisation; today this flag only emits a
 *     refusal with a pointer to the authorisation document.
 *
 * NEVER connects to Supabase. NEVER applies SQL. The emitted artefact
 * is a review-only text file. Applying is a separate owner action.
 *
 * Deliberate exclusions (the C-2 scope is message-plane only):
 *   - products, subscriptions, baskets, quotes
 *   - statuses, statusViews, statusMentions
 *   - abuseReports
 *   - sessions (short-lived; not worth migrating; new sessions will be
 *     minted on first authenticated hit post-migration)
 *   - contactInvitations (separate workstream; HQ send-as does not
 *     depend on them)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv, exit, stdout } from 'node:process';
import { resolve } from 'node:path';

// ---------------------------------------------------------------------------
// JSON store shape (as read from data/store.json)
// ---------------------------------------------------------------------------

interface StoreUser {
  id: string;
  nexId: string;
  slug?: string | null;
  state: 'guest' | 'claimed' | 'business';
  displayName: string;
  country?: string | null;
  currencyPref?: string | null;
  profileImage?: string | null;
  about?: string | null;
  location?: unknown;
  hideOnline?: boolean;
  createdAt: string;
  lastSeenAt: string;
  managedByHq?: boolean;
  accountOwner?: 'user' | 'hq';
  hqManagedAt?: string | null;
  hqLastActorNexId?: string | null;
}

interface StoreConversation {
  id: string;
  ownerUserId: string;
  visitorUserId: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  firstMessagePreview: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
}

interface StoreMessage {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  reactions?: Record<string, string[]>;
  deletedForEveryoneAt?: string | null;
  deletedBy?: string | null;
  replyToMessageId?: string | null;
}

interface JsonStore {
  users: Record<string, StoreUser>;
  conversations: Record<string, StoreConversation>;
  messages: Record<string, StoreMessage>;
}

// ---------------------------------------------------------------------------
// ID normalisation
// ---------------------------------------------------------------------------

const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX32_RX = /^[0-9a-f]{32}$/i;

/**
 * Users in the Supabase schema are keyed by uuid. Legacy JSON users
 * were minted as 32-char MD5-style hex strings (e.g. 886fbf085da2...).
 * We lossless-convert those by inserting UUID hyphens. Rows that
 * cannot be converted are excluded and reported — typical offenders
 * are dev-smoke stubs (`__smoke_A_...`).
 */
function normaliseUserId(id: string): string | null {
  if (UUID_RX.test(id)) return id.toLowerCase();
  if (HEX32_RX.test(id)) {
    const h = id.toLowerCase();
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// SQL emission helpers
// ---------------------------------------------------------------------------

function sqlStr(x: string | null | undefined): string {
  if (x === null || x === undefined) return 'NULL';
  return `'${x.replace(/'/g, "''")}'`;
}

function sqlBool(x: boolean | null | undefined): string {
  if (x === null || x === undefined) return 'false';
  return x ? 'true' : 'false';
}

function sqlTs(x: string | null | undefined): string {
  if (!x) return 'NULL';
  return sqlStr(x) + '::timestamptz';
}

function sqlJsonb(x: unknown): string {
  if (x === null || x === undefined) return 'NULL';
  return sqlStr(JSON.stringify(x)) + '::jsonb';
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

interface ValidationReport {
  users: {
    total: number;
    valid: number;
    excludedNonUuid: string[];
    excludedDuplicate: string[];
  };
  conversations: {
    total: number;
    valid: number;
    excludedMissingParty: Array<{ id: string; reason: string }>;
    excludedBadStatus: string[];
  };
  messages: {
    total: number;
    valid: number;
    excludedOrphan: Array<{ id: string; reason: string }>;
    excludedBadReply: string[];
  };
  reactions: {
    total: number;
    valid: number;
    excludedOrphan: number;
  };
}

function validate(
  store: JsonStore,
): { ok: true; report: ValidationReport; userIdMap: Map<string, string> }
  | { ok: false; report: ValidationReport; userIdMap: Map<string, string>; errors: string[] } {
  const report: ValidationReport = {
    users: { total: 0, valid: 0, excludedNonUuid: [], excludedDuplicate: [] },
    conversations: { total: 0, valid: 0, excludedMissingParty: [], excludedBadStatus: [] },
    messages: { total: 0, valid: 0, excludedOrphan: [], excludedBadReply: [] },
    reactions: { total: 0, valid: 0, excludedOrphan: 0 },
  };
  const errors: string[] = [];
  const userIdMap = new Map<string, string>();
  const userUuids = new Set<string>();
  const nexIds = new Set<string>();

  for (const [rawId, u] of Object.entries(store.users ?? {})) {
    report.users.total++;
    const uuid = normaliseUserId(rawId);
    if (!uuid) {
      report.users.excludedNonUuid.push(rawId);
      continue;
    }
    if (userUuids.has(uuid)) {
      report.users.excludedDuplicate.push(rawId);
      continue;
    }
    if (nexIds.has(u.nexId)) {
      // nex_id has a unique constraint; reject the second row deterministically.
      report.users.excludedDuplicate.push(rawId);
      continue;
    }
    userUuids.add(uuid);
    nexIds.add(u.nexId);
    userIdMap.set(rawId, uuid);
    report.users.valid++;
  }

  const convUuidToConv = new Map<string, StoreConversation>();
  const pairUniqueness = new Set<string>();
  for (const [convId, c] of Object.entries(store.conversations ?? {})) {
    report.conversations.total++;
    const ownerUuid = userIdMap.get(c.ownerUserId);
    const visitorUuid = userIdMap.get(c.visitorUserId);
    if (!ownerUuid) {
      report.conversations.excludedMissingParty.push({ id: convId, reason: `owner ${c.ownerUserId} not in valid users` });
      continue;
    }
    if (!visitorUuid) {
      report.conversations.excludedMissingParty.push({ id: convId, reason: `visitor ${c.visitorUserId} not in valid users` });
      continue;
    }
    if (!['pending', 'accepted', 'declined', 'blocked'].includes(c.status)) {
      report.conversations.excludedBadStatus.push(convId);
      continue;
    }
    const pairKey = `${ownerUuid}::${visitorUuid}`;
    if (pairUniqueness.has(pairKey)) {
      report.conversations.excludedMissingParty.push({ id: convId, reason: `duplicate (owner,visitor) pair` });
      continue;
    }
    pairUniqueness.add(pairKey);
    convUuidToConv.set(convId, c);
    report.conversations.valid++;
  }

  const validMessageIds = new Set<string>();
  const messageOrder: StoreMessage[] = [];
  for (const [msgId, m] of Object.entries(store.messages ?? {})) {
    report.messages.total++;
    if (!convUuidToConv.has(m.conversationId)) {
      report.messages.excludedOrphan.push({ id: msgId, reason: `conversation ${m.conversationId} missing` });
      continue;
    }
    const senderUuid = userIdMap.get(m.senderUserId);
    if (!senderUuid) {
      report.messages.excludedOrphan.push({ id: msgId, reason: `sender ${m.senderUserId} missing` });
      continue;
    }
    // Participant check: sender must be one of the two parties.
    const conv = convUuidToConv.get(m.conversationId)!;
    if (
      userIdMap.get(conv.ownerUserId) !== senderUuid &&
      userIdMap.get(conv.visitorUserId) !== senderUuid
    ) {
      report.messages.excludedOrphan.push({ id: msgId, reason: `sender is not a participant` });
      continue;
    }
    validMessageIds.add(msgId);
    messageOrder.push(m);
    report.messages.valid++;
  }
  // Reply targets must exist AND be in the same conversation.
  for (const m of messageOrder) {
    if (!m.replyToMessageId) continue;
    const target = store.messages[m.replyToMessageId];
    if (!target || !validMessageIds.has(m.replyToMessageId)) {
      report.messages.excludedBadReply.push(m.id);
      continue;
    }
    if (target.conversationId !== m.conversationId) {
      report.messages.excludedBadReply.push(m.id);
    }
  }
  // Reactions.
  for (const m of messageOrder) {
    if (!m.reactions) continue;
    for (const emoji of Object.keys(m.reactions)) {
      for (const uid of m.reactions[emoji] ?? []) {
        report.reactions.total++;
        if (userIdMap.has(uid)) report.reactions.valid++;
        else report.reactions.excludedOrphan++;
      }
    }
  }

  if (report.users.valid === 0 && report.users.total > 0) {
    errors.push('every user row was rejected — check id format assumptions');
  }
  return errors.length === 0
    ? { ok: true, report, userIdMap }
    : { ok: false, report, userIdMap, errors };
}

// ---------------------------------------------------------------------------
// SQL emitters
// ---------------------------------------------------------------------------

function emitUsers(store: JsonStore, userIdMap: Map<string, string>): string {
  const rows: string[] = [];
  for (const [rawId, u] of Object.entries(store.users ?? {})) {
    const uuid = userIdMap.get(rawId);
    if (!uuid) continue;
    rows.push(
      `  (` + [
        sqlStr(uuid),
        sqlStr(u.nexId),
        sqlStr(u.slug ?? null),
        sqlStr(u.state),
        sqlStr(u.displayName),
        sqlStr(u.country ?? null),
        sqlStr(u.currencyPref ?? 'GBP'),
        sqlStr(u.profileImage ?? null),
        sqlStr(u.about ?? null),
        sqlJsonb(u.location ?? null),
        sqlBool(u.hideOnline ?? false),
        sqlTs(u.createdAt),
        sqlTs(u.lastSeenAt),
        sqlBool(u.managedByHq ?? false),
        sqlStr(u.accountOwner ?? 'user'),
        sqlTs(u.hqManagedAt ?? null),
        sqlStr(u.hqLastActorNexId ?? null),
      ].join(', ') + `)`,
    );
  }
  if (rows.length === 0) return '-- no user rows\n';
  return [
    '-- USERS (' + rows.length + ' rows)',
    'INSERT INTO users (',
    '  id, nex_id, slug, state, display_name, country, currency_pref,',
    '  profile_image, about, location, hide_online, created_at, last_seen_at,',
    '  managed_by_hq, account_owner, hq_managed_at, hq_last_actor_nex_id',
    ') VALUES',
    rows.join(',\n'),
    'ON CONFLICT (id) DO NOTHING;',
    '',
  ].join('\n');
}

function emitConversations(
  store: JsonStore,
  userIdMap: Map<string, string>,
  report: ValidationReport,
): string {
  const excluded = new Set(
    report.conversations.excludedMissingParty.map((x) => x.id)
      .concat(report.conversations.excludedBadStatus),
  );
  const rows: string[] = [];
  for (const [id, c] of Object.entries(store.conversations ?? {})) {
    if (excluded.has(id)) continue;
    const owner = userIdMap.get(c.ownerUserId);
    const visitor = userIdMap.get(c.visitorUserId);
    if (!owner || !visitor) continue;
    rows.push(
      `  (` + [
        sqlStr(id),
        sqlStr(owner),
        sqlStr(visitor),
        sqlStr(c.status),
        sqlStr(c.firstMessagePreview),
        sqlTs(c.createdAt),
        sqlTs(c.updatedAt),
        sqlTs(c.lastMessageAt),
      ].join(', ') + `)`,
    );
  }
  if (rows.length === 0) return '-- no conversation rows\n';
  return [
    '-- CONVERSATIONS (' + rows.length + ' rows)',
    'INSERT INTO conversations (',
    '  id, owner_user_id, visitor_user_id, status, first_message_preview,',
    '  created_at, updated_at, last_message_at',
    ') VALUES',
    rows.join(',\n'),
    'ON CONFLICT (id) DO NOTHING;',
    '',
  ].join('\n');
}

function emitMessages(
  store: JsonStore,
  userIdMap: Map<string, string>,
  report: ValidationReport,
): string {
  const excluded = new Set(report.messages.excludedOrphan.map((x) => x.id));
  const badReply = new Set(report.messages.excludedBadReply);
  const rows: string[] = [];
  for (const [id, m] of Object.entries(store.messages ?? {})) {
    if (excluded.has(id)) continue;
    const sender = userIdMap.get(m.senderUserId);
    if (!sender) continue;
    const replyTo = badReply.has(id) ? null : (m.replyToMessageId ?? null);
    rows.push(
      `  (` + [
        sqlStr(id),
        sqlStr(m.conversationId),
        sqlStr(sender),
        sqlStr(m.body),
        sqlTs(m.createdAt),
        sqlTs(m.readAt),
        sqlStr(replyTo),
      ].join(', ') + `)`,
    );
  }
  if (rows.length === 0) return '-- no message rows\n';
  return [
    '-- MESSAGES (' + rows.length + ' rows)',
    '-- kind defaults to "text"; opener kinds are RPC-only and are not',
    '-- present in the legacy JSON store.',
    'INSERT INTO messages (',
    '  id, conversation_id, sender_user_id, body, created_at, read_at,',
    '  reply_to_message_id',
    ') VALUES',
    rows.join(',\n'),
    'ON CONFLICT (id) DO NOTHING;',
    '',
  ].join('\n');
}

function emitReactions(store: JsonStore, userIdMap: Map<string, string>): string {
  const rows: string[] = [];
  for (const [msgId, m] of Object.entries(store.messages ?? {})) {
    if (!m.reactions) continue;
    for (const emoji of Object.keys(m.reactions)) {
      for (const rawUid of m.reactions[emoji] ?? []) {
        const uid = userIdMap.get(rawUid);
        if (!uid) continue;
        rows.push(
          `  (` + [
            sqlStr(msgId),
            sqlStr(emoji),
            sqlStr(uid),
            sqlTs(m.createdAt),
          ].join(', ') + `)`,
        );
      }
    }
  }
  if (rows.length === 0) return '-- no reaction rows\n';
  return [
    '-- MESSAGE_REACTIONS (' + rows.length + ' rows, denormalised from messages.reactions)',
    'INSERT INTO message_reactions (',
    '  message_id, emoji, user_id, created_at',
    ') VALUES',
    rows.join(',\n'),
    'ON CONFLICT (message_id, emoji, user_id) DO NOTHING;',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function printReport(report: ValidationReport): void {
  const lines: string[] = [];
  lines.push('========================================================');
  lines.push('  HQ CHAT-PLANE DATA MIGRATION — VALIDATION REPORT');
  lines.push('========================================================');
  lines.push('');
  lines.push('USERS');
  lines.push(`  total       : ${report.users.total}`);
  lines.push(`  valid       : ${report.users.valid}`);
  lines.push(`  excluded    : ${report.users.excludedNonUuid.length + report.users.excludedDuplicate.length}`);
  lines.push(`    non-uuid  : ${report.users.excludedNonUuid.length}` + (report.users.excludedNonUuid.length > 0 ? `  (first 5: ${report.users.excludedNonUuid.slice(0, 5).join(', ')})` : ''));
  lines.push(`    duplicate : ${report.users.excludedDuplicate.length}`);
  lines.push('');
  lines.push('CONVERSATIONS');
  lines.push(`  total           : ${report.conversations.total}`);
  lines.push(`  valid           : ${report.conversations.valid}`);
  lines.push(`  missing party   : ${report.conversations.excludedMissingParty.length}`);
  lines.push(`  bad status      : ${report.conversations.excludedBadStatus.length}`);
  if (report.conversations.excludedMissingParty.length > 0) {
    lines.push('  first 5 missing-party reasons:');
    for (const x of report.conversations.excludedMissingParty.slice(0, 5)) {
      lines.push(`    - ${x.id}: ${x.reason}`);
    }
  }
  lines.push('');
  lines.push('MESSAGES');
  lines.push(`  total           : ${report.messages.total}`);
  lines.push(`  valid           : ${report.messages.valid}`);
  lines.push(`  orphan          : ${report.messages.excludedOrphan.length}`);
  lines.push(`  bad reply       : ${report.messages.excludedBadReply.length}`);
  if (report.messages.excludedOrphan.length > 0) {
    lines.push('  first 5 orphan reasons:');
    for (const x of report.messages.excludedOrphan.slice(0, 5)) {
      lines.push(`    - ${x.id}: ${x.reason}`);
    }
  }
  lines.push('');
  lines.push('REACTIONS');
  lines.push(`  total   : ${report.reactions.total}`);
  lines.push(`  valid   : ${report.reactions.valid}`);
  lines.push(`  orphan  : ${report.reactions.excludedOrphan}`);
  lines.push('');
  lines.push('========================================================');
  stdout.write(lines.join('\n') + '\n');
}

export interface MigrateArgs {
  mode: 'dry-run' | 'emit-sql' | 'reverse';
  storePath: string;
  out?: string;
}

export function parseArgs(args: readonly string[]): MigrateArgs | { error: string } {
  const a = args.slice();
  let mode: MigrateArgs['mode'] | null = null;
  let storePath = resolve('data', 'store.json');
  let out: string | undefined;
  for (let i = 0; i < a.length; i++) {
    const t = a[i];
    if (t === '--dry-run') mode = 'dry-run';
    else if (t === '--emit-sql') mode = 'emit-sql';
    else if (t === '--reverse') mode = 'reverse';
    else if (t === '--store') storePath = resolve(a[++i] ?? '');
    else if (t === '--out') out = resolve(a[++i] ?? '');
    else return { error: `unknown arg: ${t}` };
  }
  if (!mode) return { error: 'missing mode flag (--dry-run | --emit-sql | --reverse)' };
  return { mode, storePath, out };
}

export function runMigrate(args: MigrateArgs): { ok: boolean; sql?: string; report?: ValidationReport } {
  const raw = readFileSync(args.storePath, 'utf8');
  const store = JSON.parse(raw) as JsonStore;
  const result = validate(store);
  if (args.mode === 'reverse') {
    stdout.write(
      '[reverse] not implemented in this artefact — reverse recovery is gated\n' +
      '          behind a separate owner authorisation. The forward emitter\n' +
      '          above produces deterministic SQL from the JSON store, so the\n' +
      '          safety window during a canonical-project apply is the Postgres\n' +
      '          backup, not an in-process reversal.\n',
    );
    return { ok: false, report: result.report };
  }
  if (args.mode === 'dry-run') {
    printReport(result.report);
    return { ok: result.ok, report: result.report };
  }
  // emit-sql
  const usersSql = emitUsers(store, result.userIdMap);
  const convSql = emitConversations(store, result.userIdMap, result.report);
  const msgSql = emitMessages(store, result.userIdMap, result.report);
  const reactSql = emitReactions(store, result.userIdMap);
  const sql = [
    '-- =====================================================================',
    '-- HQ chat-plane C-2 data migration — GENERATED, REVIEW ONLY',
    '-- =====================================================================',
    '-- Source  : ' + args.storePath,
    '-- Status  : REVIEW ONLY. NOT APPLIED. Running this inside a transaction',
    '--           against the canonical Supabase project requires explicit',
    '--           owner authorisation naming this file.',
    '-- =====================================================================',
    '',
    'BEGIN;',
    '',
    usersSql,
    convSql,
    msgSql,
    reactSql,
    'COMMIT;',
    '',
    '-- END',
  ].join('\n');
  if (args.out) {
    writeFileSync(args.out, sql, 'utf8');
    stdout.write(`[emit-sql] wrote ${sql.length} bytes to ${args.out}\n`);
    printReport(result.report);
  } else {
    stdout.write(sql);
  }
  return { ok: result.ok, sql, report: result.report };
}

// Allow invocation via `node --experimental-strip-types scripts/hq-chat-migrate.ts`.
const isDirect = import.meta.url === `file://${argv[1]?.replace(/\\/g, '/')}` ||
  import.meta.url.endsWith(argv[1]?.replace(/\\/g, '/') ?? '');
if (isDirect) {
  const parsed = parseArgs(argv.slice(2));
  if ('error' in parsed) {
    stdout.write(`error: ${parsed.error}\n`);
    exit(2);
  }
  const res = runMigrate(parsed);
  exit(res.ok ? 0 : 1);
}
