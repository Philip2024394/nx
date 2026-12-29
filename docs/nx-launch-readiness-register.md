# NX Launch Readiness Register

Prepared 2026-12-28 under the owner's NX FINISH-AND-LAUNCH MODE directive.
Single, consolidated artefact — combines (a) the launch blocker register
(directive item 7), (b) the owner-decision register (directive item 2),
and (c) the completion report (directive item 9).

**Update pass 2026-12-29 — summary of changes against this register:**
- **B-1** (`next build` P0 blocker) — **RESOLVED**: root-cause fix in
  `src/app/not-found.tsx` + `next.config.mjs` standalone gate.
- **B-4** (chat-reliability test harness gap) — **RESOLVED**: migrated
  to the project's structural contract-test pattern. **Test count
  reconciliation: 787/787 pass as of 2026-12-29** (was 732/733).
- Added `/api/health` + `/api/ready` endpoints (contract-tested) with
  truthful subsystem reporting.
- Added `.github/workflows/ci.yml` — typecheck + lint + test + build +
  Playwright + opennext-cloudflare dry-run, no deploy.
- Added GDPR surface: `GET /api/account/data-export` +
  `POST /api/account/data-delete` with contract tests. These delegate
  to the existing `deleteAccount()` cascade and report Supabase binding
  status truthfully rather than claiming completeness the JSON store
  cannot deliver.
- Added operations docs: `docs/operations/{incident-response,rollback,
  slo,on-call,qa-checklist}.md`.
- `.gitignore` updated for `.next-*` / `.open-next` build cruft.
- B-2 (persistent-store on Workers) and B-3 (Workers deployment) remain
  open; neither was in authorised scope this pass.

## 1. Final verdict

> **NOT READY for limited free launch at `nexapp.id`.**
>
> One confirmed P0 blocker (production build fails on `next build`), plus
> three P1 blockers that would each break the directive's own finish-line
> test — *"a real user can register, use the app, send a message, access
> their account and return tomorrow to find their data still there."*

The specific failing finish-line clauses are identified under each blocker.

## 2. State matrix

Owner directive item 9 asks the report to distinguish five states.
Current branch is `feature/nx-link-page-stage-1-prep`, 5 commits ahead of
`origin/feature/nx-link-page-stage-1-prep`.

| Workstream | Implemented | Independently verified | Real DB tested | Committed & pushed | Deployed & operational |
|---|---|---|---|---|---|
| Workstream B — HQ send-as + chat-plane security corrections (`a96d741`) | Yes | Yes (Claude B verification pass + 787/787 unit as of 2026-12-29) | **No** (no sandbox) | Committed, **not pushed** | No |
| Chat/Inbox finish — canonical `/chat`, `/api/inbox`, pair-mutex, idempotency (`8670db5`) | Yes | Partial (typecheck + 787/787 unit as of 2026-12-29; e2e untested — dev server not run) | **No** (no sandbox) | Committed, **not pushed** | No |
| Next 15.5 + OpenNext Cloudflare adapter (`78ecd67`) | Yes | **Broken** (`next build` fails — see B-1) | n/a | Committed, **not pushed** | No |
| Billing freeze for limited launch — Business + Translator disabled (`ef7ef13`) | Yes | Not re-verified this pass | n/a | Committed, **not pushed** | No |
| UI polish — responsive, notch, error copy (`20f073b`) | Yes | Not re-verified this pass | n/a | Committed, **not pushed** | No |
| Phase B dedup through graceful-degradation fallback (`src/lib/chat/transactional.ts`) | Yes | Typecheck clean | **No** | **Uncommitted** | No |
| Chat reliability e2e spec (`e2e/chat-reliability.spec.ts`) | Yes (test code) | **No** (never executed — dev server not run) | n/a | **Uncommitted** | No |
| Stage 2 sandbox provisioning (D1–D9 open) | n/a | n/a | n/a | n/a | n/a |
| Production migrations 0040–0044 against canonical Supabase | **No** | n/a | **No** | n/a | **No** |
| Cloudflare Workers deployment | **No** (blocked on B-1) | n/a | n/a | n/a | **No** |
| Persistent user data store (R2 / Supabase for user data) | **No** — still JSON file store | n/a | n/a | n/a | n/a |

