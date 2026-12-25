# NX Create-First Onboarding — Pre-Build Audit

Read-only inventory of the existing `D:\nx` codebase, produced
2026-12-25 r1 ahead of any design work on a proposed
"create-first, register-during-publish" onboarding flow.

**Governance envelope.** This document is a research artefact.
It does not authorise source edits, migrations, commits, pushes,
deployment, payment activation, legal engagement or accounting
engagement. The audit is read-only and reports what exists today.

## 0. Why this audit

Owner proposal (2026-12-25): a guest hits the Feed, sees a
permanent Create Post button, writes a post, and only on Publish
is asked for name / email / phone, verified, given a free account
with an `NX-xxxxxx` identity, and shown a success screen with the
post URL and share actions.

Owner's strongest guard: *"inspect the existing NX Feed, posting,
authentication, account creation and Live publication paths
before changing anything. We need to establish what already works
and avoid building a second account-creation or publishing
system."*

This audit answers both halves.

## 1. Overall verdict

**Low duplication risk.** The repo already has exactly one of
each of the systems involved: one Feed renderer, one guest-first
session system, one post composer, one `/api/live/posts`
publication endpoint, one claim flow. A naive rebuild would
duplicate them; the proposed flow can instead be assembled by
extending them.

**Two load-bearing blockers for a guest-publish path:**

1. `POST /api/live/posts` rejects any session whose `state !==
   'claimed'`. Verified at `src/app/api/live/posts/route.ts:28-30`.
2. The claim endpoint `POST /api/claim` does **not** accept
   email or phone, and does **not** verify ownership. It accepts
   only displayName + slug + legal acceptance. Verified at
   `src/app/api/claim/route.ts:30-56`.

Everything else is additive extension or pure UX.

## 2. Area-by-area findings

Each sub-finding is tagged **Reusable** · **Extend** · **Missing**.

### A. Feed page — where a persistent Create Post button would live

- **Route:** `src/app/live/page.tsx` renders the Feed shell for
  both guests and claimed users. Guest-readable by design.
  → **Reusable**.
- **Tabs:** current set is `for_you | subscribing | creator_hire`
  per `src/lib/live/types.ts` + `src/lib/live/validation.ts`.
  Driven by the 2026-12-23 header seal.
  → **Reusable**.
- **Current Create affordance on Feed:** none. `FeedViewer.tsx`
  renders the scroll-snap feed, tab switcher, footer placement
  rail, comments drawer, more menu — no Create CTA.
  → **Missing** (add as a sibling element or fixed FAB).
- **Hook point:** a persistent Create button should sit in the
  page shell outside the scroll-snap container, not inside
  `PostCard` or the footer rail (which are pinned to the active
  post / page-bound footer sealed 2026-12-23).

### B. Post composer — the create-a-post UI

- **Component:** `src/components/live/PublishForm.tsx` already
  supports video / image / text with caption up to 2200 chars,
  audience selector (private / selected / contacts / public),
  media metadata inference (width, height, durationMs, posterSrc,
  background colour, mime).
  → **Reusable**.
- **Current auth requirement:** composer is rendered only on
  claimed routes today. The server-side publish call at
  `src/app/api/live/posts/route.ts:28-30` enforces `state ===
  'claimed'`, so even if the UI rendered for a guest, publish
  would fail.
  → **Extend** (defer the auth gate, or interpose a claim prompt
  between compose and publish).
- **Draft persistence:** none. React state only; page refresh
  wipes compose state.
  → **Missing** (localStorage or a server-side draft endpoint
  would be new).

### C. Post publication API

- **Endpoint:** `POST /api/live/posts` at
  `src/app/api/live/posts/route.ts`.
  - CSRF check (same-origin) line 22-25.
  - Visitor load + **claimed-only guard** lines 26-30.
  - Rate limit `live_post_create:${me.id}` 10/60s line 31-33.
  - Zod validation via `createPostSchema` line 40-43.
  - Media shape validation line 44-47.
  - `publishNow = body.publish === true` line 38.
  → **Reusable** schema + validation; **Extend** auth gate.
- **Success response:** returns the full `FeedPost` object; no
  vanity slug. Share URL is constructed client-side from
  `post.id`.
  → **Reusable** as-is.
- **Moderation:** none pre-publish. If `audience: 'public'` and
  `publish: true`, the post appears in `listPublicFeed`
  immediately.
  → **Reusable** as-is (unless owner wants a review gate; that
  is new scope).

