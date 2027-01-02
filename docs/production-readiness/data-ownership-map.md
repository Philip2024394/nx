# NX Data-Ownership Map

Author: Phase 1 remediation · 2027-01-02
Scope: `D:\nx` (NX Next.js application, git remote `Philip2024394/nx.git`).
Status: Sealed per owner decision D2-C — retain documented hybrid JSON/Supabase persistence as the launch posture.

This document is descriptive, not prescriptive. It records where data lives TODAY. The owner has already chosen the architecture; the purpose here is to freeze the map so later sessions stop drifting toward "Supabase everywhere" or "JSON everywhere."

Persistence engines used by `src/**`:

| # | Engine | Module | Notes |
|---|--------|--------|-------|
| 1 | JSON file store | `src/lib/data/store.ts` | Process-memory singleton persisted to `data/store.json` (line 87). Load/persist via `load()` + `persistSoon()`. Fourteen in-store buckets declared on the `Store` interface at lines 50–81: `users`, `sessions`, `conversations`, `messages`, `products`, `subscriptions`, `baskets`, `quotes`, `contactInvitations`, `statuses`, `statusViews`, `statusMentions`, `abuseReports`, `paymentAccounts`. |
| 2 | Supabase service-role admin | `src/lib/server/supabase-admin.ts` | `admin()` (line 32) returns a cached `@supabase/supabase-js` client using `NEX_SUPABASE_SERVICE_ROLE`. `adminOrNull()` (line 53) returns null instead of throwing — the sentinel used by hybrid write paths to fall back to JSON. `server-only` + runtime `typeof window` guard. |
| 3 | Supabase Storage | same admin client, `storage.from(bucket)` | Buckets referenced in code: `vault-media` (private), `images`, `link-page-library`, plus uploaded Link Page background buckets. |
| 4 | Non-persistent / external | Various | Health endpoints, Giphy search, daily-thought (in-memory module cache), relay DO (encrypted buffer for free-tier chat), sample-2 isolated demo store, Stripe API direct. |

Tests written with the "Applied Migrations 0001–0060" roll-up present in the codebase are NOT evidence that Supabase is in use for those domains. Migrations `0001–0060` are UNAPPLIED to production per `docs/production-readiness/baseline-2027-01-02.md`. The `data/store.json` file is the runtime authority for every JSON-backed domain; the Supabase DB holds only the tables in §A for which there is an explicit `admin().from(...)` / `admin().rpc(...)` call path.

Identity model used by route handlers (referenced from §B): `NEX` = the HMAC-signed `nex_sid` cookie resolved via `@/lib/session/session` (`getVisitorOrNull`, `getOrCreateVisitor`, `getOrCreateVisitorWithSid`). `HQ` = `@/lib/hq/server/require-hq-permission` gate over an HQ role cookie. `NONE` = public endpoint. There is NO Supabase Auth JWT anywhere in this repo — service-role access is Boundary B only, not a client JWT.

---

## Section A — Data domains

One row per coherent domain. Storage-location column names the exact JSON bucket on `Store` OR the exact Supabase table / storage bucket.