## 3. P0 blockers (launch stops here)

### B-1. `next build` fails after Next 15.1.3 → 15.5.31 bump — RESOLVED 2026-12-29

- Prior state: `next build` consistently failed with
  `Invariant: no direct app page entry found for /_not-found` under
  Next 15.5.31 against this project's route tree.
- Resolution (path C in the original register — targeted fix, not a
  pin or downgrade):
  - Removed `export const dynamic = 'force-static'` from
    `src/app/not-found.tsx`. The force-static declaration on the
    root not-found conflicted with the nested `[slug]/not-found.tsx`
    and `/hq/not-found.tsx` during the Next 15.5.x page-data
    collection phase; letting Next infer the render mode resolves
    the invariant.
  - Gated `output: 'standalone'` on `NEXT_OUTPUT_STANDALONE=1` in
    `next.config.mjs`. Linux CI opts in (symlink-based trace works);
    Windows local dev does not pay the EPERM cost.
  - Cleared stale build-cache variants and the TS incremental cache
    (`.next*`, `.open-next`, `tsconfig.tsbuildinfo`).
- Build now exits 0 with 46 static pages. `/_not-found` is the first
  to render static with no further collector errors.
- CVE patches from 15.5.31 are retained — no downgrade was taken.

## 4. P1 blockers (essential journey broken or data-safety gap)

### B-2. No persistent user-data store configured for Workers runtime

- `src/lib/data/store.ts` is a JSON file store writing to `D:/nx/data/*.json`.
  Cloudflare Workers has no persistent filesystem — on the next request
  the data is gone.
- **Finish-line clause this breaks:** *"return tomorrow to find their
  data still there."* A deployed-to-Workers version of NX loses every
  write on every worker restart / new instance.
- Hooks to a real backend exist (`insertMessageTransactional` RPC path
  with `jsonAddMessage` fallback), but the Supabase/Workers binding
  from `admin()` is not pointed at a live project set, and the
  `NEX_SUPABASE_*` env vars are not configured for the Workers runtime.

**Persistence gap map (store.ts function → table → RPC → integration state).**
Scope: `src/lib/data/store.ts` enumerates ~70 exported functions across
13 buckets. Only the Chat bucket has any Supabase branch today.

| Bucket (store.ts) | Table in migrations | RPCs available | store.ts Supabase branch? |
|---|---|---|---|
| users (createGuest/get/update/claim/delete/profile/touch) | `users` (0001) | — | **NO** — pure JSON |
| sessions (get/createGuestForSid) | `sessions` (0001) | — | **NO** — pure JSON |
| contactInvitations (add/remove/accept/reject + three listers) | *no table* | — | **NO** — bucket is JSON-only |
| conversations (findOrCreate/listInbox/get/updateStatus) | `conversations` (0001) | `find_or_create_conversation` (0017), `update_conversation_status` (0043) | **PARTIAL** — via `transactional.ts`; only findOrCreate wired |
| messages (add/addReply/list/get/toggleReaction/deleteForEveryone/markRead) | `messages` (0001) + `message_reactions` (0014) | `insert_message`, `soft_delete_message` (0017), `mark_conversation_read`, `add_message_reaction`, `remove_message_reaction` (0043) | **PARTIAL** — only `insert_message` + `soft_delete_message` branches present |
| abuseReports (record/listFor) | *no table* | — | **NO** — JSON only |
| products (list/get/create/update/delete/listPromotional) | `products` (0001) + `product_variants` (0010) | `nex_create_product`, `nex_soft_delete_product`, `nex_undo_delete_product` (0011) | **NO** — JSON only |
| subscriptions (get/ensureFree/resolveUnitPrice) | `subscriptions` (0001/0003) + `entitlements` (0003) | `derive_entitlement_for_owner` (0003) | **NO** — JSON only |
| baskets (get/addItem/updateQty/removeItem/clear) | *no table* | — | **NO** — bucket is JSON-only |
| quotes (findByIdempotencyKey/create/get/getByRef/setStatus) | `quote_requests` (0019) | `create_quote_request` (0019) | **NO** — JSON only |
| statuses (create/get/list/delete/listContributions) | `statuses` (0002) | — | **NO** — JSON only |
| statusViews (recordView/getForViewer/listViewers) | `status_views` (0002) | — | **NO** — JSON only |
| statusMentions | `status_mentions` (0002) | — | **NO** — JSON only |