### D. Authentication — session, sign-up, verification

- **System:** bespoke guest-first session, HMAC-signed HttpOnly
  SameSite=Lax cookies, minted in Edge middleware. No NextAuth,
  no Supabase Auth, no magic link, no password.
  Entry: `src/lib/session/session.ts` — `getOrCreateVisitor`,
  `getOrCreateVisitorWithSid`, `getVisitorOrNull`.
  → **Reusable** without modification.
- **Guest id:** `NG-######` string, assigned at first visit,
  carried in the signed cookie. The guest id is preserved across
  claim so prior conversations and drafts travel with the user.
  → **Reusable**.
- **Claim endpoint:** `POST /api/claim` at
  `src/app/api/claim/route.ts`.
  Accepted fields (lines 30-56):
  - `displayName` (string, 1-80 chars)
  - `slug` (regex `^[a-z0-9][a-z0-9-]{1,30}$`, reserved-word
    gated via `isReservedSlug`)
  - `country` (optional 2-char ISO 3166-1)
  - `about` (optional ≤ 500 chars)
  - `acceptedTerms`, `acceptedPrivacy`, versions (legal
    acceptance)
  **Not accepted:** email, phone, password.
  **Verification:** none. No email-ownership check, no phone
  OTP. Claim is immediate on valid submission.
  Idempotency: double-claim of an already-claimed visitor
  returns the existing user (lines 87-89).
  → **Reusable** but **Extend** required if owner wants
  email/phone fields added and/or ownership verified.
- **Duplicate-account protection:** slug uniqueness only
  (enforced in the store writer). There is **no email or phone
  uniqueness constraint** because those fields are not stored.
  → **Missing** if owner wants contact-based dedup.

### E. NX identity — IDs, slugs, URLs

- **Internal user id:** opaque, never exposed in URLs.
  → **Reusable**.
- **Public NEX ID on claim:** `NX-xxxxxx` format minted by
  `claimedPublicId()` in `src/lib/data/store.ts`, called from
  the claim endpoint.
  → **Reusable** — matches the owner's success-screen copy
  verbatim.
- **Link Page route:** `src/app/link/[slug]/page.tsx`
  (`feature/nx-link-page-stage-1-prep` branch). Vanity URL for
  the user's personal destination.
  → **Reusable**.
- **Post public URL:** no vanity slug today. Posts are shared as
  `/live/[postId]` using the internal post id.
  → **Reusable** as minimal; **Missing** if owner wants
  memorable per-post URLs like `/alex/posts/first-video`.
- **Share destinations:** `src/lib/share/destinations.ts` — WA,
  Facebook, Instagram (copy), TikTok (copy), email, native Web
  Share API.
  → **Reusable**.

### F. "Your post is live" success surface

- **Current flow after publish:** `PublishForm` redirects to
  `/live/{post.id}` (the post detail page). No dedicated success
  landing with URL + NX ID + share CTA grouped.
  → **Missing** (new screen or modal; builds on existing share
  destinations).
- **Shareability of the URL:** already functional because
  `/live/[postId]` is public per feed visibility rules.
  → **Reusable**.

### G. Moderation and schema separation

- **Pre-publish moderation on posts:** none. The lifecycle goes
  `draft → published` directly when `publish: true`.
  → **Missing** if owner wants a review gate (owner's
  Protection #4 says "publishing and moderation are separate").
- **Post-publish async review:** not present on posts. Only
  Sponsorship campaigns have a `pending_moderation` state in
  `src/lib/live/sponsorship/store/state-machine.ts`.
  → **Missing** for posts.
- **Schema separation — Posts, Products, Sponsorships:**
  confirmed as three isolated schemas:
  - Posts: `src/lib/live/types.ts` — `FeedPost`.
  - Products: `src/lib/types.ts` (Shop).
  - Sponsorship campaigns: `src/lib/live/sponsorship/types.ts` —
    `CampaignKind`, `CampaignStatus`.
  Post creation does not touch product or sponsorship tables.
  → **Reusable** — matches owner's Protection #5 (posts ≠
  sponsorships ≠ products).

### H. Default geography

- **Feed filter:** no country / locale / region filter on the
  public feed. `listPublicFeed` currently filters only on
  blocked creators, not-interested posts, and audience
  visibility.
  → **Reusable** (Worldwide default is the status quo).
- **User country field:** `NexUser.country` is an optional
  ISO 3166-1 alpha-2 captured during claim.
  → **Reusable**.
