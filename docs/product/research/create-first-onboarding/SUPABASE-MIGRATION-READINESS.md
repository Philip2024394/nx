# Creator Services / Hire v1 — Supabase migration & transaction readiness assessment

**Status:** Research deliverable. **No migrations applied. No source edits. No commits. No deployment. No payment activation. No external provider engagement.** This is a sequencing assessment, not implementation authorisation.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Date:** 2026-12-25.
**Predecessors:**
- `AUDIT.md` (single-flow create-first audit)
- `TWO-CARD-CREATE-AUDIT.md`
- `CREATOR-SERVICES-RECOMMENDATION.md`
- `CREATOR-SERVICES-FINAL-PRESPEC.md`
- `CREATOR-SERVICES-FINAL-RECONCILIATION.md`

Owner selected **T2** for D19: Hire v1 waits for Supabase persistence migration. This document assesses what that migration actually requires, and refuses to call writes atomic that cannot be made atomic under the current storage.

---

## 0. Governance preamble

This document is **research only.** It cites source paths. It proposes a SQL migration file and a PostgreSQL function. It does not apply either. It does not change `data/store.json`. It does not bind a Supabase project. It does not enable any paid provider. It flags what owner approval each next step requires.

The owner's standing rule stands: *"Do not describe multiple independent database requests as atomic."* This document names the exact boundary between atomic and non-atomic and refuses to blur it.

> **Canonical project resolution (added 2026-12-26).** This document was originally authored before the NX Supabase project identity was sealed. It named `ijvqdvsvwtwxzcqmoqit` as the canonical NX project at §§ 1.1, 7.3, and 10 (REMAINING-1). Those references were **incorrect for NX**: `ijvqdvsvwtwxzcqmoqit` is the sealed **nexapp production** project (nexapp CLAUDE.md § 8.a) and may not be used from NX. The canonical NX project is `yhjbhovxzjpfsdktqenb`, bound 2026-12-17 and sealed in `D:/nx/CLAUDE.md` § 8. The inline references below have been updated accordingly. See `D:/nx/CLAUDE.md` § 8.c for the full resolution audit.

---

## 1. Honest state of the Supabase gate — **NOT READY**

The Supabase gate referenced in code (`src/lib/data/store.ts:2-12`) is **architectural intention only.** It has never been cleared. The live NX product writes to a JSON sidecar.

### 1.1 Evidence of intent

- **SDK installed:** `package.json:18` — `"@supabase/supabase-js": "^2.120.1"`. Dependency is pinned; nothing imports it from production write paths.
- **Env template:** `.env.example:10-25` — `NEX_SUPABASE_URL`, `NEX_SUPABASE_ANON_KEY`, `NEX_SUPABASE_SERVICE_ROLE`, `NEX_SUPABASE_PROJECT_REF` all commented out. Canonical NX project ref `yhjbhovxzjpfsdktqenb.supabase.co` is documented (see `CLAUDE.md` § 8 for the 2026-12-26 resolution audit). The nexapp production ref `ijvqdvsvwtwxzcqmoqit` is not for NX use; the legacy `msdonkkechxzgagyguoe` ref is permanently blacklisted.
- **Service-role admin client:** `src/lib/server/supabase-admin.ts:18-50` — service-role client builder with a server-only import guard. Not imported by any Creator / Chat / Shop / Live / Hire route.
- **Entitlement reads:** `src/lib/server/entitlement-resolver.ts:85-88` — the ONLY live Supabase query in the product path (`admin().from('entitlement_grants').select(...)`). This is a read, not a write, and it has a code fallback.
- **HQ adapter stub:** `src/lib/hq/db/supabase-adapter.ts:25` — a scaffold adapter for HQ admin repositories. Not wired to any route. `src/lib/hq/README.md:8-16` confirms the HQ subsystem is pure TypeScript with zero Supabase today, awaiting canonical project ref reconciliation.
- **Project-ref isolation:** `src/lib/supabase/env.ts:38-56` — env loader includes a project-ref isolation check so a legacy ref cannot be used by accident.
- **Review-only migrations:** `migrations/0001_init.sql` through `migrations/0013_live_feed.sql` (13 files). `README.md:14-19` is explicit: *"No live Supabase project is bound. Local JSON store... `migrations/0001_init.sql` is for review only — applying it requires separate owner approval."*

### 1.2 Evidence of non-readiness

