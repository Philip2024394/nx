# NEX Creator Hire — Work Order System specification

**Status:** Stage 1 (repository audit) + Stage 2 (architecture, data model, migration readiness, migration proposal, rollback plan, test plan). **Stage 3 implementation is withheld.** This document is research only.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Date:** 2026-12-25.
**Predecessors:**
- `AUDIT.md`, `TWO-CARD-CREATE-AUDIT.md`
- `CREATOR-SERVICES-RECOMMENDATION.md`
- `CREATOR-SERVICES-FINAL-PRESPEC.md`
- `CREATOR-SERVICES-FINAL-RECONCILIATION.md`
- `SUPABASE-MIGRATION-READINESS.md`

**Governance envelope (standing):** No source edits. No migrations applied. No commits. No pushes. No deployment. No payment activation. No external provider engagement. This document proposes SQL and TypeScript and quotes them inline for review; nothing is authored as an executable file.

---

## 0. The STOP gate

The owner's task specifies: *"Stop if transactional Supabase persistence is not genuinely ready. No JSON fallback."*

**This document reaches that stop gate and names the blocker.** The Work Order system cannot be built honestly on the existing JSON sidecar store. The Chat + HireEnquiry + Product persistence migrations (`SUPABASE-MIGRATION-READINESS.md`) are the foundation that Work Order sits on. Until those are applied under owner approval, Work Order implementation is withheld.

What this document does deliver: the full repository audit (§1), the Work Order architecture and data model that the migration must support (§§2–11), the API permission matrix (§12), the migration proposal and rollback plan (§13), the test plan (§14), and the honest BUILT/WIRED/VERIFIED/REMAINING/BLOCKED compiled against today's repository (§15).

---

## 1. Stage 1 — Repository audit (current baseline, 2026-12-25)

### 1.A Creator Hire / Services current state

- **No `HireEnquiry` type, API route, or component.** Grep across `src/lib/types.ts`, `src/app/api/hire/**`, `src/components/**hire**` returns matches only in the research docs.
- **No `WorkOrder` references anywhere** in source.
- **No `productKind` field on Product** (`src/lib/types.ts:309–384`).
- **No `turnaround` field on ProductVariant** (`src/lib/types.ts:397–419`).
- **No `hasPublishedServiceProducts`** on NexUser or FeedPostView.creator.

### 1.B Shop + product editor current state

- **`Product`** (`src/lib/types.ts:309–384`): `id, shopUserId, name, description, priceMinor, currency, images[], published, status('draft'|'published'|'paused'), sku, condition, departmentId, categoryId, spec, stockStatus, dispatchTime, sampleRequestTime, tags[], softDeletedAt, purgedAt, specifications[], variants[], discountPct, discountEndsAt, createdAt, updatedAt`.
- **`ProductVariant`** (`src/lib/types.ts:397–419`): `id, label, attributes[], priceMinor, sku, image, axis, value, priceMinorOverride, stockOverride, stockStatusOverride, sortOrder`.
- **`ProductEditor`** (`src/components/products/ProductEditor.tsx`) mounts eight ported editors including `VariantsBuilder` (`src/components/products/VariantsBuilder.tsx`) with 10 axes (size, colour, material, package, duration, style, finish, fit, pack_size, other).
- **Two-stage soft-delete already present** (`softDeletedAt` + `purgedAt`, per Q5 2026-12-22). The prior FINAL-PRESPEC claim that `products.deleted_at` needs adding is **superseded** — the field already exists on the TypeScript type as `softDeletedAt`; the Postgres schema must match this naming when migrated.

### 1.C Chat + message current state

- **`POST /api/messages/route.ts:54–73`** still rejects attachments with HTTP 413 (`[📎 attachment]` and `[📷 photo]` body prefixes blocked). Server-side attachment storage is not provided for free personal content. This rejection matters for Work Order: ordinary Chat messages do not carry attachments; Work Order evidence lives on `work_order_evidence` records, not on messages.
- **`Message`** (`src/lib/types.ts:509–556`): `replyToStatusId, replyToMessageId, replyToPreview, reactions (Record<string, string[]>), deletedForEveryoneAt, deletedBy, readAt?`. **No `kind` discriminator.** Work Order opener-message proposal (FINAL-PRESPEC §1, SUPABASE-MIGRATION-READINESS §2.4) still needs a `kind` column add.
- **`findOrCreateConversation`** (`src/lib/data/store.ts:1395–1419`) and **`addMessage`** (`src/lib/data/store.ts:1446–1462`) both mutate the in-memory singleton and schedule 50ms-debounced `persistSoon()`. **No transaction wrapping. No rollback.**

### 1.D Vault / storage / upload infrastructure — **operational**

This is the most important Stage 1 finding and revises the prior model:

- **`src/app/api/upload/live-media/route.ts` does NOT exist** (confirmed — the endpoint referenced by `PublishForm` is still missing).
- **`src/app/api/vault/items/route.ts`** is **operational.** Line 41 hardcodes `const BUCKET = 'vault-media'`. The route uses `client.storage.from(BUCKET).upload()`, `.createSignedUrls()`, `.remove()` (Supabase Storage).
- **`src/app/api/vault/items/[id]/route.ts`** handles individual item deletion.
- **`src/lib/vault/types.ts`** defines `VaultItemKind ('photo'|'video')`, `VaultItem`, `VaultQuota`, `VaultUnlockState`, `VaultSession`, `VaultEntitlementView`.
- **This is a working, production-grade, Supabase-Storage-backed, entitlement-gated, signed-URL-based media persistence pattern.** Work Order evidence storage should reuse this pattern (new bucket, similar architecture) — see §9.

### 1.E Notification infrastructure — **limited**

- **`src/app/live/notifications/page.tsx`** renders a **Connect-request inbox only** — accept/decline/block/withdraw. There is no general push, email, or badge notification system.
- **`src/components/live/ConnectInbox.tsx`** manages Connect actions with a per-fetch expiry sweep.
- **`Message.readAt?`** exists but there are no bulk unread counts or notification badges in the repo.
- **Gap:** Work Order notifications (§17 below, 15 trigger events) have no existing home. Either (a) extend the Connect-notifications surface into a general notifications surface, or (b) use in-conversation message events as the only notification channel for v1 and defer push/email. Owner decision needed.

### 1.F Supabase binding state — **partial**

This also revises the prior model:

- **`.env.local` has live `NEX_SUPABASE_URL` and `NEX_SUPABASE_SERVICE_ROLE`** (local dev). Not committed. Not the production binding; owner-approved production binding is still a separate step.
- **No new migration files beyond `migrations/0013_live_feed.sql`.** The directory still contains exactly 13 review-only migrations.
- **Billing, HQ, and Vault routes DO use `admin()`:**
  - `src/app/api/billing/checkout/session/route.ts`, `billing/history/route.ts`, `billing/portal/route.ts`, `billing/stripe/webhook/route.ts`
  - `src/app/api/hq/event/route.ts`, `hq/pageview/route.ts`, `hq/signin/route.ts`
  - `src/app/api/vault/items/route.ts`
