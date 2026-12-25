# Creator Services — Final Decision Reconciliation

**Status:** Final decision reconciliation against `CREATOR-SERVICES-FINAL-PRESPEC.md`. **NOT implementation authority.** Returned per owner directive 2026-12-25.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Governance envelope:** No source edits. No migrations. No database changes. No commits. No pushes. No deployment. No payment activation. No external provider engagement. Awaiting separate implementation authorisation.

---

## 1. Final decisions — APPROVED / PROVISIONAL / OPEN

| # | Item | Status | Notes |
|---|---|---|---|
| D1 | Approach A — Feed + creator profile; Shop surface uses existing presentation; no third container. | **APPROVED** | Owner direction 2026-12-25. |
| D2 | Conditional container visibility: render iff `creator.hasPublishedServiceProducts === true`. | **APPROVED** | Owner direction. |
| D3 | `productKind: "good" | "creatorService"` discriminator with default `"good"`. | **APPROVED** | Owner approval. |
| D4 | Optional `turnaround` and optional per-variant `description` on ProductVariant. | **APPROVED** | Owner approval. |
| D5 | 1-3 variants per creatorService product; UI-enforced; variants must describe genuinely different packages. | **APPROVED** | Owner approval. Editorial guideline applies. |
| D6 | ProductEditor `productKind` toggle is the single creator-facing service switch. | **APPROVED** | Owner approval. No separate service editor. |
| D7 | No "paused" state in v1. | **APPROVED** | Deferred past v1. |
| D8 | HireEnquiry entity with immutable server-authoritative snapshot. | **APPROVED** | Server never trusts client-supplied price/title/description. |
| D9 | `productKind` change guardrail: reject creatorService → good while open HireEnquiries exist. | **APPROVED** | Subject to §4 precise definition of "open". |
| D10 | Chat notice wording. | **APPROVED (refined)** | "Final scope and price are agreed directly with the creator in NEX Chat. NEX does not collect or process Creator Hire payments." |
| D11 | Guest Hire continuity path G3 — verify recoverable handle at Hire enquiry initiation (not at browsing). | **APPROVED IN PRINCIPLE** | Depends on claim-extension delivery; §3. |
| D12 | Email OTP is the preferred initial channel. Phone OTP is a separately evaluated option. | **APPROVED** | No OTP provider selection without owner approval. |
| D13 | Rate limits (10 enquiries/customer/hour, 5/customer/creator/day). | **PROVISIONAL** | Keep until supported by abuse analysis and testing. |
| D14 | Creator Services section on creator profile `/[slug]` in v1. | **APPROVED** | Owner approval. |
| D15 | OTP provider selection. | **OPEN** | Research costs + reliability + Indonesia/Ireland coverage before selection. |
| D16 | Pre-publish moderation for service products (parallel to O4 for Live posts). | **OPEN** | Not raised by owner directly; noted here for owner attention; defaulting to no additional moderation in v1 pending decision. |
| D17 | Shared `/api/claim` extension ownership. | **APPROVED** | Owned by create-first-onboarding workstream; §2. |
| D18 | Creator Services v1 depends on the shared claim extension. | **APPROVED** | Build sequencing blocker; §2. |
| D19 | True-transactional atomicity for enquiry + first message. | **OPEN (blocked)** | Current store is a JSON sidecar with no transactions; §5. |

**No decision is implementation authority.** Each APPROVED item is approved as product direction; a separate authorisation gate must be passed before any code change begins.

---

## 2. Shared claim infrastructure ownership — S-11 resolution

### 2.1 Existing open decisions in `AUDIT.md` (verified verbatim)

From `D:\nx\docs\product\research\create-first-onboarding\AUDIT.md:322-327`:

- **O2** — Email, phone, or both required at publish-time claim? Protection #3 needs at least one durable identifier.
- **O3** — Verification channel — email link, email OTP, SMS OTP, or combination? SMS has cost + Indonesia blocker interactions; email is cheaper + geographically neutral.
- **O4** — Pre-publish moderation — yes or no? If yes, the success copy must gate on approval.

### 2.2 Current `/api/claim` state (verified)

