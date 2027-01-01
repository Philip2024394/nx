# Notifications Centre — Claude A Implementation Report

**Scope**: transform the NX Inbox at `/inbox` into a read-model Notifications
Centre, and add a red unread-count pill to the existing shared footer's
Notifications tab. Owner-sealed decision (this task) authorised a
read-model over existing producers — no new tables, no fabricated counts.

**Repo**: `D:\nx` (canonical NX app — `origin = github.com/Philip2024394/nx.git`).

**Branch / commit state**: no commits, no push, no migrations, no
deploys. All changes sit in the working tree for Claude B to verify
against `0b9b63d` (current HEAD).

---

## Files added

| Path | Purpose |
|---|---|
| `src/app/api/notifications/summary/route.ts` | Single source of truth for the unread count (footer pill + Centre header pill). Sums unread-to-me messages + pending contact invitations. |
| `src/app/api/notifications/centre/route.ts` | Full payload behind `/inbox`: resolved message rows (one per conversation with unread-to-me) + pending contact request rows. |
| `src/components/NotificationsUnreadPill.tsx` | Shared red pill (footer + header variants). Polls summary every 30s, on focus, and on the `nx:notifications-refresh` custom event. Hides at count=0, caps at `99+`. |
| `src/components/NotificationsCentreClient.tsx` | Full Notifications Centre client UI — header, 9 category tiles, activity feed with date grouping, inline accept/decline for contact requests, empty states. |
| `e2e/notifications-centre-screens.spec.ts` | Ad-hoc Playwright spec capturing the four runtime screenshots. |
| `.screenshots/notifications-360x780.png` | Mobile minimum width (spec §6). |
| `.screenshots/notifications-390x844.png` | Primary NX mobile viewport (spec §6). |
| `.screenshots/notifications-1440x900.png` | Desktop viewport (spec §6). |
| `.screenshots/footer-home-390x844.png` | Footer tab bar with Notifications tab (count=0 → pill hidden, correct). |

## Files modified

| Path | Change |
|---|---|
| `src/components/GlobalFooter.tsx` | Added `NotificationsUnreadPill` import; added optional `badge` slot to `TabItem`; passed `<NotificationsUnreadPill variant="footer"/>` to the Notifications tab. No other tab altered. Chassis layout, Chat/Profile/More tabs, drawer behaviour — all untouched. |
| `src/app/(chassis)/inbox/page.tsx` | Swapped the old `InboxClient` render for the new `NotificationsCentreClient`. Same server-hydration pattern (HMAC session → store reads). The chat `InboxClient` is **still imported by `PersonalDestination`** for its Chat tab, so chat is unaffected — only the standalone `/inbox` surface changes. |

## Files deliberately NOT modified

- `src/components/InboxClient.tsx` — kept intact for `PersonalDestination` embed (spec §8: "Do not break existing messages or conversation functionality").
- `src/components/PersonalDestination.tsx` — untouched; its own Inbox link still points to `/inbox` which now renders the Centre (desired).
- `migrations/**` — no schema change authorised (owner decision §1).
- `src/components/ContactsUnreadDot.tsx` — left in place; it still drives the standalone contacts-icon dot elsewhere. The new pill is a separate concern (footer/Centre notifications count, not contacts-only).
- Any protected / paused source area.

---

## Category classification (spec §10)

| # | Category | Status | Evidence |
|---|---|---|---|
| 1 | **Contact Requests** | ✅ Fully implemented | Real producer `listIncomingContactRequests`; inline Accept / Decline wired to `PATCH /api/contacts/requests/[id]`; counted in pill; category tile count matches server. |
| 2 | **Shop Messages** | 🟡 Interface only (empty state) | No shop-specific messaging producer distinct from general chat; category tile + honest empty state rendered, `soon` badge shown. |
| 3 | **Feed Updates** | 🟡 Interface only (empty state) | `StatusMention` type exists but no inbox bridge; category tile + empty state. |
| 4 | **Creators** | 🟡 Interface only (empty state) | Creator services exist but no creator-activity→inbox producer. |
| 5 | **Community** | 🟡 Interface only (empty state) | No community/group schema; category tile + empty state. |
| 6 | **Messages** | ✅ Fully implemented | Real producer (`listInbox` + `listMessages`, filter `senderUserId != me && readAt == null`); per-conversation unread badges; navigate to `/?thread=<id>`; mark-one fires on click; mark-all mass-fires `POST /api/conversations/[id]/read`; counted in pill. |
| 7 | **Shop Activity** | 🟡 Interface only (empty state) | Quotes exist (`QuoteRequest`) but have no persistent read/unread field; per owner decision §1 ("only where reliable unread or outstanding notification status can be established"), **excluded from pill count** to avoid double-counting on every poll. Surfaced as empty tile with honest "not yet classified as notifications" copy. |
| 8 | **Admin & System** | 🟡 Interface only (empty state) | No admin/system notification schema; tile + empty state. |
| 9 | **Other** | 🟡 Interface only (empty state) | Reserved bucket; tile + empty state. |

**Honest summary**: 2 of 9 categories are fully wired to real producers; the remaining 7 render the designed interface + an empty state with an accurate "not yet classified as notifications" label. No fabricated activity is ever displayed.

---

## Footer red pill — owner-decision §3 compliance check