| Domain | Authoritative persistence | Storage location | Read access | Write access | Launch posture per D2-C | Risks / gaps |
|---|---|---|---|---|---|---|
| Users (NEX profile) | **JSON** | `Store.users` (`store.ts:52`) | `getUser`, `getUserBySlug`, `findUserByNexId`, `updateUser` (`store.ts:812, 817, 913, 831`) | `createGuestUser`, `claimGuest`, `updateProfile`, `deleteAccount`, `resetAccount` | JSON canonical | `users` table ALSO read/written from Supabase paths: `src/lib/hire/rpc.ts:310,425`, `src/lib/server/user-tier-sync.ts:63,102`, `src/lib/tier/gate-pure.ts:125`, `src/app/(chassis)/hire/[serviceId]/page.tsx:155`. The Supabase `users` table is a separate schema with `tier` and `display_name` columns populated only if migrations 0001+ are applied. When migrations are unapplied, those reads silently produce no rows. See §C HIGH-1. |
| Sessions (NEX HMAC) | **JSON** | `Store.sessions` (`store.ts:53`) | `getSession` (`store.ts:1575`) | `createGuestUserForSid` (`store.ts:1584`), signout routes | JSON canonical | Cookie-backed identity for the whole app. No Supabase mirror. |
| Conversations | **JSON with optional Supabase transactional mode** | `Store.conversations` (`store.ts:54`) AND `conversations` table when `adminOrNull()` returns non-null AND `find_or_create_conversation` RPC exists | `findOrCreateConversation`, `listInbox`, `getConversation`, `findConversationBetween` (`store.ts:1661, 1689, 1696, 1614`) | `updateConversationStatus`, `findOrCreateConversationTransactional` (`src/lib/chat/transactional.ts:76`) | JSON canonical; Supabase path latent (RPC 42883 / PGRST202 fallback to JSON — `src/lib/chat/transactional.ts:100–107`) | Dual-write surface — see §C HIGH-2. When Supabase is bound AND migrations 0017/0043 are applied, writes route to Supabase; when bound but unmigrated, writes silently fall back to JSON. When unbound, writes go to JSON. The two stores NEVER reconcile. |
| Messages | **JSON with optional Supabase transactional mode** | `Store.messages` (`store.ts:55`) AND `messages` table (via `insert_message`, `soft_delete_message`, `add_message_reaction`) | `listMessages`, `getMessage` (`store.ts:1755, 1762`); HQ admin reads Supabase `messages` at `src/app/api/hq/audit/reconcile/[operationId]/route.ts:161` | `addMessage`, `addReplyMessage`, `toggleMessageReaction`, `deleteMessageForEveryone` (`store.ts:1714, 1773, 1816, 1847`); `insertMessageTransactional`, `addReplyMessageTransactional`, `softDeleteMessageTransactional`, `toggleMessageReactionTransactional`, `sendAsManagedTransactional` (`chat/transactional.ts:123, 177, 266, 301, 374`) | JSON canonical; Supabase path latent | Same latent dual-write as Conversations. HQ audit reconcile route reads Supabase `messages` (line 161) but application writes messages to JSON — the HQ reconcile surface will return empty until 0017/0043 applied. |
| Message reactions | **JSON sub-structure with Supabase table latent** | `Message.reactions` inside `Store.messages`; Supabase `message_reactions` table at `chat/transactional.ts:311` | same as Messages | `toggleMessageReactionTransactional` | JSON canonical; Supabase latent | Latent-dual. |
| Products | **JSON** | `Store.products` (`store.ts:56`) | `listProductsByShop`, `getProduct`, `listPublishedPromotionalProducts`, `listAllPublishedProducts` (`store.ts:1927, 1942, 1982, 1997`); Supabase `products` read at `src/app/(chassis)/hire/[serviceId]/page.tsx:128` and `src/app/(chassis)/nex-city/shop/[businessId]/page.tsx` | `createProduct`, `updateProduct`, `deleteProduct` (`store.ts:1947, 1956, 1966`) | JSON canonical | Hire service page reads Supabase `products` / `product_variants` directly — will return empty when unmigrated; route does not JSON-fall-back. Flag §C MED-3. |
| Product variants | **implicit in Product record** | Variants array inside `Product` in JSON; Supabase `product_variants` table read at `hire/[serviceId]/page.tsx:150` | as above | through `updateProduct` | JSON canonical | See Products. |
| Shop subscriptions (plan intent cache) | **JSON** | `Store.subscriptions` (`store.ts:57`) | `getSubscription`, `ensureFreeSubscription` (`store.ts:2004, 2053`) | same | JSON canonical | Distinct from billing `subscriptions` table below — one models the shop-plan default surface, the other models confirmed Stripe state. Three-layer billing doctrine (plan intent / billing state / entitlement) requires these stay separate. |
| Baskets | **JSON** | `Store.baskets` (`store.ts:58`) keyed `${ownerUserId}:${visitorUserId}` | `getBasket` (`store.ts:2087`) | `basketAddItem`, `basketUpdateQty`, `basketRemoveItem`, `basketClear` (`store.ts:2098, 2129, 2148, 2165`) | JSON canonical | No Supabase mirror. |
| Quote requests | **JSON** | `Store.quotes` (`store.ts:59`) | `getQuoteRequest`, `getQuoteRequestByReference`, `listIncomingQuotesForOwner`, `findQuoteByIdempotencyKey` (`store.ts:2248, 2253, 2538, 2205`) | `createQuoteRequest`, `setQuoteRequestStatus` (`store.ts:2217, 2258`) | JSON canonical | No Supabase mirror. |
| Contact invitations | **JSON** | `Store.contactInvitations` (`store.ts:61`) | `findContactInvitationBetween`, `areAcceptedContacts`, `listContacts`, `listIncomingContactRequests`, `listOutgoingContactRequests` | `addContact`, `removeContact`, `acceptContactRequest`, `rejectContactRequest` | JSON canonical | No Supabase mirror. |
| Statuses (NEX Status media) | **JSON** | `Store.statuses` (`store.ts:65`) | `getStatus`, `listOwnStatuses`, `listPublishedStatuses`, `listContributionsFor` (`store.ts:2370, 2382, 2399, 2447`) | `createStatus`, `deleteStatus` (`store.ts:2325, 2420`) | JSON canonical | No Supabase mirror. |
| Status views | **JSON** | `Store.statusViews` (`store.ts:66`) | `getStatusViewsForViewer`, `listStatusViewers` (`store.ts:2502, 2513`) | `recordStatusView` (`store.ts:2465`) | JSON canonical | |
| Status mentions | **JSON** | `Store.statusMentions` (`store.ts:69`) | `listRecentMentionsForUser` (`store.ts:2558`) | via `createStatus` | JSON canonical | |
| Abuse reports | **JSON (in-memory only)** | `Store.abuseReports` (`store.ts:71`) | `listAbuseReportsFor` (`store.ts:1917`) | `recordAbuseReport` (`store.ts:1895`) | JSON canonical | Docstring says "In-memory only; a future moderation surface (gated on Supabase migration approval) will promote this." No moderation queue exists today. |
| Payment Accounts (seller bank accounts) | **JSON** | `Store.paymentAccounts` (`store.ts:75`) | `listPaymentAccountsByOwner`, `getPaymentAccount` (`store.ts:2587, 2601`) | `createPaymentAccount`, `updatePaymentAccount`, `softDeletePaymentAccount` (`store.ts:2609, 2631, 2665`) | JSON canonical | Migration 0051 authored but UNAPPLIED. Snapshot-payload rule: editing a payment account must not mutate any `paymentCardPayload` already written into a `messages` row. |
| Payment Card payloads (per-message snapshots) | **JSON (embedded in Message)** | `Message.paymentCardPayload` on `Store.messages` rows | `readPaymentCardPayload` (`store.ts:2778`) | `sendPaymentCardMessage` (`store.ts:2727`), via `buildPaymentCardPayload` (`store.ts:2706`) | JSON canonical | Snapshot discipline sealed. |
| Link Pages (owner pages) | **JSON (separate file-store)** | `src/lib/link-page/store.ts` — separate persistent store, parallel to `data/store.ts` | `getLinkPageByOwner`, `getOrCreateLinkPage` | `updateLinkPage`, `consumeClientSeq`, publish/unpublish helpers | JSON canonical | Link Page store is a SECOND JSON layer (separate file on disk). Not part of `data/store.ts`. Its own in-process singleton. |
| Link Page links list | **JSON** | same Link Page store | link-reorder / links routes | link-page/links routes | JSON canonical | `/api/link-page/links` imports both supabase-admin-adjacent entitlement hydrator AND JSON store — gate-only read, write is JSON. |
| Link Page background uploads ledger | **JSON (separate file)** | `src/lib/link-page/backgrounds/uploads/ledger.ts` default ledger | `getDefaultUploadLedger`, ledger reads | `markReplaced` etc | JSON canonical | Storage bytes upload to Supabase Storage (bucket via upload routes). Bytes in Supabase, metadata/ledger in JSON. |
| Link Page background video uploads | **Storage on Supabase; metadata JSON** | Supabase Storage bucket; ledger JSON | video upload route | video upload route (imports supabase-admin) | Hybrid (matches D2-C) | See §C HIGH-5 (entitlement hydration requires Supabase `entitlement_grants`). |
| Live posts | **JSON (separate file-store)** | `src/lib/live/store.ts` | `getPost`, `listPostsByCreator`, feed routes | `createPost`, `publishPost`, `removePost`, comments/reactions | JSON canonical | Separate in-process singleton from `data/store.ts`. |
| Live comments | **JSON** | same live store | `addComment` etc | same | JSON canonical | |
| Live sponsorship placements | **JSON** | `src/lib/live/sponsorship/*` | sponsorship list / book / renew routes | same | JSON canonical | |
| Vault items (file records) | **Supabase** | table `vault_items` | `src/app/api/vault/items/route.ts:81, 256`; `vault/items/[id]:56, 73` | same routes | Supabase canonical | Table UNAPPLIED per migration 0060 status; vault therefore non-functional until migrations applied. Route surfaces 503 on `admin()` throw. |
| Vault media bytes | **Supabase Storage** | bucket `vault-media` (private) | `vault/items` signed URLs | `vault/items` POST upload | Supabase canonical | |
| Vault PIN (hash + recovery) | **Supabase** | table `vault_auth` | `src/app/api/vault/pin/status/route.ts:28`, `verify/route.ts:65, 101, 120`, `recovery/route.ts:62, 90` | `setup/route.ts:58, 70`, `verify`, `recovery` | Supabase canonical | |
| Vault quotas | **Supabase** | table `vault_quotas` | `vault/entitlement/route.ts:36`, `items/route.ts:214, 280`, `items/[id]:85, 91`, `pin/setup/route.ts:89` | same | Supabase canonical | |
| Billing — customers | **Supabase** | table `customers` | `billing/portal/route.ts:39`, `checkout/session/route.ts:135` | `billing/stripe/webhook/route.ts:120` | Supabase canonical | |
| Billing — subscriptions | **Supabase** | table `subscriptions` | `billing/history/route.ts:27`, `user-tier-sync.ts:41`, `tier/gate-pure.ts:90` | `billing/stripe/webhook/route.ts:164, 233` | Supabase canonical | This is NOT the same as `Store.subscriptions` (shop plan cache). Separate concept per three-layer billing doctrine. |
| Billing — purchases (one-time) | **Supabase** | table `purchases` | `billing/history/route.ts:22`, `billing/stripe/webhook/route.ts:269, 312, 319` | `billing/stripe/webhook/route.ts:187, 280` | Supabase canonical | |
| Billing — events (audit) | **Supabase** | table `billing_events` | `billing/stripe/webhook/route.ts:368` | `billing/stripe/webhook/route.ts:446, 460` | Supabase canonical | |
| Policy acceptances | **Supabase** | table `policy_acceptances` | `billing/checkout/session/route.ts:180` | `billing/checkout/session/route.ts:118` | Supabase canonical | |
| Entitlement grants | **Supabase** | table `entitlement_grants` | `src/lib/server/entitlement-reader.ts:45`, `entitlement-resolver.ts:86`, `billing/history/route.ts:32` | `src/lib/server/entitlement-writer.ts:32, 86, 104` (upsert/grace/reactivate), `billing/stripe/webhook/route.ts:326` | Supabase canonical | This is the confirmed-entitlement layer per three-layer billing doctrine. No JSON copy exists. Link Page entitlement hydration reads from here; deny-default-to-Free on backend failure. |
| User-tier cache | **Supabase** | column `users.tier` | `user-tier-sync.ts:60` (`readCachedTier`), `tier/gate-pure.ts:125` | `user-tier-sync.ts:102` (webhook-driven) | Supabase canonical (cache only) | §C HIGH-1: the JSON `Store.users` has no `tier` column analogue. When migrations are unapplied, the cached-tier read returns null and gate falls back to authoritative-read of `subscriptions`. |
| User-tier events ledger | **Supabase** | table `user_tier_events` | (no reader in src) | `user-tier-sync.ts:109` | Supabase canonical | Audit-only. |
| Door Knocker campaigns | **Supabase** | table `door_knocker_campaigns` | (none in src) | `billing/stripe/webhook/route.ts:102` | Supabase canonical | Billing writes a DK campaign row on purchase; there is no DK read path through admin()). |
| HQ audit events | **Supabase** | table `hq_audit_events` | `hq/server/registrations.ts:74, 123, 154, 200`; `hq/server/queries.ts:220`; `hq/db/supabase-adapter.ts:261`; `hq/audit/reconcile/[operationId]/route.ts:137` | `hq/db/supabase-adapter.ts:256, 366, 368`; `hq/audit/registration-events.ts` (emitted from `store.ts` identity transitions) | Supabase canonical | See §C HIGH-6: `registration-events.ts` is triggered by JSON-side identity transitions in `store.ts`. The audit row is the only durable cross-device record of an account's existence; the user record itself is JSON-local. |
| HQ role grants | **Supabase** | table `hq_role_grants` | `hq/db/supabase-adapter.ts:184` | `hq/db/supabase-adapter.ts:353` | Supabase canonical | See §E open question E1. |
| HQ elevations | **Supabase** | table `hq_elevations` | `hq/db/supabase-adapter.ts:193, 210` | (writer not in this file set) | Supabase canonical | |
| HQ bootstrap tokens | **Supabase** | table `hq_bootstrap_tokens` | `hq/db/supabase-adapter.ts:217, 373` | same | Supabase canonical | |
| HQ bootstrap state | **Supabase** | table `hq_bootstrap_state` | `hq/db/supabase-adapter.ts:227, 342` | `hq/db/supabase-adapter.ts:356` | Supabase canonical | |
| HQ operations (send-as ledger) | **Supabase** | table `hq_operations` | `hq/audit/reconcile/[operationId]/route.ts:120` | `hq/send-as/supabase.ts` via `hq_send_as_managed` RPC | Supabase canonical | JSON fallback synthesises a success state in-memory (`chat/transactional.ts:374–402`) — NO durable ledger row. Reconciliation surface only works when Supabase bound + migration 0042 applied. |
| HQ-managed accounts | **JSON (composed)** | `src/lib/hq/accounts/store.ts` — composes on `Store.users` + `Store.products` + `Store.messages` + `Store.conversations` + `Store.paymentAccounts` (imports `updateUser`, `createProduct`, etc.) | `getHqManagedUser`, `listHqManagedUsers`, `isHqManaged` | `updateHqManagedUser` etc., and audit write via `appendHqAuditEvent` (Supabase) | JSON canonical (user row), Supabase canonical (audit event) | HQ admin mutations mutate JSON `users`; audit row lands in Supabase `hq_audit_events`. Cross-layer ordering — see §C HIGH-6. |
| HQ shop products / settings / posts | **JSON** | via `hq/accounts/store.ts` composing `Store.products` etc. | `hq/shops/[shopUserId]/*` routes | same | JSON canonical | `requireHqPermission` gate + JSON writes. |
| NEX ID registration audit | **Supabase** | `hq_audit_events` rows where action starts with `nex_id.` | `hq/server/registrations.ts` | `hq/audit/registration-events.ts` (emitted by identity transitions in `store.ts`) | Supabase canonical | User data itself is JSON — this table is the cross-device durable record of the ID existing. Name is `hq_audit_events`, not a separate `nex_registrations` table. |
| Support requests | **Supabase** | table `support_requests` | (none in src — out-of-band operator only) | `src/lib/support/store-supabase-core.ts:86` | Supabase canonical | Fail-closed: any error throws `supabase_support_insert_failed`, route returns 500 `persist_failed`. NO JSON fallback — see docstring. |
| Work orders | **Supabase** | table `work_orders` | `hire/rpc.ts:396, 419`; `app/(chassis)/work-orders/[id]/page.tsx:79`; `app/(chassis)/my-hires/page.tsx:63`; `work-orders/[id]/updates/[updateId]/evidence/presign/route.ts:90` | via RPC (`activate_work_order`), `work-orders/[id]/submit/route.ts`, `updates/route.ts`, `submissions/[submissionId]/decision/route.ts` | Supabase canonical | `src/lib/work-orders/rpc.ts` also has a `hire_enquiries`/`work_orders` fallback path; see §C HIGH-3. |
| Work order timeline events | **Supabase** | table `work_order_timeline_events` | `app/(chassis)/work-orders/[id]/page.tsx:100` | (writer inside RPCs) | Supabase canonical | |
| Hire enquiries | **Supabase with JSON fallback** | table `hire_enquiries`; local-fallback via `src/lib/hire/create-enquiry-local.ts` in `data/store.json` when `NEX_HIRE_LOCAL_FALLBACK=1` OR when Supabase returns `undefined_function`/`undefined_table` | `hire/rpc.ts:256, 419`; `app/(chassis)/hire/[serviceId]/page.tsx`; `my-hires/page.tsx:57` | `createHireEnquiry` (`src/lib/hire/create-enquiry.ts`); graceful JSON fallback at `create-enquiry.ts:86–94` and `rpc.ts:266–281` | Supabase canonical; JSON fallback labelled "launch-day dev/test crutch" | §C HIGH-3 — dual-write surface with graceful degradation. Production unbinding OR missing migrations = hire enquiries silently go to JSON and DO NOT APPEAR in Supabase. No reconciler. |
| Chat message reactions table | **Supabase** | table `message_reactions` | `chat/transactional.ts:311` | `chat/transactional.ts:321-338` (add/remove RPCs) | Supabase canonical when bound; JSON fallback path via `jsonToggleReaction` when not | Latent-dual like conversations/messages. |
| Page-view telemetry | **Supabase** | table `page_view` | `hq/server/queries.ts:83, 162` | `app/api/hq/pageview/route.ts:75` | Supabase canonical | Fail-soft: pageview POST swallows error. |
| Funnel events | **Supabase** | table `funnel_event` | (none in src) | `app/api/hq/event/route.ts:71` | Supabase canonical | Fail-soft. |
| Signin events | **Supabase** | table `signin_event` | `app/api/hq/signin/route.ts:48` | `signin/route.ts:55` | Supabase canonical | |
| Error log | **Supabase** | table `error_log` | `hq/server/queries.ts:120, 195` | `src/lib/server/error-logger.ts:192` | Supabase canonical | Fail-safe: `logError` swallows insert failure. |
| Support / send-as RPCs | **Supabase** | `hq_send_as_managed` RPC + `hq_operations` row | `hq/audit/reconcile/[operationId]` | `chat/transactional.ts:374` via `hq/send-as/supabase.ts` | Supabase canonical; JSON fallback synthesises succeeded state in memory only (no durable row) | §C HIGH-4. |

