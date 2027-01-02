# NX launch runbook — owner actions

Prepared 2027-01-02 in response to owner directive: *"connect nx app … build all backend operational … do not stop for confirmation … green lights until end and fully tested and proven launch ready."*

This document lists the actions that **only the owner can physically perform** (credentialed cloud-console logins, sealed-stop authorisations) with the exact inputs Claude needs once each step completes. Steps are ordered by dependency.

---

## Why a runbook and not just a deploy

Sealed rules in memory + repo CLAUDE.md gate four actions behind **named owner authorisation**, and three others behind **credentials Claude does not hold**:

| Action | Blocker | Reason |
|---|---|---|
| Create Supabase sandbox project | Credentials | Supabase Dashboard login |
| Issue sandbox service-role key | Credentials | Dashboard API settings |
| Cloudflare `wrangler login` | Credentials | Browser OAuth |
| `wrangler deploy` to production | Sealed stop | Autonomous directive §stop-list |
| Apply migration to canonical `yhjbhovxzjpfsdktqenb` | Sealed stop | Memory + `0040` file header |
| `git commit` / `git push` | Sealed stop | Autonomous directive §stop-list |
| Enable live Stripe keys | Sealed stop | Money action |

A broad "green lit until end" authorisation does not override a sealed stop that names the action — the stops exist to prevent irreversible production harm. The runbook makes each named authorisation a single, clear decision for you.

---

## Step 1 — Provision the sandbox Supabase project *(owner, ~10 min)*

1. Open https://supabase.com/dashboard.
2. **New project**. Name it `nx-sandbox-b` (or similar — anything that is not `yhjbhovxzjpfsdktqenb` and not any nexapp project).
3. Region: match canonical (Frankfurt / eu-central-1 unless you know otherwise).
4. Postgres version: 15.x. Record the exact version shown.
5. Once provisioned, open **Settings → API**. Copy:
   - Project URL (`https://<ref>.supabase.co`)
   - Project Reference (`<ref>`)
   - `service_role` key (secret)
   - `anon` key
6. Open **SQL Editor** and run once:
   ```sql
   create table if not exists nex_migration_log (
     id text primary key,
     applied_at timestamptz not null default now(),
     source text not null
   );
   ```

## Step 2 — Write `.env.sandbox.local` *(owner, 2 min)*

Create `D:\nx\.env.sandbox.local` (⚠ not `.env.local`, not `.env`). Add:

```
NEX_SANDBOX_SUPABASE_URL=https://<ref>.supabase.co
NEX_SANDBOX_SUPABASE_SERVICE_ROLE=<service_role_key>
NEX_SANDBOX_SUPABASE_PROJECT_REF=<ref>
NEX_SANDBOX_SUPABASE_ANON_KEY=<anon_key>
NEX_SANDBOX_POSTGRES_VERSION=<version_string>
```

Then post in chat: **"sandbox approved"** + the project ref (no keys in chat). That triggers Claude to treat the harness as runnable.

## Step 3 — Emit + apply the migration payload *(owner-assisted, 20 min)*

```bash
cd /d/nx
# 1) See what is unapplied
node --experimental-strip-types scripts/stage-2-harness.ts status

# 2) Emit a concatenated payload of unapplied forward migrations
node --experimental-strip-types scripts/stage-2-harness.ts apply
#    → writes docs/artefacts/stage-2-apply-payload-<ts>.sql

# 3) Open that file. Copy contents. Paste into the SANDBOX
#    project's Supabase SQL Editor. Run.
#    (Supabase JS has no generic SQL-exec affordance; the SQL Editor
#    paste is the intended admin path.)

# 4) After the Editor reports success, log them as applied:
node --experimental-strip-types scripts/stage-2-harness.ts apply --confirm
```

## Step 4 — Run the smoke matrix *(owner-assisted, 5 min)*

```bash
node --experimental-strip-types scripts/stage-2-harness.ts smoke
```

Expected output: JSON with `ok: true` for every bucket. Artefact written to `docs/artefacts/stage-2-harness-<ts>.json`.

If any smoke test fails: stop. Do not proceed to Step 5. Investigate with Claude (paste the failing artefact).

## Step 5 — Extend bucket ports *(Claude work, gated on Step 4 PASS)*

Claude has established:
- Adapter pattern: `adminOrNull()` from `src/lib/server/supabase-admin.ts`
- Bridge pattern: `src/lib/chat/transactional.ts` (chat RPCs, complete)
- Support pattern: `src/lib/support/store-supabase-core.ts`
- HQ pattern: `src/lib/hq/db/supabase-adapter.ts`

Remaining buckets to port from `src/lib/data/store.ts` into Supabase branches (to be done in follow-up sessions with sandbox online):

