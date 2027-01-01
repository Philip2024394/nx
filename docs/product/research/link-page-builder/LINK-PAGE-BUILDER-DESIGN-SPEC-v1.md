# NX Link Page Builder — Design Specification v1

**Status:** Design direction. **NOT implementation authority.** Produced under owner directive dated 2026-12-30 authorising specification work only.
**Repo:** `D:\nx` (canonical `Philip2024394/nx.git`).
**Date:** 2026-12-30.
**Scope:** The Link Page **builder** surface (`/me/link-page`). The published Link Page surface (`/link/[slug]`) and `/link-page/sample*` dev mocks are referenced but not re-specified.
**Governance:** No `src/**` edits. No migrations. No API changes. No DB access. No commits. No deploys. No commercial entitlement changes. Sample-2 preserved as visual reference. Launch 1 untouched.

---

## 0 · Related doctrines

This spec is written to be consistent with the following owner-sealed doctrines. Any clause here that appears to conflict with these is a drafting error — the doctrine wins.

| Doctrine | Summary | Applied where |
|---|---|---|
| `project_nx_link_page_builder_layout_doctrine` (2026-12-30) | Mobile-first phone preview + drawers/sheets. Desktop three-column (L/C/R) with both rails collapsible. Builder ≠ published page. | §§ 3, 5, 6, 11 |
| `project_nx_link_page_shop_separation_doctrine` (2026-12-30) | Link-Page Shop ≠ NEX Shop. Path (B) — picker over NEX Shop products — works today. Path (A) — independent Link-Page-only products — NOT built; requires owner authorisation. | § 8 |
| `project_nx_link_page_priority_launch` (2026-12-23) | Priority NX product; three-stage delivery; nexapp.id canonical; NX and NEX are distinct products. | § 1 |
| `project_nex_create_first_claim_at_publish` | Guests can edit; identity is gated at publish. | §§ 10, 12 |
| `feedback_nx_mobile_frame_desktop` | NX screens on desktop render inside a phone frame when they ARE a phone surface. (The *published page* is a phone surface; the *builder* is NOT — see § 5.) | § 5 |
| `project_nx_finish_launch_mode` | FINISH-AND-LAUNCH mode controls nexapp.id launch; one consolidated register. | § 1 |
| `feedback_defaulted_policy_not_approved` | Never default commercial-policy stances. | § 21 |
| `feedback_capability_classification` | Code presence ≠ verified capability. Tag every item Existing / Proposed. | § 4, § 7 and throughout |
| `project_nx_link_page_v52_milestone` + `feedback_nx_link_page_verification_rule` (SUPERSEDED) | Link Page implementation changes now authorised in principle; still require per-task authorisation. | § 22 closure |

---

## 1 · Why this spec exists

The Link Page is a priority NX product. A design-complete sample-2 preview was built, assessed, and sealed as a visual reference. An editor already exists at `/me/link-page`, but it predates the mobile-first + three-column workspace doctrine. Before any `src/**` builder work begins, the owner has required one evidence-backed specification that:

- Defines the builder as a product surface distinct from the published page.
- Assigns every control to the correct mobile drawer / sheet or desktop rail.
- Preserves the independent Link-Page mini-shop architecture as a separate workstream.
- States measurable acceptance criteria.
- Flags every unresolved owner decision.

This document is that specification.

---

## 2 · Verified state today (read-only recon output)

Two parallel read-only recon passes were performed against `D:\nx` before this draft. The findings are reflected throughout and summarised here.

### 2.1 Editor today — `/me/link-page`

Source: `src/app/me/link-page/page.tsx`, `src/components/link-page/LinkPageEditor.tsx`, API routes under `src/app/api/link-page/**`.

- **Shell:** Server RSC resolves session (guest or claimed), ensures a draft Link Page via `getOrCreateLinkPage()`, hydrates tier via `loadLinkPageTierForOwner()`, loads background catalogue + owner's published Shop products, and mounts a client editor.
- **Panels today:** six accordion/tab panels — Design · Backgrounds · Profile · Links · Location · Advanced.
- **Preview:** iPhone-framed live preview sharing `LinkPageView` with the published page. Updates optimistically on every edit.
- **State:** client `useState` with a `pendingWrites` counter + monotonic `lastClientSeq` for stale-write detection.
- **Save flow:** PATCH `/api/link-page` with partial patches + `clientSeq`. 409 on stale write echoes current server page. 30 patches/min, 10 publishes/min, 6 background uploads/5min.
- **Publish flow:** POST `/api/link-page/publish` (requires claimed identity + slug) and POST `/api/link-page/unpublish`.
- **Undo/redo:** **Not implemented.**
- **Background storage:** ephemeral in-process adapter (`getDefaultUploadAdapter()`); Supabase wiring exists for library but not for owner uploads yet.
- **Entitlement gates:** per-tier catalogues enforced client-side AND server-side via `is*Allowed()` and `resolve*()` collapse functions.

### 2.2 Reusable UI primitives

Source: `src/lib/link-page/**`, `src/components/link-page/**`.

- **Theme system:** `src/lib/link-page/themes.ts` — sealed catalogue (`LinkPageThemeDefinition`), `applyPageDesignOverrides()`, `isThemeAllowed()`, `DEFAULT_DESIGN`.
- **Button palette:** `src/lib/link-page/button-palette.ts` — 14 colours × 4 chrome variants, 4 effects (flat / raised / deep / glow), brightness shade [−50..+50], 7 animations. Compose helper `composeButtonChromeClass()`.
- **Layouts:** `src/lib/link-page/layouts.ts` — six layouts (stack, pill, compact, icon-grid, card-grid, living-glass). `cardShapeClass()`, `resolveLinkLayout()`.
- **Backgrounds:** `src/lib/link-page/backgrounds/{types,resolve,catalogue}.ts` + uploads subtree. Discriminated union (none / library / upload / color / video-upload), contrast resolver, Pro-gated video.
- **Products:** `src/lib/link-page/products-shared.ts` (snapshot type, `formatProductPrice`, `PRODUCT_SHOWCASE_MAX=24`), `src/lib/link-page/products.ts` (server resolver over `listProductsByShop()`).
- **Sections:** Featured link (`featured.ts`), contact actions, booking, testimonials, gallery, enquiry form, ecosystem badges (`ecosystem.ts`), social footer, hero media, logo media, location view (`location.ts`, Business+).
- **Validation:** `src/lib/link-page/validation.ts` — `ValidationResult<T>` pattern, URL scheme guard, length caps, enum whitelists. Max 50 links; URL max 2048; title 80; intro 160; description 800; location 60; testimonial 400; gallery caption 160.
- **Public renderer:** `src/components/link-page/LinkPageView.tsx`. Analytics beacons. Entitlement collapse via the `resolve*ForPublic()` family.
- **Shared primitives:** `GlassPanel` + glass tokens (`src/components/link-page/glass/**`), `SocialGlyph` (`src/components/link-page/SocialIcons.tsx`), `getLinkPageCanonicalOrigin()`.

### 2.3 Independent mini-shop status

Per `project_nx_link_page_shop_separation_doctrine` and confirmed by recon on 2026-12-30: no `link_page_product` table, no `source:'link_page'` discriminator, no Link-Page-scoped product CRUD, no Link-Page-scoped orders. The editor's "product showcase" is a *picker* over the owner's already-published NEX Shop products. Sample-2 is a static catalogue mock, not a real product system.

---

## 3 · Scope

### 3.1 In scope
- The design and interaction specification for the Link Page **builder** surface at `/me/link-page`.
- Assignment of every current and proposed builder control to a mobile drawer/sheet, a desktop rail column, and a Link Page document field.
- The preview-to-published parity contract.
- Builder-scoped history (undo/redo), draft/save/publish behaviour, and recovery states.
- A reuse map for existing NX components and services.
- Identification of missing capabilities and architectural dependencies.

### 3.2 Out of scope
- Published Link Page design (`/link/[slug]`).
- Sample-2 dev mock — closed as visual reference.
- Database migrations, API shape changes, Supabase provisioning, Stripe/Midtrans wiring.
- Launch 1 scope and timing.
- Independent Link-Page product backend (Path A of the separation doctrine) — spec records its shape at the builder-surface level only; the backend is a separate workstream.