---

## Section B — Route-handler audit

158 `route.ts` files enumerated under `src/app/api/**`. Classification uses these persistence markers:
- **SB** = file imports `@/lib/server/supabase-admin` directly OR imports a module whose only storage path is Supabase (entitlement-reader/writer/resolver, user-tier-sync, hire/rpc, work-orders/rpc, chat/transactional, hq/db/supabase-adapter, hq/server/queries, hq/server/registrations, support/store-supabase-core, link-page/entitlement.server, hq/send-as/supabase, hq/audit/write).
- **JSON** = file imports `@/lib/data/store` OR `@/lib/hq/accounts/store` (which composes on `data/store`) OR a store using `data/store`-style JSON persistence.
- **BOTH** = imports from both sets — dual-write surface.
- **NEITHER** = purely computational / stateless / proxy / writes a non-Supabase Supabase Storage bucket / reads a static catalogue / writes an in-memory module cache / writes only cookies.

Aggregate: **30 SB-only**, **53 JSON-only**, **18 BOTH**, **57 NEITHER** → total 158. Identity model column: **NEX** = HMAC `nex_sid` via `@/lib/session/session`; **HQ** = `requireHqPermission`; **NONE** = public/unauthenticated; **WEBHOOK** = Stripe signature verification.

### B.1 — SB-only handlers (30)

