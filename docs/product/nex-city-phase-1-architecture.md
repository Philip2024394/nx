# NEX City — Phase 1 Architecture Decision

**Status:** Authored 2027-01-01. Implementation plan, not commit.
**Governs:** Sections §1–§16 of the owner-sealed NEX City master instruction (2027-01-01).
**Governing principle (one line):** *Sample 2 is business-controlled identity. NEX City is platform-controlled shared world. The two never blur, and the separation lives in the data model + permissions — not in frontend CSS.*

---

## 1. Route structure (final for Phase 1)

All routes sit inside the existing `src/app/(chassis)/` group so NEX City inherits the standard chassis (PhoneFrame, GlobalFooter, session hydration). **The homepage `/` is untouched.**

| Route | Purpose | Auth | Owner |
|---|---|---|---|
| `/nex-city` | City index — list of environment categories (A–E) + featured neighbourhoods | Public | NEX |
| `/nex-city/explore` | "Explore City" illustrative mode — immersive category browsing | Public | NEX |
| `/nex-city/map` | "Real Map" mode — OSM/Leaflet, verified businesses only | Public (location optional) | NEX |
| `/nex-city/district/[slug]` | District landing (e.g. `/nex-city/district/beauty-barber`) | Public | NEX |
| `/nex-city/street/[slug]` | City Street discovery page (e.g. `barber-street`) | Public | NEX |
| `/nex-city/mall/[slug]` | Shopping Mall directory | Public | NEX |
| `/nex-city/neighbourhood/[slug]` | Local/neighbourhood trades & small biz | Public | NEX |
| `/nex-city/shop/[businessId]` | **Thin adapter** that renders the existing shop profile *inside* the city chrome — does NOT duplicate the shop page | Public | NEX (chrome) + business (content) |
| `/hq/city-environments` | HQ management: environments, assets, merchant placement, verification queue | `requireAdmin` + `CITY_MANAGER` | HQ |
| `/hq/city-environments/assets` | HQ image/video asset library (HQ uploads only) | `requireAdmin` + `CITY_MANAGER` | HQ |

**Explicitly NOT created in Phase 1/2:**
- A separate auth surface for city users (reuse existing session).
- A separate chat root (reuse `/chat`).
- A separate shop surface (reuse `/shop`, reuse `/me/shop`).

## 2. Data model (decision: additive, typed in `src/lib/data/` + one optional migration)

Ground-truth re-verification (§10) confirms the existing hybrid: `data/store.json` + `src/lib/data/store.ts` for local/dev, Supabase (`yhjbhovxzjpfsdktqenb`) for durable production data. NEX City additions follow the same pattern.

### 2.1 New entities

