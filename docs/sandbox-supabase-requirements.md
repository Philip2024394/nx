# NX Sandbox — Supabase project requirements

**Status:** Awaiting owner approval. Nothing below is provisioned. No migration, no credential, no bucket has been created. This document is a pre-work specification for the owner to approve, adjust or reject.

**Scope:** Path B of the release freeze directive (2026-12-28). Establish an isolated Supabase sandbox so adapter work and release acceptance testing have a real database to run against. All production boundaries remain closed.

**Non-goals:** This sandbox is NOT a path to production. It does not share credentials with, back onto, or accept writes from `yhjbhovxzjpfsdktqenb` (canonical NX). Data in the sandbox is throwaway.

---

## 1. Approved vs forbidden project refs

| Ref | Allowed for sandbox? | Reason |
|---|---|---|
| `yhjbhovxzjpfsdktqenb` | **No** | Canonical NX production — sealed 2026-12-26 (`D:/nx/CLAUDE.md § 8`). Must not be used for testing. |
| `ijvqdvsvwtwxzcqmoqit` | **No** | Sealed nexapp production. Different repo; cross-use forbidden. |
| `kdstoyyeygcopkogqsyv` | **No** | nexapp sandbox; nexapp-only per memory. |
| `msdonkkechxzgagyguoe` | **No** | Permanently blacklisted legacy. |
| Any **new** free-tier Supabase project created for this purpose | **Yes, with owner approval** | Isolated from the four above. Owner provisions, owner names the ref. |
| An **existing** non-production project the owner already controls | **Yes, with owner approval** | Owner must confirm it is not shared with another product and is acceptable as a scratch surface. |

**Decision for owner:** provision a new free-tier project, or nominate an existing non-production ref you already control.

---

## 2. Required project characteristics

- **Region:** Same geographic region as canonical NX (`yhjbhovxzjpfsdktqenb` currently). Suggested: `eu-west-2` (London) or whichever region canonical uses. Matching the region keeps timing/latency behaviour comparable so acceptance evidence is representative.
- **Tier:** Free tier is sufficient. The sandbox stores throwaway data; no retention or scale guarantees needed.
- **Auth:** Email provider enabled; magic-link / OTP optional. NX does not currently use Supabase Auth for public sessions, but the HQ account-lifecycle tests exercise Supabase-managed user rows.
- **Storage:** Required (buckets listed in §5).
- **RLS:** Must be enabled. The lockdown migration (`0006_rls_lockdown.sql`) assumes it is on. A sandbox without RLS would silently pass tests that the production project would fail.
- **Point-in-time recovery:** Not required.

---

## 3. Schema requirements — 39 forward migrations

The sandbox must receive the full migration series in strict numeric order. The series is 39 forward migrations plus 9 rollback counterparts (used only for structural teardown during re-seed cycles, not routinely).

**Numbering gap:** 0035–0039 are intentionally unused. Do not invent migrations to fill them; they were reserved during HQ workstream planning.

**Full list, in required order:**

```
0001_init
0002_status
0003_vault
0004_universal_billing
0005_door_knocker_campaigns
0006_rls_lockdown            ← RLS must already be enabled before this applies
0007_error_log
0008_hq_and_analytics
0009_account_preferences
0010_products
0011_products_create_cap_gate
0012_link_pages
0013_live_feed
0014_product_kind_and_message_discriminator
0015_hire_enquiries
0016_rpc_create_hire_enquiry
0017_chat_transactional
0018_claim_identity
0019_quote_requests
0020_work_orders
0021_rpc_work_orders
0022_rls_hire_and_work_orders
0023_work_order_evidence_storage   ← creates storage buckets; see §5
0024_link_page_backgrounds         ← creates storage buckets; see §5
0025_rpc_decline_hire_enquiry
0026_project_reviews
0027_rpc_project_reviews
0028_hire_enquiry_scope_snapshot
0029_rpc_accept_hire_enquiry
0030_rpc_create_hire_enquiry_scope
0031_link_page_location
0032_link_page_location_parking
0033_support_requests
0034_link_page_video_backgrounds   ← creates storage buckets; see §5
0040_hq_managed_accounts
0041_hq_operations_ledger
0042_hq_send_as_managed
0043_chat_plane_rpcs
0044_privilege_hardening
```

**Dependencies at a glance:**
- `0006_rls_lockdown` must apply after `0001–0005` (locks down tables those create).
- `0016`, `0021`, `0025`, `0027`, `0029`, `0030`, `0042`, `0043` are RPC definitions and must follow the tables they operate on (`0015_hire_enquiries`, `0020_work_orders`, `0026_project_reviews`, `0040_hq_managed_accounts`, `0017_chat_transactional`).
- `0022_rls_hire_and_work_orders` requires `0020_work_orders` and `0015_hire_enquiries` present.
- `0044_privilege_hardening` must run last; it revokes broad grants and must apply after all RPCs exist.

