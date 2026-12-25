# Creator Services — Final Pre-Build Specification

**Status:** Product direction accepted. **NOT implementation authority.** Returns the research artefacts required by the owner directive "NEX Creator Services — Owner Direction and Final Pre-Build Specification" dated 2026-12-25.
**Companion to:** `CREATOR-SERVICES-RECOMMENDATION.md` (initial recommendation) and the owner-reviewed independent best-flow assessment.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Date:** 2026-12-25.
**Governance:** No source edits. No migrations. No commits. No pushes. No deployment. No payment activation. No external engagement. Awaiting separate implementation authorisation.

---

## 0. Owner-approved product direction (recap for context)

1. Approach **A** — Creator Services embedded in the Feed, referencing Shop products.
2. Container visible only when the creator has at least one published `creatorService` product.
3. Shop remains single source of truth for service descriptions, images, prices and variants.
4. Hire uses a separate persisted `HireEnquiry` record + Chat message reference. **Not** structured Chat attachments.
5. `HireEnquiry` must preserve an immutable enquiry-time snapshot.
6. Product discriminator `productKind: "good" | "creatorService"`, existing products default to `"good"`.
7. Up to three variants per service product; one, two or three is acceptable.
8. Turnaround is an optional per-variant field.
9. Primary placements: Feed post + creator profile.
10. Shop surface lists service products using existing presentation; **no third redundant container.**
11. Hire does not use Shop checkout. 0% NEX commission. No NEX custody of Hire payments.

---

## 1. Final data model

### 1.1 Extension to existing Product schema

The Product type at `src/lib/types.ts:309-424` is extended by two optional fields. Nothing in the existing schema is renamed, removed, or re-typed.

```
Product {
  // existing fields unchanged
  id: string
  // ...
  variants?: ProductVariant[]

  // NEW
  productKind?: "good" | "creatorService"   // default "good" if absent
}

ProductVariant {
  // existing fields unchanged
  id: string
  label: string
  axis?: VariantAttributeAxis      // use "package" for service variants
  value?: string
  priceMinorOverride?: number
  stockOverride?: number
  stockStatusOverride?: StockStatus
  sortOrder?: number

  // NEW
  turnaround?: string              // optional free-text, e.g. "5-7 days"
  description?: string             // optional per-variant description;
                                   // separate from the product description
}
```

Default resolution rule: a Product where `productKind` is `undefined` or `null` is treated as `"good"`. This preserves all pre-existing products unchanged.

A UI constraint — not schema constraint — enforces at most **3 variants** when `productKind === "creatorService"`. Pre-existing goods with more than 3 variants are unaffected.

### 1.2 HireEnquiry record

New persisted entity. Lives beside `QuoteRequest` as a distinct record type.

```
HireEnquiry {
  id:                     string            // internal id
  nexId:                  string            // public id, e.g. "NE-xxxxxx"
                                            // (optional; may be omitted if
                                            // never exposed externally)

  // Participants
  creatorUserId:          string            // internal NexUser id
  customerUserId:         string            // internal NexUser id
                                            // (guest or claimed; see §2)
  customerIdentityState:  "guest" | "claimed"

  // Service and variant references
  serviceProductId:       string            // Product id at enquiry time
  variantId:              string            // ProductVariant id at enquiry time

  // Immutable enquiry-time snapshot (server-captured)
  snapshot: {
    serviceTitle:         string
    serviceDescription:   string
    variantLabel:         string
    variantDescription:   string | null
    priceMinor:           number            // effective price at enquiry time
    currency:             string
    turnaround:           string | null
    productKind:          "creatorService"  // fixed; see §4.4
    capturedAt:           ISO8601
  }

  // Chat link
  conversationId:         string            // existing Conversation.id
  firstMessageId:         string            // id of the Chat message that
                                            // references this enquiry

  // Lifecycle
  status: "open" | "customer_withdrawn" | "creator_declined"
        | "agreed_in_chat" | "abandoned"    // see §4.5
  createdAt:              ISO8601
  updatedAt:              ISO8601

  // Idempotency
  clientRequestId:        string            // dedup key; see §4.6
}
```

Notes:

- `customerUserId` is the internal id of the NexUser row. If the customer is a guest, that row has `state: "guest"`. If the customer later claims, the id is preserved (verified at `src/lib/data/store.ts:1290-1346`), so the enquiry is automatically carried forward.
- The `snapshot` block is **immutable** after creation. Later edits or deletion of the Shop product or variant do not mutate the snapshot. Chat must render this snapshot block, not re-read the Product.
- `nexId` on HireEnquiry is optional and only needed if an external-facing identifier is required (e.g. support references). Not required for v1.