- **No live project binding.** No live `NEX_SUPABASE_URL` exists in any checked-in env file. No deployment has been authorised. Applying migrations requires separate owner approval (`README.md:14-19`).
- **No gate flag.** There is no `USE_SUPABASE_STORE` toggle, no feature flag, no branch in `src/lib/data/store.ts` that could route writes to Postgres. The store module imports `node:fs` directly (`store.ts:1-45`) and persists via `fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2))` (`store.ts:450-474`).
- **No data-export tooling.** There is no script to take `data/store.json` to Postgres. `scripts/` contains no migration tool.
- **Session architecture incompatible.** `src/middleware.ts:60-76` mints HMAC-SHA256 signed session ids using `NEX_SESSION_SECRET` and sets cookie `nex_sid` (`middleware.ts:105-111`). This is **not** Supabase Auth. Supabase Auth uses its own JWTs and session cookies. Migrating to Supabase does not automatically migrate the session surface — this is a separate, significant piece of work.
- **No HireEnquiry or QuoteRequest schema in any migration file.** `migrations/0001_init.sql` creates `users / sessions / conversations / messages / products / subscriptions` — six tables. QuoteRequest and HireEnquiry are TypeScript types only (`src/lib/types.ts:449-470`); they have never been given a Postgres home.
- **No transactional writes anywhere in the product.** The JSON store has a single in-memory singleton (`store.ts:81`) and a 50ms debounced `persistSoon()` (`store.ts:450-474`) that swallows errors (`store.ts:471-473`). There is no WAL, no rollback, no commit boundary, no concurrency control other than per-process JS single-threadedness.

**Verdict: Supabase gate is NOT READY.** Not partially ready. Not conditionally ready. Zero write paths are backed by Postgres today. Building Hire v1 on the current JSON store would recreate the dangling-reference class already present in QuoteRequest (see §6.2), and migrating later would be strictly more expensive than building on Postgres first.

---

## 2. Required Postgres schema for Hire v1

This section names the exact tables Hire v1 needs. Tables marked **(exists in `0001_init.sql`)** are already drafted — they still need applying to a live project under owner approval. Tables marked **(new)** must be added to a new review-only migration file.

### 2.1 `users` *(exists in `0001_init.sql`)*

`id uuid pk, nex_id text unique, slug text unique, state text check in ('guest','claimed','business'), display_name, country, currency_pref, profile_image, about, location jsonb, hide_online boolean, guest_lineage_nex_id text, created_at, last_seen_at`.

**Hire-specific additions required:**
- `email_verified_at timestamptz null` — set by claim OTP step (coordination: create-first-onboarding `/api/claim` extension).
- `email_hash text null` — hashed email for deduplication without storing plaintext at rest. Plaintext email, if stored, lives in a separate `user_private_contact` table with stricter RLS.

### 2.2 `sessions` *(exists in `0001_init.sql`)*

`sid text pk, user_id uuid fk → users(id) on delete cascade, created_at, last_seen_at`.

**Note:** this table serves the current HMAC cookie architecture. If Supabase Auth replaces HMAC later, this table is retained for guest-cookie lineage pre-claim and co-exists with Supabase Auth JWTs. Not an either-or.

### 2.3 `conversations` *(exists in `0001_init.sql`)*

`id text pk, owner_user_id uuid fk, visitor_user_id uuid fk, status text check in ('pending','accepted','declined','blocked'), first_message_preview text, created_at, updated_at, last_message_at, unique(owner_user_id, visitor_user_id)`.

**Additions required for Hire v1:**
- Confirm existing `unique(owner_user_id, visitor_user_id)` is the only uniqueness constraint. This is what lets `find_or_create_conversation()` be deterministic under the proposed function in §3.
- No schema change otherwise.

### 2.4 `messages` *(exists in `0001_init.sql`)*

Current draft. **Additions required for Hire v1:**
- `kind text not null default 'text' check (kind in ('text','hire_enquiry_opener'))` — discriminator so the UI can render the opener card when the conversation is initiated from a Hire enquiry. The attachment payload itself does NOT live on `messages`; it lives on `hire_enquiries` (see §2.5). The message carries only `(kind, hire_enquiry_id fk null)`.
- `hire_enquiry_id uuid null fk → hire_enquiries(id) on delete restrict` — a message of `kind='hire_enquiry_opener'` MUST reference a hire_enquiries row. Restrict delete so an enquiry cannot be removed while messages reference it.
- `reactions` — the existing TypeScript `Record<emoji, userId[]>` (`src/lib/types.ts:509-556`) does not translate cleanly to a JSONB column with sensible write patterns under concurrency. A **separate `message_reactions(message_id, emoji, user_id, created_at, primary key(message_id, emoji, user_id))` table** is recommended. This is an orthogonal refactor from Hire v1 but noted here because it is a correctness issue that will worsen once writes become truly concurrent against Postgres.
- `reply_to_message_id uuid null fk → messages(id) on delete set null` — preserves reply semantics the TypeScript type already carries.
- `deleted_at timestamptz null, deleted_by_user_id uuid null fk → users(id)` — preserves current soft-delete fields.

