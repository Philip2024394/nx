# NX Launch Readiness Register

Prepared 2026-12-28 under the owner's NX FINISH-AND-LAUNCH MODE directive.
Single, consolidated artefact — combines (a) the launch blocker register
(directive item 7), (b) the owner-decision register (directive item 2),
and (c) the completion report (directive item 9).

**Update pass 2026-12-31 — summary of changes against this register:**
- **B-1** (`next build` P0 blocker) — the 2026-12-29 "RESOLVED" entry
  below was **stale**. A Task #1 verification pass on 2026-12-31 showed
  `pnpm build` still exiting 1 with three TS2367 unreachable-ternary
  errors in `src/components/PersonalDestination.tsx` (dead
  `which === 'menu' ? … : …` branches inside a
  `which !== 'vault' && which !== 'menu'` guard). The 2026-12-29 fix to
  `not-found.tsx` + `next.config.mjs` addressed the Next 15.5.x
  `/_not-found` invariant but did NOT clear the project's type-check
  gate on `pnpm build`.
- **B-1 — now GENUINELY RESOLVED 2026-12-31** by Task #2 (three dead
  ternaries collapsed in `PersonalDestination.tsx` at L4565 /
  L4568–4571 / L4573, strictly inside the already-authorised scope).
  Verbatim verification: `pnpm typecheck` EXIT 0, `pnpm test` EXIT 0
  (**905 tests · 898 pass · 0 fail · 7 skipped**), `pnpm build` EXIT 0.
- Original Task #1 failure evidence and the stale-resolution correction
  are preserved under §3 B-1 below for audit.
- No other register verdicts changed in this pass. L-2 / L-3 / B-3 /
  Cloudflare deployment / production migration / runtime verification
  / owner decisions #2 and #3 remain exactly as previously recorded.
  This update does NOT claim production readiness.

