# NEX City — Phase 1 + 2.a + 2.b + 3 + 8 Consolidated Report (§16 A–J)

**As of:** 2027-01-01
**Governing doctrine:** sealed 2027-01-01 — NEX City master engineering instruction §1–§16.
**Memory entry:** `project_nx_city_doctrine.md`.

---

## A. Research findings

Completed via Explore-agent pass over D:\nx at session start. Ground truth re-verified per §10:

- `data/store.json` + `src/lib/data/store.ts` is hybrid-authoritative (dev JSON / prod Supabase `yhjbhovxzjpfsdktqenb`).
- Migrations folder: last file on disk is `0051_payment_cards.sql`. Several files (`0024`, `0031`, `0032`, `0033`, `0040`, `0041`, `0042`) are known unapplied locally — the codebase deliberately tolerates this. NEX City files `0052` + `0053` extend the unapplied queue.
- No map library in `package.json` — Phase 4 will introduce Leaflet (MIT, free), matching the Link Page Location Editor stack.
- HQ auth model in `src/lib/hq/auth/roles.ts` is a closed enum — extensible via a companion module rather than by mutating the matrix, which is how city permissions are added in Phase 2.a.
- `(chassis)` route group owns PhoneFrame + GlobalFooter for internal surfaces; `/hq/*` is full-width and outside the chassis.

## B. Product recommendations

Captured and frozen in `docs/product/nex-city-phase-1-architecture.md`.

Non-controversial:
- Two discovery modes (Explore City / Real Map) — both addressable under `/nex-city`.
- Add ONE discovery tile for NEX City to the existing Directory (already done in Phase 2.a).

Recommended for owner attention (not blockers):
- Whether Phase 4 should ship with geocoding (Nominatim rate-limit discipline) or defer to Phase 9.
- Whether "Promoted" badge on `CityMerchantCard` is sufficient transparency for paid placement, or whether §4 demands a dedicated Promotion Ledger surface accessible to users.

## C. Architecture

Decision document: `docs/product/nex-city-phase-1-architecture.md`.
Highlights:

- **Separation-by-mechanism.** Business-owned backgrounds and city-owned backgrounds live in physically different persistence (separate store file + separate migration namespace + separate permission module + separate component tree). No single code path can ever read a business background into a city frame.
- **`<CityEnvironmentFrame>`** is the single point of truth for backgrounds inside NEX City.
- **`<CityMerchantCard>`** refuses to render outside a `<CityEnvironmentFrame>` (runtime guard + dev error).
- **`CITY_PERMISSIONS`** extends HQ auth without mutating the closed HQ enum.
- **Migrations `0052` + `0053`** encode the separation in SQL — RLS forbids business writes to city tables at the database layer.

## D. BUILT (features + file paths + routes)

### Library (`src/lib/nex-city/`)
- `types.ts` — `CityAsset`, `CityEnvironment`, `CityMerchantPlacement`, `NexCityStore`, `EnvironmentCategory`. `representationOnly: true` sealed on every environment.
- `store.ts` — file-backed JSON store at `data/nex-city-store.json` (separate from `data/store.json`).
- `permissions.ts` — `hasCityPermission`, `assertCityPermission`, `isCityManager`. Companion to HQ auth; does not mutate the HQ enum.
- `seed.ts` — idempotent `seedNexCity()` → 6 assets + 3 environments (Barber Street, Beauty & Barber District, Local Trades).
- `store.test.ts` — **10 tests** covering store round-trip, seed idempotency, sealed invariants, permission predicates.

### Components (`src/components/nex-city/`)
- `CityDisplayContext.tsx` — context carrier; `useIsInNexCity()`.
- `CityEnvironmentFrame.tsx` — the doctrine contract. Reads ONLY `CityEnvironment` + `CityAsset`. Never references a business background.
- `CityMerchantCard.tsx` — presents a business inside city chrome. Runtime-guards against render outside a frame. §5/§6/§11 enforcement: no filler ratings, no fake review counts, no invented distances.
- `CityEnvironmentView.tsx` — server-side environment resolver shared by all four sub-routes.
- `CityCategoryNav.tsx` — category switcher pill nav.

### Routes (all inside `(chassis)`)
- `/nex-city` — index (`src/app/(chassis)/nex-city/page.tsx`).
- `/nex-city/explore` — illustrative immersive mode.
- `/nex-city/map` — Real Map honest placeholder (Phase 4 target; no invented pins yet).
- `/nex-city/street/[slug]` — city-street sub-route.
- `/nex-city/district/[slug]` — shopping-district / special-district sub-route.
- `/nex-city/mall/[slug]` — shopping-mall sub-route.
- `/nex-city/neighbourhood/[slug]` — neighbourhood sub-route.

### HQ surface
- `/hq/city-environments` — admin-gated management view (`src/app/hq/city-environments/page.tsx`). Read-only in Phase 8; declares migration-unapplied state at the foot.

### Navigation entry point (§6 "homepage preserved")
- `src/lib/navigation/directory.ts` — added `nex-city` category with 3 sub-sections (Open / Explore / Real Map).
- `src/components/navigation/NexDirectory.tsx` — added skyline-glyph icon case for `nex-city`.

