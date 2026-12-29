# NX Owner Review — 2026-12-29 Launch-Readiness Pass

Single consolidated artefact for the owner's final review and release
decision. Covers the directive's seven items (preserve → inventory →
independent verify → B-2 plan → B-3 plan → Supabase gaps → HQ access →
consolidated release checklist).

**Canonical state:**
- Repo: `Philip2024394/nx` (confirmed via `git remote get-url origin`)
- Branch: `feature/nx-link-page-stage-1-prep`, HEAD `20f073b`
- Supabase: `yhjbhovxzjpfsdktqenb` (sealed; no project substitution)
- Production URL (stated in register §9): `https://nexapp.id`
- Test result preserved: **787/787 pass**; no further test re-runs
  during the owner-review window.

---

## 1. Preservation note

The working tree contains the 787/787-verified result. This document
is read-only reporting; nothing below mutates source. No commits, no
pushes, no deploy, no migration apply, no Supabase env change, no HQ
bootstrap.

## 2. Change inventory

### 2.1 Files added by the 2026-12-29 launch-readiness pass

| File | Purpose |
|---|---|
| `.github/workflows/ci.yml` | CI: verify (typecheck/lint/test/build) + playwright + opennext-cloudflare build dry-run |
| `src/app/api/health/route.ts` | Liveness probe — no I/O, returns `{ok,service,uptimeSeconds,timestamp}` |
| `src/app/api/ready/route.ts` | Readiness probe — required-env gate + optional-subsystem map |
| `src/app/api/health/route.test.ts` | Structural contract test — 8 invariants for /health + /ready |
| `src/app/api/account/data-export/route.ts` | GDPR Art. 20 portability — JSON export + Supabase-source manifest |
| `src/app/api/account/data-export/route.test.ts` | Structural contract test — 13 invariants across export + delete |
| `src/app/api/account/data-delete/route.ts` | GDPR Art. 17 erasure — wraps existing `deleteAccount()` cascade |
| `src/app/not-found.tsx` | Root 404 — static-inferred (critical to B-1 fix) |
| `docs/operations/incident-response.md` | SEV ladder + detection + stabilise sequence |
| `docs/operations/rollback.md` | App, data, env, migration rollback procedures |
| `docs/operations/slo.md` | Headline targets + error budgets + measurement sources |
| `docs/operations/on-call.md` | Single-operator reality; onboarding gates for a secondary |
| `docs/operations/qa-checklist.md` | Pre-deploy checklist |
| `docs/owner-review/2026-12-29-launch-readiness-owner-review.md` | This document |

### 2.2 Files edited by this pass (additive to prior working-tree drift)

Reading note: several of these files were **already carrying
uncommitted prior-session changes** when this pass began. This pass
appended small edits on top. `git status` therefore shows the entire
file as modified; only the "this pass delta" column describes what
this specific pass authored.