- **Local-country placement:** no sealed per-country placement
  on the Feed. Any local-country logic would be new scope.
  → **Missing** (would be a new workstream if required).

## 3. Owner's five protections — code-level check

| # | Protection | Verified |
|---|---|---|
| 1 | **Free account means genuinely free.** No card, no subscription on sign-up. | **Yes.** Claim endpoint has no card-capture, no subscription write. Sponsorship / Shop subscription flows live in unrelated code paths. |
| 2 | **NEX ID is identity, not password.** | **Yes.** NX-xxxxxx is a public-facing display string minted at claim; session auth is cookie-based and separate. |
| 3 | **Existing users must be recognised** across devices. | **Partial.** Session is device-scoped via cookies; cross-device recognition requires something the current claim does not store — an email or phone. The owner's proposed step 3 ("Name / Email / Contact number") is exactly what fills this gap. |
| 4 | **Publishing and moderation separate.** Don't claim live when it's queued. | **Gap.** No moderation step today; `published` means visible. If owner wants a gate, that's new code — and the success copy must only fire *after* visibility, not on button-press. |
| 5 | **Feed and NEX Live correctly connected** — real shareable URL, actual placement, Worldwide default; posts ≠ products ≠ sponsorships. | **Yes** for URL, placement, Worldwide default, schema separation. |

## 4. Change surface required by the proposed flow

Minimum work to deliver the owner's described journey, grouped
by whether the primitive exists:

### 4.1 Extend existing primitives

- **Relax the auth gate on `POST /api/live/posts`** or add a
  twinned guest-compose path that defers claim to the publish
  step. Either way the gate at
  `src/app/api/live/posts/route.ts:28-30` must change.
- **Call `/api/claim` at publish time** from the client's
  publish handler, before the posts-API call succeeds. The
  claim already preserves visitor id, so drafts and prior state
  survive.
- **Render `PublishForm` on the guest path.** Component is
  already shaped correctly; just not currently mounted outside
  claimed routes.

### 4.2 Add email / phone + verification (new code)

- **Schema extension** on `NexUser` to store a verified email
  and/or verified phone. Fields are additive; today the type
  only has optional `phone?` without a verified flag and no
  email field.
- **Verification endpoint(s).** OTP delivery (SMS / email), a
  challenge-response endpoint, and a state transition
  `pending_verification → verified`. None of this exists.
- **Duplicate-account dedup.** A unique-by-verified-email (or
  verified-phone) constraint. The owner's Protection #3 depends
  on this; without it, a repeat signup on a new device will
  mint a second account.
- **Error UX for the "we already have you" case.** Prompt to
  sign in rather than creating a duplicate.

### 4.3 Add success-screen UX (new, light)

- Dedicated post-publish landing that groups: live-post preview,
  public post URL (shareable), `NX-xxxxxx` identity with
  copy-to-clipboard, and share-sheet CTAs. All underlying
  primitives — post detail, share destinations, NX ID — already
  exist; only the composition is new.

### 4.4 Add persistent Create CTA on Feed (new, light)

- A single always-visible button in the Feed shell (fixed-
  position FAB or header action). Tap opens the composer. For
  guests, the composer renders and only the publish action
  triggers the claim prompt.

### 4.5 Deliberately NOT in scope

- Pre-publish moderation. Owner may or may not want it; the
  audit flags it as a product decision, not a prerequisite.
- Post vanity slugs (memorable per-post URLs). Not required by
  the described flow; the existing `/live/[postId]` is shareable
  and functional.
- Local-country feed placement. Owner said Worldwide is the
  default and local country is "governed separately" — no
  change in scope here.
- Any change to Shop / Sponsorship / Product schemas.

## 5. Risks to flag before design begins

- **R1 — claim timing and draft survival.** The owner's journey
  implies the user types their post, hits Publish, then fills
  name/email/phone, then verifies. If verification fails or is
  abandoned, the drafted post must not disappear. The current
  session model preserves the visitor id through claim, which
  helps; but there is no server-side draft, so a page refresh
  mid-verification is lost unless the composer saves to
  localStorage.
- **R2 — Protection #4 (no false "live" claim).** The success
  copy "Your post is LIVE!" must fire only after the publish
  API returns and (if moderation is added later) after the gate
  clears. Showing success on button-press is the current failure
  mode this audit is designed to prevent.
- **R3 — duplicate-account detection depends on verified
  contact.** The dedup check cannot run until the email or phone
  is verified; otherwise an attacker types a victim's email and
  takes over nothing but still noise-pollutes the dedup space.
  Verify first, then dedup.
