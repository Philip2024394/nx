/**
 * Source-level contract spec for `src/lib/hire/create-enquiry.ts`.
 *
 * Same posture as `rpc.test.ts`: the module is `server-only` + relies
 * on the `@/` path alias, so we assert the authored contract from the
 * source text rather than dynamically importing. This gives us a
 * strong regression guard at `npm test` without needing Supabase bound.
 *
 * Invariants verified here (Stage D · Priority 2):
 *   • The wrapper forwards all SIX customer_* scope params into the
 *     create_hire_enquiry RPC call. Dropping any one of them would mint
 *     a half-populated enquiry row and later cause accept to refuse
 *     with missing_scope_snapshot.
 *   • The wrapper returns `supabase_not_bound` / 503 when the admin
 *     client cannot be minted.
 *   • The wrapper rejects self-enquiry + empty-first-message early.
 *   • The wrapper is `server-only` and does not leak the service-role
 *     client into non-server code.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = readFileSync(
  resolve(process.cwd(), 'src/lib/hire/create-enquiry.ts'),
  'utf8',
);

test("create-enquiry.ts is a 'server-only' module", () => {
  assert.match(SRC, /import\s+["']server-only["']/);
});

test("createHireEnquiry calls create_hire_enquiry RPC", () => {
  assert.match(SRC, /c(?:lient)?\.rpc\(\s*["']create_hire_enquiry["']/);
});

test("createHireEnquiry forwards all six customer_* scope params", () => {
  // Pins the Stage D Priority 2 contract. A regression that drops ANY
  // of these would persist a partial snapshot and later cause accept
  // to refuse with missing_scope_snapshot.
  const expectedBindings: Array<[string, string]> = [
    ['p_customer_scope_description', 'input.scope.scopeDescription'],
    ['p_customer_deliverables', 'input.scope.deliverables'],
    ['p_customer_price_minor', 'input.scope.priceMinor'],
    ['p_customer_currency', 'input.scope.currency'],
    ['p_customer_deadline_at', 'input.scope.deadlineAtISO'],
    ['p_customer_milestones', 'input.scope.milestones'],
  ];
  for (const [rpcParam, tsExpr] of expectedBindings) {
    const re = new RegExp(
      `${rpcParam.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}:\\s*${tsExpr.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`,
    );
    assert.match(
      SRC,
      re,
      `createHireEnquiry missing binding: ${rpcParam} ← ${tsExpr}`,
    );
  }
});

test("createHireEnquiry forwards the original (pre-scope) six params unchanged", () => {
  // The scope extension must not have accidentally removed the original
  // identity + product + request params.
  const bindings: Array<[string, string]> = [
    ['p_customer_user_id', 'input.customerUserId'],
    ['p_creator_user_id', 'input.creatorUserId'],
    ['p_product_id', 'input.productId'],
    ['p_variant_id', 'input.variantId'],
    ['p_client_request_id', 'input.clientRequestId'],
    ['p_first_message_body', 'input.firstMessageBody'],
  ];
  for (const [rpcParam, tsExpr] of bindings) {
    const re = new RegExp(`${rpcParam}:\\s*${tsExpr.replace(/\./g, '\\.')}`);
    assert.match(SRC, re, `createHireEnquiry missing binding: ${rpcParam}`);
  }
});

test("createHireEnquiry returns supabase_not_bound/503 when admin client is null", () => {
  assert.match(SRC, /adminOrNull\(\)/);
  assert.match(SRC, /code:\s*["']supabase_not_bound["']/);
});

test("createHireEnquiry rejects self-enquiry + empty first-message early", () => {
  // Defence-in-depth: the route also gates on these, and the RPC also
  // raises self_enquiry_forbidden. Three independent guards for one
  // of the most sensitive conditions is intentional.
  assert.match(SRC, /customerUserId === input\.creatorUserId/);
  assert.match(SRC, /code:\s*["']self_enquiry_forbidden["']/);
  assert.match(SRC, /firstMessageBody\.length === 0/);
  assert.match(SRC, /code:\s*["']empty_first_message["']/);
});

test("createHireEnquiry never forwards a product price from the caller", () => {
  // Owner-sealed rule: indicative pricing is loaded from the product
  // row inside the RPC. A caller must never be able to supply
  // product-price fields.
  for (const forbidden of [
    'p_indicative_price',
    'p_product_price',
    'input.indicativePrice',
    'input.productPrice',
  ]) {
    assert.ok(
      !SRC.includes(forbidden),
      `createHireEnquiry leaks forbidden field: ${forbidden}`,
    );
  }
});