From `src/app/api/claim/route.ts:30-56`, the current claim POST accepts:
- `displayName` (1-80 chars), `slug` (regex, reserved-word gated), `country` (optional ISO 3166-1), `about` (optional ≤500 chars).
- `acceptedTerms`, `acceptedPrivacy` (must be `true`); `acceptedTermsVersion`, `acceptedPrivacyVersion` (server-version-gated at lines 116-122).

**Not accepted:** email, phone, password. **Verification:** none.

**Rate limit:** 5 attempts per 60s per visitor id (lines 94-103) — process-local, not edge-durable.

**Call sites:** `claimGuest` is invoked only from `/api/claim`. No other path (notably not the Live publisher).

### 2.3 Ownership decision

- **Owner (workstream): create-first-onboarding.** O2 + O3 originated in that workstream and apply to its publish-flow protection #3. The same infrastructure unblocks Creator Services Hire v1.
- **Consumer: Creator Services.** Hire v1 is a downstream dependency; it does not build claim infrastructure separately.
- **No duplicate claim path.** Creator Services does NOT create a `/api/hire/claim` or any parallel claim surface. Claim enters from `/api/claim`. Hire calls `/api/claim` (or a shared extend-claim route produced by the create-first-onboarding workstream) when the customer tapping **Hire Creator** lacks a recoverable handle.
- **Build sequencing.** Creator Services v1 **must wait** for the shared claim extension that captures email (and optionally phone) + OTP verification. Attempting to ship Hire before that extension exists would either (a) expose the customer to silent conversation loss, or (b) require a throwaway Hire-specific claim path that would later be removed. Neither is acceptable.

### 2.4 What the shared extension must deliver (Hire-v1 requirements)

Minimum fields on the claim extension to unblock Hire v1:
- Email capture + email OTP verification (D12 preferred channel).
- Idempotent OTP issuance + OTP replay prevention.
- OTP success binds verified email to the existing NexUser id (not a new row).
- Rate limit + abuse control tightened on OTP issuance.
- Audit record of claim with handle: visitor id, channel used, timestamp, legal versions, lineage NG- id.

Phone OTP is NOT required for Hire v1; phone remains a separately evaluated channel (D12).

### 2.5 Explicitly excluded from shared extension for Hire v1

- Pre-publish moderation (O4) does not apply to Hire enquiries; the owner has not raised moderation for Hire. If moderation is later wanted on enquiries, it is a separate decision (D16).
- Password / passphrase authentication is not in scope.
- Social SSO is not in scope.

---

## 3. Guest identity and recovery flow (verifications A + B)

### 3.1 Current state (verified)

- Guest id `NG-######` minted server-side at `src/lib/ids.ts:11-14`.
- Session cookie `nex_sid` at `src/middleware.ts:105-111`: HttpOnly, SameSite=Lax, Secure (prod), 365-day max-age, HMAC-signed, opaque.
- Session → NexUser binding via Session row at `src/lib/session/session.ts:43-66`.
- `claimGuest()` at `src/lib/data/store.ts:1290-1346` **preserves the internal NexUser id** (spreads `...u`); original NG- recorded as `guestLineageNexId`. Conversations are keyed by `visitorUserId` (internal id), so all conversations survive claim automatically.
- No magic link, no email token, no handle-based re-lookup anywhere.

### 3.2 Verification A — OTP preserves NexUser id and conversations

The shared claim extension (owned by create-first-onboarding per §2) must implement OTP success as an **extend-in-place** operation on the existing NexUser row, not a row replacement.

- On OTP verification success, the server resolves the current session → internal NexUser id → updates the row with the verified email (and an email-verified-at timestamp).
- The internal id is **not** changed. All existing Conversation rows keyed by `visitorUserId = <existing id>` remain reachable.
- `claimGuest()` is the precedent: it preserves `...u` (the full existing user) and only overwrites `state`, `nexId` claim fields, `slug`, display info, and legal-consent fields.
- Same mechanism is used whether the viewer was a guest at the moment of tapping Hire Creator, or was already a claimed user without a recoverable handle (extend-claim).

### 3.3 Verification B — Recovery after cookie clear or device change