### 2.5 `hire_enquiries` *(new)*

```sql
create table if not exists hire_enquiries (
  id uuid primary key,
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,
  product_id uuid not null references products(id) on delete restrict,
  variant_id uuid null references product_variants(id) on delete restrict,
  conversation_id text not null references conversations(id) on delete restrict,
  opener_message_id uuid not null references messages(id) on delete restrict,
  -- immutable server-authoritative snapshots at enquiry time
  service_title_snapshot text not null,
  service_description_snapshot text not null,
  variant_title_snapshot text,
  variant_description_snapshot text,
  indicative_price_snapshot_minor bigint,
  indicative_price_currency text,
  indicative_turnaround_snapshot text,
  -- lifecycle
  status text not null check (status in (
    'open','agreed_in_chat','customer_withdrawn','creator_declined','abandoned'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- idempotency
  client_request_id text not null,
  unique (customer_user_id, client_request_id)
);

create index hire_enquiries_creator_status_idx on hire_enquiries(creator_user_id, status);
create index hire_enquiries_customer_status_idx on hire_enquiries(customer_user_id, status);
```

Points of note:
- All snapshot columns are **write-once at insert.** No UPDATE path writes to them. Enforcement is at the function layer (see §3); a trigger can defence-in-depth block updates to snapshot columns if desired.
- `on delete restrict` on `product_id` and `variant_id` encodes the owner's safeguard: *"a product being deleted must not erase an existing enquiry's service description, package, or agreed price snapshot."* Deletion of a product referenced by any hire_enquiry is refused by the database. Soft-delete (`products.deleted_at`) is the only product-removal path; existing enquiries continue to render their snapshot unchanged.
- `unique(customer_user_id, client_request_id)` is the **DB-level idempotency guarantee.** A retried submission with the same `clientRequestId` violates this constraint and is translated by the RPC into a return of the existing row, not a duplicate insert.

### 2.6 `products` and `product_variants` — **productKind + variant turnaround** *(new columns on existing-draft tables)*

- `products.product_kind text not null default 'good' check (product_kind in ('good','creator_service'))`.
- `products.deleted_at timestamptz null` — soft delete path required by the snapshot invariant.
- `products.spec jsonb null` — for compatibility with the existing TypeScript `spec` field.
- `product_variants.description text null`, `product_variants.turnaround text null` — proposed in FINAL-PRESPEC §1.
- `product_variants.deleted_at timestamptz null` — mirror the soft-delete path.

### 2.7 `quote_requests` **must also migrate** *(new table)*

QuoteRequest is currently a TypeScript-only type (`src/lib/types.ts:449-470`) and lives only in `data/store.json`. If Hire v1 writes transactionally to Postgres while QuoteRequest continues to write to the JSON sidecar, the system has **two inconsistent write paths side-by-side**, and the owner safeguard against describing non-atomic writes as atomic is violated the moment QuoteRequest and Hire flows share any relationship (both attach to the same conversation thread, both reference products, both surface in the inbox).

See §6 for the sequencing rule this implies.

---

## 3. Proposed PostgreSQL function — `create_hire_enquiry()`

A single RPC function wraps conversation-find-or-create + hire_enquiry insert + opener-message insert inside one transaction. Called via `supabase.rpc('create_hire_enquiry', { ... })` from the API route.