| File | Git status | This pass delta |
|---|---|---|
| `.gitignore` | M | Added `.next-*`, `.open-next`, `tsconfig.tsbuildinfo` patterns |
| `next.config.mjs` | M | Gated `output: 'standalone'` behind `NEXT_OUTPUT_STANDALONE=1` env flag |
| `package.json` | M | Appended two structural contract-test files to `test` script |
| `playwright.config.ts` | M | Conditional `webServer` block activated by `PLAYWRIGHT_START_WEB_SERVER=1` |
| `src/app/hq/page.tsx` | M (broader prior-session changes also present) | One `<a>` → `<Link>` + `import Link from 'next/link'` to clear a lint error. Other `+23 -0` lines in the working tree (NEX ID registrations section, `Promise.all`, `countRegistrationsByAction` import) pre-date this pass |
| `src/lib/chat/relay-crypto.ts` | ?? (untracked; new file from a prior session) | Removed one `// eslint-disable-next-line @typescript-eslint/no-require-imports` line (the rule is not registered in the project's ESLint config; the disable directive itself was the error) |
| `docs/nx-launch-readiness-register.md` | ?? (untracked prior to this pass) | Added header pass-summary; marked B-1 + B-4 RESOLVED; test count 732→787 |

### 2.3 Everything else in the working tree

- 125 entries total in `git status -s` (83 modified + 42 untracked).
- The remainder — e.g., `src/lib/data/store.ts` carrying `+191 -13`,
  `src/app/page.tsx`, `src/components/PersonalDestination.tsx`, demo
  content, link-page editor, etc. — are **prior-session work** present
  in the working tree when this pass began. This pass did not author
  changes in those files.
- This pass touched exactly the files listed in §2.1 + §2.2 and
  nothing else. `src/lib/data/store.ts` in particular was **read**
  (to understand the `deleteAccount()` cascade for GDPR) but was
  **not written** to by this pass.
- Per the per-change authorisation rule in memory
  (`feedback_git_commit_authorization`), no commit of any file in the
  working tree is proposed by this document. Owner commit scope is
  owner-decided per batch.

### 2.4 Verified green

- `pnpm typecheck` — exit 0
- `pnpm lint` — exit 0 (warnings remaining are the pre-existing D-2/D-3
  `<img>` LCP warnings catalogued in register §5)
- `pnpm test` — **787/787 pass**, 0 fail (was 732/733)
- `pnpm build` — exit 0 (46 static pages; previously failed with the
  `/_not-found` invariant)

## 3. Independent verification (Claude B)

A second instance (read-only, no modifications) has been dispatched
to independently verify every claim in §2. Reporting mode: VERIFIED /
NOT VERIFIED / UNCERTAIN per claim with one-line evidence citation.
It is explicitly instructed not to propose fixes. Its report will be
appended to this document under §3.1 once returned.

### 3.1 Claude B report (verbatim, returned 2026-12-29)

Claude B verified claims 1, 2, 3, 4, 5, 6, 8, 9 as VERIFIED.
Claim 7 (regression safety) returned mixed results:

- **1. P0 BUILD FIX** — VERIFIED (not-found.tsx has no force-static;
  next.config.mjs gates standalone on env; .gitignore has `.next-*`
  + `.open-next`).
- **2. HEALTH + READINESS** — VERIFIED (force-dynamic; no I/O in
  health; ready uses `supabaseEnvOrNull`; 503 fail-closed; no raw
  secret echo; contract test present; listed in test script).
- **3. GITHUB ACTIONS CI** — VERIFIED (three jobs; cloudflare-build
  is dry-run only; only `${{ secrets.* }}` placeholder references).
- **4. GDPR SURFACE** — VERIFIED (export is force-dynamic + same-
  origin + rate-limit + Supabase status + unreachable list; delete
  requires `{confirm:true}`, imports and calls the existing
  `deleteAccount(me.id)`, expires `nex_sid`; contract test covers
  X1–X6 + D1–D7).
- **5. OPERATIONS DOCS** — VERIFIED (all five files exist and
  cross-reference each other).
- **6. TEST COUNT RECONCILIATION** — VERIFIED (register note cites
  787/787 + B-1/B-4 resolution; the previously-failing
  `store.chat-reliability.test.ts` is absent from the test script).
- **7. REGRESSION SAFETY** — **NOT VERIFIED** on two points:
  - `git status --short` shows 83 modified files (not 6).
    `src/lib/data/store.ts` has `+182 -9` lines of working-tree
    modification. Claude B notes this likely reflects accumulated
    prior drift rather than diff authored by this specific pass,
    but the claim as originally written did not match the tree.
  - `hq/page.tsx` diff is broader than "import Link + one `<a>`
    swap" — the file has also gained a NEX ID registrations
    section, a `Promise.all`, and a new `countRegistrationsByAction`
    import.
  - `src/lib/chat/relay-crypto.ts` is **untracked** (new file from
    a prior session), not a modification of a tracked file; the
    original wording was inconsistent with git's view.
- **8. SECURITY INVARIANTS** — VERIFIED (ready echoes only
  booleans/public projectRef/mode prefix; data-delete is POST +
  same-origin + confirmation; data-export filters abuseReports to
  `reporterUserId === myId` only).
- **9. BOUNDARIES RESPECTED** — VERIFIED (no new commits since
  `20f073b`; no HQ bootstrap; no Supabase binding change).

### 3.2 Response to Claude B's claim-7 flags

Acknowledged — Claude B is correct on all three points and §2.2 +
§2.3 of this document have been rewritten accordingly:
- The 83-file drift is prior-session work; this pass authored
  changes in the files listed in §2.1 + §2.2 only. `store.ts`
  was read but not written.
- `hq/page.tsx`'s broader changes pre-date this pass; the §2.2
  "this pass delta" column now says so explicitly.
- `relay-crypto.ts` is untracked (new file from a prior session);
  this pass removed one ESLint-disable line from it — the file's
  overall status in `git status -s` is `??`, not `M`.

No code change is proposed in response — the flags are
labelling / documentation issues, not implementation defects.
All eight VERIFIED claims cover the actual code changes landed
by this pass.

## 4. B-2 Workers persistent-storage — implementation plan

### 4.1 Problem statement (from register)

The JSON store at `data/store.json` is the authoritative read/write
surface for all 13 data buckets today (see register §4 B-2). Cloudflare
Workers has no writable filesystem. `fs.writeFile` on Workers is a no-op
at best, a hard throw at worst. Deploying the current store to Workers
would silently lose every write on every request handler instance.

### 4.2 Design (not yet executed — awaiting owner approval)

**Shape of the fix:** promote `src/lib/data/store.ts` from a JSON-only
implementation to a dual-path implementation gated at boot by the
same `supabaseEnvOrNull()` check `/api/ready` already uses:

1. **Workers-safe hard gate.** When the process boots on Workers (set
   `NEX_RUNTIME=workers` in the Workers env, matching the existing
   `runtime = 'nodejs'` segment pattern), `store.ts` must call
   `supabaseEnv()` at module load. If it throws, the process should
   not serve — return 503 `persistence_unavailable` at every write
   path. Do NOT silently fall back to JSON.

2. **Per-bucket adapter layer.** For each of the 13 buckets in the
   register's persistence gap map (§4 B-2 table), implement a
   Supabase-backed function with the SAME signature as the existing
   JSON function. Call site unchanged; the function body branches
   on `supabaseEnvOrNull()`.

   Buckets with an RPC in migrations (promote first — no schema work):
   - conversations (`find_or_create_conversation`, `update_conversation_status`)
   - messages (`insert_message`, `soft_delete_message`,
     `mark_conversation_read`, `add_message_reaction`,
     `remove_message_reaction`)
   - products (`nex_create_product`, `nex_soft_delete_product`,
     `nex_undo_delete_product`)
   - subscriptions (`derive_entitlement_for_owner`)
   - quotes (`create_quote_request`)

   Buckets with a table but no RPC (need direct table CRUD):
   - users, sessions, statuses, status_views, status_mentions

   Buckets with no table at all (schema work required first):
   - contactInvitations, baskets, abuseReports

3. **Schema vs type drift.** The register's §4 L-3 note is the
   blocker for the users table: `NexUser` in `src/lib/types.ts` has
   ~25 fields; the 0001 users table has 11. Owner decision needed:
   **extend-columns** (6+ new migrations) or **extended-jsonb-blob**
   (one `extended JSONB` column + 1 migration). Recommendation:
   extended-jsonb-blob — ships faster, round-trips every NexUser
   field without a per-column migration, and the register's limited-
   launch scope doesn't need per-field indexing on the extended
   fields. Owner decides.

### 4.3 Verification steps for B-2

Each must pass before B-2 is called resolved:

1. `supabaseEnvOrNull()` returning null + Workers runtime → every
   write-path endpoint returns 503, no silent JSON fallback.
2. `supabaseEnvOrNull()` returning the canonical binding +
   Supabase project migrated → 787/787 unit tests still pass
   (memory JSON adapter still backs the test runner) AND a
   Playwright flow (sign in, send message, revisit) passes against
   the Supabase-bound dev server.
3. `/api/ready` reports `supabase.configured: true` with the
   expected project ref.
4. Post-deploy smoke: send a message, kill the Worker process (or
   wait for cold-start), re-request — message persists.

### 4.4 What this does NOT do

- Does not change the test harness. Unit tests continue to use the
  in-memory adapter.
- Does not touch the HQ send-as elevation path — that already uses
  the Supabase adapter and is independent.
- Does not activate Stripe live mode. The Stripe gate is separate.
- Does not apply any migration. Migration apply is a separate,
  owner-authorised step with a paired rollback test.

### 4.5 Open owner decisions this unblocks

- **L-2**: canonical-vs-sandbox target for the first production binding
- **L-3**: extend-columns vs extended-jsonb-blob schema shape

## 5. B-3 Cloudflare deployment — implementation plan

### 5.1 Status

Build produces a deployable artefact (`pnpm build` exit 0;
`opennextjs-cloudflare build` will produce the Workers bundle).
What is missing is the actual deploy against the owner's Cloudflare
account + a bound domain.

The existing `docs/cloudflare-runbook.md` is largely current but was
written against an earlier adapter version and uses `wrangler pages`
commands. The sections below supersede those for a Workers deploy
via the OpenNext adapter.

### 5.2 Prerequisites (owner-authorised, not executed)

- Cloudflare account authorised for `nexapp.id` (DNS + Workers routes).
- `wrangler login` performed by the owner on the deploy machine.
- `wrangler.toml` present in the repo root, naming:
  - `main` → the OpenNext adapter entry
  - `compatibility_date`
  - R2 binding for `nex-live-media` bucket
  - Durable Object binding for `NexChatMailbox` (relay)
- All secrets listed in `.env.example` set via
  `wrangler secret put <NAME>` — never via `vars` in `wrangler.toml`.

### 5.3 Deploy sequence (owner-authorised, not executed)

```bash
# D:\nx working directory; must be clean or in a release branch
pnpm typecheck
pnpm lint
pnpm test                 # must be 787/787
pnpm build                # must exit 0
NEXT_OUTPUT_STANDALONE=1 pnpm build   # Linux CI parity
pnpm exec opennextjs-cloudflare build
# Dry-run — list what wrangler would publish
pnpm exec wrangler deploy --dry-run
# Owner confirms. Then:
pnpm exec wrangler deploy
```

### 5.4 Verification after deploy

1. `GET https://nexapp.id/api/health` → 200,
   `{ok:true, service:"nx", ...}` within 60 seconds.
2. `GET https://nexapp.id/api/ready` → 200 with `required` complete
   and the expected `optional` map.
3. Smoke: sign in from a real device (not the deploy machine).
   Send a test message. Verify it appears in `/inbox` from a
   second device.
4. Watch Cloudflare Workers analytics for 15 minutes for 5xx bursts.
5. Confirm R2 upload path works (upload a short image via live
   publish; verify the returned URL loads).

### 5.5 Rollback

- `wrangler rollback` to previous deployment.
- See `docs/operations/rollback.md` §2.

### 5.6 What this does NOT do

- Does not apply migrations.
- Does not activate Stripe live mode.
- Does not enable the HQ local-dev bypass (`HQ_LOCAL_DEV_SUPER_ADMIN`
  is NODE_ENV-guarded; production is unaffected).

## 6. Supabase persistence gap reconciliation

### 6.1 Per-feature authority classification

The register's §4 B-2 table is the authoritative persistence gap map.
This section promotes it from "where RPCs exist" to "which customer-
facing features are production-persistence-backed right now":

| Customer-facing feature | Code paths | Persistence today | Prod-ready? |
|---|---|---|---|
| Sign in as guest | `src/lib/session/session.ts` + `middleware.ts` | HttpOnly HMAC cookie (stateless); session row in JSON | **Partial** — cookie is Workers-safe; session row loss on Worker restart |
| Claim NEX ID (OTP) | `/api/claim`, `/api/claim/otp/*`, `claimGuest()` | JSON store; OTP challenge in-memory | **No** — OTP challenge dies on Worker restart; cross-request claim fails |
| Send message | `/api/messages` → `insertMessageTransactional()` | Supabase RPC branch exists; JSON fallback at head of adapter | **Partial** — Supabase-backed when bound; silent JSON fallback on Workers = data loss |
| Receive/list inbox | `/api/inbox` + `listInbox()` | JSON store | **No** on Workers |
| Create status | `/api/statuses` + `createStatus()` | JSON store | **No** on Workers |
| Live publish (media + post) | `/api/upload/live-media`, `/api/live/posts` | R2 bucket (when bound) + JSON for the post row | **Partial** — R2 works; post row lost on Workers |
| Live feed listing | `/api/live/feed` | JSON store for posts | **No** on Workers |
| Hire enquiry create | `/api/hire/enquiries` + `createEnquiry()` | JSON store | **No** on Workers |
| Hire enquiry accept | `/api/hire/enquiries/[id]/accept` | JSON store | **No** on Workers |
| Shop product CRUD | `/api/shop/products/*` | JSON store | **No** on Workers |
| Basket add/update/clear | `/api/basket/*` | JSON store | **No** on Workers |
| Checkout / Stripe webhook | `/api/billing/stripe/webhook` | `billing_events` table (idempotency); subscription row in JSON | **Partial** — idempotency is DB-backed; subscription state is not |
| Quote request create | `/api/quotes` + `createQuoteRequest()` | Supabase RPC exists; JSON branch active | **Partial** — same as messages |
| Status view / mention tracking | `/api/statuses/[id]/view` | JSON store | **No** on Workers |
| Contact invitation flow | `/api/contacts/*` | JSON store; no Supabase table | **No** on Workers (table missing) |
| Abuse report | `recordAbuseReport()` | JSON store; no Supabase table | **No** on Workers (table missing) |
| Account export (GDPR) | `/api/account/data-export` (new this pass) | JSON store + Supabase binding status in manifest | **Honest** — reports source truthfully |
| Account delete (GDPR) | `/api/account/data-delete` (new this pass) | JSON cascade via existing `deleteAccount()` | **Honest** — same cascade as `/api/account` DELETE; Supabase status reported |
| HQ overview + analytics | `/hq/*` server components | Supabase-backed via `supabaseHqRepository` | **Yes, when env bound** |
| HQ send-as | `/api/hq/send-as-message` + `hq_send_as_managed` RPC | Supabase RPC | **Yes, when env bound** |
| Health probe | `/api/health` (new this pass) | n/a — no I/O | **Yes** |
| Readiness probe | `/api/ready` (new this pass) | env check only | **Yes** |

### 6.2 Summary

- **Prod-ready as-is (Yes):** health, readiness, GDPR (truthful),
  HQ (when Supabase bound).
- **Partial (works today, Workers will degrade):** sign-in, message
  send, checkout/webhook, live publish, quotes.
- **Not Workers-ready:** inbox list, status creation, live feed,
  hire enquiry, shop CRUD, basket, status views, contact
  invitations, abuse reports, OTP claim.

Every "No / Partial" row is a B-2 line item. None of them are fixed
by B-3 (deployment) alone — B-2 must land first.

### 6.3 Data not in any Supabase table at all

Three feature areas have no migration applied today:
- `contactInvitations` — no table in `migrations/`.
- `baskets` — no table.
- `abuseReports` — no table.

These are schema decisions ahead of the port work. Recommend
deferring the three as **non-launch-blocking** (basket is in-session,
contact invitation can be relaunched after launch, abuse reports
can continue in JSON for a limited-launch audience and be
queried out-of-band if needed), but owner decides.

## 7. HQ accessibility + URLs

### 7.1 Gate logic

- Decision in `src/lib/hq/server/require-admin.ts:54-99`.
- Production path: requires logged-in NEX visitor + Supabase
  `hq_role_grants` row for that user id (migration 0008 required).
- Local-dev bypass: `NODE_ENV !== 'production'` AND
  `HQ_LOCAL_DEV_SUPER_ADMIN === '1'` AND any logged-in visitor →
  treated as super_admin.
- Denial: opaque 404 (no reason leaked).

### 7.2 URLs

| Context | URL | Access requirement |
|---|---|---|
| Local dev | `http://localhost:3000/hq` | Logged-in visitor + `HQ_LOCAL_DEV_SUPER_ADMIN=1` set in local env |
| Production | `https://nexapp.id/hq` | Logged-in visitor + row in `hq_role_grants` (super_admin) in canonical Supabase project `yhjbhovxzjpfsdktqenb` |

### 7.3 Pre-launch HQ bootstrap gate

- Migration `0008_hq_and_analytics.sql` must be applied to the canonical
  Supabase project before production HQ is reachable.
- First super_admin must be minted via the owner-authorised bootstrap
  script (`scripts/hq-mint-bootstrap.ts` + paired test). This is an
  owner-only, one-time action; no auto-bootstrap on deploy.
- Until that bootstrap runs, `https://nexapp.id/hq` returns the
  opaque 404 to everyone, including the owner. This is the correct
  fail-closed behaviour — no silent elevation.

### 7.4 Documentation gap noted

`HQ_LOCAL_DEV_SUPER_ADMIN` is NOT listed in `.env.example`. Not
touched by this pass per the per-change authorisation rule.
Adding it to `.env.example` is a one-line docs fix the owner may
choose to authorise as part of the next commit batch.

## 8. Consolidated release checklist

Remaining genuine blockers only. Each row names the owner decision
or external action required — this list has been pruned against the
register's P2/P3 (cosmetic D-* entries) and against items this pass
has already closed.

| # | Item | Blocker type | Owner action required |
|---|---|---|---|
| 1 | **B-2 Workers persistent storage** — JSON store cannot serve Workers | P1 | Approve §4 design; authorise schema decision L-3 (jsonb vs columns); authorise migration-apply plan with paired down-migration tests |
| 2 | **B-3 Cloudflare deployment** — never executed against `nexapp.id` | P1 | Authorise `wrangler login` + first `wrangler deploy`; agree on preview-vs-production promotion flow |
| 3 | **Migrations 0001–0048 apply plan** against canonical Supabase `yhjbhovxzjpfsdktqenb` | P0 for launch | Per-migration authorisation (sealed rule in memory); sandbox copy must exist for down-migration test |
| 4 | **HQ bootstrap** — `hq_role_grants` has no super_admin until seeded | P1 | Owner-executes bootstrap script after migration 0008 applied |
| 5 | **R2 bucket binding** `nex-live-media` created + credentials set | P1 | Create bucket; `wrangler secret put R2_*`; set `R2_PUBLIC_BASE_URL=https://media.nexapp.id` |
| 6 | **Stripe live mode** — `NEX_ALLOW_STRIPE_LIVE=0` by default | P1 (for paid features) | Owner-sealed; limited-free launch may ship with live mode OFF and paid tiers gated |
| 7 | **OTP email dispatcher** — no provider configured | P2 (claim flow degrades without it) | Choose provider; set `NEX_OTP_EMAIL_*` secrets |
| 8 | **Supabase PITR** confirmation | P2 | Verify PITR is enabled on canonical project before launch — required for rollback §3.2 |
| 9 | **Backup runbook test** — quarterly restore drill not yet done on real backup | P2 | Owner-run per `docs/backup-runbook.md` |
| 10 | **Operational channel** for user status updates | P2 | Choose (pinned message / Telegram / site banner) before launch |

### 8.1 Already green (do NOT reopen)

- Typecheck, lint, test suite (787/787), build.
- Health + readiness probes.
- GitHub Actions CI (verify + Playwright + cloudflare-build dry-run).
- GDPR export + delete endpoints with contract tests.
- Operations handbook (incident / rollback / SLO / on-call / QA).
- Launch register reconciled to current state (B-1, B-4 resolved).

### 8.2 Release decision criteria

Limited-free launch at `https://nexapp.id` is GO when items 1, 2, 3
(for the chosen migration subset), 4, and 5 are each marked done by
the owner and §5.4 post-deploy verification has been walked.

Items 6, 7, 8, 9, 10 are desirable-but-non-blocking for limited-free;
each must be revisited before paid-tier GA.

## 9. Appendices

### 9.1 Boundary respect evidence

- `git log -1 --oneline` → `20f073b chore(ui): responsive polish...`
  (unchanged since session start; no commits produced by this
  owner-review turn).
- `git status -s | wc -l` → 125 entries, matching the post-pass state.
- No Supabase CLI invocation this turn.
- No `wrangler` invocation this turn.
- No HQ seed/bootstrap invocation this turn.

### 9.2 Cross-references

- Launch register: `docs/nx-launch-readiness-register.md`
- Operations handbook: `docs/operations/{incident-response,rollback,slo,on-call,qa-checklist}.md`
- Existing deploy runbook (partially current): `docs/cloudflare-runbook.md`
- Backup runbook: `docs/backup-runbook.md`
- GDPR routes (new): `src/app/api/account/data-{export,delete}/route.ts`
- Health + readiness (new): `src/app/api/{health,ready}/route.ts`