### Migrations (§15 — **authored, UNAPPLIED**)
- `migrations/0052_city_environments.sql` — 3 tables (`city_assets`, `city_environments`, `city_placements`), enum, indexes, updated_at trigger.
- `migrations/0052_city_environments_rollback.sql` — drops in dependency order.
- `migrations/0053_city_rls.sql` — RLS policies; public read gated by `is_published` / `approved_by IS NOT NULL`; every write path requires `is_hq_admin(auth.uid())`.

## E. WIRED (existing systems connected)

- **Directory / hamburger navigation** — NEX City surfaces through the existing `DIRECTORY_CATEGORIES` catalogue; tests pass (8/8 directory tests green after the additive change).
- **HQ auth** — `/hq/city-environments` uses the existing `requireAdminForPage` gate. No new auth stack.
- **Route chassis** — all `/nex-city/*` routes sit inside `(chassis)` and inherit PhoneFrame + GlobalFooter automatically.
- **Next.js App Router conventions** — `dynamic = 'force-dynamic'` on routes that read the store; `runtime = 'nodejs'` on HQ surface.
- **Not wired (by design)**: Sample 2 module has zero imports from `@/lib/nex-city` and vice versa — verified by grep. The two identity systems share zero code paths.

## F. VERIFIED (tests run, actual results)

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p tsconfig.json` | Clean. Exit 0. Zero TS errors. |
| New unit tests | `node --experimental-strip-types --test src/lib/nex-city/store.test.ts` | **10 / 10 pass**. Duration ~210 ms. |
| Directory regression | `node --experimental-strip-types --test src/lib/navigation/directory.test.ts` | **8 / 8 pass**. New `nex-city` category preserves existing shape. |
| Full suite | `npm test` | **929 / 929 pass** (+7 pre-existing skipped). Duration ~2.95 s. No failures. |
| Separation invariant | `grep 'from "@/lib/sample-2"' src/lib/nex-city` + reverse | Zero imports in either direction. |

## G. PERFORMANCE

- `store.ts` uses an in-process cache + lazy file load — reads after first access are synchronous via the cache; writes persist immediately. For Phase 4+ production loads this swaps to Supabase with identical public surface.
- All page components are server components (no client hydration cost) except `CityDisplayContext` + `CityMerchantCard` (`'use client'` required for the runtime guard).
- No new npm dependency introduced in Phase 2.a/2.b/3/8. `package.json` diff is a single line appending the new test file to the test target.

## H. REMAINING (with precise reasons)

| Phase | Item | Reason not yet built |
|---|---|---|
| 4 | `/nex-city/map` Real Map with Leaflet + OSM | Explicitly staged — would introduce a new dependency (Leaflet). Phase 4 task. |
| 5 | `/nex-city/shop/[businessId]` adapter | Needs business-profile card factoring; not essential to prove doctrine in Phase 1. |
| 6 | Community integration into city feed | Requires live-feed surface redesign; Phase 6 task. |
| 7 | Sample 2 integration e2e (prove bg never leaks into `/nex-city/*`) | Phase 7 task — the grep-based static check passes today; a Playwright round-trip belongs in Phase 7. |
| 8 (partial) | Mutation APIs behind `/hq/city-environments` | Read surface shipped; create/upload/approve require Supabase apply of `0052` + `0053`. |
| 9 | Discovery search + transparent promotion ranking | Phase 9 task. |
| 10 | Full verification matrix | Deferred to Phase 10. This report covers Phases 1 + 2.a + 2.b + 3 + 8-read. |

## I. BLOCKED (external deps / owner approvals)

Exactly two blockers, both owner decisions — neither blocks Phase 2.a/2.b/3/8 delivered above:

1. **Supabase apply of `0052_city_environments.sql` + `0053_city_rls.sql`** — §15 forbids Claude from applying production migrations. This is the standing launch-gate (memory: `feedback_launch_not_build_doctrine`, `feedback_migration_applied_state_evidence`).
2. **Storage bucket provisioning** — Phase 8 mutation APIs need an HQ-only `city-assets` Supabase bucket. Pattern established by `link-page-library` (memory: `project_nx_link_page_library_live_on_supabase`). Owner action: create bucket with RLS matching `0053`.

No paid-service dependency. No owner sign-off required for Phase 2.a/2.b/3/8 code — all inside §15 autonomous scope.

## J. NEXT RECOMMENDATION

**Phase 4 — Real Map via Leaflet + OSM.**

Rationale: the honest placeholder at `/nex-city/map` is a standing invitation to introduce invented pins; the longer the placeholder lives, the more tempting the shortcut. Leaflet + OSM is MIT-licensed, already in use via the Link Page Location Editor (so session knowledge transfers), and introduces zero paid-service cost. Phase 4 can ship read-only public view with the Phase 2.a placement model (even while `approved_by` is always null, the map renders an empty world honestly — matching §5 data integrity).

Alternative: **Phase 5 — `/nex-city/shop/[businessId]` adapter** — lower risk, higher UX payoff (actual merchant destination inside city chrome). Choose 5 if the owner wants to seed real merchants before real geography.

Do NOT recommend: wiring mutation APIs to `/hq/city-environments` before migrations 0052/0053 are applied — that would implicitly authorise a database change Claude is not permitted to make.

---

**Separation-of-identities invariant statement (doctrine §2):**

> Sample 2 is business-controlled identity.
> NEX City is platform-controlled shared world.
> As of this report, the two share zero code paths, zero persistence paths, and zero permission paths. A business's Sample 2 background CANNOT appear inside a NEX City frame, by construction — not by convention.
