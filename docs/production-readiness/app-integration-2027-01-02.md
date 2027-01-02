# NX app integration testing against sandbox — 2027-01-02

## Verdict: PARTIAL — blocked by code design, not by test effort

The sandbox DB-layer has already been exercised by `scripts/sandbox-smoke-local.mjs` (6/6 DB CRUD + 4/4 storage bucket round-trip, see `docs/sandbox-proof-of-operation-2027-01-02.md`). Extending that proof to "NX app talking to the sandbox via HTTP" hit two architectural blockers that are findings in their own right.

## Finding D-APP-1 — App cannot be pointed at the local Docker sandbox

`src/lib/supabase/env.ts:48`:

```ts
const match = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
if (!match || match[1]?.toLowerCase() !== projectRef.toLowerCase()) {
  throw new Error('supabase_env_project_ref_mismatch');
}
```

The URL regex rejects:
- Any non-HTTPS scheme (blocks `http://127.0.0.1:54321`)
- Any host that is not `<ref>.supabase.co` (blocks the synthetic `nx-local-sandbox` marker)
- Any port number in the URL

There is no env-var escape hatch, no NODE_ENV=test bypass, no loopback exemption. The check is by design — `env.ts` docstring at line 4 says "If the URL in NEX_SUPABASE_URL does not match NEX_SUPABASE_PROJECT_REF, we throw rather than quietly talking to the wrong project." This is the correct prod-safety posture, but it also means the NX Next.js runtime cannot serve requests against the local Docker sandbox without a code change.

**Consequence:** The 26 route handlers that import `@/lib/server/supabase-admin` (HQ, Vault, billing, entitlements, error logger) cannot be integration-tested against the sandbox in its current form.

**Remediation options (owner decision):**
1. Add a sandbox-mode opt-in to `env.ts` (e.g. `NEX_SUPABASE_ALLOW_LOOPBACK=1` gated on `NODE_ENV !== 'production'`). Narrow scope change; preserves prod-time guardrail.
2. Stand up a cloud Supabase test project. Reintroduces the "second project ref" risk that the sealed-2026-12-26 canonical-ref rule exists to prevent.
3. Accept this gap and rely on (a) sandbox-smoke-local.mjs for DB-layer proof and (b) prod-time smoke tests after launch. This is the current implicit posture.

## Finding D-APP-2 — App runtime persistence is still the JSON file store, not Supabase

`src/lib/data/store.ts:1-11`:

```ts
/**
 * NEX data store — in-process + JSON file persistence for development.
 * ...
 * When the Supabase gate is cleared (canonical ref verified per nexapp
 * governance), swap this file for a Supabase-backed implementation with
 * the same signatures. ...
 * Migration files live in /migrations for local review only — they are
 * not applied to any live database by this code.
 */
```

Grep confirms it: outside three specific areas (HQ admin, Vault, billing/entitlements), the NX application writes to a JSON file, not to Supabase. `store.ts` backs users, sessions, conversations, messages, products, baskets, statuses, link pages, quote requests — i.e. the majority of the user-facing surface.

**Consequence:** Even if the env.ts blocker were removed and the app was pointed at the sandbox, the sandbox `users` / `conversations` / `products` / etc. tables would remain empty during normal app operation. The app would write to `.data/store.json` as usual, and the migration-0001-verified DB schema would have no live writers.

**This is the single largest production-readiness gap in the current session's findings.** The sandbox proof-of-operation demonstrates the DB schema is self-consistent; it does not demonstrate that the NX application uses it.

**Remediation options (owner decision):**
1. Swap `store.ts` to a Supabase-backed implementation. Large workstream; requires per-function correctness proofs; only makes sense once D-APP-1 is resolved and the target project is sealed.
2. Launch with JSON-file persistence as the persistent runtime. Supabase schema stays dormant — the 12 prod-legacy tables remain the only live DB surface. Migrations 0001–0060 would NOT be applied.
3. Launch with a hybrid: some surfaces (HQ, Vault, billing) on Supabase (as today); the rest on JSON. This is the de-facto state, but it has never been owner-sealed as the launch posture.

## What WAS verified in this session

Even without running the Next.js dev server against the sandbox, several architectural facts are now established:

1. **DB-layer integration works** — `sandbox-smoke-local.mjs` passes 6/6 DB CRUD (users, sessions, conversations, messages, products, vault_items) + 4/4 storage bucket CRUD. Artefacts at `docs/artefacts/sandbox-smoke-*.json`.
2. **RLS policies function correctly** — see `docs/production-readiness/rls-verification-2027-01-02.md` (71/71 pass).
3. **`current_nex_user_id()` session-GUC plumbing behaves as the policies expect** — same verification file.
4. **Storage bucket configuration is consistent with app expectations** — 4 buckets (`vault-media`, `work-order-evidence`, `images`, `link-page-library`).
5. **The grant model matches the one-server-actor assumption** — every NX table denies `anon` and `authenticated` roles; service_role is the only client. This aligns with the app's Supabase admin client (which carries service_role) being the only caller.

## What was NOT verified

- **End-to-end HTTP → app → sandbox writes.** No code path observed on the wire.
- **HQ customer account creation via the HQ UI.** Requires the app running.
- **Vault PIN setup + photo upload via the app.** Requires the app running.
- **Billing portal + entitlement grant via Stripe webhook simulation.** Requires the app running.
- **Chat RPCs invoked by the app.** The RPCs themselves were verified in RPC security review (§31); whether the Next.js routes build the correct arguments has not been exercised.
- **Real-user RLS under a Supabase Auth JWT.** All identity paths in current NX use service_role; the JWT-based auth model is documented as a future workstream.

## Sealed stops

- No prod operation; no deploy; no commit.
- `src/lib/supabase/env.ts` was NOT modified. The D-APP-1 remediation is an owner decision, not an autonomous change.
- `src/lib/data/store.ts` was NOT modified. The D-APP-2 remediation is a multi-month workstream.