| Method + Path | Persistence | Reads / Writes | Identity |
|---|---|---|---|
| POST `/api/admin/hire/projects/[code]` | Supabase | `work_orders`, `hire_enquiries`, `users` via `adminLookupProjectByCode` | HQ |
| POST `/api/billing/checkout/session` | Supabase | reads `customers`, `policy_acceptances`; writes `policy_acceptances`; Stripe API | NEX |
| GET `/api/billing/history` | Supabase | reads `purchases`, `subscriptions`, `entitlement_grants` | NEX |
| GET/POST `/api/billing/portal` | Supabase + Stripe | reads `customers`; Stripe API | NEX |
| POST `/api/billing/stripe/webhook` | Supabase + Stripe | writes `door_knocker_campaigns`, `customers`, `subscriptions`, `purchases`, `entitlement_grants`, `billing_events`; calls `syncUserTierFromBilling`, `grantPackageCapabilities`, `graceCapabilitiesForSubscription`, `reactivateCapabilitiesForSubscription` | WEBHOOK |
| POST `/api/hire/enquiries/[id]/accept` | Supabase | `acceptHireEnquiry` RPC | NEX |
| POST `/api/hire/enquiries/[id]/decline` | Supabase | `declineHireEnquiry` RPC | NEX |
| GET `/api/hire/enquiries/[id]` | Supabase | `readHireEnquiryForActor` (graceful JSON fallback inside `rpc.ts`) | NEX |
| POST `/api/hire/projects/[code]/reviews` | Supabase | `submitHireProjectReview` RPC | NEX |
| POST `/api/hq/audit/reconcile/[operationId]` | Supabase | reads `hq_operations`, `hq_audit_events`, `messages` | HQ |
| POST `/api/hq/bootstrap/redeem` | Supabase | `hq_bootstrap_tokens`, `hq_bootstrap_state`, `hq_role_grants`, `hq_audit_events` | (bootstrap token) |
| GET `/api/hq/conversations/[conversationId]/messages` | Supabase | `hq_operations` + `messages` reads | HQ |
| POST `/api/hq/event` | Supabase | writes `funnel_event` (fail-soft) | NONE |
| POST `/api/hq/pageview` | Supabase | writes `page_view` (fail-soft) | NONE |
| POST `/api/hq/signin` | Supabase | writes `signin_event` | HQ |
| POST `/api/me/upgrade/import-history` | Supabase | entitlement reader + writer | NEX |
| POST `/api/link-page/backgrounds/uploads/video` | Supabase Storage + table | writes upload bytes + ledger row | NEX |
| POST `/api/support` | Supabase | writes `support_requests` (no JSON fallback) | NEX |
| GET `/api/translator/status` | Supabase | reads `entitlement_grants` | NEX |
| GET `/api/vault/entitlement` | Supabase | reads `vault_quotas` | NEX |
| GET `/api/vault/items` | Supabase + Storage | reads `vault_items` rows + mints signed URLs on `vault-media` bucket | NEX |
| POST `/api/vault/items` | Supabase + Storage | writes bytes to `vault-media`; inserts `vault_items`; updates `vault_quotas` | NEX |
| DELETE `/api/vault/items/[id]` | Supabase + Storage | deletes bytes + row; updates `vault_quotas` | NEX |
| POST `/api/vault/pin/recovery` | Supabase | reads/writes `vault_auth` | NEX |
| POST `/api/vault/pin/setup` | Supabase | inserts `vault_auth`, `vault_quotas` | NEX |
| GET `/api/vault/pin/status` | Supabase | reads `vault_auth` | NEX |
| POST `/api/vault/pin/verify` | Supabase | reads/writes `vault_auth` | NEX |
| POST `/api/work-orders/[id]/submit` | Supabase | work-orders RPC | NEX |
| POST `/api/work-orders/[id]/updates` | Supabase | work-orders RPC | NEX |
| POST `/api/work-orders/[id]/updates/[updateId]/evidence/presign` | Supabase + Storage | reads `work_orders`; mints signed upload URL | NEX |
| POST `/api/work-orders/submissions/[submissionId]/decision` | Supabase | work-orders RPC | NEX |

### B.2 — JSON-only handlers (53)