**Verification before apply (I will run these before touching the sandbox):**
1. `SELECT current_database(), inet_server_addr()` — confirm the connection points at the approved sandbox, not canonical.
2. `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'` — confirm the schema is empty (or a known prior sandbox state), not a populated production.
3. Confirm `NEX_SUPABASE_PROJECT_REF` env matches the URL host **and** matches the ref the owner approved in §1.
4. Only then apply migrations in order, pausing after each to record `ok | fail | skipped` in a session log.

---

## 4. Credentials — how they are stored and used

To keep sandbox and canonical credentials unambiguous, the sandbox will use a distinct env var namespace. Canonical `NEX_SUPABASE_*` vars remain untouched.

**New sandbox-only env vars** (proposed names — owner may rename):

```
NEX_SUPABASE_SANDBOX_URL=https://<approved-ref>.supabase.co
NEX_SUPABASE_SANDBOX_PROJECT_REF=<approved-ref>
NEX_SUPABASE_SANDBOX_ANON_KEY=<sandbox anon>
NEX_SUPABASE_SANDBOX_SERVICE_ROLE=<sandbox service role>
```

**Rules I will follow:**
- Sandbox credentials live only in `.env.local` (git-ignored) or an equivalent local file. Never checked in. Never logged.
- No production `NEX_SUPABASE_*` values are copied, derived from, or substituted by sandbox values.
- A new preflight mode (`NEX_SUPABASE_PROFILE=sandbox`) will accept the sandbox ref while still rejecting all four banned refs. Default profile remains `canonical` and still rejects anything but `yhjbhovxzjpfsdktqenb`.
- The admin client will read whichever profile is active; it cannot mix.

**Decision for owner:** confirm you are comfortable with these env var names, or supply alternatives. Confirm the sandbox credentials will be delivered to me via a secure channel of your choosing (not committed, not emailed in plaintext).

---

## 5. Storage buckets

Three migrations create storage buckets or expect them to exist:

| Migration | Bucket purpose | Access model in production |
|---|---|---|
| `0023_work_order_evidence_storage` | Work-order evidence photos | Private; signed-URL read |
| `0024_link_page_backgrounds` | Link Page background library (nex-owned catalogue) + per-user uploads | Public read for library, signed URL for uploads |
| `0034_link_page_video_backgrounds` | Pro-tier video backgrounds | Private; signed URL + probe pipeline |

The sandbox will mirror these bucket definitions exactly (public/private, path prefixes, MIME policies). The sandbox library bucket will be **empty** — I will not copy the 97 production catalogue assets into it. Tests will use throwaway synthetic assets.

---

## 6. Testing surface — what the sandbox will exercise

Adapter completion and acceptance testing will cover:

| Domain | Source file(s) | Persistence target in sandbox |
|---|---|---|
| Users, sessions, contacts, messages, conversations, products, basket, statuses, quotes, abuse reports | `src/lib/data/store.ts` (currently fs, no adapter) | Postgres tables created by `0001–0019` |
| Link Pages | `src/lib/link-page/store.ts` (fs; Supabase branch throws) | `0012_link_pages` + `0024`/`0031`/`0032`/`0034` |
| Live feed | `src/lib/live/store.ts` (pure fs) | `0013_live_feed` |
| Live sponsorship | `src/lib/live/sponsorship/store/persistence.ts` (pure fs) | `0013_live_feed` extensions |
| Hire enquiries | `src/lib/hire/rpc.ts` (already Supabase RPC) | `0015`, `0016`, `0025`, `0028`, `0029`, `0030` |
| HQ accounts + operations | HQ adapter (already Supabase via DI) | `0040`–`0043` |
| Support requests | `src/lib/support/store-supabase.ts` (built, gated OFF) | `0033_support_requests` |
| Media uploads | Link Page backgrounds, HQ avatars, work-order evidence | Buckets in §5 |

**What acceptance will actually test** (not code inspection — real round-trips):
1. Adapter writes a row, independent read returns it.
2. Two concurrent writes for the same owner don't corrupt state (last-write-wins where that's the rule; ordered journal where that's the rule).
3. Cross-user read with a different session is refused by RLS (the request must not be refused only by route-handler check; if RLS is removed in a hypothetical, the row must still not leak).
4. Server process restarts mid-session — next request still reads the row.
5. Media upload → storage → signed URL → browser fetch 200s.
6. Each Stripe-gated SKU explicitly disabled remains unavailable at the API boundary even if someone edits the catalogue client-side.