### 1.3 FeedPostView.creator extension

The FeedPostView.creator block at `src/lib/live/types.ts:238-257` gains one computed field:

```
creator {
  // existing unchanged
  hasPublishedServiceProducts: boolean      // NEW — server-computed
}
```

Server computes this from the creator's Shop products at feed-page build time: `true` iff the creator has at least one Product with `productKind === "creatorService"` **and** `lifecycle === "published"`. The field is a cached boolean; the client never recomputes.

Container visibility rule in PostCard and `/[slug]` profile: render Creator Services container iff `creator.hasPublishedServiceProducts === true`.

### 1.4 What is explicitly NOT in the data model

- No Hire-specific product schema. Shop product is the only catalogue.
- No reviews, ratings, review entities.
- No calendar/availability entities.
- No quotation/invoice/payment entities on the Hire path.
- No escrow/hold/release entities.
- No "paused" state on service products (deferred past v1).
- No Hire-specific Conversation subtype. Conversation at `src/lib/types.ts:496-507` is reused as-is.

---

## 2. Guest continuity recommendation

### 2.1 Honest state today (verified)

- **Guest identity mint** exists: `guestPublicId()` at `src/lib/ids.ts:11-14` returns `NG-######`. Server-side mint via `createGuestUser()` at `src/lib/data/store.ts:725-732`, triggered lazily by `session.ts:66` when a new sid appears.
- **Session cookie** `nex_sid` at `src/middleware.ts:105-111`: HttpOnly, SameSite=Lax, Secure (in production), 365-day max-age. Signed. Opaque. Not readable by client JS.
- **Guest-to-server auth**: cookie → HMAC-verified sid → Session row (`src/lib/types.ts:578-592`) → NexUser row with `state: "guest"`.
- **Conversation ownership** at `src/app/api/messages/route.ts:128` + `src/lib/data/store.ts:1395-1419`: `findOrCreateConversation(ownerUserId, visitorUserId, firstMessagePreview)`. Visitor id can be a guest NexUser id. No guest-specific branching.
- **Claim preserves history**: `claimGuest()` at `src/lib/data/store.ts:1290-1346` preserves the internal NexUser id. All conversations keyed by `visitorUserId` survive claim. Original NG- recorded as `guestLineageNexId`.
- **Return flow**: cookie-only. If cookie survives, conversations reachable. **If cookie cleared or device changes: orphaned. No recovery path exists in code today — no magic link, no email token, no handle-based re-lookup.**
- **Rate limits**: 30 new sids per 10 min per IP (`src/middleware.ts:28-45`); 5 claims per 60s per visitor (`src/app/api/claim/route.ts:101`); 30 messages / 20 first-messages per minute (`src/app/api/messages/route.ts:87-89`). **No captcha, no Turnstile.**
- **Hire routes**: still ABSENT. No `src/app/hire/`, `src/lib/hire/`, `src/app/api/hire/`.
- **Current `/api/claim` endpoint** (per prior audit `TWO-CARD-CREATE-AUDIT.md`): lacks email/phone/OTP at `src/app/api/claim/route.ts:30-56`. Claim establishes a durable NX identity (NX-xxxxxx) but without an out-of-band recovery handle.

### 2.2 Why durable guest continuity cannot be promised

A Hire enquiry is a commercial-stakes conversation. A lost conversation is more damaging than a lost casual Chat. The honest state is:

- A guest who clears cookies loses their enquiry conversation with no recovery.
- A guest who switches device cannot reach their enquiry.
- Claim preserves conversations, but the current claim path captures no recoverable handle (no email, no phone). A claimed account that clears cookies is in the same position as a guest.

Promising "you can hire as a guest" without either (a) a recoverable claim or (b) an out-of-band enquiry token would misrepresent the state.

### 2.3 Three options considered

- **G1 — Allow guest Hire with cookie-only persistence.** Reject. Cannot honestly promise durability; silent conversation loss on cookie clearance would damage trust at the highest-stakes moment.
- **G2 — Issue a per-enquiry recovery token at creation (e.g. email the customer a signed link).** Technically viable but requires: email capture at enquiry; token generation; email delivery; token-verification endpoint that binds the token to a new sid; UX for "enter the email you used" rebind. **Not available today.** Requires new infrastructure.
- **G3 — Gate Hire on claim with a recoverable handle (email or phone + OTP), i.e. require account before Hire enquiry.** Honest and minimal. The claim becomes the recovery mechanism. If the customer clears cookies, they re-authenticate via their recoverable handle and re-bind to the same NexUser id, which carries the conversation.

