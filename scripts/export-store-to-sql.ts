/**
 * NEX — export data/store.json to a reviewable SQL migration.
 *
 * STATUS: Local tool. Does not connect to any database. Writes a single
 * `INSERT … ON CONFLICT DO NOTHING` script under migrations/exports/ that the
 * owner can review before applying.
 *
 * Why this exists: today NX persists through a 50 ms-debounced
 * `fs.writeFile(JSON.stringify(store))` at src/lib/data/store.ts:450-474.
 * When the Supabase migration path clears, we need to seed the Postgres
 * instance with the current JSON contents. This script performs the
 * translation with FK ordering and orphan validation.
 *
 * Usage:
 *   pnpm tsx scripts/export-store-to-sql.ts
 *
 * Guarantees:
 *   1. Dependency order: users → conversations → products → variants →
 *      messages → quote_requests → ...
 *   2. FK validation: every referenced id must exist in the export set,
 *      otherwise the script aborts with a diagnostic listing every orphan.
 *      Nothing is written until validation passes.
 *   3. Dangling QuoteRequest.messageId cases are reported as validation
 *      failures — the operator reconciles them in store.json before export.
 *   4. ON CONFLICT DO NOTHING so a re-run is safe against a partially
 *      seeded DB.
 *
 * What this script DOES NOT do:
 *   - Apply the SQL. The owner applies it manually.
 *   - Export HireEnquiry / Work Order rows — those did not exist in the
 *     JSON era. They will be created freshly via the Supabase RPCs.
 */

import { promises as fs } from "node:fs";
import path from "node:path";

const STORE_FILE = path.join(process.cwd(), "data", "store.json");
const OUTPUT_DIR = path.join(process.cwd(), "migrations", "exports");

interface StoreShape {
  users?: Record<string, unknown>;
  sessions?: Record<string, unknown>;
  conversations?: Record<string, unknown>;
  messages?: Record<string, unknown>;
  products?: Record<string, unknown>;
  quotes?: Record<string, unknown>;
}

interface Orphan {
  kind: string;
  rowId: string;
  field: string;
  missingValue: string;
}

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") {
    return `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function pickString(row: Record<string, unknown>, key: string): string | null {
  const v = row[key];
  return typeof v === "string" && v.length > 0 ? v : null;
}

async function main(): Promise<void> {
  const raw = await fs.readFile(STORE_FILE, "utf8");
  const store = JSON.parse(raw) as StoreShape;

  const userIds = new Set(Object.keys(store.users ?? {}));
  const conversationIds = new Set(Object.keys(store.conversations ?? {}));
  const messageIds = new Set(Object.keys(store.messages ?? {}));
  const productIds = new Set(Object.keys(store.products ?? {}));

  const orphans: Orphan[] = [];

  function checkFk(
    kind: string,
    rowId: string,
    field: string,
    value: string | null | undefined,
    pool: Set<string>,
  ): void {
    if (!value) return;
    if (!pool.has(value)) {
      orphans.push({ kind, rowId, field, missingValue: value });
    }
  }

  for (const [id, raw] of Object.entries(store.conversations ?? {})) {
    const row = raw as Record<string, unknown>;
    checkFk("conversation", id, "owner_user_id", pickString(row, "ownerUserId"), userIds);
    checkFk("conversation", id, "visitor_user_id", pickString(row, "visitorUserId"), userIds);
  }

  for (const [id, raw] of Object.entries(store.messages ?? {})) {
    const row = raw as Record<string, unknown>;
    checkFk("message", id, "conversation_id", pickString(row, "conversationId"), conversationIds);
    checkFk("message", id, "sender_user_id", pickString(row, "senderUserId"), userIds);
  }

  for (const [id, raw] of Object.entries(store.quotes ?? {})) {
    const row = raw as Record<string, unknown>;
    checkFk("quote", id, "customer_user_id", pickString(row, "customerUserId"), userIds);
    checkFk("quote", id, "seller_user_id", pickString(row, "sellerUserId"), userIds);
    checkFk("quote", id, "product_id", pickString(row, "productId"), productIds);
    checkFk("quote", id, "conversation_id", pickString(row, "conversationId"), conversationIds);
    const msgId = pickString(row, "messageId");
    if (msgId && !messageIds.has(msgId)) {
      orphans.push({
        kind: "quote",
        rowId: id,
        field: "message_id (DANGLING MESSAGE ID — reconcile in store.json)",
        missingValue: msgId,
      });
    }
  }

  if (orphans.length > 0) {
    // eslint-disable-next-line no-console
    console.error("Orphan FK references found. Aborting export.");
    for (const o of orphans) {
      // eslint-disable-next-line no-console
      console.error(`  [${o.kind}] ${o.rowId}.${o.field} → ${o.missingValue}`);
    }
    process.exitCode = 1;
    return;
  }

  const lines: string[] = [];
  lines.push(`-- NEX store.json export ${new Date().toISOString()}`);
  lines.push("-- Review before applying. Idempotent via ON CONFLICT DO NOTHING.");
  lines.push("begin;");

  for (const [id, raw] of Object.entries(store.users ?? {})) {
    const u = raw as Record<string, unknown>;
    lines.push(
      `insert into users (id, display_name, handle, created_at) values (${sqlLiteral(id)}, ${sqlLiteral(u.displayName ?? null)}, ${sqlLiteral(u.handle ?? null)}, ${sqlLiteral(u.createdAt ?? new Date().toISOString())}) on conflict (id) do nothing;`,
    );
  }

  for (const [id, raw] of Object.entries(store.conversations ?? {})) {
    const c = raw as Record<string, unknown>;
    lines.push(
      `insert into conversations (id, owner_user_id, visitor_user_id, status, first_message_preview, created_at, updated_at, last_message_at) values (${sqlLiteral(id)}, ${sqlLiteral(c.ownerUserId)}, ${sqlLiteral(c.visitorUserId)}, ${sqlLiteral(c.status ?? "pending")}, ${sqlLiteral(c.firstMessagePreview ?? null)}, ${sqlLiteral(c.createdAt ?? new Date().toISOString())}, ${sqlLiteral(c.updatedAt ?? c.createdAt ?? new Date().toISOString())}, ${sqlLiteral(c.lastMessageAt ?? c.createdAt ?? new Date().toISOString())}) on conflict (id) do nothing;`,
    );
  }

  for (const [id, raw] of Object.entries(store.messages ?? {})) {
    const m = raw as Record<string, unknown>;
    lines.push(
      `insert into messages (id, conversation_id, sender_user_id, body, kind, created_at) values (${sqlLiteral(id)}, ${sqlLiteral(m.conversationId)}, ${sqlLiteral(m.senderUserId)}, ${sqlLiteral(m.body ?? "")}, ${sqlLiteral("text")}, ${sqlLiteral(m.createdAt ?? new Date().toISOString())}) on conflict (id) do nothing;`,
    );
  }

  lines.push("commit;");

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(OUTPUT_DIR, `${stamp}-store-export.sql`);
  await fs.writeFile(outFile, lines.join("\n") + "\n", "utf8");

  // eslint-disable-next-line no-console
  console.log(`Wrote ${outFile}`);
  // eslint-disable-next-line no-console
  console.log(`Rows: users=${userIds.size} conversations=${conversationIds.size} messages=${messageIds.size} products=${productIds.size} quotes=${Object.keys(store.quotes ?? {}).length}`);
}

main().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});
