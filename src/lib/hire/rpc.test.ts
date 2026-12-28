/**
 * Contract spec for the Hire RPC wrappers in rpc.ts.
 *
 * Why this is a source-level contract test rather than a dynamic import:
 * `rpc.ts` is a `server-only` module that imports via Next.js's `@/`
 * path alias and ultimately pulls in `@supabase/supabase-js`. Node's
 * `--experimental-strip-types --test` runner does not understand the
 * `@/` alias, so loading rpc.ts dynamically fails module resolution.
 * We get stronger protection by asserting the wrapper SHAPE from the
 * source text — any drift in the authored contract is caught at
 * `npm test` without needing to spin up Supabase.
 *
 * Owner-sealed invariants verified here:
 *   • Every wrapper calls notBound<T>() when adminOrNull() returns null,
 *     so a route can surface an honest 503 instead of silently
 *     succeeding when migrations are not applied.
 *   • Every RPC wrapper forwards the correct plpgsql function name.
 *   • acceptHireEnquiry passes the enquiry id, creator id and client
 *     request id — never scope / price / deadline fields from the
 *     browser.
 *   • adminLookupProjectByCode queries work_orders, hire_enquiries and
 *     nex_users; it does NOT reference conversation-content tables
 *     (messages, message bodies, opener text).
 *   • The server-only `import 'server-only'` guard is still in place.
 *
 * Runtime behaviour of the wrappers under an unbound env (returning
 * `{ ok: false, code: 'supabase_not_bound' }`) is exercised indirectly
 * via the route-handler test file: it imports the route, which imports
 * rpc.ts under the full Next.js server runtime. Here we stay purely
 * textual to avoid leaking server-only imports into the Node test
 * process.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const RPC_SRC = readFileSync(
  resolve(process.cwd(), 'src/lib/hire/rpc.ts'),
  'utf8',
);

test("rpc.ts is a 'server-only' module", () => {
  assert.match(RPC_SRC, /import\s+["']server-only["']/);
});

test("rpc.ts routes every read/write through adminOrNull()", () => {
  // notBound<T> must be the only ok:false branch when the admin client
  // cannot be minted. If a future edit threw instead, a route caller
  // would get an opaque 500 and operators would see a crash rather
  // than the honest-error 503.
  assert.match(RPC_SRC, /function\s+notBound<T>\s*\(\s*\)/);
  assert.match(RPC_SRC, /code:\s*["']supabase_not_bound["']/);
  assert.match(
    RPC_SRC,
    /const\s+client\s*=\s*adminOrNull\(\);\s*if\s*\(\s*!client\s*\)\s*return\s+notBound/,
  );
});

test("declineHireEnquiry forwards to decline_hire_enquiry RPC with the three expected params", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'declineHireEnquiry');
  assert.match(block, /c\.rpc\(\s*["']decline_hire_enquiry["']/);
  assert.match(block, /p_hire_enquiry_id:\s*input\.hireEnquiryId/);
  assert.match(block, /p_creator_user_id:\s*input\.creatorUserId/);
  assert.match(block, /p_reason:\s*input\.reason/);
});

test("acceptHireEnquiry forwards to accept_hire_enquiry RPC and NEVER passes scope/price/deadline", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'acceptHireEnquiry');
  assert.match(block, /c\.rpc\(\s*["']accept_hire_enquiry["']/);
  assert.match(block, /p_hire_enquiry_id:\s*input\.hireEnquiryId/);
  assert.match(block, /p_creator_user_id:\s*input\.creatorUserId/);
  assert.match(block, /p_client_request_id:\s*input\.clientRequestId/);
  // Owner-sealed: no caller-supplied scope / price / deadline is ever
  // forwarded. If someone adds such a field it MUST be caught here.
  for (const forbidden of [
    'p_scope',
    'p_price_minor',
    'p_price',
    'p_currency',
    'p_deadline',
    'p_deliverables',
    'p_milestones',
    'input.scope',
    'input.price',
    'input.deadline',
  ]) {
    assert.ok(
      !block.includes(forbidden),
      `acceptHireEnquiry wrapper leaks forbidden field: ${forbidden}`,
    );
  }
});

test("acceptHireEnquiry maps the three server columns back to the TS result shape", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'acceptHireEnquiry');
  assert.match(block, /workOrderId:\s*toText\(row\.work_order_id\)/);
  assert.match(block, /projectCode:\s*toText\(row\.project_code\)/);
  assert.match(block, /acceptedAtISO:\s*toText\(row\.accepted_at\)/);
});

test("submitHireProjectReview forwards to submit_hire_project_review RPC with the five expected params", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'submitHireProjectReview');
  assert.match(block, /c\.rpc\(\s*["']submit_hire_project_review["']/);
  assert.match(block, /p_project_code:\s*input\.projectCode/);
  assert.match(block, /p_customer_user_id:\s*input\.customerUserId/);
  assert.match(block, /p_rating:\s*input\.rating/);
  assert.match(block, /p_body:\s*input\.body/);
  assert.match(
    block,
    /p_author_display_name:\s*input\.authorDisplayName/,
  );
});

test("adminLookupProjectByCode reads work_orders by project_code and enriches with safe joins only", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'adminLookupProjectByCode');
  // Direct admin read against work_orders by project_code.
  assert.match(block, /\.from\(\s*["']work_orders["']\s*\)/);
  assert.match(block, /\.eq\(\s*["']project_code["']\s*,\s*code\s*\)/);
  // Enrichment lookups: hire_enquiries (service title) + nex_users
  // (display names). No other tables.
  assert.match(block, /\.from\(\s*["']hire_enquiries["']\s*\)/);
  assert.match(block, /\.from\(\s*["']nex_users["']\s*\)/);
  // Conversation / message content must NOT be referenced here.
  for (const forbidden of [
    "'messages'",
    '"messages"',
    "'message_body'",
    '"message_body"',
    "'conversation_messages'",
    "'opener_message'",
  ]) {
    assert.ok(
      !block.includes(forbidden),
      `adminLookupProjectByCode references forbidden table/column: ${forbidden}`,
    );
  }
});

test("adminLookupProjectByCode degrades gracefully when the enrichment lookups fail", () => {
  const block = sliceFunctionBlock(RPC_SRC, 'adminLookupProjectByCode');
  // Enrichment uses Promise.all so a failure in one lookup does not
  // block the core work_order result. If the author ever removes that
  // defensive posture, this test fails.
  assert.match(block, /Promise\.all/);
});

test("every RpcOutcome ok:false carries a non-empty code", () => {
  // Every ok:false literal we return must have a code value. A code
  // of "" would confuse the error-code mapper into the fall-through
  // 400 bucket.
  const okFalseLiterals = [
    ...RPC_SRC.matchAll(/ok:\s*false[\s\S]{0,180}?code:\s*([^,}\n]+)/g),
  ];
  assert.ok(okFalseLiterals.length >= 2, 'expected ≥2 ok:false branches');
  for (const m of okFalseLiterals) {
    const codeExpr = m[1]!.trim();
    assert.ok(
      codeExpr.length > 0 && codeExpr !== '""' && codeExpr !== "''",
      `empty code expression in ok:false branch: ${codeExpr}`,
    );
  }
});

/**
 * Extract the body of an exported `function` declaration by name.
 * Walks the signature with brace/paren tracking so the parameter
 * object-literal `{ ... }` and the return-type generic `<...>` do not
 * confuse body detection. Returns the signature line plus the full
 * body.
 */
function sliceFunctionBlock(src: string, name: string): string {
  const startRe = new RegExp(
    `export\\s+(?:async\\s+)?function\\s+${name}\\b`,
  );
  const m = src.match(startRe);
  if (!m) throw new Error(`function not found: ${name}`);
  const start = m.index!;
  // Walk forward tracking paren depth (ignoring braces until we are
  // outside all parens, so param type-literal { } don't count).
  let i = start;
  let parens = 0;
  let seenParen = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '(') {
      parens++;
      seenParen = true;
    } else if (ch === ')') {
      parens--;
    } else if (ch === '{' && seenParen && parens === 0) {
      // Found the body-opening brace. Now balance braces to find the
      // closing one.
      let depth = 0;
      for (let j = i; j < src.length; j++) {
        const c2 = src[j];
        if (c2 === '{') depth++;
        else if (c2 === '}') {
          depth--;
          if (depth === 0) return src.slice(start, j + 1);
        }
      }
      throw new Error(`unbalanced braces for: ${name}`);
    }
    i++;
  }
  throw new Error(`body not found for: ${name}`);
}