### 2.4 Recommended v1 flow

**Gate Hire enquiries on claim with a recoverable handle.** Specifically:

- **A guest can view the Creator Services container, expand variants, read all information.** No barrier to browsing.
- **Tapping Hire Creator triggers an identity check:**
  - If the viewer is already a claimed NexUser with a recoverable handle → proceed to §3 enquiry creation.
  - If the viewer is a guest OR a claimed NexUser without a recoverable handle → a lightweight claim/extend-claim modal appears requesting a recoverable handle (email or phone), with OTP verification. Upon verification, proceed to §3.
- **The claim/extend-claim flow preserves the viewer's existing NexUser id** (per `claimGuest` behaviour today). The guest's NG- becomes a lineage reference.
- **After claim, the enquiry is created immediately** without requiring the customer to re-tap Hire Creator. The tap that triggered the claim completes the enquiry.

Tradeoff accepted: adds one modal to the first Hire enquiry of a session. Acceptable because: (a) the customer is about to commit to a business conversation, (b) the modal is skipped on subsequent enquiries from the same session, (c) the claim creates a reliable return path.

### 2.5 What this depends on (unresolved pre-work)

- **`POST /api/claim` extension** to capture email or phone + OTP verification. Prior audit `TWO-CARD-CREATE-AUDIT.md` identified this as a load-bearing blocker for guest publish (O2, O3, O4). This same work unblocks Hire guest continuity. **Recommend coordinating Hire v1 behind this claim extension so both workstreams benefit from the single piece of infrastructure.**
- **OTP delivery channel** (email service and/or SMS provider). Not currently provisioned. Owner decision required: email-only / phone-only / both.
- **Rate-limit tightening on claim endpoint** to discourage OTP spam.

### 2.6 What this means for honest UX copy

- The Creator Services container may say "Hire Creator" to all viewers. No lie — the button is enabled for all viewers.
- The claim modal says, in plain language: "Hire enquiries need a recoverable sign-in so you can come back to your conversation later. Confirm your email or phone to continue."
- No surface promises "guest hiring" because that would misrepresent durability.

---

## 3. Enquiry creation and Chat handoff sequence

### 3.1 Server endpoints involved

- **`POST /api/hire/enquiries`** (new). Creates HireEnquiry and the first Chat message in a single transaction.
- **`POST /api/claim`** (existing, extension required per §2). Used only if the viewer lacks a recoverable handle.

### 3.2 Request shape to `POST /api/hire/enquiries`

```
{
  serviceProductId:   string
  variantId:          string
  clientRequestId:    string      // UUID generated by the client;
                                  // idempotency key (§4.6)
  initialMessage:     string      // optional; may be ""
}
```

### 3.3 Server sequence (single transaction)

1. **Auth check.** Resolve the caller's NexUser via session (`src/lib/session/session.ts`). If caller is guest or lacks a recoverable handle, return `401 claim_required` with a hint so the client can present the claim modal. Server **does not** silently create the enquiry.
2. **Idempotency check.** Look up an existing HireEnquiry with the same `(customerUserId, clientRequestId)`. If found, return it — no new record created, no new Chat message created. This prevents double-submission from retries, double-taps, or network flaps.
3. **Fetch and validate the Product.** Load Product by `serviceProductId`. Reject (`422 invalid_product`) if: missing, `lifecycle !== "published"`, `productKind !== "creatorService"`, or the product does not belong to a creator that is distinct from the customer (self-hire guard).
4. **Fetch and validate the Variant.** Find the variant on the loaded product by `variantId`. Reject (`422 invalid_variant`) if not present.
5. **Compute effective snapshot values server-side.** Do not trust client-supplied price or description. Compose:
   - `serviceTitle` ← product.name
   - `serviceDescription` ← product.description
   - `variantLabel` ← variant.label
   - `variantDescription` ← variant.description ?? null
   - `priceMinor` ← variant.priceMinorOverride ?? product.priceMinor
   - `currency` ← product.currency
   - `turnaround` ← variant.turnaround ?? null
   - `productKind` ← "creatorService" (fixed)
   - `capturedAt` ← now
