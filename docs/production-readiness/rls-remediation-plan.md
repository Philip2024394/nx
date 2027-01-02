# NX RLS Remediation Plan — 11 RLS-disabled tables

**As of:** 2027-01-02
**Source of truth for current posture:** `docs/grant-manifest.md` (sandbox
`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, 55 forward migrations
+ `0060_rpc_search_path_extensions.sql` applied).
**Authoring mode:** read-only. No SQL executed, no `src/**` changed, no
migration added to any apply set.
**Reference RLS idioms:** `migrations/0022_rls_hire_and_work_orders.sql`
(`current_nex_user_id()` model, lines 27-43, 50-88), `migrations/0053_city_rls.sql`
(HQ-admin model via `is_hq_admin(auth.uid())`, lines 22-37, 39-124),
`migrations/0006_rls_lockdown.sql` (products/auth.uid() model, lines 190-219).
**Sealed architecture decision (D2-C) respected:** NX keeps the hybrid
JSON+Supabase split; the app never connects as `authenticated` via a user
JWT, writes run as `service_role` from the NX Next.js server. RLS for NX
client surfaces must therefore not assume `auth.uid()` populated by a
browser session — on NX pages it is NULL. Where a table is only
server-written, the defensible posture is "deny to `anon` and
`authenticated`, allow `service_role` bypass" rather than user-scoped
rules.

---

## 1. Threat model, briefly

Today's mitigation for these 11 tables is a **grant-layer denial**:
`anon` and `authenticated` have zero table GRANTs on `public.*` (see
grant-manifest §2, table 64-70), so PostgREST `SET ROLE` to either role
produces 42501 before any RLS evaluation. `service_role` (which bypasses
RLS) can still DML.

The owner's concern is that this mitigation is **fragile and
conditional**. Four plausible defect sequences could weaken it:

- **D-GM-1.A / D-GM-2.A** applied in prod: `0045_grant_fix.sql` installs
  `ALTER DEFAULT PRIVILEGES … GRANT … TO service_role`. A stray copy-paste
  into a future migration that also grants to `authenticated` would apply
  silently to every new table — including any of the 11 — and produce a
  universal read/write path with no RLS stopcock.
- **Supabase dashboard drift:** the project supports dashboard grant
  edits (supabase_admin is superuser). An operator clicking "enable
  access" on a single table to debug a query would instantly expose it.
- **Later adoption of Supabase Auth on the NX app:** the owner's
  D2-C decision keeps the current model, but the D-GM-7 decision is
  still open. A future decision to route any read path through
  `authenticated` would unblock the 11 tables for clients unless RLS is
  in place.
- **Route-handler mis-routing:** a future NX API route that accidentally
  proxies raw PostgREST queries under `anon` (instead of `service_role`)
  would become a direct unauthenticated read channel.

In all four scenarios, RLS is the last line of defence. For the PII-high
tables in this list, absence of RLS means the defect's blast radius is
full-table enumeration.

---

## 2. Per-table investigation

For each table: schema source, purpose, writers, readers, sensitivity,
current protection, defect sequence, proposed policy sketch, target
migration filename, and caveats. Code paths referenced are by absolute
file name; line numbers given where they are load-bearing.

### 2.1 `email_otp_challenges`

| Field | Value |
|---|---|
| Purpose | OTP challenge records for email-verification-based identity recovery. One row per OTP send attempt, with `code_hash` (sha256 of the 6-digit code), `expires_at`, `verified_at`, and brute-force counter `attempts`/`max_attempts`. |
| Source | `migrations/0018_claim_identity.sql:57-73`. Comment at file top states "OTP delivery mechanism is a separate concern (blocked on provider choice S-15). This migration only establishes the schema." |
| Who writes | **Nobody in current `src/**`.** `grep email_otp_challenges src/` returns zero matches. The table exists in sandbox but is not yet wired to an issuer or verifier. |
| Who reads | Same — no readers in current `src/**`. |
| Sensitivity | **PII-high.** Contains `email_hash` (allows correlation with a supplied email) and `code_hash`. `attempts` / `max_attempts` leak account-existence probes. Combined with `users.email_hash` (idx at `0018:28-30`), an unauthenticated read would allow OTP interception by a passive adversary who can also read `code_hash` salting (none — plain sha256 of 6 digits → trivially brute-forceable once leaked). |
| Current protection | Grant-layer denial only. `anon`/`authenticated` have no grant; `service_role` has DML (default-privileges rule from `0045_grant_fix.sql`). |
| Defect sequence | If a future OTP delivery feature ships and the verifier accidentally uses `anon` PostgREST (instead of `service_role`), any unauthenticated client could enumerate `email_hash` values and attempt offline brute-force against `code_hash` (6 digits → 10⁶ hashes, seconds on commodity hardware). The brute-force counter `attempts` is only incremented server-side on a guessed verify — passive reads bypass it. |
| Proposed policy | Dormant-table deny-all. No user-facing read or write path exists; the OTP verifier is inherently a server-only concern. Policy family = "RLS on, zero policies, service_role bypass". Matches `nex_registrations` precedent (`grant-manifest §3.1`, last item in identity/billing list). Sketch: `alter table email_otp_challenges enable row level security; alter table email_otp_challenges force row level security;` — no `create policy`. Force RLS closes the `postgres`-owner loophole. |
| Migration ID | `0062_otp_and_operational_rls.sql` (bundles `email_otp_challenges` + `nex_migration_log` — both operational/server-only). |
| Caveats | When the OTP issuer is finally built, the verifier MUST run under `service_role`. Do not build a browser-direct verify path. Document this in the issuer's ADR. |

### 2.2 `message_reactions`

| Field | Value |
|---|---|
| Purpose | Normalised child of `messages`; one row per (message_id, emoji, user_id). Replaces an earlier TypeScript `Record<emoji, userId[]>` that "does not translate cleanly to JSONB under concurrency" (`0014_product_kind_and_message_discriminator.sql:23-26`). |
| Source | `migrations/0014_product_kind_and_message_discriminator.sql:97-106`. PK `(message_id, emoji, user_id)`. |
| Who writes | `src/lib/chat/transactional.ts:301-339` — only via RPCs `add_message_reaction` / `remove_message_reaction` (defined at `migrations/0043_chat_plane_rpcs.sql:139-198` and `:211-256`). Both RPCs `revoke execute … from public/anon/authenticated` and `grant execute … to service_role` (`0043:195-198`, `:253-256`). So writes flow exclusively through service_role + RPC. |
| Who reads | `src/lib/chat/transactional.ts:310-316` — one direct `.from('message_reactions').select('message_id')` probe to decide add-vs-remove branch. This runs under the admin client (i.e. `service_role`). No client-direct read path. |
| Sensitivity | **PII-low.** A reaction discloses (a) that `user_id X` reacted to `message_id Y` with `emoji Z`, which joined to `messages` / `conversations` discloses conversation participation. Given `conversations` and `messages` are RLS-guarded with the two-participant model (`grant-manifest §3.1`, chat/messages), leaking `message_reactions` with no filter would sidestep those participant gates. |
| Current protection | Grant-layer denial. Writes additionally gated by RPC EXECUTE revoke on anon/authenticated. |
| Defect sequence | Parent `messages` table has participant-scoped RLS; `message_reactions` does not. If a future route accidentally surfaces `message_reactions` via a generic PostgREST passthrough under an `authenticated` JWT (once D-GM-7 is settled), reactions leak without the conversation-participant check. This is a textbook "child table forgot RLS" defect. |
| Proposed policy | Mirror the `messages` participant gate via a join. Pattern matches `work_order_updates_read_own` (`0022:92-102`). Sketch: `alter table message_reactions enable row level security; alter table message_reactions force row level security; create policy message_reactions_read_participant on message_reactions for select using ( exists ( select 1 from messages m join conversations c on c.id = m.conversation_id where m.id = message_reactions.message_id and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid()) ) );` — no INSERT/UPDATE/DELETE policies (writes go through RPCs under service_role, which bypasses RLS). |
| Migration ID | `0063_message_reactions_rls.sql` (isolated because it touches chat plane — kept separate from NEX Social RLS bundle to allow independent rollback). |
| Caveats | The policy assumes the `auth.uid()` identity model that `conversations` / `messages` use (`grant-manifest §3.1`, chat/messages block). It does NOT use `current_nex_user_id()` for that reason — it must match sibling tables or the chat plane identity model will split. D-GM-7 is still open; if the owner converges on `current_nex_user_id()`, this policy rewrites in step with 39 others. |

### 2.3 `nex_migration_log`

| Field | Value |
|---|---|
| Purpose | Migration ledger. Tracks which migration ids have been applied and from which harness (`apply-sandbox.sh` / `stage-2-harness`). Schema: `(id text primary key, applied_at timestamptz default now(), source text)`. |
| Source | **Not in a migration file.** Created inline by `scripts/apply-sandbox.sh:45` and `scripts/stage-2-harness.ts:125`. Referenced in `docs/owner-runbook-launch.md:40`. Not present in prod per `docs/production-readiness/baseline-2027-01-02.md:31`. |
| Who writes | `scripts/apply-sandbox.sh:68`, `scripts/stage-2-harness.ts:153`, `:173`. Operational / CI only. |
| Who reads | `scripts/apply-sandbox.sh:48`, `scripts/stage-2-harness.ts:147`, `:272`, `scripts/introspect-canonical.mjs:40`, `scripts/sandbox-smoke-local.mjs:143`. All server-side operator tooling. |
| Sensitivity | **Operational.** No PII. Leaks the migration history (which ids applied when). Modest value to an attacker as a reconnaissance signal (version fingerprint). |
| Current protection | Grant-layer denial. Sandbox-smoke artefact at `docs/artefacts/sandbox-smoke-2027-01-02T05-36-45-152Z.json:37` literally shows `"select: permission denied for table nex_migration_log"` — i.e. current posture already 42501s under the client roles. |
| Defect sequence | Low. Worst case: a PostgREST schema cache leak tells an attacker which migrations have been applied, allowing them to correlate with CVEs in specific feature branches. No user data is exposed. |
| Proposed policy | Dormant/operational deny-all. Sketch: `alter table nex_migration_log enable row level security; alter table nex_migration_log force row level security;` — no policies. Service_role (the operator harness runs as the linked project's service_role, or directly as `postgres`) continues to bypass RLS. |
| Migration ID | Bundled into `0062_otp_and_operational_rls.sql` (see §2.1). OPEN QUESTION: `nex_migration_log` is not created by any migration — it's created ad-hoc by `apply-sandbox.sh:45`. The RLS statement therefore belongs either (a) in the harness script itself right after table creation, or (b) in a new migration that also `create table if not exists` the ledger. Owner decision flagged below in §5. |
| Caveats | Because the table is created by the harness, the RLS statement must be conditional (`alter table if exists`) to avoid breaking a fresh sandbox where the harness has not yet run. Alternatively, lift the table creation into a proper migration `0001.5` or `0002.5` — but that is a schema-change decision outside this remediation's scope. |

### 2.4 NEX Social family (6 tables) — shared context

All six are introduced by `migrations/0059_nex_social.sql`. The migration
is drafted but explicitly **not authorised to apply** (file header lines
1-24). The v1 UI surface at `/socials` uses in-memory mock data
(`src/components/socials/_mock_profiles.ts`) — see
`InvitationsClient.tsx` comment at line 11. Therefore all six tables are
**dormant in current code**: zero `src/**` references that do PostgREST
DML against them.

The migration itself leaves RLS commented out (lines 139-149): "RLS
wiring is a separate owner decision (per feedback_defaulted_policy_
not_approved — policy stance is an owner question, not a default)."
This remediation plan proposes policies but presents them as owner
options, not defaults.

The sealed NEX Social vision doctrine (project memory
`project_nex_social_vision_2027-01-02`) requires a **public discover
path** for profiles in visible intents, so policies that naively
restrict to `profile_owner = current_nex_user_id()` would break the
core product. This is called out per table.

A shared identity question applies to all six: NEX Social identity is
the NEX account (referenced by `nex_social_profile.account_id` at
`0059:53`). None of the NEX Social tables currently use `auth.uid()`;
the enclosing NX identity model is `current_nex_user_id()`. Policies
below use `current_nex_user_id()` resolved through the profile row.

### 2.5 `nex_social_profile`

| Field | Value |
|---|---|
| Purpose | Discoverable profile. One row per NEX account that opted into Socials. Fields: `first_name`, `age`, `city`, `gender`, `occupation`, `business_info`, `photo_url`, `bio`, `interests[]`, `languages[]`, `verified`, `online`, `distance_km`. `account_id` is `unique not null` (`0059:53`) and acts as the FK to the NX `accounts.id` — "added post-review" per the comment. |
| Source | `migrations/0059_nex_social.sql:51-73`. |
| Who writes | Nobody in `src/**`. The `/socials` surface is mock-data only. |
| Who reads | Nobody in `src/**`. |
| Sensitivity | **PII-high.** First name + age + city + gender + photo URL + occupation + bio are directly identifying, especially in combination. `distance_km` (if populated from geolocation) is quasi-identifier-grade. This is the highest-sensitivity row in the NEX Social family. |
| Current protection | Grant-layer denial only. |
| Defect sequence | NEX Social goes live. A discovery route exposes `nex_social_profile` via PostgREST passthrough (designed for "browse all" UX). Without RLS the route would return **every** profile including ones whose `nex_social_profile_intent.visible=false` per-intent toggle (`0059:77-82`) — silently reversing the user's visibility choice. Worse: any authenticated discovery call would enumerate the full NEX Social user base. |
| Proposed policy | Mixed. Three policies: (1) owner-read-own, (2) public-discover gated by visibility intent, (3) block-list exclusion. Sketch: `alter table nex_social_profile enable row level security; alter table nex_social_profile force row level security;` then `create policy nex_social_profile_read_own on nex_social_profile for select using (current_nex_user_id() is not null and account_id = current_nex_user_id());` then `create policy nex_social_profile_read_discover on nex_social_profile for select using ( exists ( select 1 from nex_social_profile_intent i where i.profile_id = nex_social_profile.id and i.visible = true ) and not exists ( select 1 from nex_social_block b join nex_social_profile viewer on viewer.id = b.blocker_id where b.blocked_id = nex_social_profile.id and viewer.account_id = current_nex_user_id() ) and not exists ( select 1 from nex_social_block b join nex_social_profile viewer on viewer.id = b.blocker_id where b.blocker_id = nex_social_profile.id and viewer.account_id = current_nex_user_id() ) );` — the two NOT EXISTS clauses implement mutual-block invisibility. No client INSERT/UPDATE/DELETE policies — profile mutations must flow through server-mediated `service_role` routes (follows the `work_orders` pattern, `grant-manifest §3.2`). |
| Migration ID | `0064_nex_social_rls.sql` (bundles all six NEX Social tables in one migration for atomic apply/rollback). |
| Caveats | **The discover policy may leak "profile exists in this intent" to any NX user.** If the owner wants intent-scoped visibility ("only profiles visible for `dating` are discoverable from the dating surface"), the policy needs an intent-specific filter, which requires passing the querying intent as a session GUC (e.g. `nex.social_intent`) or as a WHERE clause the client cannot strip. The current sketch returns "at least one visible intent" which is permissive. Owner decision needed — see §5. |

### 2.6 `nex_social_profile_intent`

| Field | Value |
|---|---|
| Purpose | Per-intent visibility toggle so a user can hide from e.g. `dating` without deleting the profile. PK `(profile_id, intent)`, default `visible = true`. |
| Source | `migrations/0059_nex_social.sql:77-82`. |
| Who writes | Nobody in `src/**` (dormant). |
| Who reads | Nobody in `src/**` (dormant). |
| Sensitivity | **PII-low.** Reveals which intents a given profile is active in (`dating` vs `friendship` vs `business` vs `activities`). When joined to `nex_social_profile`, substantially more identifying. |
| Current protection | Grant-layer denial. |
| Defect sequence | If `nex_social_profile` gains a discover policy but `nex_social_profile_intent` stays unrestricted, an attacker can enumerate per-intent visibility for every profile — including `visible=false` rows the discover policy was meant to hide. Child-table-forgot-RLS defect, symmetric to §2.2. |
| Proposed policy | Owner-read-own + participant-exists read. Sketch: `alter table nex_social_profile_intent enable row level security; alter table nex_social_profile_intent force row level security; create policy nex_social_profile_intent_read_own on nex_social_profile_intent for select using ( exists ( select 1 from nex_social_profile p where p.id = nex_social_profile_intent.profile_id and p.account_id = current_nex_user_id() ) ); create policy nex_social_profile_intent_read_discover on nex_social_profile_intent for select using ( visible = true and exists ( select 1 from nex_social_profile p where p.id = nex_social_profile_intent.profile_id ) );` — the second policy only exposes `visible=true` rows, matching the profile-discover path. Writes through service_role only. |
| Migration ID | Bundled in `0064_nex_social_rls.sql`. |
| Caveats | None beyond the intent-scoping question inherited from §2.5. |

### 2.7 `nex_social_first_meeting_pref`

| Field | Value |
|---|---|
| Purpose | Per-intent activity preferences — which first-meeting activity codes (e.g. "coffee", "museum") the profile is open to, per intent. PK `(profile_id, intent, activity)`. Migration comment lines 86-87: "Private venues are OPT-IN only and must never be added here by a default." |
| Source | `migrations/0059_nex_social.sql:88-93`. |
| Who writes | Nobody in `src/**`. |
| Who reads | Nobody in `src/**`. |
| Sensitivity | **PII-low** in isolation; **PII-high** in combination with `nex_social_profile`. Reveals the kinds of meeting a user is willing to participate in. |
| Current protection | Grant-layer denial. |
| Defect sequence | Similar to §2.6. Discover path unlocks the profile table but this child is still unprotected → attacker sees every user's meeting preferences, joined to name/city/photo. |
| Proposed policy | Same family as §2.6: owner-read-own + discover-read for profiles whose intent is visible. Sketch: `alter table nex_social_first_meeting_pref enable row level security; alter table nex_social_first_meeting_pref force row level security; create policy nex_social_first_meeting_pref_read_own on nex_social_first_meeting_pref for select using ( exists ( select 1 from nex_social_profile p where p.id = nex_social_first_meeting_pref.profile_id and p.account_id = current_nex_user_id() ) ); create policy nex_social_first_meeting_pref_read_discover on nex_social_first_meeting_pref for select using ( exists ( select 1 from nex_social_profile_intent i where i.profile_id = nex_social_first_meeting_pref.profile_id and i.intent = nex_social_first_meeting_pref.intent and i.visible = true ) );` — visibility of an activity requires the matching (profile, intent) to be visible. |
| Migration ID | Bundled in `0064_nex_social_rls.sql`. |
| Caveats | None beyond §2.5. |

### 2.8 `nex_social_invitation`

| Field | Value |
|---|---|
| Purpose | Invitation records. Sender proposes an actual first-meeting activity (not a "like"); recipient accepts or declines. Accepted invitations trigger NX Chat thread creation at the application layer (`0059:96-97`). Fields: `from_profile_id`, `to_profile_id`, `intent`, `proposed_activity`, `message`, `status`, `sent_at`, `responded_at`, `expires_at`. Has `no_self` check. |
| Source | `migrations/0059_nex_social.sql:98-110`. |
| Who writes | Nobody in `src/**` (dormant). `InvitationsClient.tsx` line 11 comment names this table as the future backing store. |
| Who reads | Nobody in `src/**`. |
| Sensitivity | **PII-high.** Invitation `message` is free text that may include personal content. Rows disclose who is interested in meeting whom, for what intent — uniquely intimate metadata. |
| Current protection | Grant-layer denial. |
| Defect sequence | Invitation surface ships. Listing endpoint accidentally exposes all invitations under `authenticated`. Worse: for the dating intent, leak of `to_profile_id → from_profile_id` map is an active-harassment dataset. |
| Proposed policy | Strict participant-only. Sketch: `alter table nex_social_invitation enable row level security; alter table nex_social_invitation force row level security; create policy nex_social_invitation_read_participant on nex_social_invitation for select using ( current_nex_user_id() is not null and exists ( select 1 from nex_social_profile p where (p.id = nex_social_invitation.from_profile_id or p.id = nex_social_invitation.to_profile_id) and p.account_id = current_nex_user_id() ) );` — no public discover. Writes exclusively via service_role RPC (to enforce `no_self`, rate limit, mutual-block check). |
| Migration ID | Bundled in `0064_nex_social_rls.sql`. |
| Caveats | An accepted invitation "triggers an NX Chat thread creation" per the doctrine. The RLS on invitations does not grant access to the resulting chat thread — that is enforced separately by `conversations` / `messages` RLS. Cross-check: when a RPC creates the chat thread on accept, it must register both `from_profile_id.account_id` and `to_profile_id.account_id` as conversation participants, or the participant-based message RLS will deny reads. Flag for the invitation-accept RPC author. |

### 2.9 `nex_social_block`

| Field | Value |
|---|---|
| Purpose | Block list — one row per (blocker_id, blocked_id). `no_self` check. |
| Source | `migrations/0059_nex_social.sql:117-123`. |
| Who writes | Nobody in `src/**` (dormant). |
| Who reads | Nobody in `src/**`. Indirectly referenced by the proposed `nex_social_profile` discover policy in §2.5. |
| Sensitivity | **PII-low**, but behaviourally sensitive. A leaked block list tells the blocked party that they were blocked, which is precisely what block semantics try to hide. |
| Current protection | Grant-layer denial. |
| Defect sequence | If `nex_social_block` is readable by the `blocked_id` side, safety is broken. An unprotected block list exposed via an authenticated PostgREST read would defeat the block semantics entirely. |
| Proposed policy | Blocker-only read. Sketch: `alter table nex_social_block enable row level security; alter table nex_social_block force row level security; create policy nex_social_block_read_own on nex_social_block for select using ( current_nex_user_id() is not null and exists ( select 1 from nex_social_profile p where p.id = nex_social_block.blocker_id and p.account_id = current_nex_user_id() ) );` — the blocked user **cannot** see their own blocked row. No client writes; service_role-only via RPC. |
| Migration ID | Bundled in `0064_nex_social_rls.sql`. |
| Caveats | The discover policy in §2.5 references `nex_social_block` inside its NOT EXISTS clauses. Those subqueries run with the policy owner's privileges (RLS cascades through SECURITY INVOKER by default). To ensure the discover policy can see all blocks regardless of viewer, the NOT EXISTS subquery should be written as a SECURITY DEFINER helper `nex_social_is_blocked(viewer_account_id, other_profile_id)` — matches the `live_posts_is_visible_to()` pattern (`grant-manifest §3.1`, live feed helper). This prevents a race where the discover policy misses a block because the block's own RLS hid the row. **Call out for owner review.** |

### 2.10 `nex_social_report`

| Field | Value |
|---|---|
| Purpose | User-submitted reports (spam, abuse, impersonation, etc). Fields: `reporter_id`, `reported_id`, `reason`, `details`, `created_at`, `resolved_at`, `resolved_by`. `no_self` check. |
| Source | `migrations/0059_nex_social.sql:125-135`. |
| Who writes | Nobody in `src/**` (dormant). |
| Who reads | Nobody in `src/**`. Expected readers: HQ moderation queue. |
| Sensitivity | **PII-high.** `details` may contain free-text descriptions of abuse including quoted messages and personal identifiers. `reporter_id → reported_id` is a safety-critical mapping. |
| Current protection | Grant-layer denial. |
| Defect sequence | Reports leak → reported parties learn who reported them → retaliation. This is the single worst downstream outcome in the NEX Social family. |
| Proposed policy | Reporter-read-own + HQ read. Sketch: `alter table nex_social_report enable row level security; alter table nex_social_report force row level security; create policy nex_social_report_read_reporter on nex_social_report for select using ( current_nex_user_id() is not null and exists ( select 1 from nex_social_profile p where p.id = nex_social_report.reporter_id and p.account_id = current_nex_user_id() ) ); create policy nex_social_report_hq_read_all on nex_social_report for select to authenticated using (is_hq_admin(auth.uid()));` — reporter sees own, HQ sees all (matches `city_assets_hq_read` pattern at `0053:77-79`). No client INSERT/UPDATE/DELETE; creation via service_role RPC, resolution via HQ RPC that sets `resolved_at`/`resolved_by`. |
| Migration ID | Bundled in `0064_nex_social_rls.sql`. |
| Caveats | **The HQ policy assumes `is_hq_admin(auth.uid())` resolves under an `authenticated` JWT.** Today HQ tooling is accessed via a server identity; if HQ operators do not authenticate with a Supabase JWT, this policy can never fire — HQ reads would go via `service_role` bypass instead. Owner decision flagged below (identity convergence under D-GM-7). |

### 2.11 `payment_accounts`

| Field | Value |
|---|---|
| Purpose | Seller's saved bank accounts — the "Payment Cards" feature per owner directive 2026-12-30. Fields: `owner_user_id` (FK users), `label`, `currency`, `country_iso`, `holder_name`, `bank_name`, `account_details` (free-form JSONB holding per-country fieldsets — IBAN/BIC, routing/account, etc), `qr_asset_id`, `is_default_for_currency`, `soft_deleted_at`. |
| Source | `migrations/0051_payment_cards.sql:56-86`. Comment lines 37-39 explicitly note: "RLS policies are sketched below (commented) in the 0001_init style. Enabling them in production is a separate owner-approved step (see 0006_rls_lockdown.sql precedent)." |
| Who writes | `src/app/api/me/payment-accounts/route.ts:41,80` — goes through `createPaymentAccount()` / `listPaymentAccountsByOwner()` at `src/lib/data/store.ts:2587, :2609, :2631, :2665`. These functions manipulate **the JSON store, not the database**. Migration 0051 is unapplied, and the feature today is JSON-backed. When the feature migrates to Supabase (per owner directive), the writer will become a `service_role` server route behind a same-origin + claimed-visitor gate (the route already enforces those gates at :33-40 and :46-60). |
| Who reads | Same route + `src/lib/sample-2/chatStorage.ts` + `src/lib/payment-accounts/schemas.ts` + `src/lib/payment-accounts/snapshot.test.ts`. Snapshot-writes into `messages.payment_card_payload` are orthogonal; the payment_accounts row is the source-of-truth fed into the snapshot. |
| Sensitivity | **PII-high.** Bank account numbers, IBANs, holder names, country, currency. This is the highest blast-radius row in the entire 11-table list. |
| Current protection | Grant-layer denial at the DB layer; same-origin + claimed-visitor check at the route layer (route `:33-40`, `:46-60`); rate limit (`:62-64`). The DB-layer gate is grant-denial only — RLS would add a second lock. |
| Defect sequence | 0051 applies to prod. The store.ts layer is re-routed to Supabase. A future endpoint accidentally queries `payment_accounts` under an `authenticated` JWT (instead of `service_role`) → bank account enumeration across all NX sellers. Alternatively: a Supabase dashboard "enable read for authenticated" click → same outcome. Alternatively: a JOIN across `payment_accounts` and a less-guarded table (e.g. product snapshot) leaks holder_name even if the route intends only the label. Finally: the defect the owner has sealed discipline against — snapshot discipline (the feature intentionally snapshots `payment_accounts` into `messages.payment_card_payload` at send time) — the snapshot table is **messages**, which has RLS. The source table **must** therefore not be readable outside the owner. |
| Proposed policy | Owner-only CRUD, plus snapshot-reader helper. Sketch: `alter table payment_accounts enable row level security; alter table payment_accounts force row level security; create policy payment_accounts_read_own on payment_accounts for select using ( owner_user_id = auth.uid() ); create policy payment_accounts_insert_own on payment_accounts for insert with check ( owner_user_id = auth.uid() ); create policy payment_accounts_update_own on payment_accounts for update using ( owner_user_id = auth.uid() and soft_deleted_at is null ) with check ( owner_user_id = auth.uid() ); create policy payment_accounts_delete_none on payment_accounts for delete using ( false );` — delete blocked entirely (snapshot discipline means soft-delete only; hard-delete would orphan existing chat snapshots that FK here via `messages.payment_account_id` with `on delete set null` at `0051:106`, which is survivable but defeats audit). |
| Migration ID | `0065_payment_accounts_rls.sql` — isolated because it is the highest-sensitivity table and deserves its own atomic migration that can roll back without touching anything else. |
| Caveats | **Identity model mismatch.** The policy sketch above uses `auth.uid()`, matching the `products_*_own` family (`0006_rls_lockdown.sql:190-219`) which is the closest analog (seller-owned rows). But the `payment_accounts` writer today is a server-side route under `service_role`, not an `authenticated` Supabase session. Under `service_role`, RLS bypasses entirely; the policy is only a lock against the defect sequence above. If the owner converges the identity model onto `current_nex_user_id()` (D-GM-7 option C), rewrite this policy to use `current_nex_user_id()` and require the server to `SET LOCAL nex.user_id` before every query. **Owner decision needed — see §5.** Second caveat: the chat-card snapshot reader must be able to resolve `payment_accounts.qr_asset_id` even after the row is soft-deleted; the SELECT policy above permits this because it does not filter on `soft_deleted_at`. But if owner prefers a stricter "current rows only" policy, the snapshot reader must use `service_role`. |

### 2.12 `product_variants`

| Field | Value |
|---|---|
| Purpose | Typed child variants per product (axis ∈ size/colour/material/package/duration/style/finish/fit/pack_size/other), with optional `price_minor_override` and `stock_override`. Created per Stage-1 decision D6 (`0010:62-64`). |
| Source | `migrations/0010_products.sql:66-82`. FK to `products(id) on delete cascade` at `:68`. |
| Who writes | Nobody writes via PostgREST in `src/**`. Writes would plausibly live in the shop builder, but the current code appears to route variant CRUD through the products path under `service_role`. |
| Who reads | `src/app/(chassis)/hire/[serviceId]/page.tsx:148-153` — server component reads via admin client (`service_role`): `.from('product_variants').select('id, product_id, axis, label, value, price_minor_override, sort_order').eq('product_id', product.id)`. Also test-referenced at `src/lib/hire/migration-contract.test.ts:202, :213, :228`. |
| Sensitivity | **Operational.** No PII. Variants describe product configurations and prices. Parent `products` table has `products_select_public` (`0006:198-199`) that makes published products world-readable; variants of published products are implicitly expected to be world-readable too. |
| Current protection | Grant-layer denial. Reads today are server-side under `service_role` (line 148 uses the admin client). |
| Defect sequence | Parent `products` has four RLS policies (public read for `published=true`, own read/insert/update/delete for `shop_user_id = auth.uid()`). Variants inherit none. If a shop builder ships that writes variants under `authenticated` (anticipating that `products` RLS will apply), the writes either (a) succeed with no row filter (defect: any authenticated user could write variants under any product), or (b) fail 42501 at the grant layer and the builder is forced back to server-mediated writes. Today (b) holds, but (a) is the risk if grants ever widen. Secondary defect: variants of an **unpublished** product become enumerable even when the parent product is hidden. |
| Proposed policy | Mirror `products` four-policy family via a join. Sketch: `alter table product_variants enable row level security; alter table product_variants force row level security; create policy product_variants_select_public on product_variants for select using ( exists ( select 1 from products p where p.id = product_variants.product_id and p.published = true ) ); create policy product_variants_select_own on product_variants for select using ( exists ( select 1 from products p where p.id = product_variants.product_id and p.shop_user_id = auth.uid() ) ); create policy product_variants_insert_own on product_variants for insert with check ( exists ( select 1 from products p where p.id = product_variants.product_id and p.shop_user_id = auth.uid() ) ); create policy product_variants_update_own on product_variants for update using ( exists ( select 1 from products p where p.id = product_variants.product_id and p.shop_user_id = auth.uid() ) ) with check ( exists ( select 1 from products p where p.id = product_variants.product_id and p.shop_user_id = auth.uid() ) ); create policy product_variants_delete_own on product_variants for delete using ( exists ( select 1 from products p where p.id = product_variants.product_id and p.shop_user_id = auth.uid() ) );` — pure child-to-parent policy-mirroring pattern. |
| Migration ID | `0066_product_variants_rls.sql` (standalone — commerce-adjacent, separable rollback). |
| Caveats | `published` gate on public reads follows `products_select_public` exactly. If the owner ever changes `products.published` semantics (e.g. draft-preview tokens), both policies must update in lockstep. Because the hire page read at `src/app/(chassis)/hire/[serviceId]/page.tsx:148` runs under `service_role`, the policies above do not affect current behaviour — they are defence-in-depth for a future shop builder that writes under an authenticated identity. |

---

## 3. Summary table

| # | Table | Sensitivity | Current protection | Proposed policy family | Migration id | Blast radius if policy wrong |
|---|---|---|---|---|---|---|
| 1 | `email_otp_challenges` | PII-high | Grant-layer denial | Dormant deny-all (RLS on, no policies) | `0062_otp_and_operational_rls.sql` | OTP interception / account-existence enumeration |
| 2 | `message_reactions` | PII-low | Grant-layer denial + RPC EXECUTE revoke | `auth.uid()` participant join via `messages → conversations` | `0063_message_reactions_rls.sql` | Chat-participant leak; reaction map disclosed |
| 3 | `nex_migration_log` | Operational | Grant-layer denial | Dormant deny-all (RLS on, no policies) | `0062_otp_and_operational_rls.sql` | Migration fingerprint reconnaissance |
| 4 | `nex_social_profile` | PII-high | Grant-layer denial | `current_nex_user_id()` owner + visibility-joined discover + mutual-block exclusion | `0064_nex_social_rls.sql` | Full-base profile enumeration; hidden-intent leak |
| 5 | `nex_social_profile_intent` | PII-low | Grant-layer denial | Owner-read + visible=true discover | `0064_nex_social_rls.sql` | Hidden-intent leak |
| 6 | `nex_social_first_meeting_pref` | PII-low (PII-high in join) | Grant-layer denial | Owner-read + intent-visibility-joined discover | `0064_nex_social_rls.sql` | First-meeting preference leak joined to identity |
| 7 | `nex_social_invitation` | PII-high | Grant-layer denial | Strict participant-only | `0064_nex_social_rls.sql` | Harassment-risk dataset; free-text `message` leak |
| 8 | `nex_social_block` | PII-low (behaviourally sensitive) | Grant-layer denial | Blocker-only read | `0064_nex_social_rls.sql` | Block-semantics broken |
| 9 | `nex_social_report` | PII-high | Grant-layer denial | Reporter-read-own + HQ read-all | `0064_nex_social_rls.sql` | Reported party learns who reported them; retaliation |
| 10 | `payment_accounts` | PII-high | Grant-layer denial + route-layer same-origin/claimed | `auth.uid()` owner-only CRUD, DELETE blocked | `0065_payment_accounts_rls.sql` | **Bank account enumeration across all NX sellers** |
| 11 | `product_variants` | Operational | Grant-layer denial; current read is `service_role` | Child-of-products four-policy mirror | `0066_product_variants_rls.sql` | Shadow variant writes under attacker-controlled product; unpublished variant leak |

---

## 4. Ordered remediation sequence

Ordered by **sensitivity × exposure-risk if the current mitigation weakens**, highest first. A future authoring session (gated by owner authorisation under D-GM-3) would land them in this order. Each migration is independent and can roll back without touching the next.

1. **`0065_payment_accounts_rls.sql` — `payment_accounts`** (PII-high, bank data, feature actively being built). Rationale: the highest-blast-radius row in the list is also the one closest to going live. Owner has already sealed "Payment Cards" direction (project memory `project_nx_payment_cards_and_move_to_live`) and the storage layer is migrating from JSON to Supabase. Landing RLS before the Supabase storage flip means the feature ships with the lock already in place. Policy uses `auth.uid()` to match the closest precedent (`products_*_own`), with the D-GM-7 caveat flagged.
2. **`0064_nex_social_rls.sql` — NEX Social family (6 tables)** (PII-high cluster, dormant but imminent). Rationale: six tables go together because they FK each other and the discover policy on `nex_social_profile` depends on `nex_social_profile_intent` and `nex_social_block`. Splitting them into separate migrations creates a window where one table is RLS-locked and another isn't, potentially breaking the discover path or — worse — leaking the unprotected child. Landing the six together is atomic. Ordering inside the migration: block + block-helper first (referenced by discover), then profile, then intent, then first_meeting_pref, then invitation, then report. The report table policy references `is_hq_admin()` which is already present (`0053:22-37`) so no new helper is needed.
3. **`0063_message_reactions_rls.sql` — `message_reactions`** (PII-low, chat plane, already wired to RPCs). Rationale: writes already go through `service_role` via revoked-execute RPCs; the remaining gap is the read path. One policy, one join through `messages` → `conversations`, matches existing chat-plane identity model (`auth.uid()`). Low risk of breaking anything because the current code read at `src/lib/chat/transactional.ts:310-316` runs under `service_role` which bypasses RLS.
4. **`0066_product_variants_rls.sql` — `product_variants`** (operational, child-of-products defensive). Rationale: mirrors four `products_*_own` policies through a join. Commerce-adjacent but not imminent. Safe to land anytime.
5. **`0062_otp_and_operational_rls.sql` — `email_otp_challenges` + `nex_migration_log`** (PII-high / operational respectively, both fully server-only). Rationale: lowest urgency because both tables are entirely server-only with zero client surface. Landing last because `nex_migration_log` has a **creation-location question** (the harness creates it ad hoc; the migration can only use `if exists`) that needs owner decision before authoring.

---

## 5. Data-model caveats + owner decisions this plan depends on

Grouped so the owner can review as a single block.

1. **D-GM-7 is open.** Eight of the proposed policies use `auth.uid()`; four use `current_nex_user_id()`. The current sealed architecture (D2-C) means neither identity is actually populated on an NX page — the app writes as `service_role`. The policies are therefore defence-in-depth against a future shift away from service_role-only writes. If the owner settles D-GM-7 before these migrations are authored for apply, half the sketches above rewrite. **Flag this to the Phase 1 consolidator.**

2. **NEX Social intent scoping (discover policy breadth).** The sketch in §2.5 makes a profile discoverable if **any** of its intents is visible. A stricter reading of the vision doctrine would require intent-scoped discover — a profile visible only for `friendship` should NOT appear in `dating` searches even if it has at least one visible intent. Implementing this in RLS needs a session GUC (`nex.social_intent`) set by the server per-surface. Owner decision needed before 0064 is authored.

3. **Block helper SECURITY DEFINER.** Per §2.9 caveat: the mutual-block exclusion in the discover policy should call a SECURITY DEFINER helper `nex_social_is_blocked(viewer_account_id, other_profile_id)` rather than inline subquery, to avoid a race where RLS on `nex_social_block` hides a block from the very policy that needs to see it. Matches the `live_posts_is_visible_to()` precedent (grant-manifest §3.1). Owner should confirm the helper-function approach is acceptable.

4. **`nex_migration_log` creation-site question.** The table is created by the harness scripts, not any migration. The options are (a) add the RLS `alter table if exists` inside `0062_otp_and_operational_rls.sql` and accept that a fresh sandbox without the harness run has no protection to apply, or (b) move the `create table` into a new migration (say `0002.5_migration_ledger.sql`) — but that changes the schema shape and belongs in a separate decision. Owner should pick (a) or (b).

5. **`payment_accounts` snapshot-reader access.** Per §2.11 caveat: the chat-card expiry reader may need to read `payment_accounts.qr_asset_id` after `soft_deleted_at IS NOT NULL`. The proposed `payment_accounts_read_own` policy does not filter on `soft_deleted_at` — it returns soft-deleted rows to the owner. If the chat-card reader runs under `service_role` (which bypasses RLS), this is fine. If the owner ever wants the reader to run under the chat viewer's identity (unusual), the policy needs a second SELECT policy for conversation participants of messages with `payment_account_id = payment_accounts.id`. Owner decision only matters if the reader model changes; today it is not a blocker.

6. **HQ identity under `is_hq_admin(auth.uid())`.** The `nex_social_report` policy grants HQ read-all via `is_hq_admin(auth.uid())`. This only fires when the HQ operator is authenticated with a Supabase JWT. NX's HQ tooling (see grant-manifest §3.1, city/HQ block) consistently uses this pattern, so precedent supports it. But it presupposes that HQ dashboards will be built on Supabase Auth and not via a server-mediated identity. Owner should confirm.

---

## 6. Explicit non-goals

- **Not authorising policy application to prod.** This document proposes SQL; it does not request apply authorisation. Any apply step is gated by the D-GM-3 owner decision already registered in `docs/grant-manifest.md`, plus the individual migration authorisation required by the sealed apply-set discipline.
- **Not authorising a new migration to be added to the apply set.** The five migration ids proposed (`0062`, `0063`, `0064`, `0065`, `0066`) are file names for future authoring. They have not been authored, not staged, and not added to any harness-tracked manifest. `stage-2-harness.ts` will not see them until an owner-authorised author step creates the files and marks them applicable.
- **Not changing any `src/**` file.** This plan is read-only. All citations above reference existing code.
- **Not modifying `docs/grant-manifest.md`.** The manifest is an upstream artefact; this plan references but does not alter it.
- **Not resolving D-GM-1, D-GM-2, or D-GM-7.** Those remain owner decisions in `docs/grant-manifest.md §7`. This plan flags where its sketches are conditional on their resolution.

---

## Appendix. Quick reference — which identity model each proposed policy uses

| Table | Identity model | Reason |
|---|---|---|
| `email_otp_challenges` | None (deny-all) | No user-facing path |
| `message_reactions` | `auth.uid()` | Parent `messages`/`conversations` use `auth.uid()` (grant-manifest §3.1) |
| `nex_migration_log` | None (deny-all) | Operational table |
| `nex_social_profile` | `current_nex_user_id()` via `account_id` | Matches NX account identity |
| `nex_social_profile_intent` | `current_nex_user_id()` via profile join | Same family |
| `nex_social_first_meeting_pref` | `current_nex_user_id()` via profile join | Same family |
| `nex_social_invitation` | `current_nex_user_id()` via profile join | Same family |
| `nex_social_block` | `current_nex_user_id()` via profile join | Same family |
| `nex_social_report` | `current_nex_user_id()` (reporter) + `is_hq_admin(auth.uid())` (HQ) | Reporter identity + HQ precedent from 0053 |
| `payment_accounts` | `auth.uid()` via `owner_user_id` | Matches closest precedent `products_*_own` (0006) |
| `product_variants` | `auth.uid()` via `products.shop_user_id` join | Mirrors parent `products` policy family (0006) |

Mixed identity models here reflect the open D-GM-7 decision; the split matches precedent table-by-table rather than imposing a new convention.

<!-- END rls-remediation-plan.md -->