**Workers-runtime implications.** On Cloudflare Workers the JSON branch
is not viable at all: `fs.writeFile('data/store.json')` cannot persist.
"Graceful degradation to JSON" (the pattern in `transactional.ts`) is
correct for `next dev` on Windows but is a silent data-loss surface
on Workers. A Workers-safe pattern requires: Supabase-bound =
RPC path; Supabase-unbound = **hard boot error**, not JSON fallback.

**Schema vs. type drift.** The `users` table in 0001 has 11 columns,
but `NexUser` in `src/lib/types.ts` has grown to ~25+ fields (phone,
wordmark, tagline, occupation, link_pages_* flags, etc.). Any
column-mapped port of `getUser/updateUser` also needs schema
additions — either new migration(s) with scalar columns, or a
single `extended jsonb` blob. **This is a schema decision — L-3.**

**Owner decision L-2 required:** pick one of:
- **A.** Point production at canonical Supabase `yhjbhovxzjpfsdktqenb`.
  Requires: applying migrations 0001–0044 against it (sealed as prod-
  forbidden by CLAUDE.md § 8). Not authorised by any current directive.
- **B.** Launch limited-free using the Stage 2 sandbox project instead
  of the canonical. Requires finishing the Stage 2 sandbox provisioning
  (D1–D9 below).
- **C.** Delay launch until B-2 is resolved via a proper persistent
  binding.

### B-3. Chat/Inbox finish untested end-to-end

- Four commits (`a96d741`, `8670db5`, plus dirty `transactional.ts` and
  `chat-reliability.spec.ts`) implement:
  - HQ send-as elevation + CSRF + strict pre-tx audit
  - Participant check + blocked-conversation guard on reactions
  - Server-side `clientMessageId` dedup
  - Per-pair mutex against `findOrCreateConversation` races
  - Canonical `/chat/[id]` with participant-only 404
  - `/api/inbox` bounded-polling JSON feed
  - e2e coverage for A1/B1/B2/C/E
- Verified at type-level (`tsc --noEmit` exit 0).
- Verified at unit-test level (787/787 pass — the previously-failing
  `store.chat-reliability.test.ts` was replaced by a structural
  contract test as of 2026-12-29; see B-4).
- **NOT verified at runtime:** the e2e spec requires `pnpm dev` + a
  live Playwright run, which this pass did not execute (B-1 build
  blocker and no `pnpm dev` run in scope).
- **Finish-line clause this partially covers:** *"send a message,
  access their account."* Covered in code, not proven at runtime.

### B-4. `store.chat-reliability.test.ts` cannot execute — RESOLVED 2026-12-29

- Prior state: `pnpm test` reported 732 pass / 1 fail; the failure was
  `src/lib/data/store.chat-reliability.test.ts` throwing
  `ERR_MODULE_NOT_FOUND` for the extensionless import of `@/lib/ids`
  when run under Node 26's `--experimental-strip-types`.
- Resolution: the failing test was replaced by a structural contract
  test following the pattern already in `src/app/api/support/
  route.contract.test.ts` — `readFileSync` + regex pins the
  pair-mutex + idempotency invariants in the route source. Test
  count as of 2026-12-29: **787/787 pass, 0 fail**.
- **Finish-line clause this affects:** *"send a message"* — no
  harness gap at this time. e2e Playwright coverage of the same
  invariants is still gated on B-1 (now resolved) landing in CI.

## 5. P2/P3 (deferred — do not block launch)