6. **Open or find conversation.** Call `findOrCreateConversation(creatorUserId, customerUserId, firstMessagePreview)` where `firstMessagePreview` is a short composed string like `"Hire enquiry: {serviceTitle} — {variantLabel}"`.
7. **Insert the HireEnquiry record** with status `"open"`.
8. **Insert the first Chat message** referencing the HireEnquiry by id. The message body follows the existing Chat body contract (plain text) and contains the prose preview. The HireEnquiry reference is a separate field persisted on the message OR persisted on the enquiry (see §3.4).
9. **Commit the transaction.** If any step fails, roll back everything (enquiry not created, no orphan conversation, no orphan message).
10. **Return** `{ hireEnquiryId, conversationId, firstMessageId }`.

### 3.4 Message-to-enquiry linkage

Two shapes considered. Recommend **B**.

- **A: Add a `hireEnquiryId` column to the Message record.** Requires a change to the Message schema. Server would set `message.hireEnquiryId = hireEnquiryId` on the first message.
- **B: Store `firstMessageId` on the HireEnquiry record (already in §1.2) and derive linkage by looking up the enquiry by conversationId at Chat render time.** Zero change to Message schema. Chat load reads the conversation's HireEnquiry (if any) and renders the snapshot card above or inline with the first message. **This avoids altering the Chat schema and is consistent with the existing QuoteRequest pattern.**

### 3.5 Chat render contract

On loading a conversation, the Chat UI additionally fetches any `HireEnquiry` where `conversationId` matches. If found, the enquiry's `snapshot` block is rendered as a card at the top of the conversation or immediately before the `firstMessageId` message.

The snapshot card:
- Shows serviceTitle, variantLabel, priceMinor + currency as "Indicative", variantDescription, turnaround (if present).
- Includes an inline notice: **"Final scope and price agreed in Chat with the creator. NEX does not collect Hire payments."**
- If the underlying Product is deleted/unpublished later, the snapshot card still renders (from the HireEnquiry.snapshot) with an additional passive note: **"This service is no longer listed."**
- Never links back to the Shop Product page. The customer's reference is the snapshot, not the live product.

### 3.6 What the Customer never has to do

- Never signs into Shop checkout.
- Never enters payment details on any NEX surface.
- Never confirms a price (price is indicative in the snapshot; final is Chat).
- Never navigates to a separate Hire inbox — all Hire conversations live in the same `/inbox` surface creators already have (`src/app/inbox/page.tsx`).

---

## 4. Snapshot and duplicate-submission protections

### 4.1 Server-authoritative snapshot

The server **must** compute every snapshot field from the current published product + variant. The client-supplied body contains only identifiers and the optional initial message. A hostile or buggy client cannot cause the snapshot to be recorded with a stale or spoofed price.

### 4.2 Snapshot immutability

Once the HireEnquiry is written, its `snapshot` block is not updated by any subsequent event. Product edit → snapshot unchanged. Variant edit → snapshot unchanged. Product unpublish/delete → snapshot unchanged. Status changes may update the HireEnquiry.status field; they never touch snapshot.

### 4.3 Idempotency

- **Primary defence:** unique constraint on `(customerUserId, clientRequestId)`. A re-submitted request with the same `clientRequestId` returns the original HireEnquiry.
- **Secondary defence:** the client generates `clientRequestId` once when the customer taps Hire Creator and reuses it on retries. If the client crashes or reloads, a new `clientRequestId` would be generated; this is acceptable because the second tap is a user-initiated new intent.
- **Tertiary debounce:** the Hire Creator button disables for 2 seconds after tap, as a UX anti-double-tap measure.

### 4.4 Product-kind fix in snapshot

`snapshot.productKind` is fixed to `"creatorService"` at write time. Even if the Shop product is later converted back to `"good"` (which should be rejected if it has open HireEnquiries, see §4.7), the snapshot remains labelled as a service.

### 4.5 HireEnquiry status transitions

```
open
  ↓ customer retracts enquiry before creator replies
customer_withdrawn
  ↓ creator declines in Chat
creator_declined
  ↓ parties agree scope in Chat (soft-marker, UI-driven)
agreed_in_chat
  ↓ no activity for N days with no agreement
abandoned
```

Status transitions are primarily driven by in-Chat actions (not Shop checkout), in keeping with 0% commission and no NEX custody. `agreed_in_chat` is a soft marker set when the creator or customer taps a "mark as agreed" affordance in Chat — it does not trigger any payment. Honest copy: "This indicates to NEX that you reached agreement. NEX does not hold or process the payment."

### 4.6 Duplicate safeguards specifically against Chat/enquiry desync

The transaction in §3.3 steps 6-9 must be atomic. Partial failure modes to defend against:

- Conversation created, enquiry not persisted → orphan conversation. Mitigation: insert enquiry **before** message insert; if conversation creation succeeds but enquiry insert fails, roll back conversation creation.
- Enquiry persisted, first message not persisted → enquiry without visible Chat entry. Mitigation: within the same transaction; on failure, roll back enquiry too.
- Message persisted twice (double-submit) → covered by idempotency (§4.3).
- Enquiry persisted twice for the same intent → covered by idempotency (§4.3).

### 4.7 Product deletion + open enquiries interaction

- **Delete** is allowed with open enquiries. The snapshot preserves the data. No referential cascade.
- **Changing `productKind` from `creatorService` to `good`** while any HireEnquiry references the product: reject at the Shop editor (`409 product_has_open_hire_enquiries`). This prevents the creator from silently "converting out" of service listings while customers have open conversations.
- **Changing a variant's price** while HireEnquiry is open: allowed. Snapshot is preserved; customer's conversation shows the original price. This is the exact behaviour the snapshot is designed for.

---

## 5. Creator and customer flows (step by step)

### 5.1 Customer flow

1. Customer views a creator's Feed post or profile.
2. If `creator.hasPublishedServiceProducts === true`, Creator Services container renders under the creator identity block (or as a dedicated section on `/[slug]`).
3. Customer taps a service → variants reveal.
4. Customer selects one variant → "Hire Creator" button activates.
5. Customer taps **Hire Creator**:
   - If claimed with recoverable handle → §6 server flow runs; customer lands in Chat on the snapshot.
   - Else → claim/extend-claim modal appears (§2.4). On OTP success, server flow runs, customer lands in Chat on the snapshot.
6. Customer sends the first prose message. Creator replies in Chat. Agreement, scope, deadlines, revisions, payment arranged directly in Chat.
7. Optional: either party taps "mark as agreed" when scope is set. No payment, no NEX custody.

**Step count:** 4 taps in the happy path (service, variant, Hire, send). 5 if the claim modal appears. No navigation to Shop, cart, or checkout.

### 5.2 Creator flow — ordinary Feed post with no services

1. Open publisher.
2. Compose post (kind, media, caption, audience).
3. Publish.

**Zero service configuration. Container does not render on their posts. Clean Feed preserved.**

### 5.3 Creator flow — add first service

1. From `/me/shop`, create a new product (or edit an existing one).
2. In `ListingEditor`, set **"This is a service I offer"** toggle → `productKind = "creatorService"`.
3. Fill title, description, currency, base price.
4. Add up to 3 variants in `VariantsBuilder` using axis `"package"`: label, price override, description, optional turnaround.
5. Publish.

**The Creator Services container appears automatically on their next-rendered Feed posts and on `/[slug]` — because `creator.hasPublishedServiceProducts` flips to true server-side.**

### 5.4 Creator flow — respond to a Hire enquiry

1. Creator sees the new conversation in their existing `/inbox` surface (`src/app/inbox/page.tsx`).
2. The conversation header renders the HireEnquiry snapshot card at the top.
3. Creator replies in Chat as they would to any other conversation.
4. Agreement reached → optional "mark as agreed" affordance updates HireEnquiry.status.

No new inbox, no Hire-only queue, no separate dashboard.

---

## 6. Existing source reuse and remaining implementation work

### 6.1 Reuse (verified today)

| Capability | Source |
|---|---|
| Product + variant schema (extended by two optional fields) | `src/lib/types.ts:309-424` |
| Product editor | `src/components/products/ProductEditor.tsx`, `VariantsBuilder.tsx` |
| Edit route | `/me/shop/[id]/edit/page.tsx` |
| Creator public profile | `src/app/[slug]/page.tsx:1-127` |
| FeedPostView.creator decoupling | `src/lib/live/types.ts:238-257` |
| PostCard creator-identity slot | `src/components/live/PostCard.tsx:91-171` (sibling slot after line 152) |
| Guest identity mint | `src/lib/ids.ts:11-14`, `src/lib/data/store.ts:725-732` |
| Session cookie + sid-to-user binding | `src/middleware.ts:84-112`, `src/lib/session/session.ts:43-66` |
| Conversation create/find | `src/app/api/messages/route.ts:128`, `src/lib/data/store.ts:1395-1419` |
| Creator inbox surface (guest participants already supported) | `src/app/inbox/page.tsx:1-21`, `src/components/InboxClient.tsx:17-20, 252, 281` |
| Claim preserving conversations | `src/app/api/claim/route.ts:72-143`, `src/lib/data/store.ts:1290-1346` |
| QuoteRequest pattern (structured record + Chat message by id) | `src/app/api/quotes/route.ts` |
| Rate limit primitives | `src/middleware.ts:28-45`, `src/app/api/claim/route.ts:101`, `src/app/api/messages/route.ts:87-89` |
| Legal versions source | `src/lib/legal/versions.ts` |

