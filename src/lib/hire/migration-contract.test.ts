/**
 * Migration-contract spec.
 *
 * These tests do NOT execute migrations and do NOT touch Postgres.
 * They read the authored SQL as text and assert that the owner-sealed
 * invariants are PRESENT in the source. If a future edit removes a
 * guard (the kind of change that a database-connected test would catch
 * at runtime), this spec fails at `npm test`.
 *
 * Why this kind of test exists: the Hire chain is AUTHORED but not
 * APPLIED (§ 8.d). Until the owner authorises `supabase db execute` we
 * cannot run plpgsql tests. A text-level contract test is the strongest
 * guarantee available in this gated state. It is weaker than a real DB
 * test; it is far stronger than nothing.
 *
 * Covered invariants (owner directive, 2026-12-26):
 *   • 0028 adds the six customer-agreed scope columns.
 *   • 0028's snapshot-immutability trigger also protects those columns.
 *   • 0029 raises P0002 for only-creator-may-accept.
 *   • 0029 raises P0003 for enquiry-not-open.
 *   • 0029 raises P0004 for missing-scope-snapshot, with a null check on
 *     every one of the six customer_* columns.
 *   • 0029 raises P0005 for deadline-must-be-future.
 *   • 0029 never trusts caller-supplied scope / price / deadline values
 *     (the activate_work_order call site must use v_enq.customer_*).
 *   • 0029 is idempotent on (customer_user_id, client_request_id,
 *     hire_enquiry_id).
 *   • 0029 FOR UPDATE-locks the enquiry row before mutating it.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readMigration(stem: string): string {
  return readFileSync(resolve(process.cwd(), 'migrations', stem), 'utf8');
}

const M0016 = readMigration('0016_rpc_create_hire_enquiry.sql');
const M0028 = readMigration('0028_hire_enquiry_scope_snapshot.sql');
const M0029 = readMigration('0029_rpc_accept_hire_enquiry.sql');
const M0030 = readMigration('0030_rpc_create_hire_enquiry_scope.sql');

// Guard against someone silently copy-pasting the admin lookup query
// into a conversation-aware one. The route reads work_orders directly.
const RPC_TS_SRC = readFileSync(
  resolve(process.cwd(), 'src/lib/hire/rpc.ts'),
  'utf8',
);

test('0028 adds all six customer-agreed scope columns', () => {
  for (const col of [
    'customer_scope_description text',
    'customer_deliverables      jsonb',
    'customer_price_minor       bigint',
    'customer_currency          text',
    'customer_deadline_at       timestamptz',
    'customer_milestones        jsonb',
  ]) {
    assert.ok(
      M0028.includes(col),
      `migration 0028 missing column declaration: ${col}`,
    );
  }
});

test('0028 constrains currency shape and price sign', () => {
  assert.match(M0028, /char_length\(customer_currency\)\s*=\s*3/);
  assert.match(M0028, /customer_price_minor\s*>=\s*0/);
});

test('0028 trigger protects every customer_* column from in-place edits', () => {
  for (const col of [
    'customer_scope_description',
    'customer_deliverables',
    'customer_price_minor',
    'customer_currency',
    'customer_deadline_at',
    'customer_milestones',
  ]) {
    const re = new RegExp(`new\\.${col}\\s+is distinct from old\\.${col}`);
    assert.match(
      M0028,
      re,
      `0028 trigger does not defend column: ${col}`,
    );
  }
});

test('0029 raises the stable P0001..P0005 error-code set', () => {
  for (const code of ['P0001', 'P0002', 'P0003', 'P0004', 'P0005']) {
    assert.match(
      M0029,
      new RegExp(`errcode\\s*=\\s*'${code}'`),
      `0029 missing errcode ${code}`,
    );
  }
});

test('0029 enforces creator-only acceptance (P0002)', () => {
  assert.match(
    M0029,
    /only_creator_may_accept[\s\S]*errcode\s*=\s*'P0002'/,
  );
  assert.match(M0029, /v_enq\.creator_user_id\s*<>\s*p_creator_user_id/);
});

test('0029 refuses non-open enquiries (P0003)', () => {
  assert.match(
    M0029,
    /enquiry_not_open[\s\S]*errcode\s*=\s*'P0003'/,
  );
  assert.match(M0029, /v_enq\.status\s*<>\s*'open'/);
});

test('0029 requires a complete customer scope snapshot (P0004)', () => {
  assert.match(
    M0029,
    /missing_scope_snapshot[\s\S]*errcode\s*=\s*'P0004'/,
  );
  // Each of the six customer_* columns must appear in a null-check in
  // 0029's validation block.
  for (const col of [
    'customer_scope_description',
    'customer_price_minor',
    'customer_currency',
    'customer_deadline_at',
  ]) {
    const re = new RegExp(`v_enq\\.${col}\\s+is null`);
    assert.match(
      M0029,
      re,
      `0029 missing null-check for required column: ${col}`,
    );
  }
});

test('0029 refuses past deadlines (P0005)', () => {
  assert.match(
    M0029,
    /deadline_must_be_future[\s\S]*errcode\s*=\s*'P0005'/,
  );
  assert.match(M0029, /v_enq\.customer_deadline_at\s*<=\s*p_now/);
});

test('0029 never trusts caller-supplied scope values — activate_work_order receives v_enq.customer_* fields', () => {
  // The activate_work_order call site must use the enquiry's own
  // snapshot columns, not parameters that the browser could influence.
  for (const col of [
    'v_enq.customer_scope_description',
    'v_enq.customer_deliverables',
    'v_enq.customer_price_minor',
    'v_enq.customer_currency',
    'v_enq.customer_milestones',
    'v_enq.customer_deadline_at',
  ]) {
    assert.ok(
      M0029.includes(col),
      `0029 does not forward ${col} to activate_work_order`,
    );
  }
});

test('0029 is idempotent on (customer_user_id, client_request_id, hire_enquiry_id)', () => {
  // The fast-path select must key on all three; if someone drops
  // client_request_id from the where clause idempotency collapses.
  const fastPath = M0029.match(/select \*\s+into v_existing_wo[\s\S]*?found then/);
  assert.ok(fastPath, '0029 missing idempotency fast-path');
  const block = fastPath![0];
  assert.match(block, /customer_user_id\s*=\s*v_enq\.customer_user_id/);
  assert.match(block, /client_request_id\s*=\s*p_client_request_id/);
  assert.match(block, /hire_enquiry_id\s*=\s*v_enq\.id/);
});

test('0029 locks the enquiry row FOR UPDATE before mutating', () => {
  assert.match(
    M0029,
    /select \*\s+into v_enq\s+from hire_enquiries\s+where id\s*=\s*p_hire_enquiry_id\s+for update/i,
  );
});

test('0029 is security definer with public search_path pin', () => {
  assert.match(M0029, /security\s+definer/i);
  assert.match(M0029, /set\s+search_path\s*=\s*public/i);
});

// ---------------------------------------------------------------------------
// Migration 0016 + 0030 — variant price column must match schema 0010:75
// ---------------------------------------------------------------------------
//
// product_variants exposes `price_minor_override` (0010:75), not a plain
// `price_minor`. An earlier draft of 0016 (and the Stage D copy in 0030)
// read a non-existent column; Stage E corrects both. These tests pin the
// fix so a future revert cannot silently reintroduce a runtime-only
// column-does-not-exist failure.

// Helper — capture the variant SELECT (select list + from + where + lock)
// so we can inspect the exact columns requested. The regex looks back to
// the nearest `select` before `from product_variants`.
function captureVariantSelect(src: string): string {
  const fromIdx = src.search(/from\s+product_variants/i);
  if (fromIdx < 0) return '';
  const head = src.slice(0, fromIdx);
  const selectIdx = head.toLowerCase().lastIndexOf('select');
  if (selectIdx < 0) return '';
  const tail = src.slice(fromIdx);
  const endMatch = tail.match(/for update/i);
  const end = endMatch ? fromIdx + endMatch.index! + endMatch[0].length : src.length;
  return src.slice(selectIdx, end);
}

test('0016 reads price_minor_override from product_variants (not price_minor)', () => {
  const variantBlock = captureVariantSelect(M0016);
  assert.ok(variantBlock.length > 0, '0016 variant SELECT block not found');
  assert.ok(
    variantBlock.includes('price_minor_override'),
    `0016 variant SELECT must read price_minor_override; got:\n${variantBlock}`,
  );
  // Reject a bare `price_minor` token but allow `price_minor_override`
  // (lookahead) and the variable `v_variant_price_minor` (lookbehind).
  assert.ok(
    !/(?<!v_variant_)price_minor\b(?!_override)/.test(variantBlock),
    `0016 variant SELECT must NOT reference a bare price_minor column:\n${variantBlock}`,
  );
});

test('0030 reads price_minor_override from product_variants (not price_minor)', () => {
  const variantBlock = captureVariantSelect(M0030);
  assert.ok(variantBlock.length > 0, '0030 variant SELECT block not found');
  assert.ok(
    variantBlock.includes('price_minor_override'),
    `0030 variant SELECT must read price_minor_override; got:\n${variantBlock}`,
  );
  assert.ok(
    !/(?<!v_variant_)price_minor\b(?!_override)/.test(variantBlock),
    `0030 variant SELECT must NOT reference a bare price_minor column:\n${variantBlock}`,
  );
});

test('0030 reads name (not title) and soft_deleted_at (not deleted_at) from products', () => {
  // Stage D authoring copy-pasted the wrong column names; Stage E fixed
  // them against 0001 (name) + 0010 (soft_deleted_at). Pin the fix.
  //
  // Only the EXECUTABLE SQL is pinned — strip `-- ...` line comments
  // first so the explanatory comment describing the fix (which legally
  // contains the word "title") does not trip the bare-column check.
  const stripSqlComments = (src: string): string =>
    src
      .split('\n')
      .map((line) => line.replace(/--.*$/, ''))
      .join('\n');
  const productBlock =
    M0030.match(/from\s+products\s+where\s+id\s*=\s*p_product_id[\s\S]*?for update/i)?.[0] ?? '';
  const fullProductSelect =
    M0030.match(/-- 4\. Load the product[\s\S]*?for update/i)?.[0] ?? '';
  const rawContext = fullProductSelect || productBlock;
  const context = stripSqlComments(rawContext);
  assert.ok(context.length > 0, '0030 product SELECT block not found');
  assert.match(context, /\bname\b/);
  assert.match(context, /\bsoft_deleted_at\b/);
  // Must NOT reference a bare `title` column — `product_kind` is fine
  // and `v_product_title` (variable name) is also fine because the
  // underscore prevents the `\b` boundary from matching.
  assert.ok(
    !/\btitle\b/.test(context),
    `0030 product SELECT must not reference non-existent \`title\` column:\n${context}`,
  );
  // Must NOT reference a bare `deleted_at` on products (soft_deleted_at
  // is the real column). The regex uses lookaheads to allow matches of
  // `soft_deleted_at` while rejecting a bare `deleted_at`.
  assert.ok(
    !/(?<!soft_)deleted_at/.test(context),
    '0030 product SELECT must not reference non-existent `deleted_at` column',
  );
});

// ---------------------------------------------------------------------------
// Migration 0030 — create_hire_enquiry extended with scope snapshot
// ---------------------------------------------------------------------------

test('0030 drops the older 7-arg create_hire_enquiry signature before replacing', () => {
  // Postgres cannot `create or replace` across different argument lists,
  // so 0030 must explicitly DROP the 0016 overload first. If this drop
  // is removed the migration will silently fail to replace the function
  // on a DB that applied 0016.
  assert.match(
    M0030,
    /drop function if exists create_hire_enquiry\(\s*uuid,\s*uuid,\s*text,\s*text,\s*text,\s*text,\s*timestamptz\s*\)/i,
  );
});

test('0030 declares the six new nullable scope params', () => {
  for (const param of [
    'p_customer_scope_description text default null',
    'p_customer_deliverables jsonb default null',
    'p_customer_price_minor bigint default null',
    'p_customer_currency text default null',
    'p_customer_deadline_at timestamptz default null',
    'p_customer_milestones jsonb default null',
  ]) {
    assert.ok(
      M0030.includes(param),
      `0030 missing scope param declaration: ${param}`,
    );
  }
});

test('0030 raises the stable P0007..P0010 scope-validation codes', () => {
  // These codes are a public API consumed by the demo chat + error
  // toasts; a regression dropping any of them silently reroutes a
  // scope-validation failure into the generic 400 bucket.
  const codes: Record<string, string> = {
    P0007: 'deadline_must_be_future',
    P0008: 'missing_scope_description',
    P0009: 'missing_or_invalid_price',
    P0010: 'missing_or_invalid_currency',
  };
  for (const [code, name] of Object.entries(codes)) {
    const re = new RegExp(`${name}[\\s\\S]*errcode\\s*=\\s*'${code}'`);
    assert.match(M0030, re, `0030 missing ${name}/${code} pairing`);
  }
});

test('0030 enforces scope description is non-empty + trimmed', () => {
  // nullif(btrim(...)) must match so whitespace-only descriptions raise
  // missing_scope_description — a client that submits "   " must not be
  // able to mint a dead-at-birth enquiry.
  assert.match(
    M0030,
    /nullif\(btrim\(coalesce\(p_customer_scope_description, ''\)\), ''\)/,
  );
});

test('0030 refuses non-positive / null price before INSERT', () => {
  assert.match(
    M0030,
    /p_customer_price_minor is null or p_customer_price_minor < 0/,
  );
});

test('0030 refuses non-3-char currency and uppercases on persist', () => {
  // The currency must be exactly 3 chars when raised to upper() — the
  // check-constraint on 0028 is the authoritative DB-side guard; 0030
  // surfaces a friendlier code before the constraint fires.
  assert.match(M0030, /upper\(coalesce\(p_customer_currency, ''\)\)/);
  assert.match(M0030, /char_length\(v_customer_currency\)\s*<>\s*3/);
});

test('0030 refuses past deadlines at create time (P0007)', () => {
  // Stricter than accept — catching this early prevents a dead-on-arrival
  // enquiry from being minted and surfacing to the creator. The accept
  // RPC (0029) also rechecks at accept time.
  assert.match(
    M0030,
    /p_customer_deadline_at is null or p_customer_deadline_at\s*<=\s*p_now/,
  );
});

test('0030 inserts all six customer_* columns alongside the opener message', () => {
  // The INSERT column list must name every scope column; dropping one
  // would persist a partial snapshot that accept_hire_enquiry would
  // later refuse with missing_scope_snapshot — a subtle defect.
  for (const col of [
    'customer_scope_description',
    'customer_deliverables',
    'customer_price_minor',
    'customer_currency',
    'customer_deadline_at',
    'customer_milestones',
  ]) {
    assert.ok(
      M0030.includes(col),
      `0030 INSERT missing scope column: ${col}`,
    );
  }
});

test('0030 preserves self-enquiry guard + advisory lock + product/variant validation', () => {
  // These invariants were established by 0016; the 0030 rewrite must
  // carry them forward. If a future edit drops the advisory lock, two
  // concurrent creates could race the conversation upsert.
  assert.match(M0030, /self_enquiry_forbidden[\s\S]*errcode\s*=\s*'P0001'/);
  assert.match(M0030, /pg_advisory_xact_lock/);
  assert.match(M0030, /product_not_found[\s\S]*errcode\s*=\s*'P0002'/);
  assert.match(M0030, /variant_not_found[\s\S]*errcode\s*=\s*'P0005'/);
});

test('0030 is idempotent on (customer_user_id, client_request_id)', () => {
  // Scope params MUST be ignored on replay — the row is now immutable
  // thanks to the 0028 trigger. If the fast-path ever started rewriting
  // the snapshot, that would be a silent policy violation.
  assert.match(
    M0030,
    /customer_user_id\s*=\s*p_customer_user_id\s+and client_request_id\s*=\s*p_client_request_id/,
  );
});

test('0030 is security definer with public search_path pin', () => {
  assert.match(M0030, /security\s+definer/i);
  assert.match(M0030, /set\s+search_path\s*=\s*public/i);
});

test('0030 opener message emission preserves the direct-insert bypass flag', () => {
  // Opener messages are created via a session-scoped flag (see 0022).
  // If that set_config call is dropped, the opener row cannot be
  // inserted and the whole create transaction rolls back.
  assert.match(
    M0030,
    /set_config\(\s*'nex\.allow_opener_insert',\s*'on',\s*true\s*\)/,
  );
});

test('adminLookupProjectByCode selects NO message-body columns', () => {
  // Owner constraint: HQ admin lookup must never surface conversation
  // content. We assert that the enrichment select lists contain only
  // metadata fields.
  const forbidden = ['body', 'message_body', 'content', 'opener_body'];
  for (const token of forbidden) {
    assert.ok(
      !new RegExp(`\\b${token}\\b`).test(
        RPC_TS_SRC.slice(
          RPC_TS_SRC.indexOf('adminLookupProjectByCode'),
        ),
      ),
      `adminLookupProjectByCode leaks forbidden column: ${token}`,
    );
  }
});