### 3.3 Non-goals
- Not a brand/visual design doc for the builder chrome itself (that's a style pass, downstream of this).
- Not an engineering task plan. (A build plan is produced only after this spec is owner-approved.)
- Not a change to commercial entitlement tiers.

---

## 4 · Key terms

| Term | Meaning |
|---|---|
| **Builder** | The owner-facing editing surface at `/me/link-page`. Has chrome, rails, drawers, history, preview. |
| **Published page** | The visitor-facing surface at `/link/[slug]`. No chrome, no edit affordances. |
| **Preview** | The in-builder live rendering of the current draft, using the same renderer as the published page. |
| **Document / page record** | The `LinkPage` TypeScript record — single source of truth for everything the builder edits. |
| **Draft** | A `LinkPage` record with `published=false` or where the current record diverges from `publishedSlug` snapshot. |
| **Published snapshot** | The most-recent public version of the Link Page. |
| **Section** | A top-level content block on the page (Header, Hero, Links, Products, etc.). |
| **Control** | A single editing affordance (a field, a toggle, a picker). |
| **Rail** | A desktop column (left or right). |
| **Sheet** | A mobile bottom sheet. |
| **Drawer** | A mobile edge-anchored drawer (used for small editors; the primary pattern is bottom sheet). |
| **Rail-equivalent** | On mobile, the set of sheets that replaces a desktop rail. |

---

## 5 · Builder as a distinct surface

### 5.1 Core distinction
- The **published page** IS a phone-shaped surface and renders inside a `PhoneFrame` on desktop (per `feedback_nx_mobile_frame_desktop`).
- The **builder** is NOT a phone surface — it is a professional editor with a phone-shaped **preview inside** it.
- The builder therefore uses the full desktop viewport, with the phone-framed preview placed in the centre column.

### 5.2 Boundary rules
- The builder never adopts chassis `PhoneFrame` at the page level on desktop.
- The published page never adopts builder chrome.
- Mobile builder uses the full viewport for the preview; editing surfaces rise from the bottom and never become permanent chrome.

### 5.3 Why WYSIWYG is mandatory
- The preview mounts the same renderer (`LinkPageView`) as the published page with the same entitlement collapse functions.
- Any divergence between builder preview and published page is a defect.
- See § 13 for the parity contract.

---

## 6 · Builder screen structure

### 6.1 Desktop — three-column workspace

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│  Top bar  —  logo · page name + edit · save status · [Undo] [Redo] · [Preview/Edit]│
│                                      · [Publish ▾]                                 │
├──────────────┬─────────────────────────────────────────────────┬───────────────────┤
│              │                                                 │                   │
│   LEFT       │              CENTRE                             │     RIGHT         │
│   RAIL       │           ┌─────────────────┐                   │     RAIL          │
│              │           │                 │                   │                   │
│   Structure  │           │   Phone-framed  │                   │   Design          │
│   Content    │           │   live preview  │                   │   controls        │
│              │           │                 │                   │                   │
│   • Header   │           │   (390 × 844    │                   │   • Theme         │
│   • Hero     │           │    viewport,    │                   │   • Backgrounds   │
│   • Contact  │           │    scrollable   │                   │   • Typography    │
│   • Booking  │           │    internally)  │                   │   • Colours       │
│   • Links    │           │                 │                   │   • Buttons       │
│   • Featured │           │                 │                   │   • Animation     │
│   • Products │           │                 │                   │   • Spacing       │
│   • Testi…   │           │                 │                   │   • Component     │
│   • Gallery  │           │                 │                   │     styling       │
│   • Enquiry  │           │                 │                   │                   │
│   • Location │           │                 │                   │                   │
│   • Eco      │           │                 │                   │                   │
│   • Social   │           │                 │                   │                   │
│              │           └─────────────────┘                   │                   │
│  [◁ collapse]│                                                 │  [collapse ▷]    │
└──────────────┴─────────────────────────────────────────────────┴───────────────────┘
```

#### 6.1.1 Column dimensions
- Left rail: default 320 px wide. Collapses to a 48 px icon rail with tooltips.
- Right rail: default 360 px wide. Collapses to a 48 px icon rail with tooltips.
- Centre: fills remaining width. Minimum 480 px of horizontal space before the preview starts scaling down.
- Top bar: 56 px tall.
- Fluid above 1440 px: additional width goes to the centre column, rails stay fixed.

#### 6.1.2 Independent collapse behaviour
- Left and right rails each have their own collapse toggle; state persisted per-user.
- Collapsed rails show an icon rail (one icon per section) that opens a floating popover on click.
- A keyboard shortcut (`[` collapses left, `]` collapses right) is provided for fast preview inspection.
- Default on first visit: both rails expanded.

#### 6.1.3 Centre column behaviour
- The preview is centred horizontally; the phone frame stays at a comfortable zoom (default 100 %).
- A zoom control (`−` / `100 %` / `+`) sits under the preview with presets 75 / 100 / 125 / 150.
- Below the preview: a device selector (iPhone 15 Pro · Pixel 8 · iPhone SE · Tablet portrait) that only changes the preview chrome — the document is unchanged.
- Above the preview: a tab selector (Desktop preview · Mobile preview) for viewing how the *published page* renders on wide viewports (relevant for Living Glass + hero sections).

### 6.2 Mobile — full-bleed preview + sheets

```
┌─────────────────────────────┐
│ Top app bar                 │
│  Nex · page name · [⋯]      │
├─────────────────────────────┤
│                             │
│                             │
│                             │
│     Full-bleed live         │
│     preview of the          │
│     Link Page draft         │
│                             │
│     (fills viewport         │
│      minus top bar and      │
│      bottom bar)            │
│                             │
│                             │
│                             │
├─────────────────────────────┤
│ Bottom bar                  │
│ [Content] [Design] [Publish]│
└─────────────────────────────┘
```

#### 6.2.1 Bottom bar
- Three primary buttons: **Content** (opens Content sheet) · **Design** (opens Design sheet) · **Publish** (opens Publish sheet).
- Each button shows a dot when that area has unsaved edits.
- A fourth optional button, **History**, opens the undo/redo sheet when history exists.

#### 6.2.2 Sheet taxonomy
Three sheet depths:
1. **Full sheet** — occupies 100 % height minus a 44 px grab handle. Used for: content section editing (link row, product picker, hero media uploader).
2. **Half sheet** — 60 % height. Used for: top-level section lists (Content sheet, Design sheet).
3. **Compact sheet** — 40 % height. Used for: single-field confirmations (publish, delete confirm, slug claim).

#### 6.2.3 Peek-to-preview
- A **peek handle** at the top of every open sheet drops the sheet to 25 % height (showing only its title) so the preview remains visible underneath. Users can drag it back up.
- When any sheet closes, the preview smoothly returns to full-bleed.
- The preview must never be hidden by chrome that cannot be collapsed back.

#### 6.2.4 Interaction-updates-preview rule
- Every control inside a sheet live-updates the preview behind it. Users should see their edit while the sheet is still open.
- When a half-sheet is open, the preview area not occluded by the sheet (top 40 %) is enough to see the top of the page; users can tap the peek handle to inspect lower sections.

### 6.3 Tablet (768–1024 px)
- Two-column layout: single collapsible left rail + preview. Design controls open as a right drawer (not a persistent rail) to preserve preview width.
- Switch to three-column workspace at ≥ 1280 px.

---

## 7 · Complete control inventory

This section enumerates every builder control, where it lives in mobile and desktop, what document field it writes to, whether it already exists in code, and the gating tier. This is the single reference for § 2 of the owner directive ("catalogue every building control").

Legend:
- **Status:** `E` = Existing (verified in current editor), `R` = Reuse of existing component (new placement), `P` = Proposed (not implemented).
- **Tier:** `F` = Free, `C` = Creator+, `B` = Business+, `Pr` = Pro.
- Field path uses the `LinkPage` TypeScript shape.

### 7.1 Left rail — Structure & Content

| # | Section → Control | Mobile placement | Desktop column | Writes to | Status | Tier |
|---|---|---|---|---|---|---|
| 1.1 | **Header** · Display name | Content sheet → Header → text | Left | `displayName` (1–80) | E | F |
| 1.2 | Header · Intro | Content → Header → text | Left | `intro` (0–160) | E | F |
| 1.3 | Header · Description | Content → Header → text | Left | `description` (0–800) | E | F |
| 1.4 | Header · Location label | Content → Header → text | Left | `locationLabel` (0–60) | E | F |
| 1.5 | Header · Avatar | Content → Header → media picker | Left | `avatarOverride` (data-URL or https) | E | F |
| 1.6 | Header · Avatar shape (circle / squircle / rect) | Content → Header → segmented | Left | theme override | E | F |
| 1.7 | Header · Logo media kind (image / video) | Content → Header → segmented | Left | `logoKind` | E | F |
| 2.1 | **Hero** · Enable | Content → Hero → toggle | Left | `hero.kind` ('none' off) | E | F |
| 2.2 | Hero · Media kind | Content → Hero → segmented | Left | `hero.kind` ('image' / 'video') | E | F |
| 2.3 | Hero · Source (upload / url) | Content → Hero → media picker | Left | `hero.src` | E | F |
| 2.4 | Hero · Show display name overlay | Content → Hero → toggle | Left | `hero.showName` | E | F |
| 2.5 | Hero · Overlay opacity | Content → Hero → slider | Left | theme override | P | F |
| 3.1 | **Contact actions** · Phone | Content → Contact → tel input | Left | `contactActions.phone` | E | F |
| 3.2 | Contact · Email | Content → Contact → email input | Left | `contactActions.email` | E | F |
| 3.3 | Contact · WhatsApp | Content → Contact → tel input | Left | `contactActions.whatsapp` | E | F |
| 3.4 | Contact · SMS | Content → Contact → tel input | Left | `contactActions.sms` | E | F |
| 4.1 | **Booking** · Enable | Content → Booking → toggle | Left | `bookingAvailability.enabled` | E | F |
| 4.2 | Booking · External URL | Content → Booking → url input | Left | `bookingAvailability.bookingUrl` | E | F |
| 4.3 | Booking · Note | Content → Booking → textarea | Left | `bookingAvailability.note` (0–160) | E | F |
| 4.4 | Booking · Lead time (hours) | Content → Booking → number | Left | `bookingAvailability.leadTimeHours` (0–336) | E | F |
| 5.1 | **Links** · Add link | Content → Links → sheet trigger | Left | appends to `links[]` | E | F |
| 5.2 | Links · Row (title) | Content → Links → row editor | Left | `links[i].title` (1–80) | E | F |
| 5.3 | Links · Row (URL) | Content → Links → url input | Left | `links[i].url` (https, max 2048) | E | F |
| 5.4 | Links · Row (category) | Content → Links → picker (8 presets) | Left | `links[i].category` | E | F |
| 5.5 | Links · Row (per-link colour override) | Content → Links → colour picker | Left | `links[i].color` | E | F |
| 5.6 | Links · Row (enabled toggle) | Content → Links → toggle | Left | `links[i].enabled` | E | F |
| 5.7 | Links · Row (reorder) | Content → Links → drag handle | Left | `links[i].order` | E | F |
| 5.8 | Links · Row (duplicate) | Content → Links → row action | Left | appends clone | P | F |
| 5.9 | Links · Row (delete) | Content → Links → row action + confirm | Left | removes row | E | F |
| 5.10 | Links · Cap reached notice | — | Left | n/a; UI advisory | E | F / C / B / Pr |
| 6.1 | **Featured link** · Pick from existing links | Content → Featured → picker | Left | `featuredLinkId` | E | F |
| 6.2 | Featured · Clear | Content → Featured → clear | Left | `featuredLinkId = null` | E | F |
| 7.1 | **Testimonials** · Add | Content → Testimonials → add | Left | appends to `testimonials[]` | E | F |
| 7.2 | Testimonials · Row (quote, author, context, order) | Content → Testimonials → row editor | Left | `testimonials[i]` | E | F |
| 8.1 | **Gallery** · Add image | Content → Gallery → add | Left | appends to `gallery[]` (max 12) | E | F |
| 8.2 | Gallery · Row (url, caption, order) | Content → Gallery → row editor | Left | `gallery[i]` | E | F |
| 9.1 | **Enquiry form** · Enable | Content → Enquiry → toggle | Left | `enquiryForm.enabled` | E | F |
| 9.2 | Enquiry · Prompt | Content → Enquiry → text | Left | `enquiryForm.prompt` (0–80) | E | F |
| 9.3 | Enquiry · Recipient email | Content → Enquiry → email | Left | `enquiryForm.recipientEmail` | E | F |
| 10.1 | **Location view** · Enable | Content → Location → toggle | Left | `primaryLocation.enabled` | E | B |
| 10.2 | Location · Autocomplete / lat-lng | Content → Location → map + search | Left | `primaryLocation.{lat,lng,address}` | E | B |
| 10.3 | Location · Label / description | Content → Location → text | Left | `primaryLocation.{label,description}` | E | B |
| 10.4 | Location · Address visibility (full / city / hidden) | Content → Location → segmented | Left | `primaryLocation.addressVisibility` | E | B |
| 10.5 | Location · Weekly hours | Content → Location → day picker | Left | `primaryLocation.hours` | E | B |
| 10.6 | Location · Parking (yes / no / unset) | Content → Location → tri-state | Left | `primaryLocation.hasParking` | E | B |
| 11.1 | **Ecosystem badges** · Enable per badge (Shop / Chat / Live / Hire / Creator) | Content → Ecosystem → checklist | Left | `ecosystemBadges[]` | E | F |
| 12.1 | **Products** · Showcase enabled | Content → Products → toggle | Left | `productShowcase.enabled` | E | F |
| 12.2 | Products · Style (carousel / grid) | Content → Products → segmented | Left | `productShowcase.style` | E | F |
| 12.3 | Products · Pick from NEX Shop (Path B) | Content → Products → picker sheet | Left | `productShowcase.productIds[]` (max 24) | E | F |
| 12.4 | Products · Reorder picks | Content → Products → drag | Left | `productShowcase.productIds[]` order | E | F |
| 12.5 | Products · Source toggle (Shop products / Link-Page products) | Content → Products → segmented | Left | `productShowcase.source` (new field) | **P** | F / tbd |
| 12.6 | Products · Open independent mini-shop editor | Content → Products → link → new sheet | Left | opens § 8.3 surface | **P** | F / tbd |
| 13.1 | **Social footer** · Enable | Content → Social → toggle | Left | `socialFooter.enabled` | E | F |
| 13.2 | Social · Heading | Content → Social → text | Left | `socialFooter.heading` | E | F |
| 13.3 | Social · Add item (platform, URL) | Content → Social → add | Left | `socialFooter.items[]` | E | F |
| 13.4 | Social · Item enabled + order | Content → Social → row | Left | `socialFooter.items[i]` | E | F |

### 7.2 Right rail — Design controls

| # | Section → Control | Mobile placement | Desktop column | Writes to | Status | Tier |
|---|---|---|---|---|---|---|
| D.1 | **Theme** · Pick from catalogue | Design sheet → Theme → grid | Right | `theme` | E | mixed |
| D.2 | Theme · Preview before apply | Design → Theme → tap preview | Right | transient (preview-only state) | E | mixed |
| D.3 | **Backgrounds** · Kind (none / library / upload / color / video) | Design → Backgrounds → segmented | Right | `background.kind` | E | F; video Pr |
| D.4 | Background · Library browser | Design → Backgrounds → list sheet | Right | `background.ref` | E | F |
| D.5 | Background · Upload image | Design → Backgrounds → upload button | Right | creates upload row | E | F |
| D.6 | Background · Upload video | Design → Backgrounds → upload button | Right | creates video upload row | E | Pr |
| D.7 | Background · Hex colour | Design → Backgrounds → colour input | Right | `background.ref` (6-hex) | E | F |
| D.8 | Background · Position X / Y | Design → Backgrounds → sliders | Right | `background.positionX / positionY` | E | F |
| D.9 | Background · Scrim strength (auto / stronger / lighter) | Design → Backgrounds → segmented | Right | theme override | P | F |
| D.10 | **Typography** · Font family (sans / serif / mono / display) | Design → Typography → segmented | Right | `fontFamily` | E | F |
| D.11 | Typography · Scale (xs / sm / md / lg / xl) | Design → Typography → segmented | Right | `fontScale` | E | F |
| D.12 | Typography · Header weight override | Design → Typography → segmented | Right | theme override | P | F |
| D.13 | **Colours** · Button colour (14 tokens × 4 chromes) | Design → Colours → grid | Right | `buttonColor` | E | F |
| D.14 | Colours · Brightness shade (−50..+50) | Design → Colours → slider | Right | `buttonColorShade` | E | F |
| D.15 | **Buttons** · Effect (flat / raised / deep / glow) | Design → Buttons → radio | Right | `buttonEffect` | E | flat F; others C |
| D.16 | Buttons · Animation (none / float / pulse / bounce / dance / wiggle / shake) | Design → Buttons → radio | Right | `buttonAnimation` | E | first 4 F; last 3 C |
| D.17 | Buttons · Layout (stack / pill / compact / icon-grid / card-grid / living-glass) | Design → Buttons → grid | Right | `linkLayout` | E | mixed |
| D.18 | **Spacing** · Link gap (preset: tight / default / airy) | Design → Spacing → segmented | Right | theme override | P | F |
| D.19 | Spacing · Section padding (preset) | Design → Spacing → segmented | Right | theme override | P | F |
| D.20 | **Animation** · Global reduce motion preview (toggle) | Design → Animation → toggle | Right | transient (preview-only) | P | F |
| D.21 | Animation · Scroll reveal preset (none / fade / rise) | Design → Animation → segmented | Right | theme override | P | F |
| D.22 | **Component styling** · Card radius (preset) | Design → Components → segmented | Right | theme override | P | F |
| D.23 | Components · Glass effect intensity (used when layout = living-glass) | Design → Components → slider | Right | theme override | P | F |

### 7.3 Top bar — workspace controls

| # | Control | Mobile placement | Desktop | Writes to | Status |
|---|---|---|---|---|---|
| T.1 | Page name (click to edit) | Mobile top bar text | Centre top bar | internal metadata | E |
| T.2 | Save status (Saved · Saving… · Error · Conflict) | Mobile top bar · right text | Centre top bar | reflects `status` | E |
| T.3 | Undo | Overflow menu on mobile | Top bar button | pops history | **P** |
| T.4 | Redo | Overflow menu on mobile | Top bar button | pushes history | **P** |
| T.5 | Preview ↔ Edit mode | Mobile bottom overflow | Top bar toggle | chrome visibility | **P** |
| T.6 | Publish | Publish sheet | Top bar primary button | POST `/api/link-page/publish` | E |
| T.7 | Publish split menu (Publish · Save as draft · Unpublish · Copy public link) | Publish sheet | Top bar split | several | partial E, menu P |
| T.8 | Open public page in new tab | Overflow | Top bar icon | links to `/{slug}` | E |
| T.9 | View history (last 30 changes) | Content sheet → History | Top bar menu | opens drawer | **P** |

### 7.4 Device preview strip (desktop centre)

| # | Control | Writes to | Status |
|---|---|---|---|
| V.1 | Device preset (iPhone 15 Pro · Pixel 8 · iPhone SE · Tablet) | preview chrome only | **P** |
| V.2 | Zoom (75 / 100 / 125 / 150) | preview chrome only | **P** |
| V.3 | Rotate (portrait / landscape) | preview chrome only | **P** |
| V.4 | Desktop vs Mobile viewport toggle | preview chrome only | **P** |

### 7.5 Control counts and status
- **Content controls today (verified existing):** 50+ (§ 7.1, almost all `E`).
- **Design controls today (verified existing):** ~ 17 (§ 7.2, majority `E`).
- **Proposed new controls (not in source today):** 13 tagged `P` across §§ 7.1 – 7.4 — the biggest additions are history/undo/redo, device preview chrome, mini-shop source toggle, and design overrides for spacing/components.

---

## 8 · Page-section editing experience

### 8.1 Section list anatomy (left rail / Content sheet)

Each section row shows:
- Icon + label.
- Enabled toggle (the section can be turned off without losing its content).
- Right-aligned "unsaved" dot when the section has pending changes.
- Chevron to expand its editor.

Section editors adopt a common shape:
- A compact header with title + a context menu (reset to default · copy settings · paste settings · help).
- A body with vertically stacked labelled controls.
- A footer with "Jump to section in preview" (scrolls the preview to the matching block).

### 8.2 Section ordering
- Default order matches published-page rendering order (§ 2.2).
- Owner can drag sections up/down in the left rail. The published renderer's existing fixed ordering is preserved today; **proposed** behaviour is to add a `sectionOrder: string[]` field on `LinkPage` to let owners customise it.
- Flag: `sectionOrder` is a new field — see § 17.

### 8.3 Per-section editing rules

For every section in § 7.1, the editor must:
1. Live-update the preview on every character/toggle.
2. Debounce server saves (default 400 ms after last change).
3. Validate client-side with the same length caps and URL schemes the server will enforce (§ 2.2).
4. Surface server-side validation errors inline next to the offending field.
5. Provide a "Jump to section in preview" affordance that scrolls the preview to the section anchor.
6. Never navigate away from the current editor on error — always remain editable.

### 8.4 Drag-and-drop requirements
- Keyboard-accessible: `Space` to pick, arrow keys to move, `Space` to drop.
- Live preview reorder.
- Each drop writes the new order via the existing PATCH endpoint.
- On failure, revert the order and surface an inline error.

---

## 9 · Product + independent mini-shop editing experience

### 9.1 Separation doctrine (binding)
- **Path B (shop products)** is the only path with a backend today (`src/lib/link-page/products.ts` + `listProductsByShop()`).
- **Path A (independent Link-Page products)** is NOT implemented. The sample-2 mock is a frozen TypeScript constant and must NOT be described as the independent product system.
- The builder's product surface must make the two sources visibly distinct AND must not require Path A to be live in order to ship.

### 9.2 Surface today (Path B)

The Products section in the left rail / Content sheet opens a picker over `shopProducts` (the owner's own published NEX Shop products). Owner selects up to 24, orders them, chooses carousel/grid style, and the published page server-resolves prices/images at render time via `resolveProductShowcase()`.

**Existing controls (verified):** 12.1–12.4 in § 7.1.

### 9.3 Surface tomorrow (Path A, proposed only)

A second source becomes available when the owner has the Link-Page-products backend wired. The source toggle in the picker switches between **Shop products** and **Link-Page products** (no mixing within a showcase).

Builder additions proposed (see § 7.1, 12.5 and 12.6):
- **Source toggle** in the picker header.
- **Open mini-shop editor** link that routes the owner to a dedicated surface (new path, e.g. `/me/link-page/shop`) with:
  - Product list + create product form (name, price, currency, stock status, description, up to N images, up to M variants).
  - Publish / unpublish / delete per product.
  - Ownership + validation guards.
- **Owner-visible notice** in the showcase picker that reads: "Link-Page products are a separate product catalogue from your NEX Shop. They never appear in your main Shop."

### 9.4 What this spec does NOT authorise for Path A
- No product table or discriminator schema.
- No API route `src/app/api/link-page/products/**`.
- No migration.
- No order model.
- No payment integration.

All of those are architectural dependencies (§ 17) requiring a separate owner decision pack (§ 21).

### 9.5 Builder UX invariants (apply to both paths)
- Prices and stock are rendered from the server at render time; the builder MUST NOT let the owner type a price directly into the showcase row (prevents a client-side price channel).
- Deleted / unpublished / sold-out products are soft-removed from the preview with an advisory badge in the picker.
- Reordering is drag-and-drop with keyboard parity.
- Hard cap enforced: 24 items per showcase (per `PRODUCT_SHOWCASE_MAX`).

---

## 10 · Background / theme / typography / animation / spacing controls

### 10.1 Theme
- **Existing:** sealed catalogue via `LinkPageThemeDefinition` + `isThemeAllowed(tier)`.
- Builder control: grid of theme cards with live tap-preview before commit.
- Tier-locked themes show a lock badge; tapping opens the Publish/Upgrade sheet.
- **Proposed:** "Reset design to theme default" one-click action that clears all theme overrides.

### 10.2 Backgrounds
- **Existing:** discriminated union (`none` / `library` / `upload` / `color` / `video-upload`), contrast resolver, Pro-gated video.
- Builder control: segmented kind picker, then kind-specific sub-controls.
- Library browser paginates sealed catalogue; recent uploads surface first.
- Upload shows progress bar; rate-limited (6/5 min) — when limit hit, the UI surfaces the retry window.
- Position controls are X / Y sliders [0..100] with a live crosshair on the preview thumbnail.
- **Proposed:** scrim strength override (auto is default; owner can bump stronger / lighter when auto contrast fails for their art).

### 10.3 Typography
- **Existing:** `fontFamily` × `fontScale`.
- Builder control: two segmented pickers.
- Preview updates body + header + button + location text classes consistently via `FONT_SCALE_TOKENS`.
- **Proposed:** header-weight override (default / bold / black) that applies to hero headings only.

### 10.4 Colours
- **Existing:** 14 button colour tokens with 4 chrome variants, shade slider [−50..+50].
- Builder control: swatch grid with chrome preview; keyboard-navigable.
- Per-link override is possible in the Links section (`links[i].color`) — this spec reaffirms the cascade: link.color > page.buttonColor > theme palette.

### 10.5 Button effects + animations
- **Existing:** 4 effects, 7 animations; tier-gated.
- Builder control: radio lists with a demo button rendering the current effect+animation live.
- Hovering a locked option shows the required tier in-line.

### 10.6 Spacing + component controls (proposed)
- All items in § 7.2 D.18–D.23 are **proposed** additions.
- They are **theme overrides** on the existing `LinkPage` record (adding new optional fields) — see § 17 for the field additions this would require.
- Each is a preset picker (not a free numeric input) so the design system remains sealed.

### 10.7 Reduced-motion preview (proposed)
- A toggle that forces the preview to render as if `prefers-reduced-motion: reduce` so owners can inspect the degraded state.
- Transient only; not persisted to the document.

---

## 11 · Responsive behaviour

### 11.1 Breakpoints

| Breakpoint | Viewport | Shell |
|---|---|---|
| Mobile | < 768 px | Full-bleed preview + bottom bar + sheets (§ 6.2). |
| Tablet | 768–1279 px | Preview + collapsible left rail. Design opens as a right drawer. |
| Desktop | ≥ 1280 px | Three-column workspace (§ 6.1). |
| Wide | ≥ 1920 px | Same three-column; extra width goes to the centre column. |

### 11.2 Rotation behaviour
- Mobile portrait: as § 6.2.
- Mobile landscape: bottom bar collapses to an icon strip; sheets open from the right edge as drawers.
- Tablet rotation: same shell; column widths recomputed.

### 11.3 Minimum supported viewport
- Portrait 360 × 640 (Android low-end) must render preview + bottom bar + sheet entry.
- Below this, the editor refuses to render with a "This editor needs a 360 px viewport" notice and a deep link to the published-page preview URL.

### 11.4 Device preview vs builder viewport
- The device preset picker (§ 7.4) changes **only** the phone-chrome around the preview. It does not change the owner's own browser viewport treatment.
- The viewport toggle (Desktop vs Mobile preview) changes which rendering the preview produces, since Living Glass + hero sections render differently on wide viewports.

### 11.5 Reflow invariants
- Top bar height constant at 56 px across all breakpoints (the content inside may compact).
- Sheet grab handle height constant at 44 px for predictable touch target.
- Rail collapse width constant at 48 px.
- Preview max-content-width cap stays at the device preset's logical width (e.g. 390 px for iPhone 15 Pro).

---

## 12 · Undo / redo / save / draft / publish

### 12.1 Undo / redo (proposed)
- History stack lives in-memory on the client: stack of discrete document snapshots (one per committed edit).
- Depth: last 50 snapshots per session.
- Snapshot granularity: per field write (debounced edits collapse to one snapshot). Reorder = one snapshot. Delete = one snapshot. Bulk ops (paste settings) = one snapshot.
- Keyboard shortcuts: `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` redo.
- UI: top-bar buttons disabled when nothing to undo/redo.
- Behaviour across saves: undoing after save issues a new PATCH to revert the server copy; the server is always the authoritative current state.
- Behaviour across publish: publish does NOT clear history, but history entries older than the last publish are visibly marked ("Before publish ◦ 3 min ago").
- **History sheet** (mobile / desktop both): shows up to 30 recent changes with time, label ("Changed theme to Forest Dusk"), and a "Jump to this state" button that undoes forward to that snapshot.

### 12.2 Save / draft (existing)
- Every edit triggers a debounced PATCH (400 ms) to `/api/link-page` with the partial patch + `clientSeq`.
- Client state transitions: `idle → saving → idle` (success) or `idle → saving → error` (retry).
- Save status in top bar:
  - **Saved · 3 s ago** (idle).
  - **Saving…** (in-flight).
  - **Error · Retry** (clickable).
  - **Conflict · Review** (409 received; opens the conflict sheet in § 14).
- Draft semantics: there is no separate "draft" record. A page with `published=false` or diverged from `publishedSlug` snapshot is a draft. The builder always edits the live record.

### 12.3 Publish
- `Publish` button in top bar (desktop) / Publish sheet (mobile).
- Pre-conditions, enforced by UI + API:
  - Owner must be a claimed identity (POST `/api/link-page/publish` returns a specific reason if not).
  - Slug must be claimed.
- Publish split menu (new, proposed):
  - **Publish** — POST `/api/link-page/publish`; sets `published=true`, `publishedAt=now`.
  - **Save as draft** — explicit no-op "snapshot" affordance; the builder adds an entry to history labelled "Marked as draft" but does NOT change `published`.
  - **Unpublish** — POST `/api/link-page/unpublish`; sets `published=false`, `unpublishedAt=now`.
  - **Copy public link** — copies `https://nexapp.id/link/{slug}` to clipboard (no API).

### 12.4 Slug claim gating (existing)
- Guest can edit indefinitely.
- At first publish attempt, the Publish sheet opens the slug-claim flow (Create-First / Claim-at-Publish doctrine).
- Successful claim then re-attempts publish within the same sheet.

### 12.5 Rate limits (existing — reaffirmed)
- 30 PATCH/min per owner.
- 10 publish actions/min per owner.
- 6 background uploads / 5 min per owner.
- UI surfaces a countdown when the limit is hit; nothing is lost — edits are queued.

---

## 13 · Preview-to-published rendering parity contract

### 13.1 The contract
**For a given published `LinkPage` record R and a given owner tier T, the builder preview MUST render identically to `/link/{slug}` for that (R, T), modulo chrome and analytics beacons.**

### 13.2 Mechanics
- The builder preview mounts the same `LinkPageView` component as the public route (verified existing).
- The preview passes the **in-memory draft** as the record and the owner's tier.
- All entitlement-collapse functions (`resolveLinkLayout`, `resolveButtonEffect`, `resolveButtonAnimation`, `resolveLocationForPublic`, `resolveBackground`, `resolveProductShowcase`, …) are called by the renderer regardless of host.
- Analytics are stubbed in the preview (no `pageview` fetches, no click beacons).

### 13.3 What the preview MUST emulate
- Tier-based downgrades (lapsed subscription view).
- Reduced-motion rendering when the owner toggles the preview-only reduce-motion preview.
- Background contrast resolver output.
- Product snapshot resolution against the owner's actual Shop products (no synthetic placeholders for Path B).

### 13.4 What the preview MAY diverge on
- No live visitor analytics.
- No deep-link scroll-to anchors (unless the owner clicks "Jump to section").
- No external OAuth redirects.

### 13.5 Enforcement
- A per-release visual-regression harness renders a representative set of (R, T) tuples through both the builder preview and the published route and byte-compares snapshots.
- **Proposed** — the harness does not exist today.

---

## 14 · Loading / empty / error / recovery states

### 14.1 Loading states
- **Initial load** — shell skeleton with rail columns outlined; preview area shows a pulsing phone frame; top bar visible.
- **Section expand** — inline shimmer where the section editor fields will mount.
- **Background library open** — skeleton grid.
- **Publish in-flight** — top-bar Publish button spinner + disabled.

### 14.2 Empty states
- **No links yet** — Links section shows a one-tap "Add your first link" card with 4 recent-category suggestions.
- **No background chosen** — Backgrounds section surfaces a "Pick a background to make your page stand out" call-out.
- **No testimonials** — "Quotes from real customers go here" placeholder with a sample.
- **No products (Path B)** — "Publish a product in your Shop to add it here" with a deep link to `/me/shop/new`.
- **No products (Path A, when live)** — "Create your first Link-Page product" with a deep link to `/me/link-page/shop/new`.

### 14.3 Error states (existing + proposed)
- **400 validation** — inline next to the offending field; the field's value is preserved so the owner can edit and retry. Error reason code translated to a human message (proposed: today the raw code is shown in some places).
- **403 tier locked** — the control renders with a lock badge + "Upgrade to Creator+" affordance that opens the Publish sheet upgrade flow.
- **409 stale write (conflict)** — the Save status becomes "Conflict · Review" and opens a **Conflict sheet** showing: left — your pending change · right — the current server value. Owner can choose "Keep mine" (re-PATCH) or "Keep theirs" (overwrite local). (**Proposed** — today it echoes silently.)
- **5xx server** — toast + top-bar error badge with Retry; edits are queued locally until retry succeeds.
- **Rate-limit exhausted** — inline notice with countdown.
- **Upload failed** — progress bar flips to red with inline retry.

### 14.4 Recovery semantics
- Nothing a user types should be lost without explicit discard.
- Draft state is stored in-memory; a tab refresh loses in-flight unsaved edits by design (server already has the last debounced save).
- **Proposed** — `localStorage` autosave of in-flight patches (one per 1 s) so refresh preserves the latest keystrokes; dropped on successful save.

### 14.5 Network-offline
- The editor detects `navigator.onLine === false` and switches to an offline banner.
- All controls remain usable; edits queue locally; a counter shows "3 unsaved edits".
- When the connection returns, the queue is replayed in order.
- **Proposed** — queue persistence across tab close is out of scope for v1.

---

## 15 · Accessibility + reduced-motion

### 15.1 Baseline targets
- WCAG 2.2 AA conformance for every builder control.
- Full keyboard navigability including drag-and-drop (see § 8.4).
- Screen-reader labels on every icon-only control.
- Focus trap inside modal sheets; `Esc` closes.
- Live region announces save status changes.

### 15.2 Colour contrast
- All chrome (non-preview) UI meets AA contrast against the builder's own backdrop regardless of theme selection.
- Preview area shows the owner's chosen theme; the builder MUST surface an inline contrast warning when `resolveBackground()` reports `usedPaletteFallback=true` or when scrim contrast falls below AA.

### 15.3 Motion
- `prefers-reduced-motion: reduce` disables builder-chrome transitions (sheet slides become fades, rail collapse becomes instant).
- Preview-only reduced-motion toggle (§ 10.7) shows how the published page will render for reduced-motion visitors.
- All animation presets honour `prefers-reduced-motion` in the renderer (existing behaviour).

### 15.4 Screen reader section identity
- Every section editor has a stable `aria-labelledby` pointing at its heading.
- The left rail is a `nav` landmark; the right rail is a `complementary` landmark; the centre preview is an `article` landmark named after the owner's page.

### 15.5 Touch-target minimums
- All tappable controls ≥ 44 × 44 pt. This is already a chassis convention.

### 15.6 Text scaling
- Builder chrome tolerates 200 % browser text zoom without layout breakage.
- Preview area respects owner's `fontScale` choice, independent of browser zoom.

---

## 16 · Existing NX components and services to reuse

### 16.1 UI primitives — ready to drop in

| Target builder usage | Reuse from | Notes |
|---|---|---|
| Preview mount | `src/components/link-page/LinkPageView.tsx` | Mount with draft record, owner tier. |
| Theme catalogue + overrides | `src/lib/link-page/themes.ts` | `getThemeDefinition`, `applyPageDesignOverrides`, `isThemeAllowed`. |
| Button swatches + chrome | `src/lib/link-page/button-palette.ts` | `LINK_PAGE_BUTTON_COLORS`, `getButtonColorChrome`, `composeButtonChromeClass`. |
| Button effects + animations | `src/lib/link-page/button-palette.ts` | Resolver family for tier-gated downgrade. |
| Layout grid | `src/lib/link-page/layouts.ts` | `LINK_LAYOUTS`, `resolveLinkLayout`. |
| Background library browser | `src/lib/link-page/backgrounds/catalogue.ts` + `resolve.ts` | `publicCatalogue`, `ownerPreviewCatalogue`, `getLibraryBackground`, `resolveBackground`. |
| Featured link resolver | `src/lib/link-page/featured.ts` | Keep the "lift and dedupe" invariant. |
| Location editor + map | `src/lib/link-page/location.ts`, `src/lib/link-page/google-places.ts` | Business+ gate already in `resolveLocationForPublic`. |
| Ecosystem badges | `src/lib/link-page/ecosystem.ts` | Catalogue + URL resolver. |
| Product showcase renderer | `src/lib/link-page/products.ts` + `products-shared.ts` | Server resolver + formatter. |
| Living glass primitives | `src/components/link-page/glass/*` | Sealed Tailwind tokens. |
| Social glyphs | `src/components/link-page/SocialIcons.tsx` | 9 platforms. |
| Validation | `src/lib/link-page/validation.ts` | Re-use `ValidationResult<T>`; share length caps between client and server. |

### 16.2 Services

| Target builder usage | Reuse from | Notes |
|---|---|---|
| Hydrate draft | `src/lib/link-page/store.ts` → `getOrCreateLinkPage` | Already used by the editor shell. |
| Patch the record | PATCH `/api/link-page` | Keep CAS semantics via `clientSeq`. |
| Publish / unpublish | POST `/api/link-page/publish`, `/unpublish` | Already present. |
| Upload a background | POST `/api/link-page/backgrounds/upload` | Honour 6/5 min rate limit. |
| Owner tier | `loadLinkPageTierForOwner` | Resolve before mount. |

### 16.3 Chassis primitives
- `PhoneFrame` — for the centre-column preview chrome.
- Toast system (if present elsewhere in the repo) — for transient notices (§ 14).
- The general drawer / sheet primitives (if any exist in `src/components/**`) should be audited; if not present, a shared `BottomSheet` + `Drawer` component is a proposed new primitive owned by the builder work.

---

## 17 · Missing capabilities and architectural dependencies

### 17.1 Builder-local (no backend change required)

| # | Capability | Why needed | Blast radius |
|---|---|---|---|
| L.1 | In-memory history stack with snapshot semantics | Undo/redo (§ 12.1) | Client-only |
| L.2 | Conflict sheet with "Keep mine / Keep theirs" | 409 handling (§ 14) | Client-only |
| L.3 | `localStorage` autosave of in-flight patches | Refresh resilience (§ 14.4) | Client-only |
| L.4 | Shared `BottomSheet`, `Drawer`, `PopoverRail` primitives | Mobile sheet taxonomy (§ 6.2) | New components under `src/components/builder/**` (proposed path) |
| L.5 | Device preview chrome (iPhone, Pixel, SE, Tablet) | Owner-authorised § 7.4 | Client-only |
| L.6 | Error-reason → human-message translation | Inline error polish (§ 14.3) | Client-only; small lookup table |
| L.7 | Reduced-motion preview toggle | § 10.7 and § 15.3 | Client-only |
| L.8 | Section-ordering drag (if `sectionOrder` added) | § 8.2 | Depends on A.1 |

### 17.2 Architecture (require owner authorisation)

| # | Dependency | Why needed | What it unlocks |
|---|---|---|---|
| A.1 | New optional field `sectionOrder: string[]` on `LinkPage` | Owner-customisable section order (§ 8.2) | Drag-reorder in left rail |
| A.2 | New optional theme-override fields (`overrides.spacing`, `overrides.cardRadius`, `overrides.glassIntensity`, `overrides.scrimStrength`, `overrides.headerWeight`) | § 10.6 and § 7.2 proposed design controls | Spacing / component styling |
| A.3 | `productShowcase.source: 'shop' \| 'link_page'` field | § 9.3 source toggle | Multi-source Products section |
| A.4 | Link-Page product table + CRUD | § 9.3 Path A | Independent mini-shop |
| A.5 | Link-Page product publish lifecycle (publish / unpublish / soft-delete) | § 9.3 Path A | Independent mini-shop |
| A.6 | Link-Page product media pipeline | § 9.3 Path A | Independent mini-shop photos |
| A.7 | Link-Page order model + persistence | Not in this spec; required before any real checkout | Real order placement |
| A.8 | Payment provider decision (Stripe / Midtrans / other) | Required before any real checkout | Owner decision pack |
| A.9 | Server-side price integrity recompute at order time | Required before any real checkout | Independent mini-shop checkout safety |
| A.10 | Supabase wiring for background owner-uploads | § 10.2 (today ephemeral) | Non-ephemeral custom backgrounds |
| A.11 | Visual-regression harness over `LinkPageView` | § 13.5 | Preview-to-published parity enforcement |

### 17.3 Non-goals (explicitly deferred)
- Realtime co-editing.
- Export-to-static-html.
- Owner-authored theme design tokens (power-user mode).
- Builder analytics (edit-funnel instrumentation).

---

## 18 · Screen layouts

### 18.1 Desktop — expanded workspace

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Nex · my-link-page              Saved · 4s     ↶ ↷     Preview ⇋ Edit   Publish ▾│
├───────────┬──────────────────────────────────────────────────────┬───────────────┤
│ STRUCTURE │                                                      │  DESIGN       │
│           │                                                      │               │
│ ▼ Header  │          ┌───────────────────────────┐               │ Theme    ▸    │
│   Hero    │          │ ◍  ○  ○                   │               │ Background ▸  │
│   Contact │          │                           │               │ Typography ▸  │
│   Booking │          │     Nex Link Page         │               │ Colours   ▸   │
│ ▼ Links(5)│          │     Live preview          │               │ Buttons   ▸   │
│   Featured│          │                           │               │ Animation ▸   │
│ ▼ Products│          │                           │               │ Spacing   ▸   │
│   Testi…  │          │                           │               │ Components▸   │
│   Gallery │          │                           │               │               │
│   Enquiry │          │                           │               │               │
│   Location│          └───────────────────────────┘               │               │
│   Eco     │           Device ▾    Zoom 100%    Portrait ⟳         │               │
│   Social  │                                                      │               │
│           │                                                      │               │
│ ◀ Collapse│                                                      │  Collapse ▶   │
└───────────┴──────────────────────────────────────────────────────┴───────────────┘
```

### 18.2 Desktop — left rail collapsed

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ top bar (as above)                                                               │
├──┬──────────────────────────────────────────────────────────────┬────────────────┤
│🗂│                                                              │  (right rail   │
│📷│                                                              │   expanded)    │
│🔗│                        preview                               │                │
│🛒│                                                              │                │
│💬│                                                              │                │
│📍│                                                              │                │
│ ▶│                                                              │                │
└──┴──────────────────────────────────────────────────────────────┴────────────────┘
```

### 18.3 Mobile — preview-first

```
┌─────────────────────────────┐
│ Nex · my-link-page       ⋯  │
│ Saved · 4s                  │
├─────────────────────────────┤
│                             │
│                             │
│       live preview          │
│    (full-bleed, scrolls)    │
│                             │
│                             │
├─────────────────────────────┤
│  Content   Design   Publish │
└─────────────────────────────┘
```

### 18.4 Mobile — Content half-sheet open

```
┌─────────────────────────────┐
│ top bar (dim)               │
├─────────────────────────────┤
│                             │
│       preview               │
│       (40% visible)         │
│                             │
├─────────────────────────────┤
│ ━━━ (grab handle)            │
│ Content                   × │
│                             │
│ Header                   ▸  │
│ Hero                     ▸  │
│ Contact                  ▸  │
│ Booking                  ▸  │
│ Links  (5)               ▸  │
│ Featured                 ▸  │
│ Products                 ▸  │
│ Testimonials             ▸  │
│ Gallery                  ▸  │
│ Enquiry                  ▸  │
│ Location                 🔒 │
│ Ecosystem                ▸  │
│ Social                   ▸  │
│                             │
│         Content             │
└─────────────────────────────┘
```

### 18.5 Mobile — section editor (full sheet with peek)

```
┌─────────────────────────────┐
│    (peek: top 25% preview)  │
├─────────────────────────────┤
│ ━━━                          │
│ ← Links                      │
│                             │
│ ┌─────────────────────────┐ │
│ │ 1 · Website             │ │
│ │ title [________________]│ │
│ │ url   [________________]│ │
│ │ ...                     │ │
│ └─────────────────────────┘ │
│                             │
│ + Add link                   │
│                             │
└─────────────────────────────┘
```

---

## 19 · Interaction flows

### 19.1 First edit (guest, mobile)

```mermaid
flowchart LR
  A[Open /me/link-page] --> B{Session?}
  B -- guest --> C[Guest draft hydrated]
  B -- claimed --> D[Owner draft hydrated]
  C --> E[Full-bleed preview + bottom bar]
  D --> E
  E --> F[Tap Content]
  F --> G[Half-sheet opens with section list]
  G --> H[Tap Header]
  H --> I[Full sheet opens, peek shows preview]
  I --> J[Type in Display Name]
  J --> K[Preview updates optimistically]
  K --> L{400ms idle?}
  L -- yes --> M[PATCH /api/link-page]
  M --> N[Save status → Saved · 0s]
```

### 19.2 Publish

```mermaid
flowchart LR
  A[Tap Publish] --> B{Claimed identity?}
  B -- no --> C[Claim-at-publish sheet]
  C --> D{Slug available?}
  D -- yes --> E[Claim slug]
  D -- no --> F[Show slug suggestions]
  B -- yes --> G{Slug claimed?}
  E --> H[POST /publish]
  G -- yes --> H
  G -- no --> C
  H -- 200 --> I[published=true, publishedAt=now]
  I --> J[Top bar shows Published ✓]
  H -- 400/403 --> K[Inline error in Publish sheet]
```

### 19.3 Conflict resolution (409)

```mermaid
flowchart LR
  A[Debounced PATCH] --> B{Server CAS}
  B -- stale --> C[409 + server echo]
  C --> D[Top bar → Conflict · Review]
  D --> E[Conflict sheet opens]
  E --> F{Owner chooses}
  F -- Keep mine --> G[Re-PATCH with new clientSeq]
  F -- Keep theirs --> H[Overwrite local with echo]
  G --> I[Save status → Saving... → Saved]
  H --> I
```

### 19.4 Undo / redo (proposed)

```mermaid
flowchart LR
  A[Edit field] --> B[Snapshot pushed to history]
  B --> C[Debounced PATCH]
  D[Cmd+Z] --> E[Pop snapshot, apply to state]
  E --> F[PATCH to revert server]
  F --> G[Save status updates]
  H[Cmd+Shift+Z] --> I[Push forward snapshot]
  I --> F
```

### 19.5 Product source switch (proposed Path A)

```mermaid
flowchart LR
  A[Open Products] --> B{Source toggle}
  B -- Shop --> C[Picker lists owner shopProducts]
  B -- Link-Page --> D{Link-Page products backend wired?}
  D -- no --> E[Show "Not available yet" state]
  D -- yes --> F[Picker lists owner linkPageProducts]
  C --> G[Pick up to 24]
  F --> G
  G --> H[Preview updates]
```

---

## 20 · Acceptance criteria (measurable)

Each criterion is a Pass/Fail check performable by a reviewer against a built release.

### 20.1 Layout & chrome
- **A.1** Desktop at 1440 × 900 renders three columns with default widths 320 / flex / 360.
- **A.2** Clicking left collapse reduces left rail to 48 px and the centre column grows by 272 px.
- **A.3** Clicking right collapse reduces right rail to 48 px and the centre column grows by 312 px.
- **A.4** Both rails collapsed simultaneously: preview occupies all centre width minus 96 px.
- **A.5** Collapse state persists across reloads (per-owner user preference).
- **A.6** Mobile at 390 × 844 renders full-bleed preview with bottom bar; no persistent side chrome.
- **A.7** Sheet grab handle is 44 px high; dragging down to peek shows 25 % of sheet.
- **A.8** On landscape mobile, sheets become right-edge drawers; preview width unchanged.
- **A.9** Below 360 px viewport width, the editor renders the "needs 360 px" notice.

### 20.2 Preview parity
- **P.1** For any (R, T) where T is the owner's tier, the builder preview renders the identical layout to `/link/{slug}` within 1 px of difference on every element bounding box.
- **P.2** The builder preview never fires `pageview` or `click` analytics beacons.
- **P.3** Every tier-gated feature (layout, effect, animation, location, video background) renders downgraded in the preview when the owner's tier is below the required tier — matching the public render exactly.
- **P.4** The preview-only reduce-motion toggle matches what a reduced-motion visitor sees on the published page.

### 20.3 Controls
- **C.1** Every control in § 7 updates the preview within 100 ms of the edit (client-only, pre-debounce).
- **C.2** Every control shows its tier lock state within 50 ms of the owner's tier being resolved.
- **C.3** Every control is keyboard-reachable using Tab + arrow keys, including drag-reorder (Space pick, arrows move, Space drop).
- **C.4** Every control renders a screen-reader label.
- **C.5** Product showcase picker enforces the 24-item cap and shows the current count.
- **C.6** No control allows the owner to type a product price directly.

### 20.4 Save / publish
- **S.1** Debounced save fires within 400 ms (±100 ms) of the last keystroke on a field.
- **S.2** Save status text reflects actual API outcome within 500 ms of response.
- **S.3** Publish requires claimed identity + claimed slug; fails with a clear inline reason otherwise.
- **S.4** Unpublish is available from the split menu when `published=true`.
- **S.5** 409 conflicts open the conflict sheet with both values visible.
- **S.6** Rate-limit exhaustion surfaces a countdown in the top bar, not a silent failure.

### 20.5 History
- **H.1** Undo keyboard shortcut reverts the last committed edit.
- **H.2** Undo after save re-PATCHes the server.
- **H.3** History stack depth caps at 50.
- **H.4** History sheet lists up to 30 entries with timestamps.

### 20.6 Accessibility
- **X.1** All builder chrome meets WCAG 2.2 AA contrast.
- **X.2** All interactive elements have a minimum 44 × 44 pt touch target.
- **X.3** `prefers-reduced-motion: reduce` disables builder-chrome transitions.
- **X.4** Live region announces save state changes to screen readers.
- **X.5** Focus trap works in all modal sheets; `Esc` dismisses.

### 20.7 Mini-shop (Path B only — Path A gated by owner authorisation)
- **M.1** Products picker lists only the owner's **published** Shop products.
- **M.2** Sold-out / deleted products are visibly dimmed and not pickable.
- **M.3** Snapshot values (name, image, price) never diverge from the authoritative Shop record at render time.
- **M.4** Source toggle, if shipped, visibly distinguishes Shop vs Link-Page sources.

### 20.8 Error recovery
- **R.1** No keystroke is lost on 400 / 403 / 409 / 5xx — all error states leave the field editable and the value intact.
- **R.2** Offline detection switches the banner within 2 s of `offline` event.
- **R.3** Returning online replays queued patches in order.

---

## 21 · Unresolved owner decisions

Each of the following requires an explicit owner decision before implementation. None are defaulted.

| # | Decision | Options | Blocks |
|---|---|---|---|
| OD-1 | Path A — are independent Link-Page products authorised to be built? | Yes · No · Not now | § 9.3; A.3 – A.9 |
| OD-2 | Mini-shop payment provider (if OD-1 = Yes) | Stripe · Midtrans · Both · None (contact-only) | A.8 |
| OD-3 | Section ordering — is `sectionOrder` an owner-editable field? | Yes · No (keep fixed) | A.1; § 8.2 |
| OD-4 | Design overrides — are spacing / card-radius / glass-intensity / scrim-strength / header-weight overrides approved? | Yes · No · Subset | A.2; § 10.6 |
| OD-5 | Undo depth — is 50 snapshots per session acceptable? | 25 · 50 · 100 · owner input | § 12.1 |
| OD-6 | localStorage autosave — is the 1 s keystroke autosave acceptable given privacy posture? | Yes · No | L.3 |
| OD-7 | Device preview chrome — is this builder-chrome worth shipping now or deferred? | v1 · v2 · Never | § 7.4; L.5 |
| OD-8 | Supabase owner-upload storage — green-light move from ephemeral to persistent? | Yes · No · Needs sandbox | A.10; § 10.2 |
| OD-9 | Visual-regression harness — approve build + maintenance cost? | Yes · No · Later | A.11; § 13.5 |
| OD-10 | Builder analytics (edit funnel) — in or out of v1? | In · Out | § 17.3 |
| OD-11 | Copy / microcopy voice — does the builder adopt the published-page voice or its own? | Same · Distinct | downstream style pass |
| OD-12 | Conflict sheet UX — is a two-pane "Keep mine / Keep theirs" acceptable, or does the owner want a field-level diff? | Two-pane · Field-diff · Both | § 14.3; L.2 |

(Not re-opened by this spec: pricing, tier thresholds, slug claim rules, canonical domain — those are sealed elsewhere.)

---

## 22 · Completeness self-check

| Owner directive requirement | Covered in |
|---|---|
| 1. Define the complete builder screen structure | §§ 5, 6, 18 |
| 2. Catalogue every building control, assign to side / drawer | § 7, § 10 |
| 3. Define the complete page-section editing experience | § 8 |
| 4. Define the product and independent mini-shop editing experience | § 9 |
| 5. Define background, theme, typography and animation controls | § 10 |
| 6. Define responsive behaviour across phone, tablet and desktop | § 11 |
| 7. Define undo, redo, save, draft and publish interactions | § 12 |
| 8. Define preview-to-published rendering parity | § 13 |
| 9. Define loading, error and recovery states | § 14 |
| 10. Define accessibility and reduced-motion behaviour | § 15 |
| 11. Identify existing NX components and services that can be reused | § 16 |
| 12. Identify missing capabilities and architectural dependencies | § 17 |
| 13. Include screen layouts and interaction flows | §§ 18, 19 |
| 14. Provide measurable acceptance criteria | § 20 |

| Governance clause | Observed |
|---|---|
| No `src/**` edits | Yes — this document is the only artefact produced. |
| No sample-2 modification | Yes — sample-2 referenced as closed visual reference only. |
| No migrations / APIs / DB changes | Yes — A.1–A.11 flagged as dependencies requiring owner decision. |
| No Launch 1 alteration | Yes — scope explicitly excludes Launch 1. |
| No commits / pushes / deploys | Yes — see turn-close. |
| Preserve independent mini-shop doctrine | Yes — § 9 reaffirms Path A ≠ Path B; no backend proposed here. |
| No silent entitlement changes | Yes — tier gates reaffirmed as-is; no tier redefinition. |
| Separate existing from proposed | Yes — status markers E / R / P throughout § 7, § 10, § 16, § 17. |

### 22.1 Verified existing functionality (bulk)
- Six editor panels (Design · Backgrounds · Profile · Links · Location · Advanced) with full control lists per § 2.1 / § 7.1 / § 7.2.
- Phone-framed live preview sharing `LinkPageView` with the published page.
- Debounced PATCH with CAS stale-write detection.
- Publish / unpublish round-trips with rate limits.
- Per-tier entitlement gating via `is*Allowed()` + `resolve*()` collapse functions.
- Guest-editable draft with claim-at-publish gating.

### 22.2 Proposed functionality (bulk)
- Three-column desktop workspace with independent rail collapse.
- Mobile-first full-bleed preview + bottom bar + sheet taxonomy.
- Undo / redo with 50-snapshot history and a History sheet.
- Conflict sheet with "Keep mine / Keep theirs".
- `localStorage` autosave for refresh resilience.
- Device preview chrome.
- Design overrides for spacing / cards / glass / scrim / header weight.
- Section-order editing (depends on `sectionOrder` field decision).
- Independent Link-Page mini-shop surface (editor, publish lifecycle), gated behind owner decision OD-1.
- Visual-regression harness enforcing preview-to-published parity.
- Reduced-motion preview toggle.

---

## 23 · Closure

This specification is complete per the fourteen owner requirements and respects every governance clause named at the top. It is a design and interaction specification; **it is not implementation authority**.

No further work on the builder — in `src/**` or elsewhere — will occur until the owner issues explicit authorisation naming:
1. Which of the proposed capabilities in §§ 17.1 and 17.2 are green-lit.
2. Owner decisions OD-1 through OD-12.
3. An approved scope slice (e.g. "mobile preview + bottom bar + content sheet" as a first wave).
4. The commit discipline that applies (NX CLAUDE.md § 9).

End of document.