### 6.2 Verified-absent (no reuse possible)

- No structured Chat attachments. `/api/messages` rejects attachment payloads at `src/app/api/messages/route.ts:54-73`.
- No Hire routes, components, lib, schema.
- No `turnaround` field on variant.
- No `productKind` discriminator on Product.
- No email/phone capture on `/api/claim` (prior audit: `src/app/api/claim/route.ts:30-56`).
- No OTP delivery service wired.
- No magic-link / email-token / guest recovery mechanism.
- No captcha / Turnstile anywhere.
- No visibility flag `creator.hasPublishedServiceProducts` on FeedPostView.creator.

### 6.3 Remaining implementation work (ordered)

1. **Prerequisite: `/api/claim` extension** to capture email or phone + OTP verification. Rate-limit tightening. OTP delivery provider selection. (Shared pre-work with create-first-onboarding blockers O2/O3/O4.)
2. Add `productKind` and optional `turnaround` fields to Product + ProductVariant.
3. Add `productKind` toggle to ListingEditor + description/turnaround fields to VariantsBuilder. Enforce ≤3 variants in UI when `productKind === "creatorService"`.
4. Compute `creator.hasPublishedServiceProducts` on FeedPostView.creator server-side.
5. CreatorServicesContainer component (used by PostCard slot + `/[slug]` profile section).
6. Slot CreatorServicesContainer into `src/components/live/PostCard.tsx` after line 152.
7. Add CreatorServices section on `/[slug]/page.tsx`.
8. HireEnquiry schema + store module (`src/lib/hire/types.ts`, `src/lib/hire/store.ts`).
9. `POST /api/hire/enquiries` endpoint implementing §3.3 transaction.
10. Chat render extension: load HireEnquiry by conversationId at Chat open, render snapshot card.
11. Optional "mark as agreed" affordance in Chat (soft status update).
12. Rate limits on `/api/hire/enquiries` (e.g. 10 per visitor per hour).
13. Validation layer: reject productKind change away from `creatorService` while open HireEnquiries exist.
14. Tests (§8).

---

## 7. Security, privacy, access-control considerations

### 7.1 Authentication

- Hire enquiry creation requires claimed identity with a recoverable handle (§2.4). Server-enforced; no client-bypass.
- Conversation access remains governed by existing Conversation ownership checks. Hire adds no new access surface.

### 7.2 Authorisation

- **Customer view of their own HireEnquiry**: by participation in the Conversation.
- **Creator view of HireEnquiries directed at them**: by participation in the Conversation.
- **No third-party view**. No admin list surface in v1.
- **No cross-creator leakage**. The HireEnquiry fetch by conversationId returns only enquiries where either participant matches the authenticated caller.

### 7.3 Input validation

- Server validates product publication state, productKind, variant presence, self-hire guard (customer id ≠ creator id).
- Server computes snapshot; never trusts client-supplied price, currency, title or description.
- Client-supplied `clientRequestId` is a UUID; server validates format and enforces uniqueness per customer.
- `initialMessage` is subject to existing Chat message validation (length, content rules).

### 7.4 Rate limits and abuse

- Enquiry creation: proposed 10 per customer per hour, 5 per customer per creator per day (adjustable). Prevents mass-spam enquiries at specific creators.
- Claim / OTP: the prerequisite claim extension must bring its own rate limits (SMS cost exposure).
- No captcha in v1 unless IP-layer abuse is observed; flagged as a monitoring item.

### 7.5 Privacy

- HireEnquiry references customer identity; it is visible only to the two Conversation participants.
- **Snapshot preserves customer-facing commercial terms, not customer PII beyond the minimum identity already in the Conversation.**
- Claim-captured handles (email or phone) are stored once at claim time and never exposed in HireEnquiry.
- Conversation content remains outside aggregation/mining per the Product Interest sealed principle ("NO chat content mined for ads").

### 7.6 Anti-impersonation

- Creator identity on the Chat snapshot is drawn from the authenticated creatorUserId, not from the HireEnquiry snapshot. A product that is later transferred (hypothetical) would not retroactively change the creator identity in Chat.