- Pre-claim guest: recovery is **not available**. Honest finding from `D:\nx` inspection. Browsing-without-claim is intentionally lossy and is the correct tradeoff for the browsing phase.
- Post-claim with recoverable handle: recovery is **available via re-authentication on the recoverable handle**. Flow:
  1. New device or cleared cookie → `nex_sid` either absent or unverifiable.
  2. User lands on a Hire-gated action (any Hire Creator tap) or on an explicit "resume" entry point.
  3. Server prompts for the recoverable handle (email first per D12).
  4. OTP issued to the handle; on verification, the session is rebound to the **same existing NexUser id** that owns that verified handle.
  5. All conversations keyed by `visitorUserId = <existing id>` become reachable again in `/inbox`.
- Device change where the user cannot access the recoverable handle (e.g. lost email access): **outside v1 scope.** Documented as a limitation. A hardened recovery workflow would need a second handle; not a v1 requirement.

### 3.4 Browsing-vs-Hire boundary

- Browsing the Creator Services container, expanding variants, reading snapshots → **no identity challenge.** Guest-first browsing preserved.
- Tapping **Hire Creator** → identity check:
  - Viewer has recoverable handle → proceed to §5 enquiry transaction.
  - Viewer is guest OR claimed-without-handle → claim/extend-claim modal, OTP flow, then proceed to §5 enquiry transaction. Same `clientRequestId` carries through so the same intent produces a single enquiry.

### 3.5 Honest UX copy

- No surface claims "guest hire" because the honest state is "browse as guest; verify when you want to open an enquiry."
- The claim modal says: "Hire enquiries need a recoverable sign-in so you can come back to your conversation later. Enter your email to continue."
- Error paths: OTP delivery failure, OTP expiry, OTP mismatch are surfaced plainly; the customer never arrives in Chat with an unverified handle.

---

## 4. Precise definition of "open" HireEnquiry (D9 guardrail)

The productKind guardrail depends on this definition. Fixing it now:

An HireEnquiry is **open** for the guardrail iff `status ∈ { "open", "agreed_in_chat" }`.

- `status = "open"` → enquiry raised, not yet resolved.
- `status = "agreed_in_chat"` → parties marked scope agreed. Still "open" for guardrail purposes because the Shop product reference is still load-bearing for the Chat snapshot card and the audit trail.

Terminal (NOT open) statuses:
- `customer_withdrawn` → customer explicitly retracted.
- `creator_declined` → creator explicitly declined.
- `abandoned` → auto-marked after N days of no activity with no agreement (N proposed = 30; provisional).

**Guardrail behaviour.** `PATCH /api/products/{id}` (or equivalent) that would transition `productKind` from `"creatorService"` to `"good"` MUST query HireEnquiry for records matching `(serviceProductId = {id}) AND (status IN ("open","agreed_in_chat"))`. If any match exists, reject with HTTP `409 product_has_open_hire_enquiries` and a response body listing enquiry ids the creator can review. On zero matches, the change is allowed.

**Product deletion** remains permitted regardless of HireEnquiry state (snapshot preserves the data). The guardrail is specifically on the kind transition because it would retroactively mis-label the product referenced by open enquiries.

---

## 5. Transaction and failure-handling design (verification C) — HONEST

### 5.1 What the storage actually is (verified)

- `src/lib/data/store.ts:1-45` — JSON sidecar store. Imports `node:fs` only; no Supabase, Prisma, or SQL client.
- Architectural comment (lines 2-12): *"This file is the ONLY place that knows how data is persisted... When the Supabase gate is cleared... swap this file for a Supabase-backed implementation."*
- `DATA_FILE = path.join(process.cwd(), 'data', 'store.json')` at line 78.
- Persistence: `persistSoon()` at lines 450-474 — **50ms debounce**, writes the entire store via `fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2))`. **No WAL, no journal, no rollback.** Catch-all swallows errors.
- Shared singleton: `let store: Store | null = null` at line 81. All callers mutate the same in-memory object.
- Locking: only the slug-claim path uses an async mutex (`src/lib/slug/claim-mutex.ts`), and the mutex itself is documented as per-process-only — "two workers can still race their own in-memory snapshots and clobber the file."
- `findOrCreateConversation` (`store.ts:1395-1419`) and `addMessage` (`store.ts:1446-1462`) are **NOT wrapped** in any transaction primitive. `src/app/api/messages/route.ts:128-132` calls them sequentially.

### 5.2 Honest statement