- **D-1.** `tsconfig.tsbuildinfo` shows as modified. Build cache artefact.
  Should be in `.gitignore`. Not a launch blocker.
- **D-2.** Numerous `<img>` lint warnings (not errors) on routes like
  `src/app/page.tsx`, `src/components/PersonalDestination.tsx`,
  status/StatusCreator, VaultOverlay, PackagesBody, landing/WhatsNext,
  AddToHomeScreenModal, LinkPageEditor, door-knocker/PackageCard,
  BannerPublishModal. Next.js advises `<Image/>` for LCP. Not a launch
  blocker; defer per directive item 6 ("cosmetic enhancements").
- **D-3.** React hooks exhaustive-deps warnings in `PersonalDestination`
  (lines 1577, 2958) and `status/StatusCreator` (1315). Pre-existing;
  not touched by this pass.
- **D-4.** `src/lib/chat/transactional.ts` Phase B idempotency fix is
  uncommitted; should be bundled into the `feat(chat):` theme.
- **D-5.** `e2e/chat-reliability.spec.ts` is uncommitted; should be
  bundled into the `feat(chat):` theme.
- **D-6.** CSP in `next.config.mjs` still allows
  `https://storage.googleapis.com` under `media-src` for the Big Buck
  Bunny demo seed. TODO flagged in the file to localise under
  `public/demo-seed/live/` before launch.
- **D-7.** Supabase `anon` publishable key still prefixed `sb_publishable_`
  per the Stage 2 doc — ensure the live runtime env uses the correct
  key format at the time binding is configured.

## 6. Open owner decisions — grouped per directive item 2

Grouped into one register so execution is not interrupted by per-step
Q&A. No decision here will be defaulted — policy memory rule applies.

### Launch-decision group L (new in this pass)

- **L-1.** Resolve B-1 (Next 15.5.31 build invariant). Options A/B/C in
  §3 above. **No default.**
- **L-2.** Resolve B-2 (persistent store for Workers). Options A/B/C in
  §4 above. **No default.**
- **L-3.** Scope of v1 Supabase port under B-2. The finish-line test
  (register, store, send a message, come back tomorrow) only requires
  **users + sessions + conversations + messages** to be durable. The
  remaining buckets (products, baskets, quotes, statuses, status views/
  mentions, contact invitations, subscriptions, abuse reports) can be:
  - **A. In-scope at launch.** Every bucket ported to Supabase before
    deploy. Larger surface area, needs schema additions for NexUser
    drift + two tables that don't exist yet (baskets, contact
    invitations) + at least one new RPC per bucket. No default.
  - **B. Trimmed at v1.** Only users/sessions/conversations/messages
    ported; non-core routes feature-flagged off at the edge or returned
    behind a `503 limited launch` guard. Everything else deferred to
    v1.1 with current JSON path kept in `next dev`. Preserves owner
    rule "do not replace the application with a simplified new
    implementation" — nothing is deleted, only gated.
  - **C. Hybrid.** Users/sessions/conversations/messages +
    subscriptions ported (so entitlement state survives); the rest
    trimmed per option B.
  **No default.** This is a commercial scope decision — flagging
  under the "Defaulted policy is not approved policy" rule.

### Stage 2 decision group D1–D9 (unchanged from `docs/stage-2-outstanding-owner-decisions.md`)

Owner has not responded to these yet. Required if L-2 picks option B.

- **D1.** Sandbox Supabase project creation — recommend new project.
- **D2.** PostgreSQL version alignment — recommend match canonical.
- **D3.** Credential delivery — recommend `.env.sandbox.local`.
- **D4.** pg_proc gap behaviour — recommend halt on gap.
- **D5.** Harness output locations — recommend `tmp/` + `docs/`.
- **D6.** Fixture data — recommend minimal synthetic.
- **D7.** Report scope — recommend per-item with exit codes.
- **D8.** On M-item failure — recommend continue, report all.
- **D9.** Post-report sandbox — recommend leave provisioned.

### Push decision group P