### 7.7 Legal consent

- Recoverable-handle claim captures NEX terms acceptance (versioned, timestamped) per existing claim behaviour. Hire does not introduce a separate contract between customer and NEX because NEX is not party to the Hire arrangement.
- Snapshot card inline notice ("Final scope and price agreed in Chat with the creator. NEX does not collect Hire payments.") is the honest-disclosure surface for the Hire arrangement.

---

## 8. Test plan

### 8.1 Unit tests

- `productKind` discriminator defaults correctly; serialisation round-trips.
- Variant `turnaround` field optional; absence does not break existing variant code paths.
- `creator.hasPublishedServiceProducts` derivation: false when zero service products; false when service product exists but unpublished; true when ≥1 published.
- Snapshot composition from product + variant produces the expected shape; snapshot does not mutate when product mutates.

### 8.2 Integration tests

- `POST /api/hire/enquiries` returns `401 claim_required` for a guest with no recoverable handle.
- Same request succeeds for a claimed user with recoverable handle; returns `hireEnquiryId`, `conversationId`, `firstMessageId`.
- Second call with same `clientRequestId` returns the same record (idempotent).
- Rejects when product unpublished, deleted, or productKind !== "creatorService".
- Rejects when variant does not belong to the product.
- Rejects when customer == creator (self-hire guard).
- Variant price edit AFTER enquiry does not affect the persisted snapshot.
- Product delete AFTER enquiry: snapshot still renders in Chat; HireEnquiry.status unchanged.
- ProductKind change from `creatorService` to `good` with open HireEnquiry: returns `409 product_has_open_hire_enquiries`.
- Transaction atomicity: inject a failure at message insert; assert HireEnquiry rolled back and no orphan conversation.

### 8.3 Guest continuity tests

- Guest views container + variants without being challenged.
- Guest tapping Hire Creator receives claim modal.
- OTP flow completes → enquiry created on the same NexUser id → claim preserved history.
- Guest clears cookies without claiming → new guest id on next visit → old conversation unreachable (assertion: old conversation exists but unreachable to the new guest). This is the honest state; the test documents the limitation.
- Claimed user with recoverable handle clears cookies → re-authenticates with handle → OTP → same NexUser id → conversation reachable.

### 8.4 Concurrency tests

- Two simultaneous `POST /api/hire/enquiries` with same `clientRequestId` → exactly one record created; both responses return the same id.
- Two simultaneous requests with different `clientRequestId` for the same (customer, product, variant) → two HireEnquiries, two conversations if none exists (or one conversation with two linked enquiries if findOrCreateConversation returns the same record; assert behaviour and document it).
- Rate limit asserted at the 11th enquiry per customer per hour.

### 8.5 Edit/deletion scenarios

- Variant description change mid-conversation: snapshot unchanged; Chat still shows original.
- Variant deletion mid-conversation: snapshot unchanged; Chat shows passive "This service is no longer listed" below the snapshot card.
- Product unpublish mid-conversation: snapshot unchanged; passive notice renders.
- Product deletion mid-conversation: snapshot unchanged; passive notice renders.

### 8.6 UI / E2E tests

- Container visibility: ordinary creator with no service products — no container on PostCard or `/[slug]`.
- Container visibility: creator with ≥1 published service product — container renders in both placements.
- Container does not render on Shop checkout surfaces.
- Hire Creator does not call any Shop checkout path.
- Mobile viewports 390×844 and 360×780: container, variants, Hire button, snapshot card all usable.
- Creator identity block remains above container visually; container does not obscure creator avatar/name.
- Chat loads snapshot card with correct snapshot values after product/variant edits.

### 8.7 Negative-promise tests

- Container does not display a count of enquiries, views, clicks, or any "popularity" metric. Honest-disclosure: NEX does not report those today.
- Container does not claim delivery guarantees or dispute resolution.
- Hire action never shows a "Pay now" or "Checkout" affordance.

---

## 9. BUILT / WIRED / VERIFIED / REMAINING / BLOCKED

### 9.1 BUILT (verified in `D:/nx`)