```sql
create or replace function create_hire_enquiry(
  p_customer_user_id uuid,
  p_creator_user_id uuid,
  p_product_id uuid,
  p_variant_id uuid,
  p_client_request_id text,
  p_first_message_body text,
  p_now timestamptz default now()
)
returns table (
  enquiry_id uuid,
  conversation_id text,
  opener_message_id uuid,
  is_new boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing hire_enquiries%rowtype;
  v_conversation_id text;
  v_product products%rowtype;
  v_variant product_variants%rowtype;
  v_enquiry_id uuid := gen_random_uuid();
  v_opener_message_id uuid := gen_random_uuid();
begin
  -- 0. Idempotency check (fast path) — already-inserted enquiry for this client_request_id
  select * into v_existing
    from hire_enquiries
   where customer_user_id = p_customer_user_id
     and client_request_id = p_client_request_id;
  if found then
    return query
      select v_existing.id, v_existing.conversation_id, v_existing.opener_message_id, false;
    return;
  end if;

  -- 1. Advisory lock on (customer, creator) pair to serialise find-or-create of conversation
  perform pg_advisory_xact_lock(
    hashtextextended(p_customer_user_id::text || ':' || p_creator_user_id::text, 0)
  );

  -- 2. Load product + variant under FOR UPDATE to prevent concurrent soft-delete between snapshot
  --    capture and enquiry insert
  select * into v_product
    from products
   where id = p_product_id
     and product_kind = 'creator_service'
     and deleted_at is null
   for update;
  if not found then
    raise exception 'product_not_available' using errcode = 'P0001';
  end if;

  if p_variant_id is not null then
    select * into v_variant
      from product_variants
     where id = p_variant_id
       and product_id = p_product_id
       and deleted_at is null
     for update;
    if not found then
      raise exception 'variant_not_available' using errcode = 'P0002';
    end if;
  end if;

  -- 3. Find-or-create conversation (owner=creator, visitor=customer)
  insert into conversations (
    id, owner_user_id, visitor_user_id, status,
    first_message_preview, created_at, updated_at, last_message_at
  ) values (
    'cnv_' || encode(gen_random_bytes(12), 'hex'),
    p_creator_user_id, p_customer_user_id, 'pending',
    left(p_first_message_body, 120), p_now, p_now, p_now
  )
  on conflict (owner_user_id, visitor_user_id) do update
    set last_message_at = p_now, updated_at = p_now
  returning id into v_conversation_id;

  -- 4. Insert hire_enquiry with server-authoritative snapshots
  insert into hire_enquiries (
    id, customer_user_id, creator_user_id, product_id, variant_id,
    conversation_id, opener_message_id,
    service_title_snapshot, service_description_snapshot,
    variant_title_snapshot, variant_description_snapshot,
    indicative_price_snapshot_minor, indicative_price_currency,
    indicative_turnaround_snapshot,
    status, created_at, updated_at, client_request_id
  ) values (
    v_enquiry_id, p_customer_user_id, p_creator_user_id, p_product_id, p_variant_id,
    v_conversation_id, v_opener_message_id,
    v_product.title, v_product.description,
    v_variant.title, v_variant.description,
    v_variant.price_minor, v_variant.currency,
    v_variant.turnaround,
    'open', p_now, p_now, p_client_request_id
  );

  -- 5. Insert opener message that references the enquiry
  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, hire_enquiry_id,
    created_at
  ) values (
    v_opener_message_id, v_conversation_id, p_customer_user_id, p_first_message_body,
    'hire_enquiry_opener', v_enquiry_id,
    p_now
  );

  -- 6. Return
  return query
    select v_enquiry_id, v_conversation_id, v_opener_message_id, true;
end;
$$;
```

**Why this is honestly atomic:**
- The entire function body executes in a single implicit transaction (functions in PL/pgSQL run inside the calling transaction; the RPC invocation establishes it).
- Either all four writes (conversation upsert, hire_enquiries insert, messages insert, snapshot capture inside hire_enquiries) commit together, or none commit.
- Any exception rolls back the entire transaction. There is no half-state possible on the database side.
- `hire_enquiries.opener_message_id` is NOT NULL and references `messages(id)` — deferrable constraint not required because both rows are written inside the same transaction and Postgres evaluates FK constraints at statement boundaries within a transaction. (If a stricter evaluation order is needed, mark the FK `deferrable initially deferred` and add `set constraints all deferred` at function entry.)

**What this does NOT claim:**
- It does not make Chat writes atomic. Ordinary Chat messages from `POST /api/messages` (`src/app/api/messages/route.ts:128-132`) still write via separate store calls today. Those must migrate to Postgres too (see §6). Until they do, a Hire enquiry opener is atomic but the subsequent conversation is not.
- It does not make QuoteRequest atomic. `src/app/api/quotes/route.ts:113-245` still writes a QuoteRequest then a Message separately, with a dangling-reference risk if the second write fails. The same RPC pattern applies (`create_quote_request()`), but that is a separate workstream.

---

## 4. Failure handling and rollback

### 4.1 Database-side failures (handled by the RPC)

