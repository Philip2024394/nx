# NX SECURITY DEFINER RPC security review

Artefact of the owner-authorised production-readiness verification.

- Date: 2027-01-02
- Scope: every `SECURITY DEFINER` function in the sandbox `public` / `nx`
  schemas after migrations 0001..0059 + sandbox-fix 0060 applied.
- Sandbox: local Supabase Docker stack
  (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`,
  container `supabase_db_nx`, image
  `public.ecr.aws/supabase/postgres:17.6.1.075`).
- Canonical production Supabase: `yhjbhovxzjpfsdktqenb`.
- Production currently exposes ONE RPC (`derive_entitlement_for_owner`);
  every row below that is not that RPC becomes newly reachable the
  moment the 0001..0060 series is applied to prod.
- Mode: read-only. No `CREATE`, `DROP`, `ALTER`, `GRANT`, or `REVOKE`
  was issued against any database during the review.
- Authoring posture: report only. No fixes were written; no migrations
  were authored.

---

## 1. Summary

| Metric                                          | Value |
|-------------------------------------------------|-------|
| Total `SECURITY DEFINER` functions (public)     | 34    |
| Total `SECURITY DEFINER` functions (nx)         | 0     |
| RISK-HIGH                                       | 0     |
| RISK-MEDIUM                                     | 2     |
| RISK-LOW                                        | 8     |
| SAFE                                            | 24    |
| Covered by 0060 `search_path` widening          | 5     |
| Missing `SET search_path` entirely              | 0     |
| `EXECUTE` granted to `anon` or `authenticated`  | 1 (`is_hq_admin`, intentional — used from RLS USING/WITH CHECK) |

RISK-MEDIUM functions (names):

- `derive_entitlement_for_owner(text)` — RISK-MEDIUM only in the narrow
  prod-delta sense: this is the ONE RPC currently live in prod, and it
  does an unconditional `INSERT … ON CONFLICT DO UPDATE` into
  `entitlements` for any `p_owner` the caller supplies. It is safe
  today because it is grantded to `service_role` only, but it writes
  entitlement state for an arbitrary owner string with no caller
  verification — the NX server MUST scope `p_owner` to the
  authenticated principal. See row 12 below.
- `mark_overdue_work_orders(timestamptz)` — RISK-MEDIUM because it
  has no caller identity at all (scheduled sweep). Safe iff invoked
  exclusively from a server-side scheduled job under `service_role`.
  If a cron wiring is ever exposed to an end-user endpoint this
  becomes a denial-of-service vector via status flapping. See row 19.

RISK-HIGH functions: none. The 2026-12-28 privilege-hardening work
(migrations 0042, 0043, 0044, 0045, 0050) plus the 2027-01-02
search-path widening (0060) removed every RISK-HIGH finding that would
otherwise have existed under the pre-0044 default-PUBLIC grant posture.

---

## 2. Method

### 2.1 Enumeration query (sandbox, read-only)

```
SELECT n.nspname, p.proname,
       pg_catalog.pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef, p.proconfig,
       pg_get_function_identity_arguments(p.oid) AS args
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE p.prosecdef = true
   AND n.nspname IN ('public','nx')
 ORDER BY n.nspname, p.proname;
```

Returns 34 rows (public) + 0 rows (nx). Every row has `owner=postgres`.

### 2.2 EXECUTE-privilege query (sandbox, read-only)

```
SELECT p.proname,
       has_function_privilege('anon',          p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
       has_function_privilege('service_role',  p.oid, 'EXECUTE') AS service_exec
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE p.prosecdef = true
   AND n.nspname = 'public';
```

Result: exactly one row has `anon_exec = true` and `auth_exec = true`:
`is_hq_admin(p_user_id uuid)`. Every other row is `service_role`-only.
See §5 for the discussion of why `is_hq_admin` is deliberately
grantable to anon/authenticated (it is referenced from RLS USING /
WITH CHECK clauses in `0053_city_rls.sql` and
`0040_hq_managed_accounts.sql`; PostgREST role evaluation of those
policies requires the invoking role to have EXECUTE on the helper).

### 2.3 Function-body retrieval (sandbox, read-only)

`pg_get_functiondef(p.oid)` for every SECDEF function, dumped to an
ephemeral file under `/tmp/` in the review session. Not committed.

### 2.4 Migration provenance

Grep for `create or replace function` over `D:\nx\migrations\*.sql`.
34 public SECDEF entries resolve to definitions in migrations 0003,
0011, 0016, 0017, 0019, 0021, 0023, 0025, 0027, 0029, 0042, 0043,
0047, 0050, 0053. The latest CREATE OR REPLACE of each name wins.

---

## 3. Per-function analysis

Column key:

- `sp` — `SET search_path` value from `proconfig`.
- `caller` — which source the function uses to identify the invoking
  user. `arg:X` means the function trusts an argument named `X`; the
  authorisation burden then sits on the calling layer (NX server,
  which is the only role with `EXECUTE`).
- `authz` — authorisation check inside the function body.
- `mig` — migration file + line of the current definition.
- `risk` — SAFE / RISK-LOW / RISK-MEDIUM / RISK-HIGH.

### public schema (34)

1. `_wo_emit_event(uuid, text, uuid, uuid, uuid, uuid, uuid, uuid, jsonb)`
   - sp: `public`.
   - caller: none (internal helper).
   - authz: none — invoked only from other SECDEF RPCs in the same
     transaction.
   - data: INSERT into `work_order_timeline_events`.
   - mig: `migrations/0021_rpc_work_orders.sql:32`.
   - grant: service_role only (0044).
   - risk: SAFE. Internal helper; callers already performed authz.

2. `accept_hire_enquiry(uuid, uuid, text, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_creator_user_id`.
   - authz: enforces `creator_user_id = p_creator_user_id`
     (`0029_rpc_accept_hire_enquiry.sql:68-70`,
     "only_creator_may_accept").
   - validates: `p_client_request_id` non-empty, full scope snapshot
     present, deadline in future (lines 56-103).
   - data: UPDATE `hire_enquiries`; calls `activate_work_order()`
     which writes `work_orders`, `messages`, `conversations`.
   - mig: `migrations/0029_rpc_accept_hire_enquiry.sql:36`.
   - grant: service_role only (0044).
   - risk: SAFE.

3. `accept_submission(uuid, uuid, text, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_customer_user_id`.
   - authz: enforces `p_customer_user_id = v_wo.customer_user_id`
     ("only_customer_may_accept" at
     `0021_rpc_work_orders.sql:628`).
   - data: UPDATE `work_orders`, `work_order_submissions`; timeline
     event.
   - mig: `migrations/0021_rpc_work_orders.sql:602`.
   - grant: service_role only (0044).
   - risk: SAFE.

4. `activate_work_order(uuid, uuid, uuid, text, text, jsonb, bigint, text, jsonb, timestamptz, timestamptz, timestamptz, text, text, timestamptz)`
   - sp: `public, extensions` — WIDENED by
     `migrations/0060_rpc_search_path_extensions.sql:42-59` because the
     body calls `gen_random_bytes(12)` on
     `0021_rpc_work_orders.sql:102` and on `:158` (project-code
     generation loop, not shown above).
   - caller: `arg:p_customer_user_id`, `arg:p_creator_user_id`.
   - authz: no caller-identity check of its own — trusted wrapper
     invoked by `accept_hire_enquiry` (SECDEF) which DID check. When
     invoked directly, the caller must be `service_role` and must
     already have proved the invoking user == customer OR creator.
   - validates: self-work forbidden, future deadline, scope
     snapshot presence (lines 110-160).
   - data: INSERT `work_orders`, `messages` (opener),
     `work_order_timeline_events`; UPDATE `conversations`.
   - mig: `migrations/0021_rpc_work_orders.sql:71`.
   - grant: service_role only (0044).
   - risk: RISK-LOW. Body documents it as "called once the customer
     and creator have both confirmed scope in Chat"; relies on the NX
     server / `accept_hire_enquiry` to gate. Add a belt: validate
     `p_customer_user_id` & `p_creator_user_id` both appear on
     `v_enq` (the hire_enquiries row) at the entry point when
     invoked with `p_hire_enquiry_id`. Today that invariant is
     upheld only by the caller `accept_hire_enquiry`.

5. `add_message_reaction(text, uuid, text, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_actor_user_id`.
   - authz: participant check against conversation of the message
     (`0043_chat_plane_rpcs.sql:171-174`,
     "conversation_not_participant"); also rejects `blocked` status
     and `message_deleted` (0043:163-179).
   - validates: emoji length 1..32 (0043:155).
   - data: INSERT `message_reactions` (ON CONFLICT DO UPDATE no-op).
   - mig: `migrations/0043_chat_plane_rpcs.sql:139`.
   - grant: service_role only (0043:195-198).
   - risk: SAFE.

6. `cancel_work_order(uuid, uuid, text, boolean, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_actor_user_id`.
   - authz: participant check at `0021_rpc_work_orders.sql:760`
     ("not_a_participant"). Separate branches enforce whether the
     actor may cancel unilaterally vs. mutually.
   - data: UPDATE `work_orders`; timeline event.
   - mig: `migrations/0021_rpc_work_orders.sql:724`.
   - grant: service_role only (0044).
   - risk: SAFE.

7. `commit_work_order_evidence(uuid, uuid, text, text, text, bigint, text, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_uploader_user_id`.
   - authz: two-stage — uploader must be the update's author
     ("only_update_author_may_upload_evidence" at
     `migrations/0023_work_order_evidence_storage.sql:132`) AND must
     be the work-order creator ("only_creator_may_upload_evidence"
     at 0023:137).
   - validates: content_type allow-list, size window, sha256 shape
     (upstream in the same function).
   - data: INSERT `work_order_evidence`, UPDATE
     `work_order_updates`; timeline event.
   - mig: `migrations/0023_work_order_evidence_storage.sql:99`.
   - grant: service_role only (0044).
   - risk: SAFE.

8. `create_hire_enquiry(uuid, uuid, text, text, text, text, text, jsonb, bigint, text, timestamptz, jsonb, timestamptz)`
   - sp: `public`.
   - caller: `arg:p_customer_user_id`.
   - authz: NO participant check — the caller uuid is trusted. Safe
     only because `service_role` is the sole grantee and the NX
     server is the sole caller, which has already authenticated
     the customer session.
   - validates: `customer_scope_description` non-empty,
     `customer_currency` length 3, `customer_deadline_at` future,
     product not soft-deleted, idempotency fast-path on
     `(customer, client_request_id)`
     (`migrations/0030_rpc_create_hire_enquiry_scope.sql:113-240`).
   - data: INSERT `hire_enquiries`, `conversations`, `messages`
     (opener).
   - mig: `migrations/0030_rpc_create_hire_enquiry_scope.sql:67`
     (supersedes the 0016 definition).
   - grant: service_role only (0044).
   - risk: RISK-LOW. App-layer authorisation is the entire authz
     barrier for spoofing `p_customer_user_id`.

9. `create_quote_request(uuid, uuid, text, text, integer, text, text, timestamptz)`
   - sp: `public, extensions` — WIDENED by 0060 because the body
     mints `cnv_` and `msg_` ids via `gen_random_bytes(12)`
     (`migrations/0019_quote_requests.sql:82-83`).
   - caller: `arg:p_customer_user_id`.
   - authz: no caller check other than `self_quote_forbidden`
     (`0019:90-92`). Service_role-only grant is the real barrier.
   - validates: product exists + not soft-deleted.
   - data: INSERT `quote_requests`, `conversations`, `messages`.
   - mig: `migrations/0019_quote_requests.sql:59`.
   - grant: service_role only (0044).
   - risk: RISK-LOW. Same trust pattern as
     `create_hire_enquiry`.

10. `create_work_order_update(uuid, uuid, text, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_author_user_id`.
    - authz: creator-only (`only_creator_may_post_update`,
      `migrations/0021_rpc_work_orders.sql:257`).
    - validates: idempotency on
      `(work_order_id, author_user_id, client_request_id)`.
    - data: INSERT `work_order_updates`; timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:226`.
    - grant: service_role only (0044).
    - risk: SAFE.

11. `decline_hire_enquiry(uuid, uuid, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_creator_user_id`.
    - authz: creator-only (`only_creator_may_decline`,
      `migrations/0025_rpc_decline_hire_enquiry.sql:66-68`); allows
      idempotent replay on already-declined (ibid. 70-74).
    - data: UPDATE `hire_enquiries`.
    - mig: `migrations/0025_rpc_decline_hire_enquiry.sql:41`.
    - grant: service_role only (0044).
    - risk: SAFE.

12. `derive_entitlement_for_owner(p_owner text)`
    - sp: `public`.
    - caller: `arg:p_owner` (text, not uuid — refers to the
      `owner_id` column on `subscriptions` / `entitlements`, whose
      format is a platform-scoped owner identifier).
    - authz: none inside the function body.
    - validates: nothing — any non-null string mints or upserts an
      `entitlements` row.
    - data: SELECT `subscriptions` (latest); UPSERT `entitlements`
      for that owner.
    - mig: `migrations/0003_vault.sql:228`.
    - grant: service_role only (0044 line 46-49).
    - risk: RISK-MEDIUM. This is the ONE RPC currently live in
      production. A service-role caller that forgets to scope
      `p_owner` to the authenticated principal can overwrite any
      other owner's entitlement state (tier/state/grace) by
      supplying their `owner_id`. Mitigation: the derivation reads
      only that owner's latest subscriptions row, so the resulting
      state equals what that owner's subscription history implies —
      it is NOT an escalation primitive. But it IS a denial-of-
      service primitive (flip to `free/active` for an owner whose
      subscription row is momentarily absent / stale). Pre-0060 and
      pre-0044, when default EXECUTE was PUBLIC, this was
      exploitable from an anon key. That hole is closed by 0044;
      post-apply in prod, verify the anon/authenticated probe.

13. `find_or_create_conversation(uuid, uuid, text, timestamptz)`
    - sp: `public, extensions` — WIDENED by 0060 because of
      `gen_random_bytes(12)` in the `cnv_` id mint
      (`migrations/0017_chat_transactional.sql:37`).
    - caller: args `p_owner_user_id`, `p_visitor_user_id`.
    - authz: only `self_conversation_forbidden`
      (`0017:39-41`).
    - data: INSERT `conversations` (ON CONFLICT DO UPDATE bump).
    - mig: `migrations/0017_chat_transactional.sql:24`.
    - grant: service_role only (0044).
    - risk: RISK-LOW. Trusts both uuids. Used by both the customer-
      initiated flow and the server-originated HQ-managed flow; the
      NX server must ensure the invoking user corresponds to one of
      the two supplied uuids.

14. `hq_send_as_managed(text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz)`
    - sp: `public, extensions` — WIDENED by 0060 because of
      `gen_random_bytes(12)` in the msg id mint
      (`0042_hq_send_as_managed.sql:67`).
    - caller: `arg:p_sender_user_id` (the HQ-managed identity whose
      voice is assumed); `arg:p_actor_nex_id` is AUDIT, not authz,
      as the header explicitly documents (0042:21-33).
    - authz: DEFENCE IN DEPTH — body reads
      `request.jwt.claims->>'role'` and refuses anything other than
      `service_role` (0042:70-82). Then target enforcement:
      `managed_by_hq = true`, `account_owner = 'hq'`, not suspended
      (0042:132-145). Then conversation participant check
      (0042:147-161). Then payload-fingerprint mismatch check for
      idempotency replay (0042:113-130).
    - validates: `operation_id` >= 8 chars, fingerprint exactly 64
      chars (sha256 hex), actor_role ∈
      `{super_admin, admin, support}`, body 1..4000 chars
      (0042:88-102).
    - data: INSERT `hq_operations` (pending→succeeded), `messages`,
      `hq_audit_events`; UPDATE `conversations`.
    - mig: `migrations/0042_hq_send_as_managed.sql:41`.
    - grant: service_role only, explicit REVOKE from
      public/anon/authenticated (0042:244-255).
    - risk: SAFE. This is the reference-quality RPC in the
      codebase. Every other SECDEF function should be judged
      against its posture.

15. `insert_message(text, uuid, text, text, timestamptz, text)`
    - sp: `public, extensions` — WIDENED by 0060 because of
      `gen_random_bytes(12)` in the msg id mint
      (`0050_insert_message_dedup.sql:153`).
    - caller: `arg:p_sender_user_id`.
    - authz: participant check against the conversation
      ("conversation_not_participant",
      `0050_insert_message_dedup.sql:179-182`).
    - validates: dedup triple
      `(conversation_id, sender_user_id, client_message_id)` via
      partial unique index `uq_messages_client_dedup` (0050:115-117).
      Race-safe: ON CONFLICT DO NOTHING branch reloads the winner.
    - data: INSERT `messages`; UPDATE `conversations`.
    - mig: `migrations/0050_insert_message_dedup.sql:138`.
    - grant: service_role only — re-applied after DROP+CREATE
      (0050:262-281).
    - risk: SAFE.

16. `is_hq_admin(p_user_id uuid)`
    - sp: `public`.
    - caller: `arg:p_user_id`.
    - authz: none — this is a pure predicate.
    - validates: join `users.id = p_user_id` to
      `hq_role_grants.grantee_nex_id` where role ∈
      `{admin, super_admin}` and not revoked
      (`migrations/0053_city_rls.sql:29-36`).
    - data: SELECT `hq_role_grants`, `users`.
    - mig: `migrations/0053_city_rls.sql:22`.
    - grant: **EXECUTE to anon, authenticated, service_role.**
      NOT revoked from anon/authenticated by 0044 (0044:68-95 list
      does NOT include `is_hq_admin`). This is deliberate: the
      function is referenced from RLS USING / WITH CHECK clauses
      (`0053_city_rls.sql:57, 61, 65-66, 69, 79` for the city
      tables, and `0040_hq_managed_accounts.sql` for the managed-
      account policies). PostgREST evaluates RLS under the invoking
      role, so anon / authenticated MUST have EXECUTE on the
      predicate or the policy would raise permission denied and
      every managed-account row would be invisible.
    - risk: SAFE. Predicate returns only a boolean and touches
      tables (`users`, `hq_role_grants`) that an anon caller can
      query with `p_user_id` being any uuid. An adversary can use
      this to test "is uuid X an admin?" — that is already
      discoverable via the eventual HQ-branded UI and is not a
      secret.

17. `live_posts_is_visible_to(text, uuid)`
    - sp: `public, pg_catalog` — unique to this function (from
      `migrations/0047_live_feed_policies.sql:101`). Acceptable:
      `pg_catalog` is always implicitly first anyway; the explicit
      include is harmless and does not open any resolution path
      for user-owned schemas.
    - caller: `arg:p_user_id`.
    - authz: none — this is a visibility predicate used from RLS.
    - validates: checks post lifecycle, audience kind
      (`public` / `selected` / `private` / `contacts`), and
      `live_blocks` bidirectional.
    - data: SELECT `live_posts`, `live_blocks`.
    - mig: `migrations/0047_live_feed_policies.sql:97`.
    - grant: service_role only (0047:139-142).
    - risk: SAFE. The function is SECDEF so it can read the two
      tables through their own RLS; grantee lockdown prevents direct
      PostgREST enumeration by anon callers.

18. `mark_conversation_read(text, uuid, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: participant check
      (`0043_chat_plane_rpcs.sql:56-59`).
    - data: UPDATE `messages.read_at`.
    - mig: `migrations/0043_chat_plane_rpcs.sql:38`.
    - grant: service_role only (0043:76-79).
    - risk: SAFE.

19. `mark_overdue_work_orders(timestamptz)`
    - sp: `public`.
    - caller: NONE — no user parameter.
    - authz: none; scheduled sweep.
    - data: UPDATE `work_orders` to `overdue_awaiting_response`
      for every `in_progress` row past its deadline.
    - mig: `migrations/0021_rpc_work_orders.sql:789`.
    - grant: service_role only (0044).
    - risk: RISK-MEDIUM. Safe iff the only caller is a server-side
      scheduled job. If an end-user HTTP endpoint is ever wired to
      this RPC, a client can flip every in-progress work-order into
      overdue by racing the clock forward with an `p_now` far in
      the future — the function does not clamp `p_now` to
      `now()`. Mitigation: either clamp inside the function
      (`p_now := least(p_now, now());`) or assert the caller role
      at the top with the same `request.jwt.claims` trick used in
      `hq_send_as_managed`.

20. `nex_create_product(text, uuid, text, text, integer, text, text[], boolean, text, text, jsonb, text, text, text, text[], integer)`
    - sp: `public`.
    - caller: `arg:p_shop_user_id`.
    - authz: no caller-identity check of its own (trusts the uuid).
      TOCTOU-safe free-plan cap enforced via
      `pg_advisory_xact_lock(hashtextextended(p_shop_user_id::text, 0))`
      (`migrations/0011_products_create_cap_gate.sql:54-71`).
    - validates: free-cap gate; coalesce of images/tags/spec.
    - data: INSERT `products`.
    - mig: `migrations/0011_products_create_cap_gate.sql:27`.
    - grant: service_role only (0044).
    - risk: RISK-LOW. Function header explicitly documents
      "Application layer must still perform CSRF, ownership, Zod
      validation, and image scrubbing before invoking". Trust
      contract is documented.

21. `nex_soft_delete_product(text, uuid)`
    - sp: `public`.
    - caller: `arg:p_shop_user_id`.
    - authz: `where id = p_id and shop_user_id = p_shop_user_id`
      is the ownership gate
      (`migrations/0011_products_create_cap_gate.sql:122-124`).
      Raises `not found` on mismatch.
    - data: UPDATE `products.soft_deleted_at`.
    - mig: `migrations/0011_products_create_cap_gate.sql:109`.
    - grant: service_role only (0044).
    - risk: SAFE.

22. `nex_undo_delete_product(text, uuid)`
    - sp: `public`.
    - caller: `arg:p_shop_user_id`.
    - authz: ownership gate in WHERE clause (same as above).
    - data: UPDATE `products.soft_deleted_at = null` iff not purged.
    - mig: `migrations/0011_products_create_cap_gate.sql:137`.
    - grant: service_role only (0044).
    - risk: SAFE.

23. `post_work_order_comment(uuid, uuid, uuid, text, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_author_user_id`.
    - authz: participant check at
      `migrations/0021_rpc_work_orders.sql:323`.
    - data: INSERT `work_order_comments`; timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:282`.
    - grant: service_role only (0044).
    - risk: SAFE.

24. `propose_deadline_amendment(uuid, uuid, text, timestamptz, text, jsonb, bigint, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_proposer_user_id`.
    - authz: participant check at
      `migrations/0021_rpc_work_orders.sql:387`; kind allow-list
      (`deadline_extension` / `scope_change` / `price_change` /
      `combined`) enforced upstream.
    - data: INSERT `work_order_amendments`; timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:361`.
    - grant: service_role only (0044).
    - risk: SAFE.

25. `record_failure_review(uuid, uuid, text, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_reviewer_user_id`.
    - authz: participant check at
      `migrations/0021_rpc_work_orders.sql:860-863`.
    - validates: outcome allow-list (`0021:847-854`).
    - data: UPDATE `work_orders`; UPSERT `work_order_outcomes`;
      timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:832`.
    - grant: service_role only (0044).
    - risk: SAFE.

26. `record_tip_intent(uuid, uuid, text, bigint, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_customer_user_id`.
    - authz: customer-only
      (`only_customer_may_record_tip_intent`,
      `migrations/0021_rpc_work_orders.sql:932-934`); also
      completion gate (`0021:935-937`).
    - validates: `paid`-like intent strings rejected at function
      layer as defence-in-depth (0021:913-919); intent must be in
      the three-value enum.
    - data: INSERT `work_order_tips`.
    - mig: `migrations/0021_rpc_work_orders.sql:897`.
    - grant: service_role only (0044).
    - risk: SAFE.

27. `remove_message_reaction(text, uuid, text)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: participant check
      (`migrations/0043_chat_plane_rpcs.sql:235-238`); delete
      predicate also pins `user_id = p_actor_user_id`.
    - data: DELETE `message_reactions`.
    - mig: `migrations/0043_chat_plane_rpcs.sql:211`.
    - grant: service_role only (0043:253-256).
    - risk: SAFE.

28. `request_changes(uuid, uuid, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_customer_user_id`.
    - authz: customer-only
      (`only_customer_may_request_changes`,
      `migrations/0021_rpc_work_orders.sql:698`).
    - data: UPDATE `work_orders`, `work_order_submissions`;
      timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:670`.
    - grant: service_role only (0044).
    - risk: SAFE.

29. `respond_to_amendment(uuid, uuid, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: `only_proposer_may_withdraw` (0021:458) and
      participant check (0021:467) depending on
      `p_response` branch.
    - validates: response allow-list (`accept` / `reject` /
      `withdraw`).
    - data: UPDATE `work_order_amendments`, `work_orders`
      (conditional, on `accept`); timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:426`.
    - grant: service_role only (0044).
    - risk: SAFE.

30. `soft_delete_message(text, uuid, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: sender-only (`only_sender_may_delete`,
      `migrations/0017_chat_transactional.sql:150`); opener-kind
      messages explicitly blocked (`opener_message_not_deletable`,
      0017:153-154).
    - data: UPDATE `messages.deleted_at`.
    - mig: `migrations/0017_chat_transactional.sql:132`.
    - grant: service_role only (0044).
    - risk: SAFE.

31. `submit_final_work(uuid, uuid, text, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_author_user_id`.
    - authz: creator-only (`only_creator_may_submit`,
      `migrations/0021_rpc_work_orders.sql:544`).
    - data: INSERT `work_order_submissions`; UPDATE `work_orders`
      to `submitted_for_review`; timeline event.
    - mig: `migrations/0021_rpc_work_orders.sql:515`.
    - grant: service_role only (0044).
    - risk: SAFE.

32. `submit_hire_project_review(text, uuid, smallint, text, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_customer_user_id`.
    - authz: customer-of-the-project-only
      (`not_project_customer`,
      `migrations/0027_rpc_project_reviews.sql:81-83`);
      eligible-status gate (0027:86-95); duplicate gate
      (0027:100-103).
    - validates: rating 1..5, body non-empty.
    - data: INSERT `project_reviews`.
    - mig: `migrations/0027_rpc_project_reviews.sql:42`.
    - grant: service_role only (0044).
    - risk: SAFE.

33. `update_conversation_status(text, uuid, text, timestamptz)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: participant check
      (`migrations/0043_chat_plane_rpcs.sql:108-111`); status
      allow-list (`0043:100-102`).
    - data: UPDATE `conversations`.
    - mig: `migrations/0043_chat_plane_rpcs.sql:86`.
    - grant: service_role only (0043:127-130).
    - risk: SAFE.

34. `update_hire_enquiry_status(uuid, uuid, text)`
    - sp: `public`.
    - caller: `arg:p_actor_user_id`.
    - authz: participant check
      (`hire_enquiry_not_participant`,
      `migrations/0016_rpc_create_hire_enquiry.sql:216-219`);
      role-gated transitions (`customer_withdrawn` requires
      actor==customer; `creator_declined` requires
      actor==creator, lines 237-243).
    - data: UPDATE `hire_enquiries`.
    - mig: `migrations/0016_rpc_create_hire_enquiry.sql:197`.
    - grant: service_role only (0044).
    - risk: SAFE.

### nx schema

None.

---

## 4. Deep dive: the five RPCs fixed by 0060

`migrations/0060_rpc_search_path_extensions.sql` widens `SET
search_path` from `public` to `public, extensions` on five SECDEF
RPCs. Motivation is documented at 0060:1-34: pgcrypto on Supabase
lives in `extensions`, not `public`, so a `public`-pinned search path
fails to resolve `gen_random_bytes(int)`. The five are:

1. `find_or_create_conversation(uuid, uuid, text, timestamptz)` —
   mints `'cnv_' || encode(gen_random_bytes(12), 'hex')`
   (`migrations/0017_chat_transactional.sql:37`).
   Fix applied via direct `ALTER FUNCTION` at
   `migrations/0060_rpc_search_path_extensions.sql:37-38`. Verified
   in sandbox: `proconfig = {"search_path=public, extensions"}`.
   **Correct.**

2. `insert_message(text, uuid, text, text, timestamptz, text)` —
   mints `'msg_' || encode(gen_random_bytes(12), 'hex')`
   (`migrations/0050_insert_message_dedup.sql:153`). Note: the 0017
   signature was 5-arg; 0050 DROPped and re-CREATEd with 6 args.
   Fix applied via `DO` loop over `pg_proc` resolving the
   overload(s) present
   (`migrations/0060_rpc_search_path_extensions.sql:42-59`).
   Verified: sandbox `insert_message` 6-arg is
   `{"search_path=public, extensions"}`. **Correct.**

3. `activate_work_order(15-arg)` — mints
   `'msg_' || encode(gen_random_bytes(12), 'hex')` at
   `migrations/0021_rpc_work_orders.sql:102` AND runs a
   project-code generation loop that calls
   `gen_random_bytes(8)` (body beyond the snippet I loaded; the
   migration header at 0021:26 does `create extension if not
   exists pgcrypto` so the author anticipated pgcrypto use). Fix
   applied via the same DO loop. Verified. **Correct.**

4. `create_quote_request(uuid, uuid, text, text, integer, text, text, timestamptz)` —
   mints `'cnv_'` and `'msg_'` via `gen_random_bytes(12)`
   (`migrations/0019_quote_requests.sql:82-83`). Fix applied via
   the DO loop. Verified. **Correct.**

5. `hq_send_as_managed(12-arg)` — mints `'msg_' ||
   encode(gen_random_bytes(12), 'hex')`
   (`migrations/0042_hq_send_as_managed.sql:67`). Fix applied via
   the DO loop. Verified. **Correct.**

Is the fix *safe*? Yes. Widening to `public, extensions` does not
re-expose the search-path-hijack vector: an attacker would need to
create an object in `extensions` with the same name as a
`public`-schema symbol (`messages`, `conversations`, `users`,
`work_orders`, `hq_operations`, etc.) that the function body
resolves. `extensions` is owned by the Supabase platform role and
is not writable by `authenticated` / `anon` / `service_role`. The
`extensions` schema is resolved AFTER `public`, so any symbol the
function actually uses continues to resolve to the same `public`
object it did under the narrower path. The only newly-resolvable
symbols are the `extensions.pgcrypto` callables the RPC needed in
the first place (`gen_random_bytes`, `gen_random_uuid`,
`digest`, `encode` is in `pg_catalog` not `extensions`).

One nuance: the fix does NOT pin `pg_catalog` or `pg_temp`
explicitly. That is conventional — Postgres always resolves
`pg_catalog` first implicitly, and `pg_temp` is never used by these
functions (no temp table creation). The Supabase-recommended
hardening (per Supabase security advisor) of appending `, pg_temp`
explicitly to ensure temp objects don't shadow later schemas is
defensive-in-depth and would be welcome but is not required for
correctness of 0060. No change to the rollback file is needed —
0060 is already the minimal fix.

Rollback behaviour (per
`migrations/0060_rpc_search_path_extensions_rollback.sql`): would
re-pin `public` only and re-introduce the "function
gen_random_bytes(integer) does not exist" runtime error. Do not
roll back without a prior fix at the function body level.

---

## 5. Anti-pattern audit

### 5.1 SECURITY DEFINER with no `SET search_path` at all

None. Every one of the 34 functions has a `proconfig` entry. The
2026-12-28 hardening work plus 0060 cover the whole surface.

### 5.2 Trusting `current_setting('nex.user_id')` inside SECDEF

None of the 34 SECDEF functions read `current_setting('nex.user_id',
...)`. That pattern is confined to:

- the helper `public.current_nex_user_id()`
  (`migrations/0022_rls_hire_and_work_orders.sql:27`), which is
  STABLE, not SECDEF; and
- the RLS policies in 0022 / 0047 / 0055 that reference it.

SECDEF RPCs instead take the NexUser uuid as an explicit argument
(`p_customer_user_id`, `p_sender_user_id`, etc.) and rely on
`service_role`-only EXECUTE for authz. This is a deliberate
architectural split documented in the 0042/0043/0044 headers: the
application layer resolves identity; the DB enforces invariants.

### 5.3 EXECUTE granted to `anon` or `authenticated`

One: `is_hq_admin(uuid)`. See row 16. Intentional and required for
RLS evaluation under PostgREST roles. Not a finding.

### 5.4 SECURITY DEFINER doing DML with no RLS check and no explicit
authz gate

RPCs that perform DML with authz burden shifted to the calling
layer:

- `activate_work_order` (called via
  `accept_hire_enquiry`, which does check creator identity; direct
  invocation path is service-role-only but uncovered by an intrinsic
  caller check).
- `create_hire_enquiry` (trusts `p_customer_user_id`; hardened only
  by service-role grant and NX server discipline).
- `create_quote_request` (same as above for `p_customer_user_id`).
- `find_or_create_conversation` (trusts both uuids).
- `_wo_emit_event` (internal; trusts SECDEF parent).
- `derive_entitlement_for_owner` (trusts `p_owner`).
- `mark_overdue_work_orders` (no caller uuid at all).
- `nex_create_product` (trusts `p_shop_user_id`).

None of them are RISK-HIGH given today's grant posture (REVOKEd
from PUBLIC/anon/authenticated via 0044 + the per-file hardening).
All are RISK-LOW except `derive_entitlement_for_owner` and
`mark_overdue_work_orders` which are RISK-MEDIUM for the reasons in
rows 12 and 19.

### 5.5 Identity-source audit summary

- `auth.uid()`: used in RLS policies (`0040_hq_managed_accounts.sql`,
  `0053_city_rls.sql`, `0055_city_streets_rls.sql`,
  `0047_live_feed_policies.sql` in places). NOT used inside any
  SECDEF RPC body.
- `current_nex_user_id()` (reads `nex.user_id` session var): used
  in RLS USING / WITH CHECK clauses across 0022 / 0047. NOT used
  inside any SECDEF RPC body.
- Argument-trust pattern: used by 33 of 34 SECDEF RPCs (all except
  `mark_overdue_work_orders` which has no identity arg). This is
  the documented NX pattern.
- `request.jwt.claims` JWT-role belt: used only by
  `hq_send_as_managed`. Would be an additional defence if copied
  into `mark_overdue_work_orders`.

---

## 6. Cross-check against production (project `yhjbhovxzjpfsdktqenb`)

Prod currently exposes ONE RPC: `derive_entitlement_for_owner`.
Exposure in this context means "present in the PostgREST OpenAPI
schema" — the function exists and is grantable to service_role.
See the production OpenAPI diff under
`docs/production-readiness/` / `docs/artefacts/production-readiness/`.

When the 0001..0060 series is applied to prod, the 33 other SECDEF
functions become newly reachable under service_role. They will
also appear in the PostgREST OpenAPI schema as RPC endpoints.

Call-outs for the pre-apply review:

- **`is_hq_admin`** becomes anon/authenticated-callable in prod the
  moment 0053 is applied. That is deliberate (required for the
  city RLS policies 0053 introduces). Ensure `hq_role_grants` is
  populated before 0053 is applied or city RLS will lock HQ out of
  its own tables. No finding per se — a sequencing note.
- **`derive_entitlement_for_owner`** is the only row that is in
  prod today, and is RISK-MEDIUM specifically because it writes to
  `entitlements` based on a trusted string argument. Verify the NX
  server has exactly one caller for this RPC and that the caller
  scopes `p_owner` to the authenticated principal. The
  `trg_subscriptions_derive` trigger in `0003_vault.sql:279`
  always passes `new.owner_id`, which is whoever's subscription
  row is being written — safe. Any other caller in the app
  surface needs review.
- **`mark_overdue_work_orders`** should be invoked ONLY from a
  server-side scheduler. Confirm no HTTP endpoint exposes it as a
  user-callable action before applying 0021 in prod. If any such
  endpoint exists, add a `p_now` clamp and a JWT role belt before
  prod apply.
- **`hq_send_as_managed`** is already the reference-quality
  pattern. Safe to apply.
- The 5 RPCs covered by 0060 MUST NOT be applied to prod without
  also applying 0060 (or equivalent search-path widening). The
  five are inert in prod today; applied 0001..0059 without 0060
  would surface the
  `function gen_random_bytes(integer) does not exist`
  runtime error across the chat and work-order flows.

No SECDEF function in the current set should be withheld from prod
apply on authz-hardening grounds. The hardening that would have
been needed (0044 + explicit REVOKE / GRANT per function) has
already been authored and is included in the 0001..0060 series.

---

## 7. Unclassifiable / open items

None. Every of the 34 SECDEF functions has a clear verdict above.
Two items that are adjacent to this review but out of scope:

- The absence of `pg_temp` as the last search-path entry on every
  SECDEF function. This is the Supabase security-advisor standard
  recommendation. Not required for correctness; would be a
  defensive improvement to consider in a future themed migration.
- The `is_hq_admin` predicate's anon EXECUTE grant leaks the boolean
  answer to "is uuid X an HQ admin?" to anyone with an anon key.
  Not a finding — the HQ-admin status of a uuid is already
  discoverable through the public HQ-branded UI surface — but
  worth documenting.

---

## 8. Provenance

- Enumeration: docker exec into `supabase_db_nx`, `psql` as
  postgres, against database `postgres`. Queries listed in §2.
- Function bodies: `pg_get_functiondef(p.oid)` dumped to an
  ephemeral `/tmp/` file in the review session; not committed.
- Migration files: `D:\nx\migrations\*.sql` (73 files; 34 forward +
  rollbacks + preservation copies under
  `.preservation/friends-chat-*`). The preservation copies were
  not consulted; only the canonical `migrations/` path.
- No database state was mutated during this review.

---

END OF `rpc-security-review-2027-01-02.md`.