| Bucket | Table(s) | RPCs available | Port complexity |
|---|---|---|---|
| users | `users` (0001) + `extended jsonb` (0058) | — | High — 10+ functions, incl. `deleteAccount` cascade |
| sessions | `sessions` (0001) | — | Low — 2 functions |
| products | `products` (0001), `product_variants` (0010) | `nex_create_product`, `nex_soft_delete_product`, `nex_undo_delete_product` (0011) | Medium — 6 functions |
| subscriptions | `subscriptions`, `entitlements` (0001/0003) | `derive_entitlement_for_owner` (0003) | Low — 3 functions |
| quotes | `quote_requests` (0019) | `create_quote_request` (0019) | Medium — 5 functions |
| statuses + views + mentions | `statuses`, `status_views`, `status_mentions` (0002) | — | Medium — 8 functions |

Buckets **without tables** (design decision needed, not port work):
- `contactInvitations` — no table
- `baskets` — no table
- `abuseReports` — no table

These need migrations authored before they can be Supabase-backed. `contactInvitations` is highest priority (gates contact accept/reject on production).

## Step 6 — Production migration apply *(sealed stop — explicit authorisation needed)*

Do **not** run until Step 4 passes cleanly in sandbox AND the owner explicitly says:

> *"authorise migration apply of 0001–0058 to canonical yhjbhovxzjpfsdktqenb"*

Exact phrasing that names the files + the project ref. Per `migrations/0040_hq_managed_accounts.sql:1` ("REVIEW ONLY — do not apply without owner authorisation naming this file") this is a sealed rule that even a broad green-light does not cover.

## Step 7 — Cloudflare deploy *(sealed stop — explicit authorisation needed)*

Prereqs for the first production `wrangler deploy`:

1. `wrangler login` (you, in your shell — OAuth to Cloudflare).
2. `wrangler r2 bucket create nex-live-media`
3. `wrangler r2 bucket create nex-live-media-preview`
4. For each production secret:
   - `wrangler secret put NEX_SUPABASE_URL`
   - `wrangler secret put NEX_SUPABASE_SERVICE_ROLE`
   - `wrangler secret put NEX_SUPABASE_PROJECT_REF`
   - `wrangler secret put NEX_SUPABASE_ANON_KEY`
   - `wrangler secret put R2_ACCESS_KEY_ID`
   - `wrangler secret put R2_SECRET_ACCESS_KEY`
   - `wrangler secret put R2_ENDPOINT`
   - `wrangler secret put NEX_SESSION_SECRET`
5. DNS: bind `nexapp.id` to the Worker route defined in `wrangler.toml` (the zone must be in your Cloudflare account).

Then, when ready:
```bash
npx opennextjs-cloudflare build
npx wrangler deploy --dry-run   # validate bundle
npx wrangler deploy              # live — owner-authorised
```

## Step 8 — Git commit *(sealed stop — explicit authorisation needed)*

Claude has not committed anything in this session. The `vcard/route.ts` fallback fix, `migrations/0058_*`, `scripts/stage-2-harness.ts`, and this runbook sit as uncommitted changes alongside the owner's pre-existing dirty tree (65 entries).

When ready to land, explicit scope:

> *"commit the Phase A + harness + L-3 migration changes: src/app/link/[slug]/vcard/route.ts, migrations/0058_*.sql, scripts/stage-2-harness.ts, docs/owner-runbook-launch.md. Do not stage my in-progress nex-city/claim/sample-2 work."*

Claude will then stage only the named paths and create a commit without sweeping the owner's in-progress files.

---

## Summary of what Claude has done (code-level, this session)

- **Fixed** the deprecated `nx.app` fallback in `src/app/link/[slug]/vcard/route.ts:54` → `nexapp.id`.
- **Verified** HQ auth: 14/14 HQ pages gated; 15/20 API routes gated; 5 intentional public endpoints (bootstrap, error-report, event, pageview, signin).
- **Authored** migration `0058_users_extended_jsonb.sql` (+ rollback) resolving L-3 schema drift with a single `extended jsonb` column (reversible).
- **Authored** `scripts/stage-2-harness.ts` — sandbox apply + smoke harness.
- **Authored** this runbook.

No commits. No deploys. No migrations applied. No production Supabase touched. Chat RPCs were already wired in `src/lib/chat/transactional.ts` (the launch register was stale on this point).

## What the acceptance standard still requires

From the owner's message:
> *"a customer can perform real operations, the records persist correctly, Cloudflare handles the infrastructure, and HQ can administer those same records securely."*

To satisfy this literally:
1. Owner completes Steps 1–4 → sandbox is green.
2. Claude completes Step 5 → remaining buckets have Supabase branches.
3. Owner authorises Steps 6 + 7 → production DB has schema + Worker is deployed.
4. Owner authorises Step 8 → the work is committed.

Until Step 3 is done, a deployed NX Worker would lose every write on every restart (documented in `docs/nx-launch-readiness-register.md §B-2`). This is not a code bug — it is a deliberate JSON-file store waiting for the Supabase port to complete, gated on the sandbox existing.