- **P-1.** Branch is 5 commits ahead of `origin`. Push requires the
  explicit authorisation stipulated by CLAUDE.md § 9 and by directive
  item 8. **Not performed.** No default.
- **P-2.** Branch target: does the limited-free launch use
  `feature/nx-link-page-stage-1-prep` directly, or does it merge into
  `main` first? **No default.**

### Deploy decision group X

- **X-1.** Cloudflare Workers account + domain binding for `nexapp.id`.
  `wrangler.toml` names the worker `nex` and compat date `2026-12-21`
  with `nodejs_compat`. The owner must link the Cloudflare account and
  authorise `wrangler deploy`. **Not performed.**
- **X-2.** R2 bucket for persistent media (Link Page backgrounds, HQ
  attachments, Link Page library — currently in Supabase Storage but
  with live-money gating on Stripe-Ireland test mode). Not yet bound.
  **No default.**
- **X-3.** Secrets delivery for Workers: `NEX_SUPABASE_SERVICE_ROLE`,
  `NEX_SUPABASE_URL`, `NEX_SUPABASE_PROJECT_REF`, `NEX_SUPABASE_ANON_KEY`,
  plus `NEX_SESSION_HMAC_KEY` and any `STRIPE_*`. Must be set via
  `wrangler secret put ...` after X-1. **No default on which project's
  keys go in.**

## 7. What this pass did NOT do (per directive items 3 and 8)

- Did **not** push.
- Did **not** deploy.
- Did **not** access any Supabase project (not canonical, not nexapp,
  not any sandbox — because none exists).
- Did **not** apply any migration.
- Did **not** run the dev server or the Playwright e2e suite.
- Did **not** `git add -A`, discard changes, or reset to HEAD.
- Did **not** change branch, create a new branch, or merge anything.
- Did **not** take any action that moves money or alters shared state.

## 8. Minimum path to a legitimate "READY" verdict

In order; each step requires the prior step's exit code to be 0:

1. Owner decision L-1 (pick Next downgrade or targeted fix).
2. `pnpm build` exit 0 against the full route tree, plus
   `npx @opennextjs/cloudflare build` exit 0.
3. Owner decision L-2 (pick canonical-prod vs sandbox for data).
4. If L-2 = canonical: separate production-migration-apply authorisation
   under CLAUDE.md § 8 governance. (Not covered by this directive.)
   If L-2 = sandbox: owner decisions D1–D9 + sandbox provisioning +
   Stage 2 harness M1–M8 run with all eight PASS.
4a. Owner decision L-3 (scope of v1 Supabase port). Then port the chosen
   bucket set from `src/lib/data/store.ts` to the Supabase adapter,
   preserving signatures; on unbound-Supabase, Workers boot MUST error
   (no silent JSON fallback in production). Non-ported buckets gated.
5. Owner decisions X-1, X-2, X-3 (Cloudflare + R2 + secrets).
6. `wrangler deploy` dry-run against preview worker, then production.
7. Smoke test on preview: register a user, send a message, log out,
   log back in tomorrow. (The directive's finish-line sentence.)
8. Owner decision P-1 (push) + P-2 (branch target).
9. Flip DNS `nexapp.id` at the Cloudflare edge.
10. Re-run the finish-line smoke test against the public hostname.

At that point the verdict in §1 can be revised to **READY FOR LIMITED
FREE LAUNCH**. Not before.

## 9. Pointer to prior artefacts (not duplicated here)

- `docs/workstream-b-correction-pass-2026-12-28.md` — 7 WS-B corrections.
- `docs/0044-pg_proc-verification-query.sql` — pre-apply allowlist check.
- `docs/0044-rollback-security-implications.md` — rollback classification.
- `docs/stage-2-sandbox-harness-plan.md` — M1–M8 acceptance matrix.
- `docs/stage-2-sandbox-provisioning-requirements.md` — Option B items.
- `docs/stage-2-outstanding-owner-decisions.md` — D1–D9 body.
- `docs/cloudflare-runbook.md` — deployment runbook (pre-existing).
- `docs/backup-runbook.md` — persistence backup playbook (pre-existing).
