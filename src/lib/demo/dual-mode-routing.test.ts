/**
 * Dual-mode routing predicate tests.
 *
 * Owner-sealed rule (2026-12-26): a real server-backed Hire enquiry
 * MUST NEVER silently fall back to the local demo state on 503,
 * network error or non-2xx response. The predicate that decides
 * "demo vs. real" is small and pure; this spec pins it so a careless
 * refactor cannot invert the decision.
 *
 * The predicate as it appears in the two call-sites:
 *
 *   • LeaveReviewForm (CreatorTrustPanel.tsx ~L431):
 *       const localDemoMatch = findHireConversationByProjectCode(code);
 *       const isDemoProject =
 *         localDemoMatch !== null && !localDemoMatch.hireEnquiryId;
 *     → demo only when there IS a local match AND it carries NO
 *       hireEnquiryId. Any other combination → real-project path.
 *
 *   • ChatDemoClient handleAccept / handleCancel (~L327, L421):
 *       if (!descriptor.hireEnquiryId) { .. demo-only path .. }
 *       else                            { .. server path    .. }
 *     → demo only when the descriptor is in-memory with no
 *       hireEnquiryId. A descriptor WITH a hireEnquiryId is real and
 *       the server is authoritative.
 *
 * Both call-sites reduce to the same rule:
 *
 *   hireEnquiryId PRESENT → REAL project → server authoritative,
 *     no local fallback on failure of any kind.
 *   hireEnquiryId ABSENT → DEMO project → local path only.
 *
 * This test file owns that rule.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HireConversation } from './conversation-types.ts';

/**
 * The owner-sealed decision rule, expressed as a pure predicate
 * detached from the call sites. If the call sites drift, the tests
 * below will either (a) still pass but no longer match reality
 * (caught by grep-level contract tests below), or (b) fail because
 * the shared semantic has changed.
 */
function isDemoProject(localMatch: HireConversation | null): boolean {
  return localMatch !== null && !localMatch.hireEnquiryId;
}

function isDemoDescriptor(descriptor: {
  hireEnquiryId?: string;
}): boolean {
  return !descriptor.hireEnquiryId;
}

test('review path: no local match → real project (server authoritative)', () => {
  assert.equal(isDemoProject(null), false);
});

test('review path: local match without hireEnquiryId → demo project', () => {
  const match = { hireEnquiryId: undefined } as unknown as HireConversation;
  assert.equal(isDemoProject(match), true);
});

test('review path: local match WITH hireEnquiryId → real project', () => {
  // This is the critical invariant: even though a local descriptor
  // exists, the presence of a hireEnquiryId makes the server the
  // single source of truth. A regression that treats this as demo
  // would allow a 503 on review-submit to silently "succeed" locally.
  const match = {
    hireEnquiryId: 'a1b2c3d4-e5f6-4789-8abc-def012345678',
  } as unknown as HireConversation;
  assert.equal(isDemoProject(match), false);
});

test('review path: empty-string hireEnquiryId counts as absent → demo', () => {
  // Boundary case. If an older descriptor serialised an empty string
  // instead of undefined, !"" is true, so the predicate treats it as
  // demo. We pin that behaviour so a future change that falsy-checks
  // differently (e.g. hireEnquiryId == null) can't silently flip it.
  const match = { hireEnquiryId: '' } as unknown as HireConversation;
  assert.equal(isDemoProject(match), true);
});

test('accept/cancel path: descriptor without hireEnquiryId → demo', () => {
  assert.equal(isDemoDescriptor({}), true);
});

test('accept/cancel path: descriptor with hireEnquiryId → real', () => {
  assert.equal(
    isDemoDescriptor({ hireEnquiryId: 'a1b2c3d4-e5f6-4789-8abc-def012345678' }),
    false,
  );
});

test('safety property: real + server-failure must NEVER produce a demo success', () => {
  // This is the owner-sealed rule, re-stated as a quantified
  // boolean property: for every (hasLocalMatch, hireEnquiryIdPresent)
  // combination, the decision "treat as demo" is only true when the
  // descriptor is purely local. Enumerate the four combinations.
  const cases: Array<{
    localMatch: HireConversation | null;
    expectDemo: boolean;
    label: string;
  }> = [
    { localMatch: null, expectDemo: false, label: 'no-local / server-only' },
    {
      localMatch: {
        hireEnquiryId: undefined,
      } as unknown as HireConversation,
      expectDemo: true,
      label: 'local-only / no-hireEnquiryId',
    },
    {
      localMatch: {
        hireEnquiryId: 'a1b2c3d4-e5f6-4789-8abc-def012345678',
      } as unknown as HireConversation,
      expectDemo: false,
      label: 'local-mirror-of-server',
    },
  ];
  for (const c of cases) {
    assert.equal(
      isDemoProject(c.localMatch),
      c.expectDemo,
      `routing decision wrong for case: ${c.label}`,
    );
  }
});

// ────────────────────────────────────────────────────────────────────
// Call-site contract — the predicate above must match what the code
// in CreatorTrustPanel.tsx and ChatDemoClient.tsx actually does.
// We grep the source so a refactor that drifts from this spec is
// caught at test time.
// ────────────────────────────────────────────────────────────────────

test('CreatorTrustPanel review path still uses the sealed predicate', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const src = readFileSync(
    resolve(process.cwd(), 'src/components/demo/CreatorTrustPanel.tsx'),
    'utf8',
  );
  // The literal predicate line (whitespace-tolerant).
  assert.match(
    src,
    /isDemoProject\s*=\s*\n?\s*localDemoMatch\s*!==\s*null\s*&&\s*!\s*localDemoMatch\.hireEnquiryId/,
    'CreatorTrustPanel.tsx no longer uses the sealed demo-vs-real predicate',
  );
});

test('ChatDemoClient accept + cancel still gate on descriptor.hireEnquiryId', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const src = readFileSync(
    resolve(
      process.cwd(),
      'src/app/demo/chat/[conversationId]/ChatDemoClient.tsx',
    ),
    'utf8',
  );
  // The handleAccept gate.
  assert.ok(
    /if\s*\(\s*!\s*descriptor\.hireEnquiryId\s*\)\s*{\s*\n?[\s\S]{0,200}acceptHireProject/.test(
      src,
    ),
    'ChatDemoClient handleAccept no longer gates demo path on descriptor.hireEnquiryId',
  );
  // The handleCancel gate.
  assert.ok(
    /if\s*\(\s*!\s*descriptor\.hireEnquiryId\s*\)\s*{\s*\n?[\s\S]{0,200}cancelHireProject/.test(
      src,
    ),
    'ChatDemoClient handleCancel no longer gates demo path on descriptor.hireEnquiryId',
  );
});

test('ChatDemoClient server-failure path does NOT fall back to local success', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const src = readFileSync(
    resolve(
      process.cwd(),
      'src/app/demo/chat/[conversationId]/ChatDemoClient.tsx',
    ),
    'utf8',
  );
  // When the server path is taken (descriptor.hireEnquiryId present),
  // a non-ok response must call setDecisionError and `return`, never
  // `acceptHireProject` / `cancelHireProject`. We assert the explicit
  // return-on-failure pattern is present.
  assert.match(
    src,
    /setDecisionError\(describeDecisionError\('accept'[\s\S]{0,80}return;/,
  );
  assert.match(
    src,
    /setDecisionError\(describeDecisionError\('cancel'[\s\S]{0,80}return;/,
  );
});