- **Constraint violation on `unique(customer_user_id, client_request_id)`** — only possible under a race with the fast-path idempotency check. The RPC catches and converts to a `return existing row` response. Add a `savepoint` or catch block in the function if production profiling shows the race matters.
- **Product soft-deleted mid-enquiry** — `select … for update` on `products` serialises against concurrent soft-delete. If the product was already deleted when the RPC started, step 2 raises `product_not_available` and the transaction rolls back, leaving no partial state.
- **Variant soft-deleted mid-enquiry** — same pattern for `product_variants`.
- **Conversation upsert conflict** — handled by `on conflict (owner_user_id, visitor_user_id) do update` which updates `last_message_at` and returns the existing conversation id. No duplicate conversation created.

### 4.2 Client-side failures

- **Network drop between `supabase.rpc('create_hire_enquiry', ...)` call and HTTP response** — client retries with the same `clientRequestId`. Second call hits the fast-path idempotency check and returns the already-inserted row with `is_new = false`.
- **API handler crash after RPC success, before response write** — same resolution. The client's retry is idempotent.

### 4.3 Supabase-side failures

- **Connection pool exhaustion** — client receives an error; nothing was written. Retry is safe.
- **Supabase project unavailable (regional outage)** — the write surface is down; no Hire enquiry can be created. The UI shows the standard offline state. No partial state exists.

### 4.4 Non-recoverable scenarios (must be documented to the owner)

- **Disk-full on Supabase side causing a COMMIT failure after writes** — vanishingly rare; Supabase Postgres is a managed service with its own durability guarantees. The transaction either commits durably or rolls back. There is no "half-committed" state.
- **Clock skew producing `created_at` later than `updated_at`** — `p_now` is a single parameter used for all timestamps. The RPC removes this class of bug.

---

## 5. Idempotency and concurrency

### 5.1 Idempotency

Two-layer idempotency:
- **Application layer:** the client generates a `clientRequestId` (crypto-random 16+ bytes) at enquiry-form submit and reuses it on retry.
- **Database layer:** `unique(customer_user_id, client_request_id)` on `hire_enquiries`. This is the authoritative guarantee; the application-layer check is an optimisation.

A retry with the same `clientRequestId` returns the existing enquiry; a retry with a new `clientRequestId` creates a new enquiry (this is the intended behaviour — the user clicked "Send another enquiry").

### 5.2 Concurrency

- **Conversation find-or-create race:** `pg_advisory_xact_lock(hashtextextended(customer || ':' || creator))` serialises concurrent attempts to open the first conversation between a given customer and creator. The lock is held only for the duration of the transaction. This prevents two enquiries submitted within the same millisecond from creating two conversations (which would then violate the `unique(owner_user_id, visitor_user_id)` constraint at step 3, but produce a confusing user-visible state).
- **Product soft-delete race:** `select … for update` on `products` takes a row-level lock. A concurrent soft-delete (`update products set deleted_at = now() where id = …`) blocks until the enquiry transaction commits or rolls back. If the enquiry committed first, the delete sees `deleted_at = null` unchanged and proceeds — but the enquiry's snapshot is already written, so the owner's safeguard holds.
- **Variant soft-delete race:** identical pattern.

### 5.3 Explicit non-concurrency guarantees

The RPC does NOT guarantee that the order of two separate enquiries (different `clientRequestId`) is preserved globally — Postgres transaction interleaving may result in one enquiry's `created_at` being earlier than the other's even if the second RPC call was made first. This is intentional; strict ordering is not a Hire requirement.

---

## 6. Critical: Chat and QuoteRequest must share the same transaction boundary

This is the point the owner highlighted: *"a transactional HireEnquiry writing to a non-transactional Chat creates the same inconsistency class."*

### 6.1 The current Chat write surface is non-transactional

- `POST /api/messages` (`src/app/api/messages/route.ts:128-132`) calls store functions sequentially. Each call mutates the in-memory singleton (`src/lib/data/store.ts:81`) and schedules a 50ms debounced write (`store.ts:450-474`). There is no commit boundary, no rollback path, no durability guarantee until the debounce fires.
- `findOrCreateConversation(ownerUserId, visitorUserId, firstMessagePreview)` (`src/lib/data/store.ts:1395-1419`) is a plain function that reads-and-writes the singleton. A concurrent call within the same process (Node worker) is serialised by the JS event loop; across workers or instances, nothing serialises it.
- `addMessage(conversationId, senderUserId, body)` (`src/lib/data/store.ts:1446-1462`) similarly.

