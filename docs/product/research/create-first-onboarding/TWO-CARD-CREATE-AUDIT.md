# Two-Card Create Panel — Pre-Build Audit

Companion to `AUDIT.md` in this folder.
Authored 2026-12-25 r1 after owner directive on the Feed Create button
and the two-card panel architecture.

**Governance envelope.** Read-only research. No source edits, no
migrations, no commits, no pushes, no deployment. No implementation
authority requested or assumed.

## 0. What this audit covers

The owner proposed, 2026-12-25:

- One permanent **Create** button on the right side of the Feed.
- Button opens a compact selection panel with **two cards**:
  1. **Post to Live Feed** — publish content for people to discover,
     follow and share.
  2. **Offer Creator Services** — advertise services that people can
     discover and hire directly.
- Both workflows share the same media uploader and creator profile
  where practical, but produce **different records and follow
  different rules**.
- **Hire remains 0 % NEX commission** (sealed invariant from spec
  §A.1 #7).
- First-time-creator registration path is identical for both cards:
  guest composes → chooses Publish → NEX collects name + email +
  phone → verifies → creates free account → publishes → confirmation
  shows NX-xxxxxx and the relevant public URL. Confirmation must
  distinguish a published Feed post from a published Hire service.

The prior audit (`AUDIT.md` in this folder) covered the Feed-Post
side only. This companion covers:

- The Hire / Creator Services side.
- Shared media uploader status.
- The Create-button affordance on the Feed.
- Duplication risks between the two cards.
- Reuse matrix and new-code list for both cards together.

## 1. Headline finding

**Hire / Creator Services exists in D:/nx today as PARTIAL stub, not as a working surface.**

Infrastructure recognises the tab, but the backend returns `supported: false` and there is no data store, no composer, no detail page, no listing schema, no enquiry flow. The two-card Create panel is therefore **low duplication risk** for the Post side (one of each primitive already exists) and **mostly-greenfield for the Hire side**, with the critical constraint that the Hire side must *reuse* the Post side's session / claim / media / rate-limit / legal primitives rather than build parallel versions.

## 2. Hire / Creator Services surface — what is there, what is not

### 2.1 Stubbed tab infrastructure (exists)

- `FeedTab` type enumerates `'creator_hire'` at `src/lib/live/types.ts:234`.
- `FeedTabs.tsx` renders the For You · Subscribing · Creator Hire
  tab trio. The Creator Hire tab is **dimmed-until-supported** per
  the 2026-12-23 owner seal.
- Feed API `src/app/api/live/feed/route.ts:54–59` explicitly returns
  `{ ok: true, items: [], supported: false }` for the
  `creator_hire` tab pending real backend.

### 2.2 Routes, components, lib, API — do not exist

A `src/app/`, `src/components/`, `src/lib/` and `src/app/api/`
sweep for `hire`, `services`, `creator-service`, `service-listing`,
`offering` returned **zero results**. There is no:

- `/hire/*` route
- `/creator-services/*` route
- `src/components/hire/*` directory
- `src/lib/hire/*` module
- `src/app/api/hire/*` endpoint
- `ServiceListing` / `CreatorService` / `Offering` / `HireProfile`
  type anywhere

### 2.3 Hire-adjacent fields on `NexUser` — do not exist

- No `availableForHire` boolean.
- No `offeredServices` array.
- No `hireRate` / `hireAvailability` structure.

### 2.4 Commercial constraints — not yet encoded

- `src/lib/server/stripe.ts` wires Stripe test-mode only, for Shop /
  Sponsorship paths.
- No payment, escrow, invoicing or booking path for Hire.
- 0 % NEX Hire commission exists as a product directive
  (spec §A.1 invariant #7), **not** as a code-level guard.

## 3. Create button + launcher affordance on the Feed — does not exist

- `src/components/live/FeedViewer.tsx` renders tab header, feed,
  comments drawer, more menu, footer placement rail — **no Create
  CTA** of any kind.
- Today the only path to compose is the full-page form at
  `src/app/live/publish/page.tsx`, which is claimed-gated and
  redirects guests to `/claim`.
- Modal / sheet patterns exist elsewhere in the repo (for example
  `src/components/status/banner/BannerPublishModal.tsx`) that could
  be reused as the two-card panel's visual pattern. **No two-card
  dual-purpose modal exists today.**

## 4. Shared media uploader — sketched, not wired

- `src/components/live/PublishForm.tsx:69` POSTs media to
  `/api/upload/live-media` via FormData.
- **The endpoint is not implemented.** Glob under
  `src/app/api/upload/` returns nothing. PublishForm shows an owner-
  visible fallback string: *"Media upload endpoint is not wired on
  this install. Owner action required."*
- Media metadata (width, height, durationMs) is inferred
  client-side from the File object before upload. The pattern is
  portable to a Hire composer.
- **No portfolio / gallery / multi-upload component exists.**

## 5. Creator profile — what each card can read

From the prior audit plus this audit, verified in
`src/lib/types.ts` for `NexUser`:

**Public fields renderable on both cards:**
- `displayName` (required at claim).
- `slug` (optional; reserved-word gated, unique).
- `profileImage` (optional).
- `about` (optional, ≤500 chars).
- `country` (optional ISO-2).
- `location` (optional city granularity, enabled flag).
- `occupation` (optional, ~60 char soft cap).
- `tagline` (optional, ~60 char soft cap).
- `wordmark` (optional).
- `socials` (optional).

**Claim-only identity fields:**
- `phone` (optional raw digits; no country dial code; matched to
  `country` at render).
- `nexId` (public NX-xxxxxx or slug).
- `state` ∈ `{ guest, claimed, deleted }`.

**Prefs that currently exist:**
- `shopEnabled`, `statusEnabled`, `acceptsEnquiries`,
  `profileVisibility` ∈ `{ public, contacts, hidden }`.

**Hire-specific prefs that do NOT exist** and would need to be
added if the Hire card is implemented:
- Opt-in to being visible in Hire discovery.
- Capability / service-category registration.
- Availability flag.

A public profile page per creator does not exist today; the Link
Page at `src/app/link/[slug]/page.tsx` is the closest public
surface (branded link destination, not a full profile).

## 6. Hire-adjacent commercial scaffolding

- **NEX Chat** — no dedicated Chat surface exists. The Shop flow
  uses a Conversation system
  (`src/lib/types.ts:496+`). It is adaptable but not Hire-specific.
- **Quote Request / enquiry snapshot** — Shop B2B has a structured
  quote-request pattern at `src/lib/types.ts:449–494`. It is a
  reference model for a future Hire enquiry capture, not a
  reusable artefact.
- **Sponsorship `enquiries` metric** at
  `src/lib/live/sponsorship/types.ts:95` counts Shop enquiries
  opened from a sponsored post. It is the signal-side only, not a
  Hire enquiry primitive.
- **No bookings, escrow, or Hire-payment path anywhere in the
  repo.** This matches the 0 % commission directive; there should
  be no money through NEX Chat on Hire, and the code confirms
  that today.

## 7. The two-card architecture — reuse matrix

| Primitive | Location today | Card 1 Post | Card 2 Hire | Must be shared? | Duplication risk if split |
|---|---|---|---|---|---|
| Guest-first session | `src/lib/session/session.ts` | ✓ | ✓ | **YES** | High (two auth systems) |
| `/api/claim` endpoint | `src/app/api/claim/route.ts` | ✓ (defer-to-publish) | ✓ (defer-to-publish) | **YES** | High (two account surfaces) |
| `NexUser` identity | `src/lib/types.ts` + `src/lib/data/store.ts` | ✓ (read + populate) | ✓ (read + populate) | **YES** | High (two profiles per creator) |
| NX-xxxxxx mint | `claimedPublicId()` in `src/lib/data/store.ts` | ✓ | ✓ | **YES** | High (two public ids per creator) |
| `/api/upload/live-media` | sketched, not wired | ✓ | ✓ | **YES** | Medium (two uploaders) |
| Legal version snapshot | `src/lib/legal/versions.ts` | ✓ | ✓ | **YES** | Medium (version drift) |
| Reserved slug list | `src/lib/slug/reserved.ts` | n/a (no post slug) | ✓ if Hire uses slugs | YES if slugs used | Low |
| Same-origin CSRF | `src/lib/security/same-origin.ts` | ✓ | ✓ | YES (per endpoint) | Low (copy-in is fine) |
| Internal id generator | `src/lib/ids.ts` | ✓ (post id) | ✓ (listing id) | YES (same helper, separate id spaces) | Low |
| Rate limiter | `src/lib/ratelimit.ts` | `live_post_create:${id}` | new `hire_listing_create:${id}` | YES (primitive); NO (bucket) | Low |
| Share destinations | `src/lib/share/destinations.ts` | ✓ | ✓ likely | YES | Low |
| Feed-tab infrastructure | `src/lib/live/types.ts` + `src/components/live/FeedTabs.tsx` | n/a | ✓ (the `creator_hire` tab) | n/a | Low (already in place) |

**Must be separate (schema isolation, not reuse):**

| Concern | Post | Hire |
|---|---|---|
| Record schema | `FeedPost` in `src/lib/live/types.ts` | new `ServiceListing` in new `src/lib/hire/types.ts` |
| Persistence | `src/lib/live/store.ts` (posts-only) | new `src/lib/hire/store.ts` |
| Validation | `createPostSchema` in `src/lib/live/validation.ts` | new `createServiceListingSchema` |
| Create endpoint | `POST /api/live/posts` | new `POST /api/hire/listings` |
| Detail URL | `/live/[postId]` style | new `/hire/[listingId]` style (see §9 URL-collision check) |
| Rate-limit key | `live_post_create:${id}` | `hire_listing_create:${id}` |
| Commercial rules | Sponsorship-eligible under separate rate card | 0 % NEX commission; no NEX money path |

## 8. Guest-first publish blockers — side by side

### 8.1 Post card blockers (confirmed, from prior audit)

- **B-P1.** `POST /api/live/posts` rejects non-claimed sessions at
  `src/app/api/live/posts/route.ts:28–30`.
- **B-P2.** `POST /api/claim` lacks `email`, `phone`, and OTP
  verification state machine
  (`src/app/api/claim/route.ts:30–56`).
- **B-P3.** `/api/upload/live-media` not implemented.

### 8.2 Hire card blockers (new)

- **B-H1.** No `POST /api/hire/listings` endpoint exists. Whichever
  gate pattern is adopted (claim-first vs defer-to-publish) must
  mirror the Post card for consistency.
- **B-H2.** No `ServiceListing` schema or validator exists;
  Hire-specific field set is unsealed (see §10 open decisions).
- **B-H3.** No persistence layer. A new
  `src/lib/hire/store.ts` is needed.
- **B-H4.** `creator_hire` feed tab currently returns
  `supported: false`; a listing query must exist before the tab
  renders results.
- **B-H5.** No opt-in flag on `NexUser` for being visible in Hire.
- **B-H6.** No service-listing detail page.

### 8.3 Shared blockers (both cards)

- `/api/claim` extended with `email` + `phone` + verification state.
  Without this, no cross-device recognition of either kind of
  creator; same blocker as single-flow audit.
- `/api/upload/live-media` must be wired; both cards upload through
  it.
- First-run confirmation UX must distinguish *Feed post published*
  vs *service listing published* — a shared success component
  with two render modes, not two implementations.

## 9. Duplication risks the Create panel must avoid

1. **Two media uploaders.** Must not happen; both cards call the
   same `/api/upload/live-media`.
2. **Two creator profiles.** Must not happen; both cards read /
   write the same `NexUser`.
3. **Two composers.** Avoided by shared primitives, not shared
   component. `PublishForm.tsx` and a new `HireForm.tsx` should
   both import the shared uploader hook, shared legal-acceptance
   snippet, and shared claim prompt — body of the form differs.
4. **URL collision.** Post URLs today are `/live/[postId]`. Hire
   listings should land under a different namespace, e.g.
   `/hire/[listingId]` or `/creators/[slug]/services/[id]`.
   Shop product URLs are already isolated. No collision today;
   must be preserved when Hire lands.
5. **Two success screens.** Should be one component, two modes.
   Shared: NX-xxxxxx line, share destinations list. Differs: the
   public URL copy and share-CTA wording.
6. **Two claim gates.** Must be exactly one — either claim-first,
   or defer-to-publish — and apply uniformly to both cards.

## 10. Open decisions and risks the Create panel surfaces

### 10.1 Open decisions (bundled for owner seal)

| ID | Decision | Depends on |
|---|---|---|
| C1 | Modal pattern — side-by-side cards on desktop + tabs on mobile, vs sequential chooser, vs tabs within modal | Visual design |
| C2 | Claim timing — claim-first or defer-to-publish, uniform for both cards | Prior-audit O1 |
| C3 | Hire opt-in — is being discoverable in Hire a *flag on NexUser* or a *separate HireProfile record created on first listing publish*? | Hire schema |
| C4 | Hire listing URL structure — `/hire/[id]` or `/creators/[slug]/services/[id]` | Routing |
| C5 | Portfolio support — single image or multi-image gallery in a listing | Uploader scope |
| C6 | Hire enquiry UX — chat-based (extend Chat) or structured booking-request object (extend Quote Request) | Chat scope |
| C7 | Create-button placement — fixed right-side vertical rail affordance (owner's description) vs bottom-right FAB vs header right-slot | Mobile viewport constraints |
| C8 | Confirmation screen — one shared component with two render modes vs two separate screens | Shared code-smell check |
| C9 | Does Hire require a creator-services category taxonomy at listing create time, or free-text initially? | Hire discovery |

### 10.2 Risks

- **R1.** If Hire composer is implemented before the shared media
  uploader is wired, it will likely re-sketch its own uploader —
  propagating the duplication the two-card approach exists to
  prevent. Order of work matters: `/api/upload/live-media` first.
- **R2.** If claim-first is chosen only for one card and
  defer-to-publish for the other, the Create panel presents an
  inconsistent registration journey — directly against the owner's
  "first-time creator journey" step list.
- **R3.** If `NexUser` is augmented with Hire fields without a
  schema review, the single identity record can become unwieldy
  and the alternative (separate `HireProfile` record keyed on
  `nexId`) is harder to retrofit later.
- **R4.** If Hire listings surface in the `creator_hire` feed tab
  before the Product Interest / suppression system (per prior
  2026-12-23 memory) is extended to cover Hire enquiries, the Feed
  may re-advertise services the viewer has already enquired about.
- **R5.** Rate-limit buckets must be separated per-card; a shared
  bucket risks one card's spam-prevention throttling the other
  card's legitimate traffic.
- **R6.** Confirmation copy must not misrepresent what was
  published. A Feed post confirmation that says "service listing
  live" (or vice versa) is a correctness and trust risk.

## 11. What the Create button plus two cards would reuse — concrete

If the owner approves a design pass next:

**Card 1 "Post to Live Feed" — all reuse, one gap fix.**
- Reuses: session, claim, NexUser, `/api/upload/live-media`
  (once wired), legal versions, rate limiter, same-origin check,
  share destinations, Feed listing, Link Page.
- New: nothing for the card itself beyond the Create button
  launcher. The composer is `PublishForm.tsx` (already built).
- Blockers to publish-as-guest: B-P1, B-P2, B-P3 (as above).

**Card 2 "Offer Creator Services" — reuse the shared primitives, add the Hire module.**
- Reuses: session, claim, NexUser, `/api/upload/live-media` (once
  wired), legal versions, rate limiter, same-origin check, share
  destinations, feed-tab plumbing (`creator_hire` tab already
  declared).
- New: `HireForm.tsx`, `src/lib/hire/types.ts`,
  `src/lib/hire/validation.ts`, `src/lib/hire/store.ts`,
  `POST /api/hire/listings`, service-listing detail route, Hire
  feed query to flip `supported: true`, opt-in surface on the
  creator account (C3 decides shape).
- Blockers to publish-as-guest: B-H1 through B-H6 + the shared
  claim blocker.

## 12. Governance

Pure read-only inventory. NO source edits, NO migrations, NO
commits, NO pushes, NO deployment, NO payment activation, NO
implementation authority. The next step after this audit, if the
owner approves, is a DESIGN document at the same path that:

- Seals C1–C9 (or holds them open with written reasons).
- Specifies the file-by-file module layout for the Hire module.
- Draws the state machine for the two-card panel +
  defer-to-publish claim path.
- References the prior `AUDIT.md` for the Post-side primitives.

No build until a design is sealed.

## 13. Files cited (verified in this audit)

- `src/components/live/FeedTabs.tsx` (Creator Hire tab, lines 20–36)
- `src/components/live/FeedViewer.tsx` (no Create CTA)
- `src/components/live/PublishForm.tsx` (upload call at line 69,
  fallback copy at line 71)
- `src/app/api/live/feed/route.ts` (`supported: false` branch at
  lines 54–59)
- `src/app/api/live/posts/route.ts` (claim gate, lines 28–30)
- `src/app/api/claim/route.ts` (claim schema lines 30–56)
- `src/app/live/publish/page.tsx` (current full-page composer path)
- `src/components/status/banner/BannerPublishModal.tsx` (modal
  pattern reference)
- `src/lib/live/types.ts` (`FeedTab` with `creator_hire` at line
  234)
- `src/lib/live/sponsorship/types.ts` (enquiry metric, line 95)
- `src/lib/types.ts` (`NexUser`; `Product`; Quote Request lines
  449–494; Conversation lines 496+)
- `src/lib/server/stripe.ts` (Stripe is Shop/Sponsorship only)
- `src/lib/session/session.ts`
- `src/lib/data/store.ts` (`claimedPublicId()`)
- `src/lib/legal/versions.ts`
- `src/lib/slug/reserved.ts`
- `src/lib/ratelimit.ts`
- `src/lib/security/same-origin.ts`
- `src/lib/ids.ts`
- `src/lib/share/destinations.ts`
- `src/app/link/[slug]/page.tsx`

**Non-existent files (gaps confirmed by Glob):**

- `src/app/api/upload/live-media/*` (sketched; endpoint missing)
- `src/lib/hire/*` (module missing)
- `src/app/hire/*` (routes missing)
- `src/components/hire/*` (components missing)
- `src/app/api/hire/*` (endpoints missing)
- `ServiceListing`, `HireProfile`, `CreatorService` types (missing)
- Public creator profile page `/creator/[slug]/*` or `/u/[slug]/*`
  (missing)

End of audit.