| Method + Path | Reads / Writes | Identity |
|---|---|---|
| GET `/api/account` | reads `NexUser` | NEX |
| POST `/api/account/data-delete` | `deleteAccount` (JSON) | NEX |
| GET `/api/account/data-export` | reads JSON across all user-owned buckets | NEX |
| POST `/api/account/reset` | `resetAccount` | NEX |
| POST `/api/auth/signout-all` | session cleanup via `data/store` | NEX |
| GET `/api/basket/[ownerUserId]` | `getBasket` / basket mutations | NEX |
| POST `/api/claim` | `claimGuest` | NEX |
| GET `/api/claim/slug-check` | reads `users` by slug | NONE |
| GET `/api/contacts/lookup` | reads contacts + users | NEX |
| GET `/api/contacts/unread` | reads contacts + conversations | NEX |
| GET `/api/conversations/for-owner/[ownerUserId]` | `listInbox` | NEX |
| POST `/api/dev-cleanup-demo` | deletes demo rows from JSON | NONE (dev) |
| POST `/api/dev-seed-creator-service` | writes demo `NexUser` + `Product` | NONE (dev) |
| GET `/api/hq/accounts` | `listHqManagedUsers` (JSON) | HQ |
| GET/PATCH `/api/hq/accounts/[id]` | JSON user | HQ |
| POST `/api/hq/accounts/[id]/profile` | JSON user | HQ |
| POST `/api/hq/accounts/[id]/restore` | JSON user | HQ |
| POST `/api/hq/accounts/[id]/suspend` | JSON user | HQ |
| GET `/api/hq/creators/[creatorUserId]/posts` | `listPostsByCreator` (live JSON store) | HQ |
| DELETE `/api/hq/messages/[messageId]` | JSON message (delete-for-everyone) | HQ |
| GET/PATCH/DELETE `/api/hq/posts/[postId]` | live JSON store | HQ |
| POST `/api/hq/posts/[postId]/publish` | live JSON store | HQ |
| GET/POST/PATCH/DELETE `/api/hq/shops/[shopUserId]/products` (and `/[productId]`) | JSON products | HQ |
| GET/PATCH `/api/hq/shops/[shopUserId]/settings` | JSON user/shop | HQ |
| GET `/api/inbox` | `listInbox` | NEX |
| PATCH/DELETE `/api/link-page/links/[linkId]` | Link Page JSON store | NEX |
| POST `/api/link-page/links/reorder` | Link Page JSON store | NEX |
| GET `/api/live/block` | block list JSON | NEX |
| POST/DELETE `/api/live/connect/[id]`, `/api/live/connect` | live JSON store | NEX |
| GET `/api/live/feed` | `listPublishedPosts` (live JSON) | NEX/NONE |
| POST `/api/live/follow` | live JSON | NEX |
| GET/POST `/api/live/posts/[id]/comments` | live JSON | NEX |
| POST `/api/live/posts` | live JSON | NEX |
| POST `/api/live/tip` | live JSON | NEX |
| GET `/api/manifest/[slug]` | JSON `NexUser` by slug | NONE |
| GET/POST/DELETE `/api/me/payment-accounts`, `/[id]` | `Store.paymentAccounts` | NEX |
| POST `/api/notifications/centre`, `/summary` | reads across JSON buckets | NEX |
| GET `/api/presence/[userId]` | `lastSeenAt` on JSON user | NEX |
| POST `/api/products/[id]/duplicate` | JSON product | NEX |
| GET `/api/profile` | JSON user | NEX |
| GET `/api/promotions` | `listPublishedPromotionalProducts` | NONE |
| POST `/api/reports` | `recordAbuseReport` | NEX |
| POST `/api/shop/quotes/[id]/viewed` | `setQuoteRequestStatus` | NEX |
| GET/PATCH `/api/shop/settings` | JSON user/shop | NEX |
| GET/POST/PATCH/DELETE `/api/statuses`, `/[id]`, `/[id]/contribute`, `/[id]/view`, `/[id]/viewers` | status buckets | NEX |

### B.3 — BOTH (dual-layer) handlers (18)

These routes reach into BOTH `@/lib/data/store` AND a Supabase-backed module in the same request. Ordering errors, partial failures, and mixed-consistency results are concentrated here.

| Method + Path | Purpose | Specific dual-layer interaction |
|---|---|---|
| POST `/api/chat/open` | open/resolve DM thread | Reads JSON `users` + contacts; write goes through `findOrCreateConversationTransactional` (Supabase RPC if bound, JSON fallback). |
| POST `/api/contacts` | send / accept / reject invitation | Contact invitation in JSON; entitlement-readers possibly consulted (via `@/lib/server/entitlement-reader`). |
| POST `/api/contacts/requests/[id]` | accept/reject | same pattern |
| POST `/api/conversations/[id]/read` | mark read | `markConversationReadTransactional` (RPC-or-JSON) + JSON helpers |
| PATCH `/api/conversations/[id]/status` | open/close conversation | `updateConversationStatusTransactional` + JSON |
| POST `/api/dev-smoke`, `/api/dev-smoke-connect` | diagnostic | both layers exercised |
| POST `/api/hq/accounts/[id]/avatar` | HQ avatar upload | Supabase Storage bucket `images`; then `updateHqManagedUser` mutates JSON `Store.users.profileImage`; then `appendHqAuditEvent` writes Supabase `hq_audit_events`. **Three-layer mutation**. |
| GET/POST `/api/link-page` | Link Page GET/PATCH | Link Page JSON store + `loadLinkPageTierForOwner` (hydrates Supabase `entitlement_grants`) + `getSession` from JSON |
| POST `/api/link-page/links` | add link | entitlement hydration + Link Page JSON |
| POST `/api/messages` | send first-contact message | `insertMessageTransactional` (RPC-or-JSON) + JSON quota/policy + `findOrCreateConversationTransactional` |
| POST `/api/messages/[id]/reply` | reply | `addReplyMessageTransactional` (RPC-or-JSON) + JSON reads |
| POST `/api/messages/[id]/react` | toggle reaction | `toggleMessageReactionTransactional` (RPC-or-JSON) + JSON read |
| DELETE `/api/messages/[id]` | soft-delete | `softDeleteMessageTransactional` (RPC-or-JSON) + JSON read |
| GET/POST/PATCH/DELETE `/api/products/[id]`, `/api/products` | products | JSON product CRUD; also import supabase-admin-adjacent tier gate / entitlement path for write gating |
| POST `/api/quotes` | create quote request | JSON quote; entitlement reader path |
| POST `/api/socials/connect` | social connect | Supabase auth provider + JSON user |

### B.4 — NEITHER handlers (57, summary only)

Purely computational, proxy, stateless, or writes a non-durable buffer:

- **Health / ready**: `/api/health`, `/api/ready`, `/api/supabase/health`, `/api/session`, `/api/me/tier`.
- **Stripe catalogue**: `/api/billing/catalog` (pure static catalogue in code; D2-C: `billing/catalog.ts` authoritative).
- **Door Knocker**: `/api/door-knocker/entitlement`, `/api/door-knocker/reviews/submit` (predicate compute + review goes elsewhere).
- **Claim OTP**: `/api/claim/otp/start`, `/api/claim/otp/verify` (in-memory OTP cache).
- **Auth signout** (`/api/auth/signout`) — only clears cookie.
- **Daily thought**: `/api/daily-thought`, `/open`, `/react` (module-cached rolling thought).
- **Giphy search**: `/api/giphy/search` (proxy).
- **Subscribe**: `/api/subscribe` (email proxy).
- **NEX City**: `/api/nex-city/country`, `/api/nex-city/search/suggest`, `/api/nex-city/map/refresh`, `/api/nex-city/category-mismatch-reviews`, `/[id]` (static catalog + computed).
- **Notifications**: some `/api/notifications/*` are computational aggregators.
- **Live footer / sponsorship stateless paths**: `footer/demo/reset`, `footer/placements`, `sponsorship/book`, `/list`, `/renew`, `/transition`, `/expire-sweep`, `/demo/reset`, `/demo/advertisers`, `/demo/availability`, `/creator-metrics/[creatorUserId]` (writes go to the sponsorship JSON store; the route file itself only imports helpers — included here for brevity and NOT a gap).
- **Live post action endpoints**: `like`, `view`, `save`, `share`, `report`, `publish`, `not-interested`, `[id]/route.ts`, `comments/[id]`, `posts/[id]`, `posts/[id]/view` (live JSON store via indirect helpers; classified as JSON in the first-40-line grep but some routes re-export helpers from deeper paths — counted here as NEITHER per the mechanical classification; they are operationally JSON).
- **Chat relay (free-tier)**: `/api/chat/relay`, `/relay/ack` (encrypted short-TTL Durable-Object-backed buffer, not a persistent store).
- **Sample-2**: `/api/sample-2/auth/signin`, `/signup`, `/reset` — self-contained sample demo store; NOT part of NX main app.
- **Link Page background uploads (non-video)**: `/api/link-page/backgrounds/upload`, `/uploads`, `/events`, `/stats`, `/publish`, `/unpublish` — upload bytes go to a storage layer behind the upload lifecycle; metadata to Link Page JSON store via indirect helpers.
- **Profile social-preferences**: `/api/profile/social-preferences`.
- **Upload proxy**: `/api/upload/live-media`.
- **HQ error-report**: `/api/hq/error-report` (client-side error ingest; write goes via `logError` internally but route file itself only imports the logger).

Classification note: the "NEITHER" bucket is an artefact of the first-40-line import scan. Operationally many of these routes DO persist — for example live-feed actions write to the live JSON store via imported helpers. The bucket is still useful because it identifies routes where the persistence layer is at most ONE hop behind an indirection and is therefore not a candidate dual-write surface. The 30 SB-only + 53 JSON-only + 18 BOTH rows in §B.1–§B.3 cover every direct-persistence route in the app.

---

## Section C — Duplicate-ownership catalogue

Severity key: **HIGH** = same logical record can be written to two stores that never reconcile. **MEDIUM** = same logical record is read from two stores but written in one. **LOW** = tangential — separate table per concern, same name is coincidental.

### HIGH-1 · `users` — dual read path, single write path, but no mirror

- **JSON write**: `updateUser`, `claimGuest`, `updateProfile`, `deleteAccount`, `resetAccount`, `createGuestUser[ForSid]` — all in `src/lib/data/store.ts`. This is the ONLY place user-profile data is written.
- **Supabase read**: five files consult `public.users`:
  - `src/lib/server/user-tier-sync.ts:63, 102` — reads `users.tier` cache, writes `users.tier` on webhook.
  - `src/lib/tier/gate-pure.ts:125` — reads `users.tier` cache.
  - `src/lib/hire/rpc.ts:310, 425` — joins `users.display_name` onto enquiry/work-order results.
  - `src/app/(chassis)/hire/[serviceId]/page.tsx:155` — reads `users` for service page.
  - `src/app/api/billing/stripe/webhook/route.ts` indirectly via `syncUserTierFromBilling` — **writes `users.tier`**.
- **Risk**: Supabase `users` table receives `tier` writes from the webhook but there is no row for the user unless migrations 0001+ were applied AND a row was inserted. Hire RPC joins silently produce null display names when the user exists in JSON but not in Supabase. The user identity data (displayName, slug, nexId) exists in JSON only — Supabase `users` is effectively a separate table with partial overlap.
- **Launch posture (D2-C)**: JSON `Store.users` is canonical for IDENTITY (displayName, slug, nexId, profileImage, location, tagline, etc.). Supabase `users` is canonical only for the `tier` cache column populated by the Stripe webhook. There is NO reconciler that copies JSON user rows into Supabase or vice versa.
- **Open question E1** (below).

### HIGH-2 · Conversations + Messages — latent dual-write via transactional bridge

- `src/lib/chat/transactional.ts` wraps every chat write:
  - When `adminOrNull()` returns NULL (no service-role env) → pure JSON.
  - When it returns a client AND the RPC exists → pure Supabase.
  - When it returns a client BUT the RPC returns SQLSTATE 42883 / PGRST202 ("Could not find the function" / "schema cache") → **falls back to JSON** (lines 100–107, 146–158).
- Between the three modes, a single NX environment's message history is scattered across whichever store was live at each write moment. No reconciler exists. The RPC path and the JSON path both succeed independently.
- **Risk**: If the service-role env is toggled on in production before migrations 0017/0043 are applied, every new chat goes through the RPC path, RPC returns 42883, the fallback writes to JSON. When migrations land, subsequent chats go to Supabase. Prior JSON-store messages are invisible to Supabase-backed readers. The HQ audit reconcile route (`/api/hq/audit/reconcile/[operationId]`) reads Supabase `messages` at `route.ts:161`; any JSON-fallback message will not appear.
- **Launch posture (D2-C)**: JSON canonical at launch. `adminOrNull()` MUST return null unless migrations are applied — enforced operationally, not in code.

### HIGH-3 · Hire enquiries — labelled "launch-day crutch" fallback

- `src/lib/hire/create-enquiry.ts:44–46` — `if (hireLocalFallbackEnabled()) return createHireEnquiryLocal(input);` — feature-flag fallback to JSON via `NEX_HIRE_LOCAL_FALLBACK=1`.
- `src/lib/hire/create-enquiry.ts:85–94` and `src/lib/hire/rpc.ts:266–281` — graceful degradation when Supabase returns undefined_function/undefined_table; also writes to JSON.
- **Risk**: The docstring calls this a "launch-day dev/test crutch". In production with migrations unapplied, enquiries silently go to JSON and are invisible to the Supabase-only reader paths used by HQ admin surfaces. A later migration does not back-fill.
- **Launch posture (D2-C)**: Hire is Supabase-canonical by design. If migrations are NOT applied at launch, the flag must be OFF and the module must return `supabase_not_bound` to callers — NOT JSON-fallback silently.

### HIGH-4 · HQ send-as (hq_operations ledger)

- `src/lib/chat/transactional.ts:374–402` — `sendAsManagedTransactional` falls back to JSON `addMessage` when admin client is null, **synthesising a `succeeded` OperationState in memory with no durable ledger row**.
- **Risk**: HQ admins can perform send-as actions that succeed from the operator's viewpoint but leave no audit trail. The reconciliation surface at `/api/hq/audit/reconcile/[operationId]` reads only Supabase `hq_operations` + `hq_audit_events`.
- **Launch posture (D2-C)**: send-as is Supabase-canonical by design. If migrations are unapplied, HQ send-as must fail-hard, not fail-silent.

### HIGH-5 · Link Page entitlement — deny-default gate

- Not a dual-WRITE risk, but a dual-READ risk with commercial impact.
- `src/lib/link-page/entitlement.ts:34` reads cached tier populated by `loadLinkPageTierForOwner` in `entitlement.server.ts`, which reads Supabase `entitlement_grants`.
- **Deny-default to Free** if hydration skipped or backend unreachable (`entitlement.ts:12–14`). A missed hydration in any route → Pro user sees Free gate.
- **Risk**: Legitimate Pro users are gated to Free when Supabase is unreachable; there is no JSON mirror of grants.
- **Launch posture (D2-C)**: Supabase canonical; deny-default-to-Free is the sealed policy. Documented defensive posture, not a bug.