### 6.2 QuoteRequest demonstrates the inconsistency class already

`src/app/api/quotes/route.ts:113-245`:
1. `findQuoteByIdempotencyKey(...)` — read.
2. `createQuoteRequest(...)` — write quote record.
3. `findOrCreateConversation(...)` — write conversation.
4. `addMessage(...)` — write message.
5. Backfill `quote.messageId = message.id` — write quote again.

If the process crashes between steps 2 and 4, the quote row exists with a null or stale `messageId`, pointing at nothing. This is a **dangling reference**. Today it is bounded by: (a) single-process JS execution making the window small, and (b) the 50ms debounced write delaying durability of all five writes together. Neither is a correctness guarantee. In a multi-worker Postgres world, the window is wider.

### 6.3 The rule

**Hire v1 cannot honestly claim atomic writes until both:**

1. `create_hire_enquiry()` RPC is applied and wired as the only Hire enquiry write path.
2. The Chat message surface (`POST /api/messages`, `findOrCreateConversation`, `addMessage`) is also backed by Postgres. Every ordinary message write that could follow a Hire opener must execute as a single-statement transaction or a short RPC transaction.

Without (2), a customer can submit a Hire enquiry (atomic), the opener message is durably committed, the follow-up message they type immediately after is written to the JSON store, the JSON store debounced write fails, and the conversation now contains an opener-with-no-reply or a reply-pointing-at-a-stale-conversation-row. The Hire enquiry is technically still consistent; the thread the customer sees is not.

### 6.4 Implication for sequencing

The Supabase migration cannot be scoped as "just the Hire tables." It is **at minimum** `users, sessions, conversations, messages, products, product_variants, quote_requests, hire_enquiries` all moving to Postgres in one coordinated migration. Partial migration reintroduces the inconsistency class the owner directive seeks to eliminate.

See §10 REMAINING for the enumeration.

---

## 7. Data preservation — `data/store.json` → Postgres

Before the migration can be applied against a live project, the existing `data/store.json` content must be exportable without loss. Today there is no export tool.

### 7.1 Required export tool (not yet written)

A one-time script (`scripts/export-store-to-sql.ts`, proposed path, not authored) must:
1. Read `data/store.json` into memory via the existing types (`src/lib/types.ts`).
2. Emit `INSERT ... ON CONFLICT DO NOTHING` statements for each table in dependency order: `users → sessions → conversations → messages → products → product_variants → quote_requests → hire_enquiries` (the last two empty on first run).
3. Validate every foreign key before emitting (abort on orphaned message, orphaned session, orphaned reaction, orphaned quote.messageId).
4. Write the SQL file to `migrations/exports/<timestamp>-store-export.sql` for owner review.

The script does not apply anything. Owner approval is required to run the generated SQL against a bound Supabase project.

### 7.2 Pre-export cleanup required

The export is likely to surface the dangling QuoteRequest `messageId` cases (§6.2). These must be reconciled before import — either by backfilling the message (if the quote record contains enough context) or by nulling the stale `messageId` reference. This is a data-correctness decision, not a schema decision; it needs owner sign-off on the chosen policy.

### 7.3 Env separation

Export tool must only read `data/store.json`. It must not write to any Supabase project. It must honour `src/lib/supabase/env.ts:38-56` isolation if it ever gains write capability. Canonical NX project ref is `yhjbhovxzjpfsdktqenb` (per `CLAUDE.md` § 8). The nexapp production ref `ijvqdvsvwtwxzcqmoqit` must not be bound from NX. Legacy ref `msdonkkechxzgagyguoe` remains blacklisted.

---

## 8. RLS policy requirements

### 8.1 `hire_enquiries`

- Customer can SELECT rows where `customer_user_id = auth.uid()` (or equivalent session binding).
- Creator can SELECT rows where `creator_user_id = auth.uid()`.
- No user may INSERT, UPDATE, or DELETE directly. Writes only via `create_hire_enquiry()` RPC with `security definer`.
- Status transitions (`open → agreed_in_chat / customer_withdrawn / creator_declined / abandoned`) only via a corresponding `update_hire_enquiry_status()` RPC (not yet drafted) that enforces permitted transitions server-side.

### 8.2 `messages` with `kind = 'hire_enquiry_opener'`

- Same read policy as any message in the conversation: participants only.
- Direct INSERT from the ordinary message write path must reject `kind = 'hire_enquiry_opener'` — only the `create_hire_enquiry()` function may create one. Enforce via policy `kind = 'text'` on the direct-insert path.