**True transactional atomicity is NOT available in `D:/nx` today.** The store provides only:
- **Synchronous in-process atomicity** within a single JS event-loop tick (before any `await` yields).
- **Debounced persistence** that coalesces rapid writes but is not a transaction — a process crash between the in-memory mutation and the 50ms flush can lose the most recent mutations.
- **No cross-record all-or-nothing guarantee.**

**Claude cannot honestly call the HireEnquiry + first-message operation "atomic" in the database sense.** The owner's requirement that "Claude must demonstrate how the actual storage architecture supports this, rather than simply calling the endpoint atomic" has one honest answer today: it does not support it.

### 5.3 Three options for the owner

- **T1 — Build Hire v1 on the current store with a consolidated-write pattern + flush-before-respond.** Mitigation only, not true atomicity. The consolidated pattern builds the HireEnquiry, Conversation (reuses or creates), and first Message in memory within a single synchronous block before any `await` yields, then calls `persistSoon()` and **awaits an explicit flush** before HTTP response. This narrows the inconsistency window to the duration of the `fs.writeFile` syscall. A crash mid-syscall still produces undefined state. On restart, a recovery pass scans for HireEnquiry records whose `conversationId` or `firstMessageId` references a missing record, and either completes or voids them based on a recovery policy. **This is a mitigation, not a guarantee.**
- **T2 — Block Hire v1 on the Supabase migration ("Supabase gate" per `store.ts:2-12`).** Supabase (Postgres) provides `BEGIN / COMMIT / ROLLBACK` transactions. HireEnquiry + Message writes can be a single DB transaction. Honest atomicity restored. Cost: build sequencing — Hire v1 waits until the Supabase migration is scoped and shipped.
- **T3 — Build a bundled-record pattern in the current store.** Introduce a single "HireEnquiryBundle" record that contains the conversation id, enquiry record, and first message inline. Write this one record first; a background task unpacks it into the three canonical rows. If the unpack crashes, replay from the bundle. The bundle itself is a single mutation, so the inconsistency window collapses to "bundle exists but not yet unpacked" — a recoverable state. Cost: complexity, a new unpack worker, and a non-trivial deviation from existing patterns.

### 5.4 Recommendation

**T2 is the honest answer** if we hold the line on "NEX must never promise what its underlying commercial and legal arrangements cannot support" (owner principle).

**T1 is acceptable** if the owner accepts the limitation that Hire v1 ships with a known narrow-window inconsistency risk, with recovery logic for the already-seen crash state, and a documented upgrade path to Supabase. The window is narrow because: (a) the store's 50ms flush typically completes within single-digit ms on dev hardware, (b) a crash mid-syscall is a rare class of failure, (c) recovery logic can resolve orphan state on restart.

**T3 is not recommended.** It adds complexity for a store that is already slated for replacement.

### 5.5 Required if T1 is selected

- Idempotency key `(customerUserId, clientRequestId)` enforced before any write (short-circuits duplicate submissions).
- `POST /api/hire/enquiries` handler composes the triple (conversation-if-missing, enquiry, message) synchronously with a single `load()` at the top, no `await` between mutations.
- Explicit `await flush()` (new helper; wraps `persistSoon()` to await the scheduled write) before returning HTTP 200. Must handle the flush error (currently swallowed at `store.ts:471-473`); for Hire, the handler must NOT swallow the write error.
- Startup recovery pass:
  - Scan HireEnquiry records; for each, verify `conversationId` and `firstMessageId` refer to existing rows.
  - If `conversationId` missing → mark enquiry as `recovery_void` and log.
  - If `firstMessageId` missing → repost a server-synthesised first message ("Enquiry recovered after system interruption — original message lost") and update `firstMessageId`.
  - All recovery actions produce audit log entries.
- Concurrent-write safety: a process-local async mutex keyed on `customerUserId` to serialise enquiry writes for the same customer. Documented limit: mutex is per-process, consistent with the slug-claim mutex (`src/lib/slug/claim-mutex.ts:16-19`).

### 5.6 Required if T2 is selected