### HIGH-6 · HQ audit events triggered from JSON-side identity transitions

- `src/lib/data/store.ts` identity mutations (`createGuestUserForSid`, `claimGuest`, `resetAccount`, `deleteAccount`) call into `src/lib/hq/audit/registration-events.ts`, which dynamically imports `hq/audit/write.ts` and writes to Supabase `hq_audit_events`.
- **Risk**: Identity transition succeeds in JSON; Supabase audit write fails silently (by design, "fail-soft"). The durable cross-device record of the NEX ID is then missing. `/hq/registrations` will under-report.
- **Launch posture (D2-C)**: Audit event is Supabase-canonical. The JSON `Store.users` row IS the identity; the audit row is the durable receipt. Mismatch tolerated at the cost of possibly-missing audit rows; documented fail-soft behaviour.

### MED-1 · `nex_registrations`

- No `nex_registrations` table exists. The "registration" concept is held in:
  - `Store.users` (JSON) — the actual user row.
  - `hq_audit_events` rows with `action IN ('nex_id.created','nex_id.claimed','nex_id.reset','nex_id.deleted','nex_id.suspended','nex_id.restored')` — queried by `hq/server/registrations.ts:74`.
- No duplicate-ownership gap, but: the concept spans both layers (JSON = state, Supabase = audit trail) by design. Cross-layer ordering risk documented in HIGH-6.

### MED-2 · Work orders

- `hire/rpc.ts:396` reads `work_orders` via admin.
- `app/(chassis)/work-orders/[id]/page.tsx:79, 100`, `my-hires/page.tsx:63` read Supabase.
- No JSON `Store.workOrders` bucket exists.
- `src/lib/work-orders/rpc.ts` may have its own fallback — inspect before unbinding.
- Launch posture (D2-C): Supabase canonical.

### MED-3 · Products on the Hire service page

- `app/(chassis)/hire/[serviceId]/page.tsx:128, 150` reads Supabase `products` and `product_variants` directly. Everywhere else in the app, `Product` is JSON-backed.
- **Risk**: Hire page renders empty when unmigrated OR when the user's products were created only in JSON.
- Launch posture (D2-C): JSON is canonical for products; the hire page needs a JSON reader OR a guarantee that products are mirrored into Supabase — NEITHER exists today.

### MED-4 · `entitlement_grants` vs `Store.subscriptions`

- `Store.subscriptions` (JSON) holds the SHOP-plan state (ensureFreeSubscription default).
- `entitlement_grants` (Supabase) holds confirmed paid-capability grants from Stripe webhook.
- These are DIFFERENT concepts per the three-layer billing doctrine (plan intent / billing state / entitlement) — not duplicate ownership. `restore-policy.ts` sanitisation enforces the separation: any paid-looking JSON subscription row is rewritten to Free non-entitled at cold boot (`store.ts:100–120`).

### MED-5 · Vault — no JSON shadow

- Vault items, PIN, quotas all Supabase-only. No JSON mirror.
- Storage bytes in `vault-media` bucket (Supabase Storage).
- When Supabase is unbound, vault routes 503. No fallback. Matches owner-sealed "free-launch vault free-launch policy" (Vault visible-but-locked).

### LOW-1 · Payment Accounts

- JSON `Store.paymentAccounts` — seller bank account rows.
- Supabase billing `customers` table — Stripe customer IDs.
- NOT duplicate: different concepts (seller payout accounts vs Stripe payer customer).

### LOW-2 · HQ storage-bucket mixing

- HQ avatar route uploads to Supabase Storage bucket `images`, writes a public URL into JSON `Store.users.profileImage`, then appends a Supabase `hq_audit_events` row.
- The URL in JSON points to a Supabase object. If bucket rotates, JSON references go stale.
- Mitigation: snapshot discipline in `src/lib/payment-accounts/snapshot.ts` docstring hints at a similar immutability rule for payment cards, but avatar URLs have no analogous protection.

---

## Section D — Sealed launch posture (D2-C)

The owner-selected architecture (supersedes prior drift):

### D.1 JSON store (`src/lib/data/store.ts`) is canonical at launch for:

- Users (identity, profile, slug, nexId, profileImage, location, tagline, occupation, socials, wordmark, managedByHq flag)
- Sessions (HMAC `nex_sid`)
- Conversations
- Messages (body, reactions sub-record, paymentCardPayload snapshot, reply metadata)
- Products
- Product variants (inside Product record)
- Shop subscriptions (plan-intent cache only — DIFFERENT from billing `subscriptions`)
- Baskets
- Quote requests
- Contact invitations
- Statuses, Status views, Status mentions
- Abuse reports (in-memory only)
- Payment Accounts (seller bank accounts)
- Payment Card payloads (embedded snapshots inside Messages)
- Link Pages (`src/lib/link-page/store.ts` — separate JSON file-store composing on the same pattern)
- Link Page links list
- Link Page background uploads ledger
- Live posts, Live comments, Live connect/follow/block (`src/lib/live/store.ts` — separate JSON file-store)
- Live sponsorship placements
- HQ-managed accounts (JSON user rows with `managedByHq` flag; composed via `src/lib/hq/accounts/store.ts`)

### D.2 Supabase is canonical at launch for:

- Billing layer: `customers`, `subscriptions`, `purchases`, `billing_events`, `policy_acceptances`, `door_knocker_campaigns`
- Entitlement layer: `entitlement_grants`, `user_tier_events`, `users.tier` (column used as cache; column only)
- Vault: `vault_items`, `vault_auth`, `vault_quotas`; storage bucket `vault-media`
- Support: `support_requests` (fail-closed, no JSON fallback)
- HQ governance: `hq_role_grants`, `hq_elevations`, `hq_bootstrap_tokens`, `hq_bootstrap_state`, `hq_audit_events`, `hq_operations`
- Hire / Work Order operational layer: `hire_enquiries`, `work_orders`, `work_order_timeline_events` (operational posture; JSON fallback in `hire/create-enquiry.ts` and `hire/rpc.ts` is a "launch-day crutch" not a reconciled store)
- Messaging transactional helpers (`messages`, `message_reactions`, `conversations` via RPC) — LATENT. The `chat/transactional.ts` bridge WILL use Supabase if the client is bound AND the RPC exists. For launch-day with migrations unapplied, operational posture is JSON (see D.4).
- Telemetry: `page_view`, `funnel_event`, `signin_event`, `error_log`
- Storage buckets: `vault-media`, `images`, `link-page-library`, Link Page upload bucket(s)

### D.3 Migrations 0001–0060 remain UNAPPLIED to production.