- **Product + Chat + Session write paths still JSON-only.** No `admin()` import in any route that writes products, messages, conversations, or quotes.
- **`src/lib/server/entitlement-resolver.ts:85-88`** remains the only Supabase read in the product path (plus Vault's own reads).
- **Net result:** The Supabase client is wired for a subset of writes (billing, HQ, Vault), but **not for the three tables Work Order depends on**: conversations, messages, hire_enquiries. Those migrations are still unauthored.

### 1.G Session + claim state

- **`src/app/api/claim/route.ts:30–56`** still accepts only `displayName, slug, country, about, acceptedTerms, acceptedPrivacy`. **No email, no phone, no OTP.**
- **No OTP delivery infrastructure.** No `otp` matches in claim or session paths.
- **HMAC cookie session** at `src/middleware.ts:60–76, 105–111` unchanged. Not Supabase Auth.

### 1.H Test infrastructure

- **Vitest** unit/integration: 301 `.test.ts` / `.spec.ts` files across the codebase. No `vitest.config.*` found at root.
- **Playwright E2E**: `playwright.config.ts` + 20 specs in `/e2e`, including `claim-flow.spec.ts`, `messaging-flow.spec.ts`, `sponsorship-booking.spec.ts`.
- **No Postgres-backed test tier.** No Docker-compose, no test DB bootstrap.

### 1.I Deadline / countdown / time infrastructure — **reusable pattern exists**

- **`ContactInvitation.expiresAt`** (`src/lib/types.ts:223`) — 24h TTL.
- **`ShopSubscription.expiresAt`** (`src/lib/types.ts:277`) — billing expiry.
- **`ConnectRequest`** 72h TTL with `CONNECT_TTL_MS = 72*60*60*1000`, `expiresAtFor()`, `remainingLabel()` helpers (`src/lib/live/connect-expiry.ts:16–48`).
- **Sponsorship state machine** (`src/lib/live/sponsorship/store/state-machine.ts:375–412`) has `markExpiredCampaigns()` that sweeps the store and auto-transitions `confirmed → expired` where `expiresAt <= now`. Valid transitions at lines 99–100: `confirmed: ['expired','cancelled']`, `expired: []` (terminal).
- **Work Order should reuse this pattern** — server-authoritative `deadline_at timestamptz`, sweep function `mark_overdue_work_orders()` (not a user action; a scheduled or on-demand transition), client-side countdown from server timestamp, timezone presentation at render. See §8.

### 1.J Soft-delete pattern already established

Two-stage reversible delete (`softDeletedAt` then `purgedAt`) is the sealed owner pattern for Products. Work Order evidence and submissions must follow the same pattern — soft-delete only; hard-delete is reserved for a separate purge job out of scope here.

---

## 2. Objective and invariants preserved

The Work Order system activates after a customer hires a creator via NEX Chat. It records agreed scope, countdown, evidence-backed progress updates, structured customer comments, a permanent append-only timeline, final submission, customer review, on-time result, optional direct tip, and fair failure handling.

### 2.1 Invariants (owner-sealed, carried forward unchanged)

1. Creator Services attached to the creator (not individual posts).
2. Shop = single source of truth for service descriptions, images, prices, variants.
3. Creator Services use the existing Shop product editor.
4. Creator Hire does not use Shop checkout.
5. **NEX does not collect, hold, route, or custody Creator Hire payments.**
6. **0% NEX commission on Creator Hire.**
7. Customer and creator agree scope and payment directly.
8. Creator Hire remains separate from Live Sponsorship; no rule inheritance.
9. No escrow, automatic payment release, or payment custody.
10. **No fabricated completion, ratings, or evidence.**

### 2.2 Additional invariants introduced by Work Order

11. **Original agreed scope is immutable.** Amendments are separate records with mutual confirmation.
12. **Evidence is mandatory for every progress update.** No update is recorded as successful without a successfully stored evidence file.
13. **Timeline is append-only from the user-facing application.** Historical events cannot be edited or deleted by either party.
14. **On-time status is server-calculated** from server-recorded final-submission timestamp against the currently agreed deadline.
15. **NEX never claims an unverified tip was paid.** If the customer selects a tip option, the record is labelled "customer reported intention to tip, paid directly outside NEX" — never "paid" or "received."
16. **A failed completion is not an automatic public one-star review.** Public ratings require a separate review flow (not in v1).

---

## 3. Customer and creator journey

### 3.1 Before Work Order activation

1. Customer selects a creator service (Shop product with `productKind = 'creator_service'`) and a variant.
2. Customer taps **Hire Creator**.
3. If guest, customer completes claim with recoverable handle (shared `/api/claim` extension — open OTP blocker from `SUPABASE-MIGRATION-READINESS.md` REMAINING #13).
4. Customer and creator converse in NEX Chat and agree scope, price, deliverables, deadline, milestones, required evidence.
5. HireEnquiry record carries the server-authoritative snapshot (per FINAL-PRESPEC §1).

### 3.2 Scope confirmation — two-party gate

The Work Order cannot activate unilaterally. Both parties must confirm the same Work Order summary before activation.

Flow:
- Creator drafts the Work Order summary: description, deliverables, price, currency, deadline, milestones.
- Customer sees the draft in Chat with a confirmation action. Customer confirms (or proposes edits).
- Once customer confirms, creator must also re-confirm the final version. The two confirmations record separately; both must exist before activation.
- The confirmed summary is the **immutable original agreed scope**.

### 3.3 Activation

On both confirmations present:
- Create `work_orders` row.
- Link to the existing `hire_enquiries` row.
- Link to the existing `conversations` row.
- Record both party confirmations with timestamps.
- Start countdown (server-authoritative `deadline_at`).
- Status: **IN PROGRESS**.
- Create the initial timeline event `work_order_created`.

Entry points to the Work Order page:
- Chat conversation (banner above the message composer).
- Creator inbox and public profile (creator-side).
- Customer "My Hires" list (customer-side; new surface — small).

---

## 4. Work Order page — layout requirements

### 4.1 Header
- Creator name + profile image.
- Customer name + profile image.
- Service name (snapshot).
- Work Order reference (e.g. `WO-NX-######`).
- Current status pill.

### 4.2 Agreed work panel
- Original agreed description (immutable; from `work_orders.scope_description_snapshot`).
- Deliverables list (immutable).
- Price + currency (record only; no payment).
- Agreed deadline — displayed as local time with timezone label, and as a relative countdown.
- Any agreed milestones (if captured in v1; otherwise deferred).

### 4.3 Countdown (prominent)
- Live countdown computed as `deadline_at - serverTime()`.
- Labels: `2 days, 4 hours remaining`, `5 hours remaining`, `45 minutes remaining`, `Deadline passed — response required`, `Delivered on time`, `Delivered late`.
- **Server-authoritative:** the server emits `deadline_at` and `now_at` on the initial render; the client computes offset and ticks locally but reconciles against `now_at` at each poll/visibility-change.
- Survives refresh (deadline is a durable column, not a cookie).
- Changes only via mutually agreed amendment; original deadline + amendment history preserved.

### 4.4 Progress feed
- Chronological list of Work Order updates. Each update renders:
  - Creator name + timestamp.
  - Update description.
  - Evidence attachments (thumbnails, safe preview).
  - A **structured comments area** attached to that update (customer remarks + creator replies, chronological).
  - Reply input (customer or creator).

### 4.5 Status zone
- Current status, actions available to the viewer based on role.

### 4.6 Timeline accordion
- Append-only chronological list of all timeline events (see §11).

### 4.7 Visual style
- NEX palette: light grey/white interface, orange accent for actions and status active-states.
- Mobile-first, responsive down to 360×780 and 390×844.
- Clear distinction: creator updates = left-aligned with creator avatar; customer remarks = right-aligned with customer avatar.
- No project-management clutter. Single scroll surface per Work Order.

---

## 5. Data model

### 5.1 Entity list

- `work_orders` — one per activated Hire.
- `work_order_participants` — explicit (customer, creator) binding + confirmations. (Optional denormalisation; may fold into `work_orders` columns if only ever two parties — proposed below.)
- `work_order_updates` — creator-authored progress updates, each with at least one evidence item.
- `work_order_evidence` — evidence file references (bucket + path + signed-URL metadata).
- `work_order_comments` — customer remarks and creator replies attached to a specific update.
- `work_order_submissions` — final submission(s); multiple rows if changes requested and resubmitted.
- `work_order_amendments` — proposed changes (scope or deadline) with mutual-confirmation state.
- `work_order_timeline_events` — append-only durable event log.
- `work_order_deadline_history` — immutable record of each deadline change.
- `work_order_outcomes` — terminal state record (on-time result, cancellation reason, failure classification).
- `work_order_tips` — optional direct-tip intent record (never "paid" status).

### 5.2 Proposed schema (for a new review-only migration `0018_work_orders.sql`; **not authored as a file**)

```sql
-- new discriminator values on messages + products (also referenced in SUPABASE-MIGRATION-READINESS §2)
-- messages.kind check must include 'work_order_opener' and 'work_order_update_marker'
-- products.product_kind must include 'creator_service'

create table if not exists work_orders (
  id uuid primary key,
  reference text unique not null,  -- 'WO-NX-######'
  hire_enquiry_id uuid not null references hire_enquiries(id) on delete restrict,
  conversation_id text not null references conversations(id) on delete restrict,
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,
  -- immutable snapshot of agreed work (from scope-confirmation step)
  scope_description_snapshot text not null,
  deliverables_snapshot jsonb not null,            -- normalised list of deliverable strings
  price_minor_snapshot bigint not null,
  currency_snapshot text not null,
  milestones_snapshot jsonb,                       -- optional
  -- mutable deadline (changes must be mutually confirmed; history in work_order_deadline_history)
  deadline_at timestamptz not null,
  deadline_original timestamptz not null,
  -- confirmations
  creator_confirmed_at timestamptz not null,
  customer_confirmed_at timestamptz not null,
  -- status
  status text not null check (status in (
    'in_progress',
    'submitted_for_review',
    'changes_requested',
    'completed_on_time',
    'completed_late',
    'cancelled_by_customer',
    'cancelled_by_creator',
    'cancelled_mutual',
    'failed_review',
    'overdue_awaiting_response'
  )),
  final_submission_id uuid,                        -- nullable until final submission
  -- bookkeeping
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- idempotency on activation
  client_request_id text not null,
  unique (customer_user_id, creator_user_id, hire_enquiry_id)
);

create index work_orders_creator_status_idx on work_orders(creator_user_id, status);
create index work_orders_customer_status_idx on work_orders(customer_user_id, status);

create table if not exists work_order_updates (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  author_user_id uuid not null references users(id) on delete restrict,
  description text not null,
  created_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  -- enforcement: must have ≥1 evidence; enforced at RPC time
  client_request_id text not null,
  unique (work_order_id, client_request_id)
);

create table if not exists work_order_evidence (
  id uuid primary key,
  work_order_update_id uuid not null references work_order_updates(id) on delete restrict,
  storage_bucket text not null,          -- 'work-order-evidence' (new private bucket)
  storage_path text not null,            -- '<work_order_id>/<update_id>/<evidence_id>.<ext>'
  file_name text not null,
  content_type text not null,
  size_bytes bigint not null,
  sha256 text,
  uploaded_at timestamptz not null default now(),
  soft_deleted_at timestamptz
);

create table if not exists work_order_comments (
  id uuid primary key,
  work_order_update_id uuid not null references work_order_updates(id) on delete restrict,
  parent_comment_id uuid references work_order_comments(id) on delete restrict,
  author_user_id uuid not null references users(id) on delete restrict,
  body text not null,
  created_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  client_request_id text not null,
  unique (work_order_update_id, author_user_id, client_request_id)
);

create table if not exists work_order_submissions (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  description text not null,
  submitted_at timestamptz not null default now(),
  submission_type text not null check (submission_type in ('initial','resubmission')),
  server_on_time_flag boolean not null,            -- computed at insert time vs deadline_at
  -- resolution
  customer_action text check (customer_action in ('accepted','changes_requested')),
  customer_action_at timestamptz,
  customer_feedback text,
  soft_deleted_at timestamptz
);

create table if not exists work_order_amendments (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  proposer_user_id uuid not null references users(id) on delete restrict,
  kind text not null check (kind in ('scope','deadline','both')),
  proposed_deadline timestamptz,                   -- only for kind in ('deadline','both')
  proposed_scope_description text,                 -- only for kind in ('scope','both')
  proposed_deliverables jsonb,
  status text not null check (status in ('pending','accepted','rejected','withdrawn')),
  responded_user_id uuid references users(id),
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists work_order_deadline_history (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  from_deadline timestamptz not null,
  to_deadline timestamptz not null,
  amendment_id uuid not null references work_order_amendments(id) on delete restrict,
  changed_at timestamptz not null default now()
);

create table if not exists work_order_timeline_events (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  event_type text not null,  -- see §11 enumeration
  actor_user_id uuid references users(id),
  related_update_id uuid references work_order_updates(id),
  related_comment_id uuid references work_order_comments(id),
  related_submission_id uuid references work_order_submissions(id),
  related_amendment_id uuid references work_order_amendments(id),
  related_evidence_id uuid references work_order_evidence(id),
  payload jsonb,
  created_at timestamptz not null default now()
);

create index work_order_timeline_events_wo_idx on work_order_timeline_events(work_order_id, created_at);

create table if not exists work_order_outcomes (
  work_order_id uuid primary key references work_orders(id) on delete restrict,
  outcome text not null check (outcome in (
    'completed_on_time',
    'completed_late',
    'cancelled_by_customer',
    'cancelled_by_creator',
    'cancelled_mutual',
    'failed_to_complete_reason_unknown',
    'failed_customer_prevented',
    'failed_technical',
    'other_documented'
  )),
  outcome_notes text,
  reviewer_user_id uuid references users(id),       -- for failure review; null for auto outcomes
  decided_at timestamptz not null default now()
);

create table if not exists work_order_tips (
  id uuid primary key,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,
  intent text not null check (intent in (
    'customer_reported_tipped_externally',
    'customer_declined',
    'customer_selected_option_no_followup'
  )),
  amount_declared_minor bigint,                     -- nullable; customer may report amount or not
  amount_currency text,
  created_at timestamptz not null default now(),
  -- NEVER a 'paid' status. NEX did not process, verify, or custody any payment.
  check (intent != 'customer_reported_tipped_externally' or amount_declared_minor is not null)
);
```

Notes:
- All foreign keys use `on delete restrict`. Soft-delete (`soft_deleted_at`) is the only removal path from the UI. This enforces owner invariant #13 (timeline cannot be rewritten).
- Snapshot columns are **write-once at insert.** Enforcement is at the RPC layer (see §6) and can be augmented with a trigger refusing updates on snapshot columns.
- Idempotency: `unique(customer_user_id, creator_user_id, hire_enquiry_id)` prevents duplicate activation. `unique(work_order_id, client_request_id)` on updates and comments prevents duplicate posts under retry.
- `work_orders.final_submission_id` is a forward reference to `work_order_submissions`. Set after final submission is inserted. Not a FK constraint to avoid circular dependency at insert time; enforced at RPC.

---

## 6. Status state machine

### 6.1 States

```
             (two confirmations received)
                       |
                       v
                  IN_PROGRESS -----------+
                     | | |               |
   (create update)   | | | (propose amd) |
       <-------------+ | +-------------> |
                       |                 |
   (overdue sweep)     v                 v
   OVERDUE_AWAITING_RESPONSE   (amendment flow — may update deadline, remains IN_PROGRESS)
                       |
       (creator submits final)
                       v
            SUBMITTED_FOR_REVIEW
                     |     |
      (accept)       |     | (request changes)
            +--------+     +--------+
            v                       v
   COMPLETED_ON_TIME         CHANGES_REQUESTED
     or COMPLETED_LATE              |
   (terminal)                  (creator resubmits)
                                    |
                                    v
                        SUBMITTED_FOR_REVIEW
                        ... (cycle; preserved)

Cancellation paths (any non-terminal state):
  CANCELLED_BY_CUSTOMER, CANCELLED_BY_CREATOR, CANCELLED_MUTUAL  (terminal)

Failure path (after OVERDUE_AWAITING_RESPONSE + review period):
  FAILED_REVIEW  (terminal, with work_order_outcomes row documenting cause)
```

### 6.2 Transition table (allowed)

| From | To | Actor |
|---|---|---|
| (none) | `in_progress` | RPC `activate_work_order()` — both confirmations present |
| `in_progress` | `overdue_awaiting_response` | server sweep when `deadline_at <= now()` |
| `in_progress` | `submitted_for_review` | creator RPC `submit_final_work()` |
| `overdue_awaiting_response` | `submitted_for_review` | creator RPC `submit_final_work()` (late) |
| `overdue_awaiting_response` | `failed_review` | reviewer RPC after review period elapses |
| `submitted_for_review` | `completed_on_time` | customer RPC `accept_submission()` AND `server_on_time_flag=true` |
| `submitted_for_review` | `completed_late` | customer RPC `accept_submission()` AND `server_on_time_flag=false` |
| `submitted_for_review` | `changes_requested` | customer RPC `request_changes()` |
| `changes_requested` | `submitted_for_review` | creator RPC `submit_final_work()` resubmission |
| (any non-terminal) | `cancelled_by_customer` / `cancelled_by_creator` / `cancelled_mutual` | cancellation RPC |

Every transition inserts a `work_order_timeline_events` row **in the same transaction** as the state change.

### 6.3 Terminal states

- `completed_on_time`
- `completed_late`
- `cancelled_by_customer`
- `cancelled_by_creator`
- `cancelled_mutual`
- `failed_review`

Terminal states still allow adding timeline events of type `appeal_outcome_recorded` (owner-approved review process) but do not re-open the state.

---

## 7. Transaction boundary design — proving atomicity

This is the owner's specific challenge: *"Prove that the required database operations share a PostgreSQL transaction boundary... Do not assume that using Supabase automatically makes multiple operations atomic."*

Every state-changing action on a Work Order **must** be wrapped in a single-transaction RPC function (`security definer`, `set search_path = public`). The following RPCs are required. Each one is listed with the exact rows it must insert/update/upsert in one transaction.

### 7.1 `activate_work_order()`

Preconditions: both `creator_confirmed_at` and `customer_confirmed_at` non-null in the pending draft; a valid `hire_enquiry_id` and `conversation_id`; idempotency key on `(customer_user_id, creator_user_id, hire_enquiry_id)`.

Single-transaction writes:
1. Insert `work_orders` row with status `in_progress`.
2. Insert `work_order_timeline_events` row `work_order_created`.
3. Insert `work_order_timeline_events` row `customer_confirmed_scope` and `creator_confirmed_scope`.
4. Insert a `messages` row of `kind='work_order_opener'` with reference to `work_order_id` (requires `messages.work_order_id uuid` column add — see §13 migration).
5. Return `(work_order_id, reference, is_new)`.

If any insert fails, the transaction rolls back and no partial row exists.

### 7.2 `create_work_order_update()`

Preconditions: caller is the creator of the work order; status in `('in_progress','overdue_awaiting_response','changes_requested')`; at least one evidence record present (the RPC takes an array of pre-uploaded evidence file paths — see §9 on the upload sequence).

Single-transaction writes:
1. Insert `work_order_updates` row.
2. Insert N `work_order_evidence` rows referencing the pre-uploaded Storage objects.
3. Insert `work_order_timeline_events` row `creator_posted_update` with `related_update_id`.
4. Return `(update_id, evidence_ids[])`.

**Honest claim:** the DB rows commit atomically. The **file uploads** happen BEFORE the RPC call and are a separate concern — see §9.4 for the orphan-file handling policy.

### 7.3 `post_work_order_comment()`

Preconditions: caller is customer or creator of the work order; target update not soft-deleted.

Single-transaction writes:
1. Insert `work_order_comments` row.
2. Insert `work_order_timeline_events` row `comment_posted`.
3. Return `comment_id`.

### 7.4 `propose_deadline_amendment()` / `respond_to_amendment()`

`propose_deadline_amendment()`:
1. Insert `work_order_amendments` row with `status='pending'`.
2. Insert `work_order_timeline_events` `amendment_proposed`.

`respond_to_amendment()`:
1. Update `work_order_amendments.status` and `responded_user_id`, `responded_at`.
2. If accepted and `kind in ('deadline','both')`: insert `work_order_deadline_history` row, update `work_orders.deadline_at`.
3. Insert `work_order_timeline_events` `amendment_accepted` or `amendment_rejected`.

All three/four writes in one transaction.

### 7.5 `submit_final_work()`

Preconditions: caller is creator; status in `('in_progress','overdue_awaiting_response','changes_requested')`; at least one evidence record on the submission.

Single-transaction writes:
1. Insert `work_order_submissions` row with `server_on_time_flag = (now() <= work_orders.deadline_at)`.
2. Insert N `work_order_evidence` rows (final submission evidence; same table, different `work_order_update_id` — or add a parallel `work_order_submission_id` FK; cleaner alternative is to let final submission also have a synthetic update record. **Design decision pending owner review:** I propose the latter — a hidden `work_order_updates` row of kind `final_submission_marker` carrying the evidence, with the public-facing `work_order_submissions` row referencing it. Simpler schema, consistent evidence pattern. Open decision S-WO-1).
3. Update `work_orders.status` to `submitted_for_review`, set `work_orders.final_submission_id`.
4. Insert `work_order_timeline_events` `final_work_submitted`.
5. Return `(submission_id, server_on_time_flag)`.

### 7.6 `accept_submission()`

Preconditions: caller is customer; status `submitted_for_review`.

Single-transaction writes:
1. Update `work_order_submissions` row with `customer_action='accepted'`, `customer_action_at=now()`.
2. Update `work_orders.status` to `completed_on_time` or `completed_late` based on `server_on_time_flag`.
3. Insert `work_order_outcomes` row.
4. Insert `work_order_timeline_events` `submission_accepted` + `work_order_completed`.
5. Return `(outcome, on_time)`.

### 7.7 `request_changes()`

Single-transaction writes:
1. Update `work_order_submissions` with `customer_action='changes_requested'`, `customer_feedback`.
2. Update `work_orders.status` to `changes_requested`.
3. Insert `work_order_timeline_events` `changes_requested`.

### 7.8 `cancel_work_order()`

Takes `requested_by`, `other_party_agreement_bool`, `reason`.

Single-transaction writes:
1. Update `work_orders.status`.
2. Insert `work_order_outcomes` row.
3. Insert `work_order_timeline_events` `cancelled`.

### 7.9 `mark_overdue_work_orders()`

Server-only sweep; no user action.

For each row where `status='in_progress' and deadline_at <= now()`:
1. Update `work_orders.status` to `overdue_awaiting_response`.
2. Insert `work_order_timeline_events` `deadline_passed`.
3. (Notification enqueue — out of transaction; notification layer is eventual.)

All updates for a given row run as one transaction; the sweep iterates rows, not a single large transaction over the whole table.

### 7.10 `record_failure_review()`

Reviewer-authored (admin role, not in v1 unless an owner-approved admin surface exists); otherwise automatic after a review-period timeout.

Single-transaction writes:
1. Update `work_orders.status` to `failed_review`.
2. Insert `work_order_outcomes` row with `outcome` and `outcome_notes`.
3. Insert `work_order_timeline_events` `failure_recorded`.

### 7.11 `record_tip_intent()`

Preconditions: caller is customer; work_order is in a `completed_*` state.

Single-transaction writes:
1. Insert `work_order_tips` row with `intent` = `customer_reported_tipped_externally` | `customer_declined` | `customer_selected_option_no_followup`.
2. Insert `work_order_timeline_events` `tip_intent_recorded`.
3. **Never** write a "paid" status. The UI label is always "customer reported" or "customer indicated intent" — never "received" or "paid."

### 7.12 What this transaction design does NOT make atomic

- **Evidence file upload and the RPC are not a single transaction.** Files are stored in Supabase Storage (external to Postgres transaction). Upload → RPC must handle orphan files (§9.4).
- **Notifications are eventual.** Enqueuing a notification is explicitly outside the RPC transaction so that notification-layer failure does not roll back a correct status transition. Notifications are a side effect, not a durability guarantee.
- **The chat follow-up messages a customer types after Work Order activation are not atomic with the Work Order.** They flow through the regular `POST /api/messages` write path, which must itself be migrated to a transactional RPC per `SUPABASE-MIGRATION-READINESS.md §6`. This is the blocker: Work Order cannot be honestly built until Chat's write path is transactional too.

---

## 8. Countdown and deadline handling

### 8.1 Server-authoritative time

- `work_orders.deadline_at timestamptz` is the single source of truth.
- API responses that render the Work Order page include `now_at: timestamptz` from the server as a sibling.
- The client ticks locally for smoothness but **reconciles against `now_at`** on each poll or on `visibilitychange`.
- `server_on_time_flag` is computed at `submit_final_work()` time using `now() <= work_orders.deadline_at` inside the RPC. The client's clock is never trusted for this.
- Timezone presentation: server returns `deadline_at` (UTC ISO 8601); client renders in viewer's local timezone with a human label including abbreviation (`19:00 GMT`, etc.).

### 8.2 Overdue sweep

- `mark_overdue_work_orders()` runs on a schedule (e.g., Supabase pg_cron every minute) OR on-demand at each Work Order page read if the schedule is not available. On-demand works in v1; scheduled is better but needs owner approval for pg_cron.
- Follows the sponsorship precedent at `src/lib/live/sponsorship/store/state-machine.ts:375–412` (`markExpiredCampaigns()`).

### 8.3 Deadline change

- Unilateral change is forbidden.
- Flow: proposer calls `propose_deadline_amendment()` → counterparty calls `respond_to_amendment(accept=true|false)` → on acceptance, `work_order_deadline_history` records old+new, `work_orders.deadline_at` updates in the same transaction.
- `work_orders.deadline_original` never changes — it preserves the original agreement for audit.

### 8.4 Countdown UI labels

Driven by server status + `deadline_at - now_at`:
- `>1 day remaining`: `2 days, 4 hours remaining`
- `≤1 day, >1 hour`: `5 hours remaining`
- `≤1 hour`: `45 minutes remaining`
- `≤0, status=overdue_awaiting_response`: `Deadline passed — response required`
- `status=completed_on_time`: `Delivered on time`
- `status=completed_late`: `Delivered late`

---

## 9. Evidence upload and storage security

### 9.1 Reuse the Vault pattern

The audit in §1.D confirms a working Supabase Storage pipeline at `src/app/api/vault/items/route.ts` using bucket `vault-media` with signed URLs, entitlement checks, quota enforcement. **The Work Order evidence pipeline should mirror this architecture, not reinvent it.**

### 9.2 Proposed bucket

- **Bucket name:** `work-order-evidence` (new; private; no public URL; signed URLs with short TTL).
- **Object path convention:** `<work_order_id>/<update_or_submission_id>/<evidence_id>.<ext>`.
- **Storage ACL:** private. Reads only via signed URL generated by an authorised API handler that has verified the caller's role on the specific Work Order.
- **Owner-approval point:** bucket creation and RLS policies on the `storage.objects` table for this bucket require the Supabase project binding. Not authored by this document.

### 9.3 Upload sequence

The safest atomic-ish sequence:
1. Client POSTs an "intent to upload" to a new API handler `/api/work-orders/:id/updates/:draftId/evidence/presign` (route not authored). Handler verifies caller is the Work Order creator, verifies status allows updates, verifies file size + type (whitelist by MIME: `image/*`, `application/pdf`, `video/mp4`, `application/zip` subject to owner policy S-WO-4), returns a signed upload URL + the planned `storage_path`.
2. Client PUTs the file to Supabase Storage via the signed URL. Storage returns success.
3. Client calls `create_work_order_update()` RPC with the description + array of `storage_path`s.
4. The RPC inserts `work_order_updates` + `work_order_evidence` rows referencing those paths in a single transaction.
5. If step 3 fails, the files are orphaned in Storage. A periodic sweeper (§9.4) removes orphans.

**Explicit non-atomicity:** the file upload and the RPC are two separate commits (Supabase Storage is not inside Postgres transactions). The design accepts this and mitigates with orphan sweeping.

### 9.4 Orphan file policy

- Any `storage.objects` row in bucket `work-order-evidence` older than, say, 30 minutes with no referencing `work_order_evidence` row is sweepable.
- A scheduled job (pg_cron + a cleanup function with service-role access) removes orphans. Not v1-blocking; v1 can tolerate a small amount of orphan file waste; the sweeper is a follow-up task.

### 9.5 Upload failure handling

- If step 2 fails: client reports failure to the user. No `work_order_evidence` row was ever inserted; no update exists; no timeline event is logged. The user retries.
- If step 3 fails after step 2 succeeded: client reports failure. User retries step 3. If they abandon, the orphan sweeper cleans up.

### 9.6 File metadata

- `content_type` must match MIME from storage metadata.
- `size_bytes` must match storage object size.
- `sha256` is best-effort; computed client-side before upload where practical for later integrity verification.

### 9.7 Retention

- Not invented here. Proposed policy for owner review: evidence retained for the lifetime of the Work Order + 12 months after terminal state, then soft-delete + archive, then purge at 24 months. Open decision S-WO-5.

### 9.8 Access control

- Only the customer and creator of the Work Order can request signed URLs for its evidence.
- Signed URL TTL: 10 minutes (short enough to defeat sharing, long enough for viewing).
- Direct enumeration of bucket paths must be impossible (private bucket + signed URLs only + RLS on `storage.objects`).

---

## 10. Comments on updates

### 10.1 Structure

- Comments attach to a specific `work_order_update_id`.
- A customer comment is the top-level comment on an update.
- A creator reply is another comment with `parent_comment_id` referencing the customer comment.
- A customer may post multiple top-level comments on the same update; a creator may reply multiple times.
- No comment can be edited silently. Correction = a new follow-up comment. The soft-delete flag exists for abuse-removal only, with a visible "comment removed" placeholder.

### 10.2 Separate from NEX Chat

- Comments live on the Work Order page; the conversation thread in `/inbox` carries the Work Order opener-message and the ordinary free-text Chat messages.
- A customer who wants general conversation uses NEX Chat. A customer who wants to comment on a specific evidence-backed progress update uses the Work Order page.

### 10.3 Notifications

- Each `post_work_order_comment()` RPC enqueues a notification for the counterparty (eventual, outside the transaction). See §17.

---

## 11. Permanent timeline — event enumeration

The `work_order_timeline_events.event_type` column uses a text check constraint with the following enumeration (proposed):

```
work_order_created
customer_confirmed_scope
creator_confirmed_scope
amendment_proposed
amendment_accepted
amendment_rejected
amendment_withdrawn
deadline_changed              -- paired with amendment_accepted(deadline)
creator_posted_update
evidence_uploaded             -- per evidence record
comment_posted
reply_posted
deadline_passed
final_work_submitted
submission_accepted
changes_requested
submission_resubmitted
work_order_completed          -- paired with submission_accepted
cancelled                     -- payload carries cancellation party + reason
failure_recorded
appeal_outcome_recorded
tip_intent_recorded
```

All events carry an `actor_user_id` (nullable for server-initiated events like `deadline_passed`), a server timestamp, and optional `related_*_id` FKs. **Timeline rows are never updated or deleted** — correction entries are new events of type e.g. `comment_posted` with an explicit "correcting <prior_event_id>" in `payload`.

---

## 12. API permission matrix

Table: endpoint × role × permitted action. Routes not authored; this is the specification RLS + application-layer enforcement must satisfy.

| Endpoint | Customer | Creator | Other authenticated | Guest |
|---|---|---|---|---|
| `POST /api/work-orders/activate` (RPC `activate_work_order`) | ✓ (confirm step) | ✓ (confirm step) | — | — |
| `GET /api/work-orders/:id` | ✓ own | ✓ own | 404 | 404 |
| `POST /api/work-orders/:id/updates` (RPC `create_work_order_update`) | — | ✓ | — | — |
| `POST /api/work-orders/:id/updates/:uid/evidence/presign` | — | ✓ | — | — |
| `GET /api/work-orders/:id/evidence/:eid` (signed URL) | ✓ own | ✓ own | 404 | 404 |
| `POST /api/work-orders/:id/updates/:uid/comments` (RPC `post_work_order_comment`) | ✓ | ✓ | — | — |
| `POST /api/work-orders/:id/amendments` (RPC `propose_deadline_amendment`) | ✓ | ✓ | — | — |
| `POST /api/work-orders/:id/amendments/:aid/respond` (RPC `respond_to_amendment`) | ✓ (if not proposer) | ✓ (if not proposer) | — | — |
| `POST /api/work-orders/:id/submit` (RPC `submit_final_work`) | — | ✓ | — | — |
| `POST /api/work-orders/:id/accept` (RPC `accept_submission`) | ✓ | — | — | — |
| `POST /api/work-orders/:id/request-changes` (RPC `request_changes`) | ✓ | — | — | — |
| `POST /api/work-orders/:id/cancel` (RPC `cancel_work_order`) | ✓ | ✓ | — | — |
| `POST /api/work-orders/:id/tip-intent` (RPC `record_tip_intent`) | ✓ | — | — | — |

**404 vs 403:** Unauthorised access returns 404 (not 403) to prevent Work Order existence enumeration. This matches the FINAL-RECONCILIATION rule for HireEnquiry.

### 12.1 RLS policies (defence-in-depth)

- `work_orders`: SELECT where `customer_user_id = auth.uid()` or `creator_user_id = auth.uid()`. No direct INSERT/UPDATE/DELETE by users; writes only via `security definer` RPCs.
- `work_order_updates`, `_evidence`, `_comments`, `_submissions`, `_amendments`, `_timeline_events`, `_outcomes`, `_tips`: SELECT via the parent `work_order_id` membership check; direct writes forbidden.
- `storage.objects` in bucket `work-order-evidence`: SELECT policy predicated on a function `is_work_order_participant(path, auth.uid())`. (Supabase supports RLS on storage.objects.)

---

## 13. Migration proposal and rollback plan

### 13.1 Dependencies on prior migrations

Work Order migrations depend on the Supabase foundation already being in place:
- `0014_hire_enquiries.sql` (includes `products.product_kind`, `products.deleted_at` → actually `softDeletedAt`, `messages.kind`, `messages.hire_enquiry_id`, `message_reactions` separate table, `hire_enquiries` table) — **unauthored**.
- `0015_rpc_create_hire_enquiry.sql` — **unauthored**.
- `0016_quote_requests.sql` — **unauthored**.
- `0017_rls_hire.sql` — **unauthored**.
- Chat write-path migration (making `POST /api/messages` + `findOrCreateConversation` + `addMessage` transactional) — **unauthored**.

Only after those are applied under owner approval can Work Order migrations follow.

### 13.2 Proposed Work Order migration files (**not authored as files here; quoted inline for review only**)

- **`0018_work_orders.sql`** — the schema from §5.2 (10 tables), with `messages.work_order_id uuid null references work_orders(id) on delete restrict` and the `messages.kind` check updated to include `'work_order_opener'`.
- **`0019_rpc_work_orders.sql`** — the 11 RPC functions from §7.
- **`0020_rls_work_orders.sql`** — the RLS policies from §12.1 plus `storage.objects` policies for bucket `work-order-evidence`.
- **`0021_work_order_evidence_bucket.sql`** — bucket creation + default ACL (private, no public reads).

### 13.3 Rollback plan

If any of the above is applied and must be rolled back:
1. **Hard rollback (data loss):** drop the tables added by the migration in reverse FK order. Only safe if no production Work Orders exist yet.
2. **Soft rollback (preserves data):** keep the tables; disable the RPC functions by revoking `execute` from the public role; disable the corresponding API routes by feature flag. Users cannot create new Work Orders; existing data remains readable.
3. **Bucket rollback:** revoke uploads; keep objects in place pending owner decision. Evidence files are expensive to recreate; never hard-delete on rollback without separate owner approval.

### 13.4 Backward compatibility

- Work Order migrations do NOT remove existing columns.
- Default values preserve existing rows: `products.product_kind` defaults to `'good'`; existing products remain unchanged.
- The `messages.kind` default is `'text'`; existing messages are implicitly `'text'` on migration apply.

---

## 14. Test plan

The 25 owner-mandated test cases, mapped to proposed tests:

| # | Test | Type | Tier |
|---|---|---|---|
| 1 | Customer + creator both confirm → Work Order activates | integration | Postgres test tier |
| 2 | Only one confirmation → activation refused | integration | Postgres test tier |
| 3 | Update without evidence → RPC raises `evidence_required` | integration | Postgres test tier |
| 4 | Upload fails (step 2) → no `work_order_updates` row, no `_evidence` row | integration | Postgres + storage mock |
| 5 | Customer comments on a specific update | integration | Postgres test tier |
| 6 | Creator replies to comment | integration | Postgres test tier |
| 7 | Timeline records all actions in order | integration | Postgres test tier |
| 8 | Countdown survives refresh; computed from server `deadline_at` and `now_at` | E2E (Playwright) | with network inspection |
| 9 | Unilateral deadline change refused | integration | Postgres test tier |
| 10 | Mutually agreed amendment updates deadline + writes deadline_history | integration | Postgres test tier |
| 11 | Final submission requires deliverables + evidence | integration | Postgres test tier |
| 12 | Customer accepts → `completed_on_time` or `completed_late` by `server_on_time_flag` | integration | Postgres test tier |
| 13 | Customer requests changes → status `changes_requested`, prior submission preserved | integration | Postgres test tier |
| 14 | Creator resubmits → new submission row, prior one still readable | integration | Postgres test tier |
| 15 | On-time calculation: submission at `deadline_at - 1s` → on-time | integration | Postgres test tier |
| 16 | Late submission: `deadline_at + 1s` → not on-time; tip prompt not shown | integration | E2E |
| 17 | Tip option never auto-charges; no Stripe code touched | static | code review + grep |
| 18 | `work_order_tips.intent='customer_reported_tipped_externally'` never produces UI label "paid" | E2E | Playwright snapshot |
| 19 | Missing evidence by deadline → `overdue_awaiting_response` + notification trigger | integration | Postgres test tier |
| 20 | Failure classification requires `record_failure_review()` RPC path | integration | Postgres test tier |
| 21 | Customer cancellation → `cancelled_by_customer`, not creator failure | integration | Postgres test tier |
| 22 | Unauthorised third user → 404 on all endpoints | integration + E2E | Postgres + Playwright |
| 23 | Duplicate activation request with same `client_request_id` → one Work Order | integration | Postgres test tier |
| 24 | Simulated FK failure in `create_work_order_update()` → full rollback, no partial rows | integration | Postgres test tier |
| 25 | Regression: ordinary Chat, QuoteRequest, Shop flows unaffected | E2E | Playwright |

### 14.1 Required infrastructure for tests

- **Postgres test tier** — currently absent (§1.H). Requires owner approval to provision a disposable Postgres (local Docker) or dedicated Supabase test project under the canonical governance rule. **BLOCKER**.
- **Storage mock or disposable bucket** for evidence upload tests.
- **Playwright already present** (`playwright.config.ts`); existing E2E specs show the pattern.

### 14.2 Negative tests

Not just positive paths. The plan above explicitly includes:
- Refused activation (#2).
- Refused update (#3, #4).
- Refused unilateral change (#9).
- Refused unauthorised access (#22).
- Rollback on failure (#24).
- No fake paid state (#17, #18).

---

## 15. BUILT / WIRED / VERIFIED / REMAINING / BLOCKED

### BUILT (that this feature could reuse today)

- Product + ProductVariant TypeScript schema (`src/lib/types.ts:309–419`) with two-stage soft-delete (`softDeletedAt`, `purgedAt`).
- Shop product editor (`src/components/products/ProductEditor.tsx`, `VariantsBuilder.tsx`) — ready to host `productKind='creator_service'` once added.
- `/[slug]/page.tsx` — creator public profile, extensible to a "Creator Services" section.
- `src/lib/live/sponsorship/store/state-machine.ts:375–412` — `markExpiredCampaigns()` time-transition pattern to copy for `mark_overdue_work_orders()`.
- `src/lib/live/connect-expiry.ts:16–48` — `expiresAtFor()` + `remainingLabel()` helpers directly reusable for countdown UI.
- `src/middleware.ts:60–76,84–112` — HMAC cookie session providing `userId`.
- `src/app/api/vault/items/route.ts` + `src/app/api/vault/items/[id]/route.ts` + `src/lib/vault/types.ts` — **operational Supabase Storage pattern** (bucket `vault-media`, signed URLs, entitlement checks). Directly reusable as the model for `work-order-evidence` bucket.
- `src/components/InboxClient.tsx` + `/inbox/page.tsx` — Chat surface (still JSON-backed) that will host the Work Order opener-message link.
- 301 unit/integration tests + 20 Playwright E2E specs — mature test infra, lacks only a Postgres tier.

### WIRED (today, product-path Supabase)

- `src/lib/server/entitlement-resolver.ts:85–88` — `entitlement_grants` read (with code fallback).
- Billing routes using `admin()`: `src/app/api/billing/checkout/session/route.ts`, `billing/history/route.ts`, `billing/portal/route.ts`, `billing/stripe/webhook/route.ts`.
- HQ routes using `admin()`: `src/app/api/hq/event/route.ts`, `hq/pageview/route.ts`, `hq/signin/route.ts`.
- Vault route using `admin()` + Supabase Storage: `src/app/api/vault/items/route.ts:41`.

**Not wired:** no product write path, no Chat write path, no HireEnquiry, no Work Order touches Supabase.

### VERIFIED (observable in behaviour)

- No HireEnquiry or Work Order code exists in the repository today.
- All Creator Hire architecture is on paper only (this doc + its predecessors).
- Chat attachments explicitly rejected at `src/app/api/messages/route.ts:54–73` with HTTP 413.
- `findOrCreateConversation` + `addMessage` run non-transactional 50ms-debounced JSON writes at `src/lib/data/store.ts:1395–1419, 1446–1462, 450–474`.
- Claim route accepts no email/phone/OTP (`src/app/api/claim/route.ts:30–56`).
- Vault bucket `vault-media` operational with signed URLs.

### REMAINING (ordered, before Work Order v1 can ship)

1. **Supabase project binding** under owner approval (canonical NX ref `yhjbhovxzjpfsdktqenb` per `CLAUDE.md` § 8.a, sealed 2026-12-26; ref `ijvqdvsvwtwxzcqmoqit` is nexapp production and BLOCKED for NX).
2. **Shared `/api/claim` extension** (email OTP + `email_verified_at` + `email_hash`) — owned by create-first-onboarding workstream; Work Order depends on recoverable handle for guest Hire continuity.
3. **Migration 0014** — hire_enquiries + products/variants/messages column additions + `message_reactions` table.
4. **Migration 0015** — `create_hire_enquiry()` RPC.
5. **Migration 0016** — quote_requests + `create_quote_request()` RPC.
6. **Chat transactional migration** — `POST /api/messages` + `findOrCreateConversation` + `addMessage` rewritten as single-statement transactions or short RPCs against Postgres. **This is the item that most directly gates Work Order:** until Chat is transactional, a Work Order opener-message write is atomic but the customer's immediate follow-up in Chat is not.
7. **Migration 0017** — RLS policies for Hire tier.
8. **Migration 0018** — Work Order schema (§5.2).
9. **Migration 0019** — Work Order RPCs (§7).
10. **Migration 0020** — Work Order RLS (§12.1) + storage.objects policies on `work-order-evidence`.
11. **Migration 0021** — create bucket `work-order-evidence` with private ACL.
12. **Evidence orphan sweeper** (pg_cron or on-demand function).
13. **Overdue sweeper** `mark_overdue_work_orders()` (pg_cron or on-demand).
14. **Notification infrastructure decision** — extend the Connect-notifications surface at `/live/notifications` into a general surface, OR accept in-conversation message events as the only channel for v1 (owner decision — open S-WO-2).
15. **`/api/upload/live-media/route.ts`** or the equivalent evidence upload route (presign + metadata handler) — new route authored after the bucket exists.
16. **API handlers** for the 13 endpoints in the matrix (§12).
17. **Work Order page** (`src/app/work-orders/[id]/page.tsx`) + components.
18. **"My Hires"** customer-side list surface (small).
19. **Chat banner** linking an active Work Order into the conversation header.
20. **Postgres test tier** in CI (Docker Postgres or test Supabase project).
21. **Export + reconciliation path** from `data/store.json` for any pre-existing Chat / QuoteRequest data (shared with Supabase migration readiness REMAINING #6).
22. **Backup/restore procedure** verified before applying any write migration.
23. **Owner decisions on open items S-WO-1 through S-WO-8** (§16).

### BLOCKED

- **Implementation (Stage 3).** Blocked by REMAINING #1–#6 at minimum. The owner's own task text instructs: *"Stop if transactional Supabase persistence is not genuinely ready. No JSON fallback."* It is not ready for the tables Work Order depends on.
- **Applying any migration against a bound Supabase project.** Blocked on owner binding approval.
- **Postgres-backed test tier in CI.** Blocked on owner approval to provision a test Supabase project under the canonical governance rule (`migrations/0001_init.sql:3-5`).
- **Evidence bucket creation.** Blocked on Supabase project binding.
- **Notification channel.** Blocked on S-WO-2 decision.
- **Payment activation.** Permanently out of scope for Creator Hire; invariants #5, #6, #9 preserved. Tip rows are intent-only.
- **Any representation of a tip as "paid" by NEX.** Permanently blocked by invariant: no fabricated completion. §7.11 and §5.2 (`work_order_tips.intent` enum) refuse to carry a "paid" value.

---

## 16. Open owner decisions

| ID | Decision | Default proposal |
|---|---|---|
| S-WO-1 | Final submission evidence: synthetic `work_order_updates` row vs. separate FK path on `work_order_evidence` | Synthetic update row (simpler schema; consistent evidence pattern) |
| S-WO-2 | Work Order notification channel for v1 | Extend `/live/notifications` into a general surface; fall back to in-conversation banners if deferred |
| S-WO-3 | Overdue sweep cadence | pg_cron every minute if available; on-demand at page read otherwise |
| S-WO-4 | Evidence MIME whitelist | `image/*, application/pdf, video/mp4, application/zip`; owner to approve/amend |
| S-WO-5 | Evidence retention | 12 months post-terminal state → soft-delete archive; purge at 24 months |
| S-WO-6 | Tip currency and reporting granularity | Customer may enter amount + currency (optional); stored as declared, labelled "customer reported" |
| S-WO-7 | Failure review period before auto `failed_review` | 7 days after `deadline_passed` with no response |
| S-WO-8 | Appeal channel | Owner-mediated via existing HQ surface; no self-service appeal in v1 |

---

## 17. Notification trigger list (reference)

Notification is a side effect, enqueued outside the RPC transaction. The 15 trigger events (owner's brief):

1. Work Order ready for confirmation → counterparty.
2. Counterparty confirmed → other party.
3. Work begins → both.
4. Creator posts an update → customer.
5. Customer remarks added → creator.
6. Creator reply → customer.
7. Deadline approaches (configurable threshold e.g. 24h before) → both.
8. Deadline passes → both.
9. Deadline change requested → counterparty.
10. Deadline change accepted → proposer.
11. Final work submitted → customer.
12. Changes requested → creator.
13. Work accepted → creator.
14. Work classified as failed → both (with appeal link).
15. Appeal/review outcome recorded → both.

Deduplication within short windows (per-event, per-user, 60-second dedupe) to avoid repeated noise.

---

## 18. What this document does NOT do

- Does NOT edit any source file.
- Does NOT author `migrations/0014`–`0021` as files. All SQL is quoted inline for review.
- Does NOT author `src/app/api/work-orders/**` or `src/app/work-orders/**`.
- Does NOT create the `work-order-evidence` Supabase Storage bucket.
- Does NOT apply any migration against any Supabase project.
- Does NOT enable or configure Stripe or any payment processor. The invariants explicitly forbid NEX custody of Hire payments; the tip mechanism is intent-only and NEX never claims an unverified payment was made.
- Does NOT commit or push any code.
- Does NOT deploy anything.
- Does NOT engage any external provider.

---

## 19. Final honest summary

The Work Order system is designed. Its data model, state machine, transaction boundaries, storage approach, countdown behaviour, failure handling, and test plan are specified. Reuse of existing primitives (Vault for private signed storage, sponsorship state machine for time transitions, connect-expiry for countdown UI, the ported Product editor for `creator_service` kind) reduces greenfield exposure.

**It cannot be built today** because the three persistence foundations it depends on (HireEnquiry, transactional Chat, Products/variants on Postgres) have not been applied. Building on the JSON sidecar would reintroduce exactly the inconsistency class the owner's T2 decision chose to eliminate, and would make a mockery of the "transactional" claim this document rests on.

The honest path forward is: finish the Supabase migration sequence named in `SUPABASE-MIGRATION-READINESS.md` REMAINING items 1–7 (and the parallel Chat migration), then return to this document and author migrations `0018`–`0021`, the API routes, and the UI. Stage 3 begins when the foundation is bound and verified, and not before.

End of specification.