- `/api/hire/enquiries` handler wraps enquiry + conversation + message writes in a single Postgres transaction.
- Unique constraint on `(customerUserId, clientRequestId)` at the DB level.
- Check constraints on status enum.
- Foreign keys from HireEnquiry.conversationId → Conversation.id and HireEnquiry.firstMessageId → Message.id.
- `DELETE RESTRICT` or application-layer check for productKind guardrail.
- Hire v1 blocked on Supabase migration schedule.

### 5.7 Blocked

D19 — the choice between T1 and T2 is the gating decision for Hire v1 build sequencing. **Owner seal required.**

---

## 6. Security and access rules (verification D)

### 6.1 Authentication

- Hire enquiry creation requires authenticated NexUser with verified recoverable handle. Server-enforced at the `/api/hire/enquiries` entry. No client bypass.
- Browsing the container, expanding variants, reading snapshots: no auth required.

### 6.2 Authorisation — HireEnquiry access

**Read.** A HireEnquiry record (snapshot + status) is readable by:
- The customer identified by `customerUserId` (verified at request time by resolving session → NexUser.id).
- The creator identified by `creatorUserId` (same verification).
- No other party. No admin surface in v1.

**Server-side check.** `/api/hire/enquiries/{id}` and `/api/chat/conversations/{conversationId}` (when it loads the HireEnquiry) must query:
```
SELECT enquiry.* WHERE enquiry.id = {id}
  AND (enquiry.customerUserId = {caller.id} OR enquiry.creatorUserId = {caller.id})
```
No fallthrough. Access denied returns `404 not_found` (not `403`), to prevent enumeration.

**Write (status transitions).**
- `open → customer_withdrawn`: only by `customerUserId`.
- `open → creator_declined`: only by `creatorUserId`.
- `open → agreed_in_chat`: by either participant.
- Any → `abandoned`: server-only (background task).

**Snapshot.** Immutable. No participant can mutate the snapshot via any endpoint.

### 6.3 Guest identity and HireEnquiry

- A guest (unverified NexUser) cannot own a HireEnquiry. The Hire Creator tap mandates verification before enquiry creation. There is no "guest HireEnquiry" state.
- After verification, the (former guest) NexUser id is unchanged; past conversations survive automatically. No special guest-owned enquiry access rule is needed.

### 6.4 Rate limits (D13 provisional)

- `POST /api/hire/enquiries`: 10 per customer per hour; 5 per customer per creator per day.
- `POST /api/claim` OTP issuance: must bring its own rate limit (owned by create-first-onboarding workstream). Minimum: 5 OTP sends per handle per hour; 20 per IP per hour.
- Existing `/api/messages` limits (30 per minute, 20 first-messages per minute) apply unchanged.

### 6.5 Privacy

- Recoverable handle (email/phone) stored on the NexUser row with `verifiedAt` timestamp; never exposed in HireEnquiry snapshot or Chat snapshot card.
- Snapshot carries no PII beyond the public creator and the service metadata; customer identity is only visible to the creator via the normal Conversation participant surface.
- No Chat content mining (Product Interest sealed principle preserved).

### 6.6 Legal consent

- OTP verification step captures NEX terms + privacy versions (identical pattern to existing `claimGuest` at `src/lib/data/store.ts:1290-1346`).
- No separate Hire contract between NEX and the customer; NEX is not party to the Hire arrangement. The snapshot inline notice is the honest disclosure of this.

---

## 7. Complete test matrix (verification E)

Divided into unit, integration, guest continuity, concurrency, edit/delete, UI/E2E, negative-promise. Expands §8 of `CREATOR-SERVICES-FINAL-PRESPEC.md`.

### 7.1 Unit

- `productKind` default resolution (`undefined` or `null` → `"good"`).
- Round-trip serialisation of Product with `productKind = "creatorService"` and ≥1 variant with `turnaround` + `description`.
- `creator.hasPublishedServiceProducts` derivation: false with 0 service products; false with 1 unpublished service product; true with ≥1 published service product; recomputation when a service product is unpublished.
- Snapshot composition pure function: given a product + variant, returns exact expected snapshot fields; snapshot does not mutate when product is later mutated.
- HireEnquiry status transition validator: rejects invalid transitions (e.g. `creator_declined → open`); allows valid.
- Guardrail definition (§4): `isHireEnquiryOpen(enquiry) === true` iff `status ∈ { open, agreed_in_chat }`.