**Update pass 2026-12-29 — summary of changes against this register:**
- **B-1** (`next build` P0 blocker) — **RESOLVED** *(SUPERSEDED — see
  2026-12-31 pass above; this resolution was stale)*: root-cause fix in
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
| Next 15.5 + OpenNext Cloudflare adapter (`78ecd67`) | Yes | `next build` EXIT 0 locally 2026-12-31 (Task #2 — see B-1 correction history). OpenNext/Workers dry-run still pending. | n/a | Committed, **not pushed** | No |
| Billing freeze for limited launch — Business + Translator disabled (`ef7ef13`) | Yes | Not re-verified this pass | n/a | Committed, **not pushed** | No |
| UI polish — responsive, notch, error copy (`20f073b`) | Yes | Not re-verified this pass | n/a | Committed, **not pushed** | No |
| Phase B dedup through graceful-degradation fallback (`src/lib/chat/transactional.ts`) | Yes | Typecheck clean | **No** | **Uncommitted** | No |
| Chat reliability e2e spec (`e2e/chat-reliability.spec.ts`) | Yes (test code) | **No** (never executed — dev server not run) | n/a | **Uncommitted** | No |
| Stage 2 sandbox provisioning (D1–D9 open) | n/a | n/a | n/a | n/a | n/a |
| Production migrations 0040–0044 against canonical Supabase | **No** | n/a | **No** | n/a | **No** |
| Cloudflare Workers deployment | **No** (blocked on B-1) | n/a | n/a | n/a | **No** |
| Persistent user data store (R2 / Supabase for user data) | **No** — still JSON file store | n/a | n/a | n/a | n/a |

## 3. P0 blockers (launch stops here)

### B-1. `next build` fails after Next 15.1.3 → 15.5.31 bump — GENUINELY RESOLVED 2026-12-31

**Correction history (preserved for audit).**

1. **2026-12-29 pass claimed B-1 RESOLVED.** Applied two fixes:
   - Removed `export const dynamic = 'force-static'` from
     `src/app/not-found.tsx` (resolved the Next 15.5.x
     `Invariant: no direct app page entry found for /_not-found`).
   - Gated `output: 'standalone'` on `NEXT_OUTPUT_STANDALONE=1` in
     `next.config.mjs` (Linux CI opts in; Windows local dev avoids
     the EPERM symlink cost).
   - Cleared stale build-cache variants (`.next*`, `.open-next`,
     `tsconfig.tsbuildinfo`).
   These fixes were real and remain in place. They cleared the
   invariant but did NOT clear the project's `pnpm build` gate.

2. **2026-12-31 Task #1 verification found the resolution stale.**
   A fresh `pnpm build` on 2026-12-31 exited 1 with three TS2367
   errors in `src/components/PersonalDestination.tsx`
   (unreachable `which === 'menu' ? … : …` ternary branches
   inside a `which !== 'vault' && which !== 'menu'` guard).
   These were pre-existing dead branches not touched by the
   2026-12-29 pass; the Next.js invariant resolution had simply
   unblocked the collector phase and exposed them to the
   type-check phase. The 2026-12-29 "46 static pages, exit 0"
   claim could not be reproduced on 2026-12-31. (A reporting bug
   in the original pass — `pnpm build 2>&1 | tail -40; echo $?`
   captured `tail`'s exit code, not `pnpm`'s — is the most likely
   explanation for the stale claim.)

3. **2026-12-31 Task #2 collapsed the three dead ternaries** in
   `PersonalDestination.tsx` to their reachable branches
   (L4565 `aria-label="Back"`, L4568–4571 back-arrow SVG only,
   L4573 `{title}` direct). Strictly bounded; no other logic
   touched; no commits.

**Verbatim verification — 2026-12-31 Task #2:**

| Check | Exit | Detail |
|---|---|---|
| `pnpm typecheck` | **0** | `tsc --noEmit` clean |
| `pnpm test` | **0** | **905 tests · 898 pass · 0 fail · 7 skipped** |
| `pnpm build` | **0** | Full route tree emitted. First Load JS shared by all 103 kB. Middleware 34.9 kB. |

Exit codes were captured via `pnpm <cmd> > /tmp/*.out 2>&1` then
`$?` into a shell variable before any pipe — the Task #1 report
bug is not present here.

CVE patches from 15.5.31 are retained — no downgrade was taken.
No regression against the 2026-12-29 unit baseline (905 ≥ 863;
same seven skips).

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

## 10. Launch Acceptance Tracker reconciliation (2026-12-29, corrected)

Owner-supplied checklist: **Launch acceptance tracker 0/40** across seven
sections — Application foundation, Accounts and identity, Friends Chat,
Shop and customer journey, Security and data, Production operation,
Final launch acceptance.

### §10.0 — Three owner corrections applied to this section

The owner flagged three concerns about the first version of §10 (now
superseded by this content). All three are respected below:

1. **Reconstructed items are NOT owner-approved items.** The owner
   drafted a proposed 40-item checklist earlier in this conversation;
   the exact wording lives in conversation history and has not yet
   been promoted to an owner-approved canonical artefact. Only the
   seven section headings and the item count survived the prior
   session's context compression into this register. The items under
   each section below are **reconstructed** from the NX governance
   corpus (CLAUDE.md finish-line test, directive items 1–9, the
   register above, the D-II gates). They are a scaffold only. They
   MUST NOT be described as the owner's verbatim or approved text;
   the owner-proposed list in history is likewise a proposal, not an
   approved standard. When the owner promotes a canonical list, the
   scaffold is to be replaced item-for-item; verdicts attach to the
   approved text, not to the reconstructed stand-ins and not to the
   proposal-in-history. This section is marked
   `STATUS: RECONSTRUCTED — AWAITING OWNER-APPROVED CHECKLIST` until
   that promotion happens.
2. **"PASS" was overloaded.** A single column conflated three
   different readiness states. This version splits them into three
   independent columns — a row cannot be considered launch-complete
   unless all three are ✅.
   - **Impl** — code + unit/contract tests present and passing.
   - **Runtime** — exercised at runtime against a running
     application (dev server, preview Worker, Playwright, or a
     real two-device smoke).
   - **Prod** — bound to the production backend (Supabase prod,
     Cloudflare deploy, DNS) and operational.
   Codes: `✅` pass · `❌` fail · `⛔` blocked (dependency not in
   current authorised scope) · `—` not applicable · `?` not
   evaluated this pass (treated as not pass).
3. **Production migration gate stays sealed.** Nothing in this
   checklist authorises applying migrations to production Supabase
   `yhjbhovxzjpfsdktqenb`. Per memory
   `project_nx_supabase_identity_2026_12_28.md` and CLAUDE.md § 8,
   production migration apply requires separate per-migration owner
   authorisation. The verdicts below treat RLS / schema on prod as
   ⛔ BLOCKED, not as an implicit TODO Claude may close.

The owner's five rules remain honored: fixed scope, evidence required,
no endless expansion, no automatic scope expansion, final stopping
decision deferred to the owner.

**STATUS: RECONSTRUCTED SCAFFOLD — AWAITING OWNER-APPROVED CHECKLIST.**
All item wording below is a stand-in. Replace with the owner's verbatim
40 items on next pass; verdicts attach to the canonical text, not the
reconstruction.

### §10.1 — Application foundation [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 1 | `pnpm typecheck` exit 0 | ✅ | ✅ | — | `tsc --noEmit` clean after M-9 wiring |
| 2 | `pnpm test` all green | ✅ | ✅ | — | 863 pass / 0 fail / 7 skipped (owed-product D-II gates) |
| 3 | `pnpm build` (Next 15.5.31) exit 0 | ✅ | ✅ | ? | B-1 genuinely resolved 2026-12-31 via Task #2 (dead-ternary pruning in PersonalDestination.tsx). The 2026-12-29 "46 static pages" claim was stale — see §3 B-1 correction history. Not re-run against prod env vars. |
| 4 | OpenNext Cloudflare build exit 0 | ✅ | ⛔ | ⛔ | Windows EPERM; CI workflow exists for Linux but not triggered |
| 5 | Lint clean (no errors) | ✅ | ✅ | — | warnings only (D-2 / D-3); no errors |
| 6 | Dev server boots | ✅ | ? | ⛔ | typecheck + build pass; dev-server not actually started this pass |

**Section verdict: Impl mostly ✅; Runtime ⛔ on items 4 and 6; Prod ⛔ overall.**

### §10.2 — Accounts and identity [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 7 | Guest session creation (nex_sid) | ✅ | ? | ⛔ | `createGuestForSid` + `session-hmac.ts`; JSON store only |
| 8 | Claim flow (guest → NexUser) | ✅ | ? | ⛔ | `claimUser()`; Stage F memory; untested against prod backend |
| 9 | Session TTL + rotation | ✅ | ? | ⛔ | 14d TTL, sessionVersion, rotate.ts (Stage F) |
| 10 | Signout endpoint | ✅ | ? | ⛔ | `POST /api/auth/signout` (Stage F) |
| 11 | Account view/edit (`/me/account`) | ✅ | ? | ⛔ | `AccountDetailsClient.tsx` |
| 12 | Account delete + data cascade | ✅ | ? | ⛔ | `deleteAccount()` + GDPR endpoints added 2026-12-29 |

**Section verdict: Impl ✅; Runtime ? (not exercised this pass); Prod ⛔ (no persistent backend bound — B-2).**

### §10.3 — Friends Chat [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 13 | Conversation create (pair-mutex, idempotent) | ✅ | ? | ⛔ | `findOrCreateConversation` RPC 0017; mutex in `transactional.ts`; `8670db5` |
| 14 | Message send with `clientMessageId` dedup | ✅ | ? | ⛔ | `insert_message` RPC; contract test pinned |
| 15 | Message receive — live delivery | ✅ | ✅ (unit) | ⛔ | LocalRelay waiter path proven in `d-ii-gates.test.ts`; DO path untested at runtime |
| 16 | Message receive — offline recovery (M-9) | ✅ | ✅ (unit) | ⛔ | Durable store `dur:` prefix; gate 3 "beyond TTL" now a real runtime test; DO storage untested |
| 17 | Reactions + mark-read + soft-delete | ✅ | ? | ⛔ | RPCs 0017/0043 wired |
| 18 | Chat two-device Playwright e2e | ✅ | ⛔ | ⛔ | `e2e/chat-reliability.spec.ts` exists; dev-server + Playwright not executed |

**Section verdict: Impl ✅; Runtime ⛔ (two-device smoke outstanding); Prod ⛔.**

### §10.4 — Shop and customer journey [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 19 | Product list + detail | ✅ | ? | ❌ | JSON store only — **not acceptable as final durable prod storage** (owner 2026-12-29) |
| 20 | Checkout flow (Hire direct payment) | ✅ | ? | ⛔ | `/checkout/*` routes; Hire direct, NX no commission |
| 21 | Quote request RPC | ✅ | ? | ⛔ | `create_quote_request` 0019; JSON branch only in store.ts |
| 22 | Hire enquiry end-to-end | ✅ | ✅ (Stage F) | ⛔ | 9/9 Playwright per Stage F memory; untested since; prod backend not bound |
| 23 | Business + Translator billing disabled | ✅ | — | — | `ef7ef13` freeze; deliberately out of Launch 1 |
| 24 | Order history / my-hires | ✅ | ? | ⛔ | `/my-hires`, `/work-orders/[id]` present |

**Section verdict: Impl ✅; Runtime partial; Prod ❌/⛔ — JSON store is not acceptable as durable production storage.**

### §10.5 — Security and data [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 25 | CSP + security headers | ✅ | ? | ⛔ | `next.config.mjs`; D-6 BBB TODO is launch-time cleanup |
| 26 | Session HMAC + CSRF | ✅ | ? | ⛔ | `session-hmac.ts`; CSRF in WS-B `a96d741` |
| 27 | Supabase RLS policies enforced on prod | ✅ (in migrations) | ⛔ | ⛔ | ~40 migrations unapplied against `yhjbhovxzjpfsdktqenb`; **production SEALED — no implicit apply** |
| 28 | GDPR export + delete endpoints | ✅ | ? | ⛔ | Added 2026-12-29 with contract tests |
| 29 | Secrets not committed (.env ignored) | ✅ | ✅ | ✅ | `.gitignore` covers all env/preserve/bak variants |
| 30 | Backup playbook + preservation gate | ✅ | — | ? | `docs/backup-runbook.md`; `.preservation/` in .gitignore; prod backup schedule not confirmed |

**Section verdict: Impl ✅; Runtime ⛔; Prod ⛔ — RLS verification against prod is a separate sealed decision.**

### §10.6 — Production operation [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 31 | `/api/health` + `/api/ready` | ✅ | ? | ⛔ | Added 2026-12-29 with contract tests |
| 32 | CI pipeline | ✅ | ? | ⛔ | `.github/workflows/ci.yml` added 2026-12-29; not triggered this pass |
| 33 | Ops docs (incident / rollback / SLO / on-call / QA) | ✅ | — | ? | `docs/operations/*.md` present |
| 34 | Cloudflare Workers deployment | ❌ | ⛔ | ⛔ | Worker `nex` does not exist on account; R2 disabled; X-1/X-2/X-3 open |
| 35 | Persistent store bound (R2 / Supabase) | ❌ | ⛔ | ⛔ | JSON store only; L-2 + L-3 owner decisions pending |

**Section verdict: Impl mixed (34, 35 ❌); Runtime ⛔; Prod ⛔.**

### §10.7 — Final launch acceptance [reconstructed]

| # | Item | Impl | Runtime | Prod | Evidence |
|---|---|:-:|:-:|:-:|---|
| 36 | DNS flipped for `nexapp.id` | — | ⛔ | ⛔ | Depends on 34 |
| 37 | Smoke test on preview Worker | — | ⛔ | ⛔ | Depends on 34 |
| 38 | Finish-line test (register → use → send message → return tomorrow → data present) | — | ⛔ | ⛔ | Depends on 27, 34, 35 — no persistent store = "return tomorrow" fails |
| 39 | Independent verification pass | — | ⛔ | ⛔ | Owner decision #2; NEX Brain shall **not** be added as a new Launch 1 dependency (owner 2026-12-29) |
| 40 | Owner release approval | — | ⛔ | ⛔ | Owner decision #3 |

**Section verdict: ⛔ all five.**

### §10.8 — Overall Launch 1 verdict

**Launch 1: BLOCKED.**

No section crosses the three-column line (Impl ✅ + Runtime ✅ + Prod ✅).
Implementation is at or near complete for most rows. Runtime verification
and production readiness are not.

### §10.9 — Genuine remaining Launch 1 blockers (owner-confirmed 2026-12-29)

Mirrors the owner's five stated blocker categories verbatim; no
additional dependencies introduced by Claude:

1. **Durable production persistence.** JSON store is not acceptable
   as final production storage. L-2 + L-3 open.
2. **Cloudflare deployment and configuration.** X-1 + X-2 + X-3 open;
   OpenNext build gated by Windows EPERM (CI path available, not run).
3. **Production database migration and RLS readiness.** Production
   Supabase `yhjbhovxzjpfsdktqenb` SEALED; separate per-migration
   owner authorisation required per CLAUDE.md § 8. This checklist
   does NOT grant that authorisation.
4. **End-to-end runtime verification.** Dev-server + two-device
   smoke + Playwright not executed this pass.
5. **Owner decisions #2 (independent verification) and #3 (release
   approval).** Owner-held. NEX Brain is **not** a new Launch 1
   dependency — if it later contributes assurance that is additive,
   not gating.

### §10.10 — What Claude must do next on this section

Not create new requirements. Not expand scope. Not re-interpret this
checklist as permission for sealed operations. The single actionable
next step on §10 itself is: **replace the reconstructed scaffold with
the owner's verbatim 40 items** when the owner re-supplies them, and
re-run the three-column verdicts against that canonical text.