```ts
// src/lib/nex-city/types.ts

export type EnvironmentCategory =
  | 'city_street'         // §3.2 A
  | 'shopping_district'   // §3.2 B
  | 'shopping_mall'       // §3.2 C
  | 'neighbourhood'       // §3.2 D
  | 'special_district';   // §3.2 E

/**
 * Platform-controlled city environment. HQ-only upload/edit.
 * NEVER written by a business account; never replaces a
 * business-owned Sample 2 background.
 */
export interface CityEnvironment {
  id: string;
  slug: string;                   // 'barber-street', 'beauty-barber', ...
  category: EnvironmentCategory;
  name: string;                   // display name
  description: string;
  heroAssetId: string;            // HQ-owned image/video asset
  backgroundAssetId: string;      // HQ-owned ambient background
  isPublished: boolean;
  createdBy: string;              // must be an HQ admin user id
  createdAt: string;
  updatedAt: string;
  // §4 real map ground truth — illustrative bg only.
  representationOnly: true;       // sealed constant; never flipped
}

/**
 * HQ-owned asset library. Businesses CANNOT upload here.
 * Mirrors the link-page-library permission pattern.
 */
export interface CityAsset {
  id: string;
  kind: 'image' | 'video';
  url: string;                    // Supabase storage / CDN
  width?: number;
  height?: number;
  uploadedBy: string;             // HQ admin
  licence: string;                // provenance — required (§11)
  createdAt: string;
}

/**
 * Placement of an existing business inside one or more city
 * environments. This is the ONLY link between a business and the
 * city. The business record itself is unmodified.
 *
 * `displayContext` makes the separation explicit:
 *   - 'sample_2'  → rendered with the business's OWN background
 *   - 'nex_city'  → rendered with the city's platform background,
 *                   using only the business's logo/photos/products
 */
export interface CityMerchantPlacement {
  id: string;
  businessId: string;             // existing business record
  environmentId: string;          // CityEnvironment.id
  displayContext: 'nex_city';     // invariant — always nex_city here
  locationVerified: boolean;      // §5 "location unverified" otherwise
  realLatitude: number | null;    // NEVER invented (§5); null if unverified
  realLongitude: number | null;
  illustrativePosition: {         // city-street slot for Explore mode
    x: number;                    // 0..1 within env hero
    y: number;                    // 0..1
  } | null;
  promotedUntil: string | null;   // §4 paid placement — transparent
  organicRank: number;            // §4 preserve organic discovery
  addedBy: string;                // HQ admin or business claim
  approvedBy: string | null;      // null until HQ moderation approves
  createdAt: string;
}
```

### 2.2 Migration stance

- Phase 2 authors **`migrations/0052_city_environments.sql`** and **`migrations/0053_city_rls.sql`** but **does not apply them**. Latest applied state is verified per-environment (memory index records 0024/0031/0032/0033/0040/0041/0042 as unapplied locally — this pattern is deliberately preserved).
- For local development, the JSON store gets three new collections: `cityEnvironments`, `cityAssets`, `cityPlacements`. These are read via a new `src/lib/nex-city/store.ts` that mirrors the existing `src/lib/data/store.ts` shape.
- No modification of existing `Business`, `Product`, `ShopProfile`, `ChatConversation`, or `NexUser` types. The link is one-way: `CityMerchantPlacement.businessId` → existing business.

### 2.3 NexUser extension (§15 minimum surface)

A single optional field, to keep the separation visible to the business surfaces:

```ts
// Added to existing NexUser — does NOT rename or remove any existing field.
cityVisibility?: {
  allowNexCityPlacement: boolean; // default false; business must opt in
  lastReviewedAt?: string;
};
```

This flag is read by the HQ placement tooling; it gates whether HQ can place the business in any city environment at all. It never affects the business's Sample 2 identity.

## 3. Permission boundaries (the load-bearing part)

The doctrine's core — "separation must live in data model + permissions" — is enforced at four layers:

| Layer | Rule |
|---|---|
| Storage | `CityAsset.uploadedBy` must resolve to an HQ admin user. Business-owned uploads use the existing `link-page-library` / shop-photo buckets and CANNOT write into the city asset bucket. |
| API write path | `POST /api/nex-city/assets` and `POST /api/nex-city/environments` both gate through the existing `requireAdmin()` helper from `src/lib/hq/`. A new role check `requireCityManager()` wraps it. |
| Business surfaces | Sample 2 background uploaders (`src/app/(chassis)/link-page/sample-2/...`) remain untouched. They write to the business's OWN row, never to `CityAsset`. |
| Render path | `/nex-city/shop/[businessId]` always paints the city environment as background; the business's logo/photos/products are composited *inside* that chrome. A business's own background is never read here. |

RLS draft (authored in `0053_city_rls.sql`, not applied):
- `city_environments`, `city_assets`, `city_placements` — read: `true`; write: `is_hq_admin(auth.uid())`.
- `city_placements.approvedBy IS NOT NULL` required for public read visibility.
- Business-owned tables: **no change**.

## 4. HQ role wiring

The existing HQ role system (`src/lib/hq/`) gains one new capability:

```ts
// src/lib/hq/roles.ts (existing file — additive)
export type HQCapability =
  | ...existing...
  | 'city_environments:manage'
  | 'city_assets:upload'
  | 'city_placements:approve';
```

A new admin role `CITY_MANAGER` aggregates these three capabilities. Existing `SUPER_ADMIN` inherits them. The 20 operational HQ accounts already authorised (memory: `project_nx_hq_20_accounts_authorisation`) can have `CITY_MANAGER` assigned without new account provisioning.

## 5. Component boundaries

```
src/
├── app/(chassis)/nex-city/
│   ├── page.tsx                    # index
│   ├── explore/page.tsx
│   ├── map/page.tsx
│   ├── district/[slug]/page.tsx
│   ├── street/[slug]/page.tsx
│   ├── mall/[slug]/page.tsx
│   ├── neighbourhood/[slug]/page.tsx
│   └── shop/[businessId]/page.tsx  # thin adapter
├── app/api/nex-city/
│   ├── environments/route.ts       # GET (public) · POST (HQ)
│   ├── assets/route.ts             # GET (HQ) · POST (HQ)
│   ├── placements/route.ts         # GET (public, approved only) · POST (HQ)
│   └── search/route.ts             # discovery query
├── app/(chassis)/hq/city-environments/
│   ├── page.tsx
│   └── assets/page.tsx
├── components/nex-city/
│   ├── CityEnvironmentFrame.tsx    # platform bg chrome (the invariant)
│   ├── CityMerchantCard.tsx        # renders biz logo/photos INSIDE chrome
│   ├── CityCategoryNav.tsx
│   ├── RealMapMode.tsx             # Leaflet + OSM
│   └── ExploreCityMode.tsx         # illustrative mode
├── lib/nex-city/
│   ├── types.ts                    # entities above
│   ├── store.ts                    # local JSON store
│   ├── permissions.ts              # requireCityManager
│   └── queries.ts                  # discovery/search
└── migrations/
    ├── 0052_city_environments.sql  # authored, UNAPPLIED
    └── 0053_city_rls.sql           # authored, UNAPPLIED
```

## 6. Homepage entry point (§1 — preserve homepage)

The homepage `/` is not redesigned. One additive entry point is introduced:

- A discovery tile added to the existing directory (the one served by `DirectoryClient.tsx`) titled **"NEX City"** with the doctrine's one-line hook: *"The visual front door to NEX shopping."* Route → `/nex-city`.
- No new top-level menu item on the homepage header. The GlobalFooter remains the four canonical tabs. NEX City is reached via the directory tile and via the NexMenuDrawer's existing "Directory" link (one hop).

## 7. Real Map (§4) — dependency disclosure

`package.json` does NOT currently include a map library. Phase 2 will use **Leaflet + react-leaflet with OpenStreetMap tiles** because:
- MIT-licensed, no mapbox/Google billing.
- Same stack already used by the NX Link Page Location Editor (memory: `project_nx_link_page_location_editor`).
- No owner-approval dependency.

If geocoding of verified addresses is required, the existing location editor's flow (OSM Nominatim with rate-limit discipline) is reused. **No paid mapping dependency is introduced.** This satisfies §4: "Do not introduce a paid mapping dependency without owner approval."

## 8. Data integrity (§5, §6, §11)

Hard-coded implementation rules that will be visible in the code:

- `CityMerchantCard` MUST NOT render a rating, review count, opening-hours badge, or inventory count unless the underlying fields are non-null. No placeholder "★ 4.5 (120)" filler. Ever.
- `CityEnvironment.representationOnly: true` is a sealed compile-time constant. Real-map pins use `CityMerchantPlacement.realLatitude`/`realLongitude`; if null, the pin is suppressed and the card shows "Location unverified".
- "Verified" / "Owner-provided" / "Unverified" badge is rendered by a single `<VerificationBadge source={...} />` component reused everywhere.
- Community content (if surfaced in city) uses the existing live-feed infra and stays visually distinct from merchant cards via a different card component.