### 7.2 Integration

- `POST /api/hire/enquiries` → `401 claim_required` when caller is guest or claimed without verified handle.
- Same request with valid verified claimant returns `{ hireEnquiryId, conversationId, firstMessageId }`.
- Second call with same `(customerUserId, clientRequestId)` returns the first record; no second HireEnquiry created; no second message appended.
- Reject with `422 invalid_product` when product unpublished, deleted, or `productKind !== "creatorService"`.
- Reject with `422 invalid_variant` when variant absent on the product.
- Reject with `422 self_hire` when customer id == creator id.
- Variant price mutation AFTER enquiry does not alter snapshot (fetch enquiry; assert snapshot.priceMinor == pre-edit value).
- `PATCH` product with `productKind: good` when open HireEnquiry exists returns `409 product_has_open_hire_enquiries`.
- Delete product with open HireEnquiry: allowed; snapshot still renders; Chat shows "no longer listed" notice.
- Chat load for a conversation with an attached HireEnquiry renders the snapshot card.

### 7.3 Guest continuity

- **Browse-without-claim.** Guest can load the Creator Services container, expand variants, read all information without any identity challenge.
- **Claim-on-Hire.** Guest tapping Hire Creator receives claim modal. Email OTP flow verifies. HireEnquiry created. NexUser id preserved (compare pre-claim `visitor.id` to post-claim `customer.id` in the enquiry).
- **Same browser later.** Claimed user with surviving cookie returns; `/inbox` surfaces the Hire conversation; HireEnquiry snapshot renders at top.
- **Cookie cleared, same device.** User lands; session is unverifiable; attempts Hire or opens `/inbox` → prompted to re-authenticate with recoverable handle. Email OTP succeeds. Session rebinds to same NexUser id. Previous conversation surfaces.
- **Different device.** Same as above — re-authenticate via recoverable handle; rebind; conversation reachable.
- **Guest-with-cookie-cleared-before-claim.** Documented limitation: this user is a new guest and cannot reach their prior guest conversations. Test asserts the limitation (previous conversation exists in store but is unreachable to the new guest session).
- **OTP delivery failure.** Enquiry not created; customer sees honest error "We couldn't send your code. Try again or use another email."
- **OTP expiry.** Code expires after configured TTL (recommend 10 min); subsequent request requires a fresh OTP.
- **OTP mismatch.** Clear error; attempt counter enforced per handle.

### 7.4 Concurrency

- Two simultaneous `POST /api/hire/enquiries` with same `clientRequestId` — exactly one HireEnquiry created; both responses return identical `hireEnquiryId`.
- Two simultaneous requests with different `clientRequestId` for same `(customer, product, variant)` — two HireEnquiries; behaviour on conversation reuse documented in the test (expected: both attach to the same Conversation via `findOrCreateConversation`).
- Rate limit asserted at 11th enquiry per customer per hour.
- Rate limit asserted at 6th enquiry per creator per customer per day.
- Under T1 recovery scenario: simulate a crash between enquiry insert and message insert; restart; recovery pass detects orphan enquiry; synthesises recovery message; audit log entry exists.
- Mutex contention: two enquiries from the same customer land simultaneously on different endpoints — enquiry writes serialise through the per-customer mutex; no interleaving corruption.

### 7.5 Edit / delete scenarios