---

## 7. What Claude will NOT do with the sandbox

- Will not share any sandbox credential with canonical env, nexapp env, or any other project.
- Will not apply any migration to canonical in the course of sandbox work.
- Will not run destructive commands on canonical (no truncate, no drop, no RLS disable).
- Will not deploy from sandbox to Cloudflare. Hosting work remains a separate owner gate.
- Will not commit sandbox-specific env fragments. Will not push to `origin`.
- Will not promote any sandbox-derived state to canonical. Separation is one-way: canonical is read-only during sandbox work; sandbox never writes to canonical.
- Will not substitute another project if sandbox provisioning is delayed. I will wait.

---

## 8. Provisioning options for owner

The owner chooses one of these:

**Option A — Create a new free-tier Supabase project.**
- Owner creates it under their own Supabase organisation.
- Owner names it (suggestion: `nx-sandbox` or similar).
- Owner enables Auth email, Storage, and confirms RLS is on by default (it is).
- Owner delivers the four credentials in §4 to me via their chosen secure channel.
- Fastest path. Clear isolation. Zero carry-over risk.

**Option B — Nominate an existing non-production project.**
- Owner confirms the project is not shared with another product.
- Owner confirms they are comfortable with its schema being wiped and reseeded with the 39-migration series.
- Owner delivers credentials.
- Faster than Option A only if such a project already exists and is actually unused.

**Option C — Defer sandbox provisioning, approve a different path.**
- E.g. "proceed with mock-only adapter completion and accept that the release report will say 'acceptance not performed against real DB'". This was Path A, which the owner has already rejected on 2026-12-28, so it is listed only for completeness.

---

## 9. Preflight extension required before sandbox use

`scripts/preflight-env.ts` currently rejects any Supabase ref that is not `yhjbhovxzjpfsdktqenb`. Before I can point NX at an approved sandbox, the preflight must be extended so that:

- When `NEX_SUPABASE_PROFILE=sandbox`, the required URL/project-ref pair is the sandbox ref (supplied via env), and the four banned refs are still rejected.
- When unset or set to `canonical`, behaviour is unchanged (still requires `yhjbhovxzjpfsdktqenb`).
- Live Stripe gate is unchanged.

This is a small, contained change inside the preflight module and the env loader. I will do it as the first adapter-work task after the owner approves the sandbox provisioning. It will not touch canonical behaviour.

---

## 10. What happens once the sandbox is approved

In order, with no gaps:

1. Extend preflight + env loader for the sandbox profile (local-only, no commit).
2. Verify sandbox identity with the three checks in §3 before any apply.
3. Apply migrations 0001 → 0044 in order, logging result per migration.
4. Run the existing wired test suite against the sandbox (currently 682 tests from the `test` script; 42 unwired test files inventoried separately).
5. Build Supabase adapters for the five uncovered domains:
   - `src/lib/data/store.ts` (largest — 10 domains in one file)
   - `src/lib/link-page/store.ts` (replace the throwing branch)
   - `src/lib/live/store.ts`
   - `src/lib/live/sponsorship/store/persistence.ts`
   - Flip `NX_SUPABASE_SUPPORT_STORE=1` for the pre-built support adapter
6. Acceptance test against the sandbox — the six round-trip tests in §6.
7. Disable `business_eur_monthly` and `translator_monthly` in `src/lib/billing/catalog.ts` (the two SKUs currently `available: true`) for the free-launch scope.
8. Produce the final consolidated release report with a verdict: **READY FOR LIMITED FREE LAUNCH** or **NOT READY**, listing exactly which items were runtime-verified against the sandbox and which were not.

**Nothing in step 1–8 crosses a production boundary.** Deploy, commit, push, canonical migration apply, credential changes, and live Stripe remain owner gates.

---

## 11. Items for owner decision in this document

Summarised so you can answer in one message:

1. **Provisioning path** — Option A (new project), Option B (nominated existing), or other?
2. **Env var names** — accept the `NEX_SUPABASE_SANDBOX_*` naming in §4, or prefer different names?
3. **Credential delivery channel** — how would you like to pass the four sandbox credentials to this session?
4. **Region** — accept "same region as canonical" (§2), or specify another?
5. **Scope sanity check** — accept the testing-surface list in §6, or carve any domain out?

Once those five are answered and the credentials are in place, no further owner approvals are needed to complete the eight-step plan in §10. I will stop and report at the production boundaries listed in §7.