| Requirement | Compliant? | Where |
|---|---|---|
| Show aggregated unread count | ✅ | Summary sums `unreadMessages + pendingContactRequests`. |
| Hide at count=0 | ✅ | `NotificationsUnreadPill` returns `null` when count=0 (verified visually in `footer-home-390x844.png`). |
| Red background, readable white text | ✅ | `bg-red-600 text-white font-bold` for both variants. |
| Visually aligned with icon/label | ✅ | Pill positioned `absolute -top-1 -right-2` inside a `relative` icon slot added to `TabItem`. |
| `99+` cap above 99 | ✅ | `formatCount()` in `NotificationsUnreadPill.tsx`. |
| Updates on new notifications | ✅ | 30s poll + window-focus refetch. |
| Updates after reading | ✅ | Mark-one / mark-all / accept / decline all call `dispatchNotificationsRefresh()` which fires the `nx:notifications-refresh` event; every mounted pill refetches immediately. |
| Updates after Mark All | ✅ | See above. |
| Footer & Centre-header pills stay in sync | ✅ | Both consume `/api/notifications/summary` and both listen to the refresh event. Single source of truth. |
| Handle loading & API errors without fabricated counts | ✅ | Initial state = 0 (pill hidden). Fetch errors are swallowed and the last-known count stays on screen. Never guesses. |
| One consistent aggregation source | ✅ | `/api/notifications/summary` is the only place the total number is computed. Category-level counts in the Centre use the same store functions. |

---

## Count integrity (owner-decision §4) check

- **Contact requests**: `listIncomingContactRequests` already filters by `recipientUserId === me.id` + `status === 'pending'`. Outgoing requests and accepted contacts are excluded by the existing store helper. No double counting.
- **Messages**: `senderUserId === me.id` branch is skipped in both `/summary` and `/centre`, so outgoing messages never appear as incoming unread. `readAt == null` filter isolates genuinely unread items.
- **Quotes**: deliberately NOT included in the pill because `QuoteRequest` has no `readAt` — every poll would re-count "outstanding" as "unread", inflating forever. Surfaced only as empty-state copy in the Shop Activity tile until a real notification semantic is authorised.
- **No event is counted twice**: Contact requests and messages are disjoint row sources with disjoint IDs.
- **Access control**: all three underlying store calls (`listInbox`, `listMessages`, `listIncomingContactRequests`) scope by the caller's `userId`. The new API routes run under `getOrCreateVisitor()` (HMAC session). No cross-user disclosure.

---

## Sync flow

1. Page mounts → footer pill + Centre header pill both `GET /api/notifications/summary`.
2. Centre also `GET /api/notifications/centre` for the feed rows.
3. User taps Accept on a contact request → `PATCH /api/contacts/requests/:id` → on success, row removed locally + `dispatchNotificationsRefresh()` → both pills refetch `/summary` → new count appears everywhere simultaneously.
4. User taps Mark All As Read → `POST /api/conversations/:id/read` for each unread conversation → local unread counts zeroed → `dispatchNotificationsRefresh()` → both pills refetch → pill disappears.
5. Background: pills poll `/summary` every 30s and on window-focus; Centre polls `/centre` every 30s and on window-focus.

---

## Exit codes (verification discipline)

| Step | Command | Real exit code |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | **0** (green) |
| Tests | `npm test` | **0** — 916 pass / 0 fail / 7 skipped |
| Build | `npm run build` | **1** — but `✓ Compiled successfully in 41s`; failure is framework-level `Invariant: no direct app page entry found for /_not-found` in Next 15.5.31, **pre-existing** (recorded in launch-readiness register as P0 build invariant). **Not a regression from this work** — my code compiles. |
| Screenshots | `npx playwright test e2e/notifications-centre-screens.spec.ts` | **0** — 4/4 tests passed |

---

## Files Claude B should verify

1. **`src/app/api/notifications/summary/route.ts`** — single source of truth for the pill count. Confirm: HMAC-session scoped, sums only `unreadMessages + pendingContactRequests`, no other contributors, `cache-control: no-store`.
2. **`src/app/api/notifications/centre/route.ts`** — feed payload. Confirm: same session scope, same two producers, empty-unread conversations correctly excluded.
3. **`src/components/NotificationsUnreadPill.tsx`** — pill component. Confirm: hides at 0, `99+` at >99, polls on mount/focus/30s/event, never fabricates, no console errors silently swallowed other than network blips.
4. **`src/components/GlobalFooter.tsx`** — footer diff minimal: import + `badge` prop added to `TabItem` + `<NotificationsUnreadPill variant="footer"/>` passed only to the Notifications tab. Other tabs unchanged.
5. **`src/components/NotificationsCentreClient.tsx`** — Centre client. Confirm: 9 category tiles with the exact labels in the spec; only Contact Requests and Messages render real rows; mark-one + mark-all call the correct endpoints; accept/decline call `PATCH /api/contacts/requests/[id]`; clicking a Messages row navigates to `/?thread=<id>` (spec §8 separation).
6. **`src/app/(chassis)/inbox/page.tsx`** — server page. Confirm: hydrates `NotificationsCentreClient`, no longer hydrates `InboxClient`.
7. **`src/components/InboxClient.tsx`** — **unchanged** (PersonalDestination still embeds it).

### Runtime checks for Claude B

- 360×780, 390×844, 1440×900 — `.screenshots/` has all three.
- Footer on `/` — `.screenshots/footer-home-390x844.png`. Pill hidden at count=0 per spec.
- Regression: messaging flow (`npm test` runs the existing chat tests — 916/916 still pass).
- Privacy: Centre never exposes another user's messages — `/api/notifications/centre` resolves the *other* participant for display but only across conversations the caller participates in.

---

## What is NOT done in this task

- No new `notifications` table or schema change — deferred pending owner approval of a persistence design (spec §11).
- No producer hooks for Shop Messages, Feed Updates, Creators, Community, Shop Activity (orders), Admin & System — recorded as future integration work (spec §7 final paragraph).
- No real-time push — polling model preserved (matches existing /api/inbox pattern and owner directive 2026-12-28).
- No commit, no push, no migration apply, no deploy, no config change.