- **R4 — regional / locale defaults.** Session + feed do not
  localise today. If the owner later wants country-specific
  default feed content, that is a separate workstream.
- **R5 — rate limiting interaction.** `POST /api/live/posts`
  already rate-limits by claimed user id (line 31-33). A guest-
  compose path would need an equivalent limiter keyed on the
  signed session (visitor id or sid), or spam from unclaimed
  guests becomes trivial.
- **R6 — legal acceptance versions.** The claim enforces
  `acceptedTermsVersion` / `acceptedPrivacyVersion` against
  server constants. The create-first UI must present these at
  the claim-prompt step; they cannot be skipped and cannot be
  back-dated.

## 6. Open product decisions (to be sealed before build)

None of these are sealed by this audit.

| # | Decision | Notes |
|---|---|---|
| O1 | Guest-compose: relax the auth gate on existing endpoint, or add a twinned guest-compose endpoint? | Affects API surface and backwards compatibility. |
| O2 | Email, phone, or both required at publish-time claim? | Protection #3 needs at least one durable identifier. |
| O3 | Verification channel — email link, email OTP, SMS OTP, or combination? | SMS has cost + Indonesia blocker interactions; email is cheaper + geographically neutral. |
| O4 | Pre-publish moderation — yes or no? | If yes, the success copy must gate on approval. |
| O5 | Post vanity slugs — add now or later? | Optional UX polish, not required by the described journey. |
| O6 | Draft persistence strategy — localStorage, server draft, or neither? | Risk R1. |
| O7 | Rate-limit key for guest compose. | Risk R5. |
| O8 | Dedup policy — reject duplicate email/phone outright, or offer "sign in instead"? | Protection #3 + UX. |
| O9 | Terms + Privacy versions presentation timing. | Risk R6. |

## 7. What the owner asked for, point by point

| Owner point | Audit response |
|---|---|
| Permanent Create Post button on Feed | Missing; small addition to Feed shell. No duplication risk. |
| Create → Publish → ask for name/email/phone | Composer and publish exist; email/phone capture does not. |
| Verify ownership before account exists | Verification endpoints do not exist. New code required. |
| Avoid duplicate accounts for existing users | Email/phone uniqueness constraint missing; dependent on verification. |
| "Publish Live" only confirms after actual success | Owner's Protection #4; current flow redirects on API success, which is correct, but has no dedicated success landing. |
| Success screen with post URL + NX ID + share | Primitives exist; the composition does not. |
| Free account means genuinely free | Verified — no payment surface anywhere near claim. |
| NX ID ≠ password | Verified — distinct concerns in code. |
| Posts ≠ products ≠ sponsorships | Verified in schemas. |
| Worldwide default, local placement separate | Verified — no geo filter today. |

## 8. Files cited

- `src/app/live/page.tsx`
- `src/components/live/FeedViewer.tsx`
- `src/components/live/PublishForm.tsx`
- `src/app/api/live/posts/route.ts` (lines 22-33, 40-47, 86)
- `src/app/api/claim/route.ts` (lines 22-56, 72-89)
- `src/lib/session/session.ts`
- `src/lib/data/store.ts` (`claimedPublicId`)
- `src/lib/live/store.ts` (`listPublicFeed`, `createPost`,
  `publishPost`)
- `src/lib/live/types.ts` (`FeedPost`, `FeedTab`)
- `src/lib/live/validation.ts` (`createPostSchema`)
- `src/lib/live/sponsorship/store/state-machine.ts`
- `src/lib/live/sponsorship/types.ts`
- `src/lib/types.ts` (`NexUser`)
- `src/lib/share/destinations.ts`
- `src/lib/legal/versions.ts` (`TERMS_VERSION`, `PRIVACY_VERSION`)
- `src/lib/slug/reserved.ts` (`isReservedSlug`)
- `src/lib/ratelimit.ts` (`allow`)
- `src/lib/security/same-origin.ts` (`checkSameOrigin`)
- `src/lib/ids.ts` (`internalId`)
- `src/app/link/[slug]/page.tsx`

## 9. Next step

Owner to review this inventory and seal (or hold open) the nine
decisions in §6. On seal, a design document can be drafted at
`D:/nx/docs/product/research/create-first-onboarding/DESIGN.md`
referencing the primitives inventoried here. **No implementation
authority is requested.**

End of audit.
