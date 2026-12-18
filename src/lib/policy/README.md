# NEX storage-boundary policy — doctrine + code

This directory is the formal implementation of the NEX cost-containment
doctrine. It exists so that the rule *"NEX must not subsidise unlimited
personal messaging, images, videos, voice calls, video calls or
personal content storage for free accounts"* is a function you can call,
not a sentence in a document.

## Status

- ✅ Pure-TypeScript policy functions with unit tests.
- ✅ Zero I/O, zero network, zero Supabase dependency.
- 🚫 **Not yet wired into any route handler.** This is a library; no
     runtime path currently calls `authorizeWrite(...)`. Wiring is a
     later, per-route step gated on owner approval.
- 🚫 Supabase is not connected anywhere in this repo today, so the
     `cloud_business` destination is purely theoretical in the current
     working tree. The policy exists to prevent it becoming accidental
     when a future route is repointed.

## The five mandatory rules (code ↔ doctrine map)

| # | Doctrine | Enforced in code by |
|---|---|---|
| 1 | No automatic NEX cloud storage for free personal accounts | `authorizeWrite` rule 1 — deny `personal_*` + `cloud_business` for `free_personal` |
| 2 | Local-first messaging | The *default* stays local because every write intent today uses `local_server_mock`; the policy is the gate that stops a route from being silently flipped to `cloud_business` |
| 3 | No hidden NEX media relay | Policy does not yet model TURN relay, because CallCentre is a UI-only stub with no signalling; see REMAINING |
| 4 | Paid business storage is a defined service | `authorizeWrite` rule 3 — allow `business_*` + `cloud_business` only for `paid_shop` |
| 5 | No unlimited free consumption | Byte caps and rate limits are already enforced per-route (see `src/lib/ratelimit.ts` and schemas in `src/app/api/*`); this policy composes with them, it does not replace them |

## Account classification

`classifyAccount(subscription)` returns one of:

- `free_personal` — the default. Any missing/expired/cancelled subscription,
  plan `free`, or inactive billing collapses to this class.
- `paid_shop` — plan is `uk_monthly` or `asia_monthly`, status is `active`,
  and `billingActive` is true.

This is a pure function of the subscription row. The policy never trusts
a client hint, URL flag, or header.

## Write-intent taxonomy

Every write in the system can be described as a triple:

```ts
{ accountClass, resource, destination }
```

- `accountClass`: `free_personal` or `paid_shop`
- `resource`: `personal_message` · `personal_attachment` · `personal_call_media`
  · `business_product` · `business_image` · `business_doc`
- `destination`: `local_device` · `local_server_mock` · `cloud_business`

`authorizeWrite` returns `{ allow, reason, [code] }`.
`assertAuthorizedWrite` throws `StorageBoundaryError` on deny with a
structured `.code` property.

## Important: paid tier does NOT buy unlimited personal cloud

Rule 4 keeps `paid_shop` + `personal_*` + `cloud_business` denied. The
paid plan buys business persistence; it does not open a tap for the
user's personal chat media. This matters because the directive's table
says *"Personal messages: local + direct transfer for free"* — but
without this rule, a paid user could accidentally become a loophole
("they pay, so their personal media is fair game").

## What is deliberately NOT in this file

- The actual Supabase client — this repo has no `@supabase/supabase-js`
  dependency and no project is connected.
- Byte-level caps for attachments, images, or video — those live
  per-route in Zod schemas and body-size checks and should NOT be
  duplicated here.
- Rate limiters — see `src/lib/ratelimit.ts`.
- TURN / STUN / WebRTC signalling — CallCentre is currently a
  `getUserMedia` preview only; signalling is a separate gate that has
  not been built. When it is built, a `personal_call_media` +
  `cloud_business` intent (for TURN relay traffic) will be the right
  hook — the policy already denies it by default.

## Running the tests

```
cd D:\nx
node --test --experimental-strip-types \
  src/lib/policy/account-class.test.ts \
  src/lib/policy/storage-boundary.test.ts
```

Current suite: **16 tests covering the full rule matrix.**