- Variant label change after enquiry: snapshot preserves original label.
- Variant description change: snapshot preserves original.
- Variant turnaround change: snapshot preserves original.
- Product title change: snapshot preserves original.
- Product unpublish: snapshot renders; passive "no longer listed" notice.
- Product delete: same as unpublish.
- productKind change `good → creatorService` while enquiries exist against the product (shouldn't be possible because enquiries require it to already be creatorService, but test the inverse transition is allowed only when terminal-status enquiries exist).
- Customer withdraws (`status = customer_withdrawn`): guardrail releases; `productKind` change to `good` permitted thereafter.

### 7.6 UI / E2E (mobile-first per repo convention; 390×844 and 360×780)

- Container visibility: creator with 0 service products → no container on any post, no section on `/[slug]`.
- Container visibility: creator with 1 service product → container renders on all their Feed posts and on `/[slug]`.
- Container does not render on Shop checkout surfaces; Hire button does not route to checkout.
- Hire Creator tap by a verified claimant → immediate Chat with snapshot card.
- Hire Creator tap by guest → claim modal → OTP → Chat with snapshot card.
- Creator identity block remains visually above container; container does not obscure avatar or name.
- Snapshot card inline notice displays: "Final scope and price are agreed directly with the creator in NEX Chat. NEX does not collect or process Creator Hire payments."
- Creator inbox (`/inbox`) displays Hire conversations identically to other conversations; no separate Hire queue.
- Keyboard navigation: container and Hire button are focusable and operable; snapshot card readable by screen reader.

### 7.7 Negative-promise tests

- Container does NOT display enquiry count, view count, click count, or any popularity metric.
- Container does NOT claim delivery guarantees, dispute resolution, or NEX-mediated protection.
- Hire action does NOT show "Pay now" / "Checkout" / "Buy" / "Add to cart" affordances anywhere in the flow.
- Chat snapshot card does NOT link to the live Shop product page.
- No surface claims "guest hiring is supported."
- No reviews, ratings, scheduling calendar, or quotation generator appear anywhere.

### 7.8 Ordinary Shop and Chat regression (verification F)

- Existing Products with `productKind = undefined/null` behave identically to pre-change:
  - Default-to-`"good"` treatment is transparent.
  - Variants still work on goods products (10-axis variant system).
  - Product editor renders goods products with no new UI noise (service-only fields hidden unless `productKind === "creatorService"`).
- Shop product listing shows service products using existing presentation; no redundant container.
- Ordinary Chat conversations (non-Hire) load without the snapshot card.
- QuoteRequest flow at `src/app/api/quotes/route.ts` unchanged; no interference from HireEnquiry loader.
- `findOrCreateConversation` behaviour unchanged for non-Hire conversations.
- Guest browsing of ordinary (non-Hire) surfaces: no new identity challenges.
- Existing `/api/claim` behaviour unchanged for non-Hire callers until the shared extension lands; after it lands, old callers continue to work (new fields are additive).

---

## 8. Final data model (consolidated)

Reproduced minimally for owner reference; full detail in §1 of `CREATOR-SERVICES-FINAL-PRESPEC.md`.

**Product extension.** `productKind?: "good" | "creatorService"` (default `"good"`). No other Product field touched.

**ProductVariant extension.** `turnaround?: string`, `description?: string`. No other variant field touched.

**HireEnquiry (new).** As §1.2 of FINAL-PRESPEC. Status enum: `{ "open", "customer_withdrawn", "creator_declined", "agreed_in_chat", "abandoned" }`. "Open" for guardrail = `{ "open", "agreed_in_chat" }`.

**FeedPostView.creator extension.** `hasPublishedServiceProducts: boolean` (server-computed). No other field touched.

**No changes to:** Message, Conversation, QuoteRequest, Session, NexUser (schema; verified recoverable-handle field is added by the create-first-onboarding workstream).

---

## 9. Remaining blockers

| ID | Item | Owner | Depends on |
|---|---|---|---|
| B-1 | Shared `/api/claim` extension (email + OTP). | create-first-onboarding workstream | OTP provider (D15) decision |
| B-2 | OTP provider selection. | Owner | Cost, reliability, Indonesia/Ireland coverage research |
| B-3 | Transactional atomicity path T1 vs T2. | Owner (D19) | Supabase migration schedule (if T2) |
| B-4 | Rate-limit final numbers (D13). | Owner | Abuse analysis + observability data |
| B-5 | Pre-publish moderation for service products (D16). | Owner | Separate decision |
| B-6 | Confirmation that Hire v1 waits for B-1. | Owner | No parallel action required |

No implementation authority flows from this reconciliation. The six blockers above must be resolved before a build authorisation can be issued.

---

## 10. What this reconciliation does NOT do

- Does not authorise any source edit, migration, commit, push, or deployment.
- Does not select an OTP provider.
- Does not activate payments.
- Does not alter the Commercial Architecture sealed register (P1/P5/P6/P7/P11 r7 untouched).
- Does not change the Hire 0% commission invariant.
- Does not claim atomic transactionality where the current storage does not support it.
- Does not propose a Supabase migration schedule — that is a separate workstream.

End of final reconciliation.