Applying them is a separate owner decision (referenced by Phase 1 workstreams #38–#44). Until applied, reader/writer paths that target Supabase tables in §D.2 WILL FAIL or silently no-op per the sealed fail-mode for each domain:

- Vault/Support/Billing/Entitlement: 503 or fail-closed.
- Hire/Chat: graceful JSON fallback (operationally a shadow state).
- Telemetry/Audit: fail-soft (swallowed).

### D.4 Neither layer is a read-replica of the other.

Any domain with BOTH a JSON path AND a Supabase path (documented in §C) requires owner review before any write path is added. Specifically:

- The `users` table in Supabase is NOT a mirror of `Store.users`. It holds only the `tier` cache column populated by the Stripe webhook. No other column is authoritative.
- The `conversations`/`messages` Supabase tables are NOT a mirror of `Store.conversations`/`Store.messages`. They are EITHER authoritative (RPC path active) OR empty (fallback path active) for a given record, never both.
- The `hire_enquiries`/`work_orders` tables have NO JSON mirror except the launch-day fallback in `create-enquiry-local.ts`, which is intended to be flag-gated OFF in production.

### D.5 Forbidden operations per sealed stop

- Do NOT introduce a second source of truth for an existing domain.
- Do NOT add a new Supabase writer for a domain in §D.1 without owner review.
- Do NOT add a new JSON writer for a domain in §D.2 without owner review.
- Do NOT add a reconciler between JSON and Supabase without owner review.
- Do NOT import `@cloudflare/next-on-pages` (deprecated; OpenNext is the standing choice).

---

## Section E — Open questions for owner

### E1 · HQ role display on JSON user surface

The HQ UI wants to display "user X is an HQ admin". `hq_role_grants` is Supabase-canonical; `Store.users` (JSON) has no `hqRole` column. Two options:

- **E1.a** Add a read-time join: every HQ UI render call the Supabase `hq_role_grants` table to label the user. Cost: every HQ user-list render depends on Supabase being up.
- **E1.b** Cache `hqRole` onto the JSON `NexUser` record; update it from `hq_role_grants` writes. Cost: two writers for one logical fact (violates §D.5).
- **E1.c** Only HQ-managed accounts display HQ role badges; the `managedByHq` and `accountOwner` flags already in JSON are sufficient. Cost: cannot display ad-hoc HQ-admin role for a user who is not an HQ-managed account.

### E2 · Hire enquiries — keep or retire the JSON fallback at launch?

`NEX_HIRE_LOCAL_FALLBACK=1` flag and the graceful degradation branch in `create-enquiry.ts:85–94`. Options:

- **E2.a** Launch with fallback OFF and migrations applied — Supabase canonical, matches D2-C.
- **E2.b** Launch with fallback OFF and migrations unapplied — hire routes 503 to users, feature effectively disabled.
- **E2.c** Launch with fallback ON — hire enquiries written to JSON, disappear on migration apply. Explicitly NOT recommended by the owner-sealed stop but still reachable by env-var.

### E3 · Conversations/messages transactional bridge — soft fallback at launch?

`chat/transactional.ts` silently falls back to JSON when the RPC 42883 fires. Options:

- **E3.a** Launch with migrations applied — RPCs work, everything goes to Supabase.
- **E3.b** Launch with migrations NOT applied AND `adminOrNull()` returning null — pure JSON path. No Supabase writes attempted.
- **E3.c** Launch with `adminOrNull()` returning non-null BUT migrations unapplied — every chat write attempts RPC, sees 42883, falls back to JSON. Operationally identical to E3.b but with a transient Supabase round-trip per write. NOT recommended.

### E4 · Vault free-launch policy + unbound Supabase

Sealed owner decision 2026-12-28: Vault visible-but-locked at free launch. With Supabase unbound, `vault/*` routes 503. Should the Vault UI render "Coming soon" from the same 503, or should it have a separate client-side gate so the 503 doesn't surface as an error? No answer in code — presentation layer decision.

### E5 · Telemetry (page_view / funnel_event) at launch

These writes are fail-soft (swallowed) and Supabase-only. With migrations unapplied, NO telemetry is captured — the dashboard will be blank. Is that acceptable for launch, or should a temporary JSON telemetry buffer be added? This would create a new dual-write surface and is NOT authorised under D.5 without owner review.

### E6 · Error log at launch

Same as E5. `logError` swallows insert failure and returns a correlation id. Production launch with Supabase unbound means no errors are captured by `error_log`. Is the console-only fallback sufficient for launch?

### E7 · Payment accounts — migration 0051

`Store.paymentAccounts` is JSON-canonical. Migration 0051 is authored but unapplied. When it lands, should the JSON store be backfilled into Supabase (violates D.5 once-only migration semantics) or should paymentAccounts remain JSON-canonical after 0051 is applied (leaving 0051 as schema-only with no writes from NX)?

### E8 · HQ avatar URL immutability

HQ avatar upload writes the Supabase Storage URL into JSON `Store.users.profileImage`. No immutability rule analogous to `paymentCardPayload` snapshots. Is the cross-layer URL (JSON pointer → Supabase object) expected to remain valid across bucket rotations, or should the avatar route snapshot the bytes into a URL-durable location?

---

## Appendix — files cited (absolute paths)

Core persistence modules:
- `D:\nx\src\lib\data\store.ts`
- `D:\nx\src\lib\data\types.ts` (NOT present — canonical types live in `D:\nx\src\lib\types.ts`)
- `D:\nx\src\lib\types.ts`
- `D:\nx\src\lib\server\supabase-admin.ts`

Hybrid bridges / Supabase adapters:
- `D:\nx\src\lib\chat\transactional.ts`
- `D:\nx\src\lib\hire\create-enquiry.ts`
- `D:\nx\src\lib\hire\create-enquiry-local.ts`
- `D:\nx\src\lib\hire\rpc.ts`
- `D:\nx\src\lib\work-orders\rpc.ts`
- `D:\nx\src\lib\server\user-tier-sync.ts`
- `D:\nx\src\lib\server\entitlement-reader.ts`
- `D:\nx\src\lib\server\entitlement-writer.ts`
- `D:\nx\src\lib\server\entitlement-resolver.ts`
- `D:\nx\src\lib\server\error-logger.ts`
- `D:\nx\src\lib\tier\gate.ts`
- `D:\nx\src\lib\tier\gate-pure.ts`
- `D:\nx\src\lib\support\store-supabase-core.ts`
- `D:\nx\src\lib\link-page\entitlement.ts`
- `D:\nx\src\lib\link-page\entitlement.server.ts`
- `D:\nx\src\lib\hq\db\supabase-adapter.ts`
- `D:\nx\src\lib\hq\server\registrations.ts`
- `D:\nx\src\lib\hq\server\queries.ts`
- `D:\nx\src\lib\hq\send-as\supabase.ts`
- `D:\nx\src\lib\hq\audit\registration-events.ts`
- `D:\nx\src\lib\hq\audit\write.ts`
- `D:\nx\src\lib\hq\accounts\store.ts`

Secondary JSON stores:
- `D:\nx\src\lib\link-page\store.ts`
- `D:\nx\src\lib\live\store.ts`
- `D:\nx\src\lib\live\sponsorship\*`
- `D:\nx\src\lib\link-page\backgrounds\uploads\ledger.ts`

Representative route handlers inspected for identity / layer classification:
- `D:\nx\src\app\api\vault\items\route.ts`
- `D:\nx\src\app\api\hq\accounts\[id]\avatar\route.ts`
- `D:\nx\src\app\api\hq\accounts\route.ts`
- `D:\nx\src\app\api\chat\open\route.ts`
- `D:\nx\src\app\api\link-page\route.ts`
- `D:\nx\src\app\api\billing\stripe\webhook\route.ts`

End of data-ownership-map.md.