## 9. Sample 2 ↔ NEX City contract (§2 — the governing rule)

Single piece of source code enforces the contract end-to-end:

```ts
// src/components/nex-city/CityEnvironmentFrame.tsx (sketch)
//
// Props: environmentId, children
//
// 1. Loads CityEnvironment.backgroundAssetId from city-owned asset store.
// 2. NEVER reads any business-owned background field.
// 3. Renders children (merchant cards) in the foreground; children
//    receive `displayContext: 'nex_city'` via context so CityMerchantCard
//    knows to read logo/photos/products ONLY (no biz background).
```

And the reverse:

```ts
// src/lib/sample-2/... (existing, unchanged)
//
// Sample 2 renders the business's own background. It MUST NOT import
// from '@/lib/nex-city' or read CityEnvironment. Enforced by an ESLint
// boundary rule added in Phase 2 (eslint-plugin-boundaries).
```

## 10. Build order (Phase 2 onward — recommended)

1. **Phase 2.a** — `src/lib/nex-city/types.ts` + `store.ts` + seed three environments (one per category A/B/D) in local JSON. Unit tests.
2. **Phase 2.b** — `components/nex-city/CityEnvironmentFrame.tsx` + `CityMerchantCard.tsx` with Storybook-style visual test under `/dev/city`.
3. **Phase 3** — `/nex-city` + `/nex-city/explore` routes with illustrative mode. No real map yet.
4. **Phase 4** — Leaflet map mode at `/nex-city/map`. Location-permission UX. No invented coordinates.
5. **Phase 5** — `/nex-city/shop/[businessId]` adapter reusing existing `ShopProfile` card pieces.
6. **Phase 6** — community integration (existing live-feed infra; visually distinct).
7. **Phase 7** — Sample 2 integration verification: e2e that a business's Sample 2 background does NOT leak into any `/nex-city/*` page.
8. **Phase 8** — `/hq/city-environments` + assets admin, `requireCityManager`, authored migrations `0052`/`0053` (UNAPPLIED).
9. **Phase 9** — discovery search, ranking (organic + transparently-promoted).
10. **Phase 10** — verification matrix + consolidated A–J report.

## 11. §15 boundary compliance (explicit)

This Phase 1 document:
- Authorises no DB migration apply.
- Authorises no commit or push.
- Authorises no paid dependency.
- Does not remove or redesign any existing feature (homepage, footer, directory, shop, chat, HQ, Sample 2 all untouched).
- Identifies zero external paid services (Leaflet + OSM are free).
- Flags no owner-approval blockers for Phase 2.a / 2.b / 3 / 5 / 7.

Phase 4 (real map) introduces Leaflet as a new npm dependency. This is a non-paid, MIT-licensed add; it is announced here and installed in Phase 4, not now.

Phase 8 authors two migrations. They stay **unapplied** until the owner explicitly apply-auths them as part of the standing "launch-not-build" gate (memory: `feedback_launch_not_build_doctrine`).

## 12. Acceptance criteria for Phase 1 (this document)

- [x] Route list finalised (§1).
- [x] Data model named and scoped; no rename of existing types (§2).
- [x] Permission boundary described at four layers (§3).
- [x] HQ role wiring specified without new account provisioning (§4).
- [x] Sample 2 ↔ NEX City separation encoded in both data model and a component-level contract (§9).
- [x] §15 guardrails satisfied and listed (§11).
- [x] Build order proposed (§10).

## 13. One-line summary

NEX City is a new discovery destination bolted onto the existing NX chassis via additive types, a platform-owned environment/asset/placement triple, a `CITY_MANAGER` HQ capability, and a single `<CityEnvironmentFrame>` contract that physically cannot read a business-owned background — so the Sample 2 vs NEX City identity separation is enforced by the code path, not by hope.