- Product + variant schema (open variant array, 10-axis variant) — `src/lib/types.ts:309-424`.
- Product editor — `src/components/products/ProductEditor.tsx`, `VariantsBuilder.tsx`, routed at `/me/shop/[id]/edit/page.tsx`.
- Creator public profile — `src/app/[slug]/page.tsx:1-127`.
- FeedPostView.creator decoupling — `src/lib/live/types.ts:238-257`.
- PostCard identity block with sibling slot capacity — `src/components/live/PostCard.tsx:91-171`.
- Guest identity mint — `src/lib/ids.ts:11-14`, `src/lib/data/store.ts:725-732`.
- Session cookie flow — `src/middleware.ts:84-112`, `src/lib/session/session.ts:43-66`.
- Conversation create/find — `src/app/api/messages/route.ts:128`, `src/lib/data/store.ts:1395-1419`.
- Creator inbox with guest participant support — `src/app/inbox/page.tsx`, `src/components/InboxClient.tsx:17-20, 252, 281`.
- Claim path preserving history — `src/app/api/claim/route.ts:72-143`, `src/lib/data/store.ts:1290-1346`.
- QuoteRequest precedent (structured record + Chat message by id) — `src/app/api/quotes/route.ts`.
- Rate limit primitives — `src/middleware.ts:28-45`, `src/app/api/claim/route.ts:101`, `src/app/api/messages/route.ts:87-89`.

### 9.2 WIRED

- Shop product publish → appears on `/[slug]` via `<PersonalDestination>`.
- POST `/api/messages` → `findOrCreateConversation` → conversation created.
- Claim flow → NexUser id preserved → conversations preserved.
- Guest with cookie returns → sid → NexUser → conversation reachable (same-browser only).

### 9.3 VERIFIED

Source-level inspection of files cited in §9.1 and §9.2. No executable tests have been run as part of this research pack; test commands for reference: `npm test` + `npx playwright test`.

### 9.4 REMAINING (ordered)

1. `/api/claim` extension — email or phone + OTP + verification.
2. OTP provider wired (email service and/or SMS).
3. `productKind` discriminator + optional `turnaround` on Product/ProductVariant.
4. ListingEditor: `productKind` toggle + variant description/turnaround fields + ≤3 variants UI constraint.
5. `creator.hasPublishedServiceProducts` server-computed on FeedPostView.creator.
6. CreatorServicesContainer component.
7. Container slot in PostCard + CreatorServices section on `/[slug]`.
8. `src/lib/hire/types.ts`, `src/lib/hire/store.ts`.
9. `POST /api/hire/enquiries` endpoint.
10. Chat load: fetch HireEnquiry by conversationId and render snapshot card.
11. Optional "mark as agreed" affordance.
12. Rate limits on `/api/hire/enquiries`.
13. ProductKind-change / product-delete guardrails against open HireEnquiries.
14. Tests per §8.

### 9.5 BLOCKED on owner seal

- **S-1. OTP channel choice.** Email / phone / both? Cost exposure on SMS is non-trivial.
- **S-2. OTP provider selection.** Specific vendor; out of scope for Claude recommendation.
- **S-3. Rate limits for Hire enquiry creation.** Proposed 10/customer/hour + 5/customer/creator/day; adjustable.
- **S-4. Honest-disclosure wording for snapshot card inline notice.** Draft: "Final scope and price agreed in Chat with the creator. NEX does not collect Hire payments." Approve / amend.
- **S-5. Variant description + turnaround editorial guideline.** Approve the published rule that variants must describe genuinely different packages and that turnaround is optional free-text.
- **S-6. Confirmation that product editor's `productKind` toggle is the single creator-facing service-mode switch** (no separate service editor).
- **S-7. Confirmation that abandoning the "paused" state is acceptable for v1.**
- **S-8. Confirmation that `/[slug]` profile Creator Services section is in v1** (vs. deferring to v1.1). Recommendation: include.
- **S-9. Confirmation that a creator cannot change a product from `creatorService` back to `good` while HireEnquiries are open** (returns `409`). Recommendation: approve as proposed.
- **S-10. Confirmation that no Shop third container is built** (per owner direction).
- **S-11. Coordination with create-first-onboarding O2/O3/O4** — the claim extension is a shared dependency. Decide which workstream owns the implementation of the claim extension and whether Hire v1 waits for that work.

---

## 10. What this document does NOT do

- Does not authorise implementation. No build may begin on this basis.
- Does not alter the sealed Commercial Architecture register (P1/P5/P6/P7/P11 remain as sealed).
- Does not change the Live Sponsorship r7 Evidence Return pack.
- Does not propose any payment capability or path through NEX for Hire. 0% NEX commission is a permanent invariant.
- Does not promise guest Hire with durable continuity. Claim with recoverable handle is the only honest v1 path.
- Does not introduce reviews, calendars, automated quotes, escrow, invoice generation, or paused-service state.

End of final pre-build specification.