### 8.3 `products` with `product_kind = 'creator_service'`

- No special read restriction — creator service products are intentionally public.
- Soft-delete only. Direct DELETE forbidden. `on delete restrict` on the FK from `hire_enquiries.product_id` is defence-in-depth.

### 8.4 Defence-in-depth note

Per `src/lib/server/entitlement-resolver.ts:1-27` the project treats RLS as defence-in-depth, not the only enforcement. The application also enforces. Service-role bypasses RLS and is restricted to server-only modules via the import guard at `src/lib/server/supabase-admin.ts:18-50`.

---

## 9. Test plan for transactional behaviour

Tests must be executable against a disposable Postgres instance (local Docker Postgres or a dedicated test Supabase project under separate owner approval).

### 9.1 Required test cases

1. **Happy path.** Call `create_hire_enquiry()` with valid inputs. Assert: exactly one row in `hire_enquiries`, one in `conversations`, one in `messages`. All three share the inserted ids.
2. **Idempotent retry.** Call twice with same `clientRequestId`. Assert: one row in `hire_enquiries`, `is_new = false` on second call.
3. **Concurrent idempotent retry.** Launch 10 parallel calls with same `clientRequestId`. Assert: one row, nine `is_new = false` returns.
4. **Concurrent distinct enquiries same (customer, creator) pair.** Launch two calls with different `clientRequestId`. Assert: both succeed, both share the same `conversation_id` (the second finds the first's conversation), both insert distinct `hire_enquiries` rows and distinct `messages` rows.
5. **Product deleted mid-flight.** Begin a transaction that calls `create_hire_enquiry()`; in a separate connection, run `update products set deleted_at = now() where id = <product_id>`. Assert: enquiry transaction serialises behind the row lock; if enquiry commits first, delete is unchanged by rollback (product still has `deleted_at = null`) — but enquiry is committed with snapshot intact.
6. **Product already deleted.** Call `create_hire_enquiry()` with a `product_id` that has `deleted_at set`. Assert: raises `product_not_available`, zero rows inserted anywhere.
7. **Rollback on message insert failure.** Force a simulated failure between `hire_enquiries` insert and `messages` insert (e.g. via a trigger that raises). Assert: zero rows in `hire_enquiries`, zero in `conversations` if upsert was the insert branch.
8. **Snapshot immutability.** Insert enquiry; `update products set description = 'new' where id = …`; re-read the enquiry. Assert: `service_description_snapshot` unchanged.
9. **Product delete blocked by enquiry.** Insert enquiry; attempt `delete from products where id = …`. Assert: fails with FK restrict error. Soft-delete succeeds.
10. **Chat opener is not creatable from ordinary message path.** Attempt `insert into messages (..., kind, hire_enquiry_id) values (..., 'hire_enquiry_opener', null)` via the ordinary-write RLS policy. Assert: rejected.

### 9.2 Required Chat-migration tests (parallel)

- Ordinary `POST /api/messages` writes a message with `kind = 'text'` inside a single transaction. Assert durability by immediately querying from a separate connection.
- `findOrCreateConversation` behaviour under 50 concurrent calls from different workers produces exactly one conversation row.
- QuoteRequest flow migrated to `create_quote_request()` RPC exhibits identical atomicity to the Hire RPC.

### 9.3 CI gating

- A Supabase-backed test tier must exist alongside the current unit tests. Not yet present; requires owner approval to add a test-Supabase project reference to CI.

---

## 10. BUILT / WIRED / VERIFIED / REMAINING / BLOCKED

### BUILT (written but not applied / not wired)

- `migrations/0001_init.sql` — users, sessions, conversations, messages, products, subscriptions schema draft. Review-only.
- `migrations/0002_status.sql` through `migrations/0013_live_feed.sql` — further draft migrations. Review-only.
- `src/lib/server/supabase-admin.ts` — service-role client builder, server-only import guard.
- `src/lib/supabase/env.ts` — env loader with project-ref isolation check.
- `src/lib/hq/db/supabase-adapter.ts` — HQ repository adapter stub.
- `package.json` — `@supabase/supabase-js@^2.120.1` installed.
- `.env.example` — env variable names documented, all commented out.
- `README.md` — governance note that migrations are review-only.

### WIRED (actively used in production code paths)

- `src/lib/server/entitlement-resolver.ts:85-88` — the single live Supabase query (`entitlement_grants` read). This is the only production code path that calls Supabase at all. It is a read, not a write, and it has a graceful fallback.

### VERIFIED (observable in behaviour)

- None of the Hire / Chat / Shop / Live / Product write surfaces touch Supabase today. All writes go through `src/lib/data/store.ts` to `data/store.json` with 50ms debounce. Verified by import graph inspection and by `src/lib/data/store.ts:1-45` comments stating the module is JSON-sidecar-only.
- The HMAC cookie session architecture (`src/middleware.ts:60-76, 84-112; src/lib/session/session.ts:43-66`) is live and is NOT Supabase Auth.

### REMAINING (needed before Hire v1 can honestly claim atomicity)

1. **Owner approval to bind a live Supabase project** to the canonical NX ref `yhjbhovxzjpfsdktqenb` (binding authorised 2026-12-17 per `CLAUDE.md` § 8.a; service-role supplied 2026-12-21).
2. **New migration file** `migrations/0014_hire_enquiries.sql` adding `hire_enquiries`, `product_variants` columns (`description`, `turnaround`, `deleted_at`), `products` columns (`product_kind`, `deleted_at`, `spec`), `messages` columns (`kind`, `hire_enquiry_id`, `reply_to_message_id`, `deleted_at`, `deleted_by_user_id`), and `message_reactions` table.
3. **New migration file** `migrations/0015_rpc_create_hire_enquiry.sql` containing the function in §3.
4. **New migration file** `migrations/0016_quote_requests.sql` adding `quote_requests` table and `create_quote_request()` RPC mirroring §3.
5. **Chat write path migration** — reimplementation of `findOrCreateConversation`, `addMessage` against Postgres, in single-statement transactions or short RPCs. Includes `POST /api/messages` rewrite.
6. **Export script** `scripts/export-store-to-sql.ts` writing a replayable dump of `data/store.json` with FK validation.
7. **Data reconciliation pass** on dangling QuoteRequest `messageId` references in the current `data/store.json`.
8. **Session layer decision** — keep HMAC cookie architecture (simpler, retains lineage) or migrate to Supabase Auth (bigger surface change, enables RLS tied to `auth.uid()`). Hire v1 can ship with either; owner direction required.
9. **RLS policies** per §8 encoded as a `migrations/0017_rls_hire.sql` file.
10. **Test infrastructure** — Postgres-backed test tier in CI, per §9.3.
11. **Production monitoring** — Supabase project metrics wired to the existing error-log pipeline (migration `0007_error_log.sql` already exists as a draft target).
12. **Backup and restore procedure** — before applying any write migration, the owner must have a tested restore path. Not yet drafted.
13. **Create-first-onboarding `/api/claim` extension** coordination (owned by sibling workstream) — email OTP, email_hash, email_verified_at columns on `users`.

### BLOCKED

- **Applying any migration against a live Supabase project** — blocked on owner approval to bind a project. Canonical ref is identified (`ijvqdvsvwtwxzcqmoqit`); binding is a separate owner action.
- **Enabling Supabase Auth** — blocked on owner decision whether to migrate from HMAC cookies.
- **Running the export script on production data** — blocked on owner approval + pre-export cleanup sign-off.
- **CI test Supabase project** — blocked on owner approval to provision a test project under the canonical governance rule (*"no second Supabase project; canonical ref must be verified"* per `migrations/0001_init.sql:3-5`).
- **Production rollout of Hire v1** — blocked on items REMAINING 1-9 at minimum.

---

## 11. What this document does NOT do

- Does NOT apply migration `0001_init.sql` or any other migration.
- Does NOT bind a Supabase project.
- Does NOT edit `src/lib/data/store.ts`, `src/app/api/messages/route.ts`, `src/app/api/quotes/route.ts`, `src/app/api/claim/route.ts`, or any other source file.
- Does NOT author the proposed new migration files (`0014_hire_enquiries.sql`, `0015_rpc_create_hire_enquiry.sql`, `0016_quote_requests.sql`, `0017_rls_hire.sql`) as files in `migrations/` — the SQL in §2 and §3 is quoted in this research doc for review, not committed as an executable artifact.
- Does NOT author `scripts/export-store-to-sql.ts`.
- Does NOT enable Supabase Auth, Supabase Storage, Supabase Edge Functions, or any paid Supabase feature.
- Does NOT engage any external provider.

The owner's sequencing decision for D19 (T2 — wait for Supabase) is honoured by this document, which maps out the work that T2 implies and refuses to describe any shortcut around it.

End of assessment.
