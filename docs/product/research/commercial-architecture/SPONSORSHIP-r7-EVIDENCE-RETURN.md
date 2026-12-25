# NEX Sponsorship — r7 Owner Direction and Evidence Return

**Status:** Companion research pack to `SPONSORSHIP-OWNER-DECISION-PACK.md` (sealed at r7). This document does **not** alter the sealed register.
**Scope:** Research, analysis and verification only. No source edits, no migrations, no commits/pushes, no deployment, no payment activation, no legal or accounting engagement, no implementation authority requested or assumed.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`). Not nexapp.
**Date:** 2026-12-25.
**Sealed register preserved:** P1 Option I CONFIRMED SEALED · P5 mandatory cap CONFIRMED SEALED · P6 overperformance display-never-bill CONFIRMED SEALED · P7 fraud FRAMEWORK CONFIRMED SEALED · P11 RESOLVED via R-A (subsumed into P1). Open: P3 HOLD · P9 CONDITIONAL HOLD per-rule · P10 AMENDED NOT YET SEALED · Q2 / Q11 / Q22 / Q25 OPEN.

---

## §0 Governance preamble

Three principles govern this pack. They are not negotiable within this document.

1. **Honest disclosure.** No capability may be described in advertiser-visible or creator-visible surfaces as available if the code does not persist it, attribute it, or report it today. Every claim must survive line-reference verification.
2. **Creator fairness.** False positives cost creators money. Any rule, cap, or removal action that could reduce a creator's earnings must include an appeal path, an evidence trail, and a reviewer separate from the automated system that raised it.
3. **Separation of products.** Live Sponsorship (advertiser-funded commercial arrangement, rate card, split 65/30/5 of B) and Creator Hire (direct creator↔customer arrangement, 0% NEX commission) remain absolute. Neither inherits the other's rules. Neither may be cross-funded.

The sealed register remains sealed. r7 is the current sealed state. Anything in this document that proposes a decision is proposed for owner seal; it is not sealed by Claude.

---

## §1 P3 Commission workload-assumption test

### 1.1 Why this test exists

r6 modelled the commission at a nominal 1.5h creator workload on a £28 / £30 campaign. r7 confirmed P3 remains **HOLD** with £30 as the preferred candidate subject to advertiser affordability. The 1.5h assumption was flagged as untested.

The question r7 asks is: **if actual creator effort varies realistically between a short brief post and a heavy multi-cut production, what does the creator earn per actual hour across Stripe scenarios S1/S2/S3?** If the £/h at the heavier workloads falls below a defensible floor, the £30 preference needs either (a) a published maximum-workload boundary that advertisers are bound to, or (b) a higher price candidate, or (c) an explicit disclosure to creators that £30 campaigns are intended only for shorter deliverables.

### 1.2 Invariants used in the arithmetic

- G = gross advertiser charge.
- V = optional advertiser VAT pass-through (set to £0 in this test; VAT is a pass-through, not revenue).
- P = Stripe fee under scenario.
- B = G − V − P.
- Split of B: Creator 65% · NEX 30% · Reserve 5%. **Permanent invariant.** Never varied.
- Rounding method: M1 (residual-to-reserve, half-up). Q25 unsealed — M1 is the working default.
- S1 UK: 1.5% + £0.20.
- S2 EEA: 2.5% + £0.20.
- S3 International: 3.25% + £0.20.

### 1.3 Realistic workload scenarios

| ID | Workload | Realistic creator effort |
|---|---|---|
| W1 | Short brief post | 1.5h (baseline from r6; one deliverable, light edit) |
| W2 | Standard reel | 3.0h (script, one shoot, one edit pass) |
| W3 | Reel + revisions | 4.5h (as W2 + one advertiser revision round) |
| W4 | Product review | 6.0h (hands-on use, testing, structured review deliverable) |
| W5 | Heavy multi-cut | 8.0h (multi-shot, multi-location or multi-product, multi-cut edit) |

These are research scenarios for the test, not a contractual deliverable schedule. A deliverable schedule is a separate commercial artefact and would need owner seal.

### 1.4 Per-charge arithmetic (£28 and £30 candidates)

**£28 campaign.**

| Scenario | P | B | Creator 65% | NEX 30% | Reserve 5% |
|---|---|---|---|---|---|
| S1 UK | £0.62 | £27.38 | £17.80 | £8.21 | £1.37 |
| S2 EEA | £0.90 | £27.10 | £17.62 | £8.13 | £1.35 |
| S3 Intl | £1.11 | £26.89 | £17.48 | £8.07 | £1.34 |

**£30 campaign.**

| Scenario | P | B | Creator 65% | NEX 30% | Reserve 5% |
|---|---|---|---|---|---|
| S1 UK | £0.65 | £29.35 | £19.08 | £8.81 | £1.47 |
| S2 EEA | £0.95 | £29.05 | £18.88 | £8.72 | £1.45 |
| S3 Intl | £1.18 | £28.82 | £18.73 | £8.65 | £1.44 |

(Arithmetic carried through from r6 §4.1. M1 rounding; residual-to-reserve half-up. These are the per-charge amounts before any workload division.)

### 1.5 Creator £/hour by workload and scenario

**£28 campaign — creator earnings per actual hour of work.**

| Workload | Hours | S1 UK | S2 EEA | S3 Intl |
|---|---|---|---|---|
| W1 brief | 1.5 | **£11.87** | £11.75 | £11.65 |
| W2 reel | 3.0 | £5.93 | £5.87 | £5.83 |
| W3 reel+rev | 4.5 | £3.96 | £3.92 | £3.88 |
| W4 review | 6.0 | £2.97 | £2.94 | £2.91 |
| W5 heavy | 8.0 | £2.23 | £2.20 | £2.19 |

**£30 campaign — creator earnings per actual hour of work.**

| Workload | Hours | S1 UK | S2 EEA | S3 Intl |
|---|---|---|---|---|
| W1 brief | 1.5 | **£12.72** | £12.59 | £12.49 |
| W2 reel | 3.0 | £6.36 | £6.29 | £6.24 |
| W3 reel+rev | 4.5 | £4.24 | £4.20 | £4.16 |
| W4 review | 6.0 | £3.18 | £3.15 | £3.12 |
| W5 heavy | 8.0 | £2.39 | £2.36 | £2.34 |

### 1.6 Findings

- **The 1.5h baseline is the only workload at which a £30 S1 campaign clears UK Real Living Wage as a market benchmark.** £12.72/h at W1·S1 sits above the current £12.60 Real Living Wage reference; every other cell is below it, and workloads W3–W5 fall well below any reasonable hourly comparison.
- **£28 is weaker than £30 at the same workload** by roughly 7% per hour and never clears Real Living Wage even at W1.
- **The £/h falls fastest between W1 and W2** (halving) and flattens thereafter. The commercial exposure is therefore concentrated in the "did the advertiser reasonably expect a 3h+ deliverable" risk.
- §4.1 reframe remains valid: Real Living Wage is a **market benchmark**, not a creator entitlement. Creators are not guaranteed any specific £/h by NEX.

### 1.7 Recommendations for owner seal of P3

Three paths are offered. Choose one; none are sealed by Claude.

- **P3-A — Seal £30, publish maximum-workload boundary.** £30 is sealed as the price. NEX publishes a maximum deliverable envelope (e.g. "campaigns at this tier do not require more than one scripted deliverable with up to one revision"). Advertisers who want heavier work book a higher tier (not yet designed) or buy multiple campaigns. **Creator-fairness strength:** advertiser cannot escalate scope unilaterally. **Honest-disclosure requirement:** boundary must appear in advertiser booking UI, in creator-side agreement, and in dispute pathway.
- **P3-B — Seal £30, ship with no boundary, publish creator advisory.** £30 is sealed. No maximum deliverable envelope. Creators are advised that heavier workloads reduce their effective £/h and that they may decline scope that exceeds comfortable effort. **Creator-fairness weakness:** places the refusal burden on the creator; refusal may chill future bookings. **Not recommended** unless an independent complaint channel is live.
- **P3-C — Delay P3 seal pending higher tier design.** £30 is not sealed. A second price tier (research, not £35 specifically) designed for W3–W5 deliverables is scoped first. P3 reopens after that tier is drafted. **Trade-off:** delays commercial launch of the sealed pieces; keeps P3 honest.

Recommendation ranking: **P3-A > P3-C > P3-B.** P3-A satisfies honest-disclosure and keeps creator effort bounded without blocking launch.

---

## §2 P9 fraud taxonomy — eight per-rule decision sheets

Each sheet records one proposed rule. Each sheet has eight facets. Nothing here is sealed; r7 recorded P9 as CONDITIONAL HOLD per-rule.

Common principles across all rules:
- **False positive cost falls on creators.** Default posture is reviewer-in-the-loop before earnings are reduced.
- **Shared devices are legitimate.** Household, workplace, and shared-mobile cases are common and must not be scored as fraud.
- **Evidence must be retained for the appeal window** so a reviewer can see the exact signals the rule fired on.
- **Automated suspension without appeal is not acceptable** for any rule that reduces earnings.

### 2.1 Rule (a) — Repeat views from the same session do not count as unique

**Facet 1 — Exact proposed rule.** Within a session (one logged-in NX identity on one device), repeated views of the same campaign-post pair contribute at most one unique-viewer increment.
**Facet 2 — Legitimate user behaviour affected.** A viewer who re-opens the Feed and lands on the same campaign post naturally; a viewer who shares the post to a friend in Chat and reopens their own view; a viewer who scrolls past and swipes back.
**Facet 3 — Shared-device / repeat-view edge cases.** On a shared device, two different household members may use the same session if not logged out. Current code has no multi-identity-per-device detection. A legitimate second viewer on the same session would be lost.
**Facet 4 — False-positive scenarios.** Session cookie survives a different person's use → second viewer is suppressed. Browser restore after crash re-opens post → second view suppressed correctly.
**Facet 5 — Impact on creator earnings.** Low. This rule reduces inflated counts; it suppresses one marginal case (shared device second viewer). Band advancement under P1 flat-1.0 is based on unique viewers so this does bite at the margin.
**Facet 6 — Appeal / review mechanism.** Creator cannot see which views were suppressed. Appeal is only meaningful if the reviewer has access to the raw session events. Requires per-session audit trail.
**Facet 7 — Audit evidence required.** Session id · identity id (nullable for guest) · campaign id · post id · timestamp · first-view-in-session flag.
**Facet 8 — Safe-to-implement verdict.** **Conditional yes** — only once session identity capture is implemented AND reviewer access to audit events is built. Not safe to implement before either.

### 2.2 Rule (b) — Views below watch-time threshold do not count

**Facet 1 — Exact proposed rule.** A view contributes to the watch-time-crossed signal (one of the five sealed verifiable signals in P1) only if the viewer crosses a defined watch-time threshold (e.g. N seconds or M% of post duration).
**Facet 2 — Legitimate user behaviour affected.** A viewer who genuinely skips a post is correctly not counted. A viewer who pauses for a legitimate interruption and returns past the threshold is correctly counted.
**Facet 3 — Shared-device / repeat-view edge cases.** On a slow network, buffer time can inflate apparent watch-time. On a fast network, a viewer may absorb the content faster than the threshold assumes.
**Facet 4 — False-positive scenarios.** None in the direction of unfairly crediting. The risk direction is the opposite — **under**-counting genuine views on devices where playback stalls. That is a creator-earnings risk.
**Facet 5 — Impact on creator earnings.** Direct. Watch-time-crossed is a sealed signal under P1. Threshold choice affects band advancement.
**Facet 6 — Appeal / review mechanism.** Threshold must be published to creators (not advertiser-visible). A creator who suspects stalled-playback under-counting has no redress today.
**Facet 7 — Audit evidence required.** Per-view playback event stream with elapsed time + stall markers. Not currently persisted.
**Facet 8 — Safe-to-implement verdict.** **Conditional yes** — only once playback telemetry exists AND threshold is published AND an appeal channel is live. Threshold must be chosen and sealed separately.

### 2.3 Rule (c) — Shop clicks from the same identity within short window do not multi-count

**Facet 1 — Exact proposed rule.** The sealed Shop-clicks signal in P1 is credited at most once per campaign-post pair per identity within a defined short window (e.g. 10 minutes).
**Facet 2 — Legitimate user behaviour affected.** A viewer who clicks through, returns to Feed, clicks again to re-check a price → one credit instead of two. Reasonable.
**Facet 3 — Shared-device / repeat-view edge cases.** Two household members both click through on the same unauthenticated device within 10 minutes — currently indistinguishable without session identity.
**Facet 4 — False-positive scenarios.** A single person clicking twice is not fraud but is correctly deduped. The rule direction is defensible.
**Facet 5 — Impact on creator earnings.** Modest. Reduces inflated click counts. Does not fire against legitimate distinct clickers if identity is captured.
**Facet 6 — Appeal / review mechanism.** Creator-side needs no appeal under this rule because credit is awarded at least once. No earnings reduction below the one-credit floor.
**Facet 7 — Audit evidence required.** Click event with identity id (nullable) + timestamp + campaign id + post id.
**Facet 8 — Safe-to-implement verdict.** **Conditional yes** — only once Shop-click events are persisted with campaign attribution. Current code does not persist click events (see §4 Event 5).

### 2.4 Rule (d) — Enquiries without substantive message content do not credit

**Facet 1 — Exact proposed rule.** The sealed enquiry signal in P1 credits only when the viewer sends a message of non-trivial length through NEX Chat attached to the campaign-post.
**Facet 2 — Legitimate user behaviour affected.** A genuine "how much is shipping to Jakarta?" enquiry credits. A one-word "?" or an emoji-only message does not.
**Facet 3 — Shared-device / repeat-view edge cases.** Shared devices rarely affect this rule since Chat requires an identified NX user to send.
**Facet 4 — False-positive scenarios.** A legitimate short-but-meaningful enquiry (e.g. "price?") could be scored as trivial. Threshold must be carefully chosen.
**Facet 5 — Impact on creator earnings.** Material. Enquiries are a sealed verifiable signal and drive band advancement.
**Facet 6 — Appeal / review mechanism.** Creators must be able to see which enquiries were counted and which were not, on their own earnings dashboard (does not exist today — see §4 Event 6).
**Facet 7 — Audit evidence required.** Message id + character count + campaign id + sender identity + timestamp.
**Facet 8 — Safe-to-implement verdict.** **Not safe today.** Chat event has no campaign_id attachment today (§4 Event 6). Attachment must be built first.

### 2.5 Rule (e) — Verified purchases require Shop completion, not initiation

**Facet 1 — Exact proposed rule.** The sealed verified-purchase signal in P1 credits only on completed Shop checkout, not on cart creation or payment-intent initiation.
**Facet 2 — Legitimate user behaviour affected.** A customer who abandons checkout is correctly not credited. A completed buyer credits.
**Facet 3 — Shared-device / repeat-view edge cases.** Not applicable — purchase requires payment identity.
**Facet 4 — False-positive scenarios.** None in the direction of unfairly crediting. Risk direction: **under**-counting delayed captures (e.g. async payment methods that take days to settle). Creator could appear to under-perform mid-campaign.
**Facet 5 — Impact on creator earnings.** Direct. Verified purchase is a sealed signal.
**Facet 6 — Appeal / review mechanism.** Creator needs visibility into pending-but-not-settled transactions attributed to their campaign.
**Facet 7 — Audit evidence required.** Shop transaction id + settlement state + campaign attribution + timestamp. Not persisted today (§4 Event 7).
**Facet 8 — Safe-to-implement verdict.** **Not safe today.** Shop transactions have no campaign attribution. Attribution must be built first.

### 2.6 Rule (f) — Views originating from the advertiser's own identity do not credit

**Facet 1 — Exact proposed rule.** Views, clicks, and enquiries from the advertiser account that booked the campaign (or known related accounts) do not credit against that same campaign's verifiable signals.
**Facet 2 — Legitimate user behaviour affected.** An advertiser previewing their own campaign is a normal QA behaviour. Not credit-worthy.
**Facet 3 — Shared-device / repeat-view edge cases.** An advertiser's household member viewing legitimately would be caught by any over-broad "related accounts" definition. Scope must be narrow.
**Facet 4 — False-positive scenarios.** "Known related accounts" is dangerous if based on shared device or shared network. Only shared payment identity or verified corporate ownership should count.
**Facet 5 — Impact on creator earnings.** Low. Few advertisers inflate their own campaigns deliberately; those who do currently gain fake band advancement that costs NEX in payouts.
**Facet 6 — Appeal / review mechanism.** Advertiser can see which of their views were suppressed. Creator does not see advertiser identity directly but sees aggregate suppression if a pattern emerges.
**Facet 7 — Audit evidence required.** Advertiser identity + view event + exclusion reason. Must be explicit.
**Facet 8 — Safe-to-implement verdict.** **Conditional yes** — only if "related accounts" is defined narrowly (shared payment instrument or explicit corporate link only, not shared IP or device).

### 2.7 Rule (g) — Rapid repeated signals from new or unverified accounts receive reduced weight

**Facet 1 — Exact proposed rule.** Where many signals (views, clicks, enquiries) originate within a short window from accounts with no established history on NEX, those signals receive reduced weight until the accounts age or verify.
**Facet 2 — Legitimate user behaviour affected.** A genuine viral post that attracts new sign-ups would be affected — new viewers are legitimate. This is the single most dangerous rule to creators.
**Facet 3 — Shared-device / repeat-view edge cases.** Viral growth inherently creates many new accounts fast. This rule punishes precisely the case creators most want to be rewarded for.
**Facet 4 — False-positive scenarios.** Legitimate viral growth. Legitimate collaborative campaigns where the advertiser drives first-time viewers to NEX.
**Facet 5 — Impact on creator earnings.** **High risk of severe false positive.** If sealed as proposed, creators can lose significant earnings during legitimate growth events.
**Facet 6 — Appeal / review mechanism.** Essential. Appeal must be fast enough to matter within the campaign window.
**Facet 7 — Audit evidence required.** New-account event stream + age distribution + verification state at signal time + reviewer decision log.
**Facet 8 — Safe-to-implement verdict.** **Not safe as proposed.** Recommend rephrasing to "flag for review, do not auto-reduce weight." Owner-level reviewer makes the call on whether a cluster is genuine growth or coordinated inflation.

### 2.8 Rule (h) — Clear pattern-matched inflation (e.g. identical timing bursts, bot signatures) is excluded

**Facet 1 — Exact proposed rule.** Where signals exhibit clear automated-pattern indicators (identical sub-second timing across many accounts, known bot user-agents, scripted navigation paths), those signals are excluded.
**Facet 2 — Legitimate user behaviour affected.** None under a strict pattern-match definition. Problem lies in loose definitions.
**Facet 3 — Shared-device / repeat-view edge cases.** Not applicable if pattern-match is strict (sub-second synchronisation is not organic).
**Facet 4 — False-positive scenarios.** A legitimate push notification causing many users to open NEX at once could look like a burst. Define pattern to require sub-second (not multi-second) synchronisation.
**Facet 5 — Impact on creator earnings.** Low under strict definition. Creator is unlikely to lose legitimate signals; the signals excluded are not ones a human viewer contributed to.
**Facet 6 — Appeal / review mechanism.** Required but low volume expected.
**Facet 7 — Audit evidence required.** Per-signal timing precision + user-agent + navigation path + pattern-match reason.
**Facet 8 — Safe-to-implement verdict.** **Conditional yes** — only with strict pattern definition sealed as a separate artefact, plus audit trail, plus appeal.

### 2.9 P9 cross-rule summary

| Rule | Safe-to-implement today | Blocked on |
|---|---|---|
| (a) same-session repeat | Conditional | Session identity capture + reviewer audit access |
| (b) below watch-time | Conditional | Playback telemetry + published threshold + appeal |
| (c) same-identity click window | Conditional | Click events persisted (§4 Event 5) |
| (d) trivial enquiry | Not safe today | Chat campaign_id attachment (§4 Event 6) |
| (e) uncompleted purchase | Not safe today | Shop transaction campaign attribution (§4 Event 7) |
| (f) advertiser self-views | Conditional | Narrow "related accounts" definition |
| (g) new-account rapid signals | **Not safe as proposed** | Rephrase to flag-for-review, not auto-reduce |
| (h) pattern-matched inflation | Conditional | Strict pattern definition + audit + appeal |

**None of the eight rules is safe to implement today without additional infrastructure.** Rules (d), (e), (g) carry the most creator-earnings exposure if sealed carelessly.

---

## §3 P10 drafts — five pre-approval items

P10 is **AMENDED NOT YET SEALED.** The amendments below are proposed for owner seal; they are not sealed by Claude.

### 3.1 r7-i — Exact deliverable wording under M-1 (narrow scope)

M-1 scopes the "Live footer rail delivery" guarantee narrowly: NEX guarantees **booking**, **rendering**, and **viewer-specific product-interest suppression**. NEX does **not** guarantee advertiser-visible impression reporting, click reporting, enquiry attribution, verified-purchase attribution, category-aware rotation, or any advertiser dashboard metric.

**Proposed advertiser-facing wording (ready for seal):**

> "When you book a Live footer placement, NEX will:
> - record your booking as confirmed when capacity is available,
> - render your product card to viewers whose current page view is assigned to your campaign during your campaign window, and
> - respect viewer-specific product-interest suppression so that viewers who have already enquired on your product are not shown the same product again.
>
> At this time, NEX does **not** provide: advertiser-visible impression counts, click counts, enquiry attribution, verified-purchase attribution to your specific campaign, or category rotation guarantees. These reporting capabilities are under development and will be announced when verified. Your booking is not conditional on these capabilities."

**Rationale.** Every claim in this wording maps to code that exists today (see §4). No claim exceeds current capability. Explicitly disclaims what is missing.

### 3.2 r7-ii — Campaign duration default

A 7-day default campaign duration is proposed, with the following constraints:

- **Minimum duration:** 1 day. Shorter campaigns create disproportionate operational overhead and are harder to detect fraud on.
- **Maximum duration:** 30 days per single booking. Longer campaigns must be split into sequential 30-day bookings so that the cap and rate card can be re-asserted.
- **Early termination by advertiser:** permitted; triggers settlement flow at r7-iii.
- **Early termination by creator for safety/legal reasons:** permitted at r7-v; no financial penalty to creator.
- **Early termination by NEX for policy reasons:** permitted at r7-v; settlement preserves creator's earned fraction.
- **Auto-renewal:** off by default. Owner-sealed invariant from prior work (no auto-charge, no auto-renewal) preserved.

**Rationale.** 7 days is short enough that viewer-side signal patterns are legible (a bad campaign is detectable within 7 days); long enough that the booking and settlement overhead is amortised. 30-day maximum keeps the cap re-assertable.

### 3.3 r7-iii — Refund and settlement wording

Four cases are distinguished. Each has a separate rule.

**Case A — Unused pre-authorisation (campaign never confirmed).** The pre-authorisation is released or refunded in full. No split applies. No creator earnings recorded.

**Case B — Earned settlement at campaign end or early termination.** Of the gross collected (G), the split is 65% Creator · 30% NEX · 5% Reserve of B = G − V − P (permanent invariant). If the campaign ran only part of its intended duration because the advertiser terminated early, the collected G is the amount already charged; the split still applies. **No proportional refund to advertiser once rendering has begun.**

**Case C — Safety or legal removal by NEX or creator.** The creator's earned fraction is preserved based on days or page views rendered up to the removal moment. NEX keeps its 30% on that earned fraction. The remainder of the pre-auth (unrendered future days) is refunded to the advertiser. 5% reserve on the earned fraction is preserved for the reserve pool.

**Case D — Advertiser-requested removal for commercial reasons.** Treated as Case B. Advertiser requesting removal because they changed their mind does not entitle them to a proportional refund of rendered time. Only the unrendered portion is refundable, and only at NEX's discretion (not an entitlement).

**Rationale.** Case C is the only case where the advertiser gets any refund after rendering has begun, and only on the unrendered portion. This protects creators from advertisers who book and then cancel to exploit a loose refund rule.

### 3.4 r7-iv — Evidence retention and audit access

**What is retained.**

- Every booking state transition (requested, confirmed, cancelled, expired, renewed) with timestamp, actor, prior state.
- Every page view assigned to a campaign (page id, session id or guest id, campaign id, placement id, timestamp).
- Every suppression decision (viewer id or guest id, product id, suppression reason).
- Every removal decision (campaign id, removal reason code, actor identity, settlement outcome, reviewer identity if applicable).
- Every appeal (appellant identity, campaign id, grounds, reviewer decision, timestamp).

**How long.** Minimum 12 months from campaign end. Legal holds extend retention until the hold is lifted. Creator and advertiser can access their own records at any time within the retention window.

**Who can access.**

- Advertiser sees their own booking + settlement records only.
- Creator sees their own earnings + removals + appeals only.
- NEX reviewers see any record relevant to a specific case under a documented reviewer role.
- No bulk or cross-party access is provided to any party other than NEX reviewers.

**Deletion rules.**

- Post-retention: records are anonymised (identity fields hashed), not fully deleted, so that aggregate statistics remain usable for fraud pattern detection without preserving individual identity.
- GDPR / local privacy right-to-erasure: honoured on request for identity fields; aggregate signal records are retained in anonymised form as a legitimate interest.

### 3.5 r7-v — Creator safety and legal removal protections

**Rule.** A creator can request removal of their participation in a confirmed Live sponsorship campaign at any time for a legitimate safety, legal, or personal reason, without financial penalty.

**Legitimate reasons recognised.**
- Threat to personal safety.
- Legal advice or direction (including lawyer, regulator, court).
- Material misrepresentation by advertiser (e.g. the actual product differs from the brief).
- Public health, scam, or harm emerging from the advertiser's conduct.
- Owner-approved other (case-by-case, logged).

**Explicitly not recognised as creator safety/legal reasons.**
- Change of mind.
- Better offer from a competing advertiser.
- Dislike of audience reception.

Those three are commercial withdrawal and are treated under r7-iii Case D.

**What is preserved on legitimate safety/legal removal.**
- Creator's earned fraction up to the removal moment is preserved.
- Creator's rating, standing, and account are not reduced for exercising this right.
- Evidence of the removal (reason, actor, review) is retained per r7-iv.

**What advertisers get on legitimate safety/legal removal.**
- Unrendered portion refunded (r7-iii Case C).
- Advertisers are informed that the removal was initiated for safety/legal reasons without disclosing the creator's specific grounds, unless disclosure is compelled by law.

**Appeal.** An advertiser who believes the creator's safety/legal removal was misused can appeal to a NEX reviewer. The reviewer may reclassify the removal as Case D and recover the proportional settlement from the creator's reserve.

---

## §4 Live footer rail — event capability matrix

Seven events are modelled. Six facets are reported per event. Verdicts are drawn from direct code inspection of `D:/nx`. This matrix is the honest basis for what §3.1 (r7-i) can and cannot promise.

### 4.1 Facets definition

- **F1 Existing implementation.** Does any code cause this event to occur today? File:line reference.
- **F2 Persisted.** Is the event written to durable storage (JSON sidecar, DB)?
- **F3 Attributable.** Is the persisted record tied to a specific viewer (or guest), campaign, and placement?
- **F4 Advertiser-visible reporting.** Does any advertiser-facing surface show this event?
- **F5 Test coverage.** Does an e2e or integration test assert the persisted event exists?
- **F6 Verdict.** DELIVERABLE / PARTIAL / NOT DELIVERABLE for honest-disclosure purposes.

### 4.2 Event 1 — Booking confirmed

| Facet | Finding |
|---|---|
| F1 | `src/app/api/live/sponsorship/transition/route.ts:84-86` sets `confirmedAt` on the `confirm` transition. |
| F2 | JSON sidecar `data/live-sponsorship.json` persists the confirmed record. |
| F3 | Record ties advertiser, creator, campaign id, confirmedAt timestamp. |
| F4 | `/me/sponsorship/advertiser/[advertiserId]` renders agreement details from this record. |
| F5 | `e2e/sponsorship-booking.spec.ts` test 2 lines 109-142 verifies `confirmedAt` is set. |
| F6 | **DELIVERABLE.** |

### 4.3 Event 2 — Placement eligible

| Facet | Finding |
|---|---|
| F1 | Eligibility is computed at request time by `src/app/api/live/footer/placements/route.ts` around line 56 and `src/lib/live/footer/eligibility.ts`. |
| F2 | **Not persisted.** Recomputed each request. |
| F3 | Current eligibility criteria are publish + non-deleted + image present (eligibility.ts). No viewer-specific suppression is persisted. |
| F4 | No advertiser-visible eligibility surface. |
| F5 | E2 `e2e/footer-placement.spec.ts:75-86` asserts that cards render; does not assert persisted eligibility event. |
| F6 | **PARTIAL.** Computation exists; evidence does not. |

### 4.4 Event 3 — Placement rendered

| Facet | Finding |
|---|---|
| F1 | `src/components/live/footer/FooterPlacementRail.tsx:54-164` renders `FooterCard`. No side-effect records a render event. |
| F2 | **Not persisted.** |
| F3 | No render event means no attribution. |
| F4 | None. |
| F5 | E2 tests confirm DOM render; no persistence assertion. |
| F6 | **NOT DELIVERABLE.** Honest-disclosure: cannot claim "we recorded N render events for your campaign." |

### 4.5 Event 4 — Impression recorded

| Facet | Finding |
|---|---|
| F1 | No `/api/live/footer/*/impression` endpoint. No impression recording in `FooterCard.tsx`. |
| F2 | **Not persisted.** |
| F3 | No impression event. |
| F4 | `AdvertiserAgreements` component lines 51-69 renders `creatorMetricsById` which is creator-level aggregate, not impression count attributable to a campaign. |
| F5 | No test. |
| F6 | **NOT DELIVERABLE.** Impression reporting is a R-category gap. |

### 4.6 Event 5 — Click recorded

| Facet | Finding |
|---|---|
| F1 | `src/components/live/footer/FooterCard.tsx:31-67` renders a plain Next.js Link at line 36 with a source tag in the URL. No pre-navigation click event is persisted. |
| F2 | **Not persisted.** |
| F3 | Source tag in URL carries placement source (PAID or ORGANIC) but not campaign attribution. |
| F4 | None. |
| F5 | `e2e/footer-placement.spec.ts:88-101` E3 verifies the URL contains the source tag. Does not verify any persisted click record. |
| F6 | **NOT DELIVERABLE.** |

### 4.7 Event 6 — Enquiry recorded

| Facet | Finding |
|---|---|
| F1 | NEX Chat allows enquiries. No campaign id is attached to a Chat event. |
| F2 | Chat messages persist; campaign attribution does not. |
| F3 | Enquiry cannot be tied to a specific campaign today. `AdvertiserAgreements` renders `creatorMetricsById` (creator-level aggregate, lines 51-69). |
| F4 | Creator-level only. |
| F5 | No campaign-specific enquiry test. |
| F6 | **NOT DELIVERABLE.** Blocks P9 rule (d) and the P1 enquiries signal from being verifiable at campaign level. |

### 4.8 Event 7 — Verified purchase recorded

| Facet | Finding |
|---|---|
| F1 | Shop transactions exist. No campaign id or source attribution on the transaction. |
| F2 | Transactions persist; campaign attribution does not. |
| F3 | Verified purchase cannot be tied to a specific campaign today. |
| F4 | Creator-level only. |
| F5 | No campaign-specific purchase test. |
| F6 | **NOT DELIVERABLE.** Blocks P9 rule (e) and the P1 verified-purchase signal from being verifiable at campaign level. |

### 4.9 Narrative gaps

Five specific infrastructure absences block the five NOT-DELIVERABLE events.

- **G1 No event-write path on render.** No hook in `FooterPlacementRail` or `FooterCard` writes a render or impression event. Would require a server endpoint and a client-side beacon.
- **G2 No click event persistence.** FooterCard navigates directly via Next Link. Would require a click-beacon endpoint or a server-side redirect that logs attribution before forwarding.
- **G3 No campaign attribution on Chat enquiry.** Chat event schema does not include campaign id. Attaching it is a schema change.
- **G4 No campaign attribution on Shop transactions.** Shop transaction schema does not include campaign id or source id. Attaching it is a schema change.
- **G5 No campaign-specific advertiser dashboard.** `AdvertiserAgreements` renders creator-level metrics only. Campaign-specific impression/click/enquiry/purchase counts would require both events G1-G4 to exist and a dashboard to read them.

### 4.10 Honest-disclosure implications

| Event | Claim that is honest today | Claim that MUST NOT be made today |
|---|---|---|
| 1 Booking | "Your booking is confirmed." | — |
| 2 Eligibility | — | "Your placement is eligible for N page views." |
| 3 Render | — | "Your card rendered N times." |
| 4 Impression | — | "Your campaign received N impressions." |
| 5 Click | — | "Your campaign received N clicks." |
| 6 Enquiry | — | "N viewers enquired about your product via your campaign." |
| 7 Purchase | — | "N verified purchases attributed to your campaign." |

The r7-i deliverable wording in §3.1 is drafted to be consistent with this table.

---

## §5 BUILT / WIRED / VERIFIED / REMAINING / BLOCKED

### 5.1 BUILT (code exists in D:/nx, not necessarily wired end-to-end)

- Booking state machine (`src/app/api/live/sponsorship/transition/route.ts`, `src/components/live/BookingFlow.tsx:180-265`).
- JSON sidecar persistence (`data/live-sponsorship.json`).
- Footer placement computation (`src/app/api/live/footer/placements/route.ts:111-133` deterministic page-key hash; lines 71-76 confirmedAt gate).
- Footer rail rendering (`src/components/live/footer/FooterPlacementRail.tsx` main component; `pageKey` + `pageCreatorUserId` props; useEffect dep at line 100).
- Footer card rendering (`src/components/live/footer/FooterCard.tsx:31-67` with source-tagged Link at line 36).
- Footer config (`src/lib/live/footer/config.ts:29` FOOTER_MAX_SLOTS=1; lines 54-55 FOOTER_SOURCE_ORGANIC/PAID; lines 26-27 defer category-exclusion to Batch E).
- Eligibility function (`src/lib/live/footer/eligibility.ts`).
- Advertiser agreement surface (`/me/sponsorship/advertiser/[advertiserId]/page.tsx:34-73`).
- Creator metrics aggregate (`AdvertiserAgreements` component lines 51-69 — creator-level).
- Creator identity visual hierarchy acceptance (`src/components/live/PostCard.tsx:92-96` z-20).

### 5.2 WIRED (end-to-end from booking to render)

- Booking to render path: confirmed campaign → page-key hash → eligibility compute → FooterPlacementRail → FooterCard DOM.
- Booking to advertiser agreement surface: confirmed campaign → `/me/sponsorship/advertiser/[advertiserId]`.

### 5.3 VERIFIED (asserted by executable tests in D:/nx)

- `e2e/sponsorship-booking.spec.ts` test 2 lines 109-142 — asserts confirmedAt is set on confirm transition.
- `e2e/footer-placement.spec.ts:75-86` E2 — asserts footer cards render.
- `e2e/footer-placement.spec.ts:88-101` E3 — asserts URL contains source tag.
- `e2e/footer-placement.spec.ts:143-210` E6 — asserts booking integration.

### 5.4 REMAINING (identified, scoped, not built)

- G1 render/impression event write path.
- G2 click event persistence (beacon endpoint or logged redirect).
- G3 Chat enquiry campaign attribution (schema change + UI binding on enquiry creation).
- G4 Shop transaction campaign attribution (schema change + attribution on transaction creation).
- G5 campaign-specific advertiser dashboard (depends on G1-G4).
- Session identity capture for P9 rules (a), (c), (f).
- Playback telemetry for P9 rule (b).
- Reviewer-in-the-loop infrastructure for P9 rules (b), (d), (e), (g), (h).
- Appeal channel for creator removals and signal disputes.

### 5.5 BLOCKED (cannot proceed without a sealed owner decision)

- P3 price seal (£28 vs £30 vs delay). Recommended: P3-A (seal £30, publish maximum-workload boundary).
- P9 per-rule seal. Recommended: none sealed today; G-gaps in §4.9 block rules (c)-(e); rule (g) requires rephrase to flag-for-review.
- P10 r7-i wording seal (draft at §3.1).
- P10 r7-ii duration default (7-day proposed in §3.2).
- P10 r7-iii refund/settlement wording (draft at §3.3).
- P10 r7-iv evidence retention + audit access (draft at §3.4).
- P10 r7-v creator safety/legal removal protections (draft at §3.5).
- Q2 reserve ownership.
- Q11 settlement cadence.
- Q22 Stripe entity selection.
- Q25 rounding method confirmation (M1 working default).

### 5.6 Test commands (for reference, not executed by this pack)

- Unit: `npm test` from `D:/nx`.
- E2E: `npx playwright test` from `D:/nx`.
- Specific: `npx playwright test e2e/sponsorship-booking.spec.ts` · `npx playwright test e2e/footer-placement.spec.ts`.

No tests have been executed as part of this research pack. All verifications in §5.3 are source-level verifications that the test code exists and asserts what is described.

---

## §6 What this pack does NOT do

- Does not alter the sealed register. P1/P5/P6/P7 CONFIRMED SEALED; P11 RESOLVED via R-A.
- Does not seal P3, P9, or P10. Those remain owner-only decisions.
- Does not propose a payment-activation timeline. Stripe Indonesia blocker unresolved.
- Does not propose a legal review cadence. Legal engagement remains unauthorised.
- Does not authorise any migration, commit, push, or deployment.
- Does not cross the separation between Live Sponsorship and Creator Hire. Creator Hire 0% commission remains absolute.

---

## §7 Owner decision requests

Each is a single question. None is sealed by Claude.

1. **P3 seal direction:** P3-A (seal £30 + publish max-workload boundary) / P3-B (seal £30 + creator advisory only) / P3-C (delay P3 pending higher tier) / other?
2. **P9 (a) same-session repeat:** approve conditional implementation once session identity + reviewer audit exist? Yes / No / Modify.
3. **P9 (b) below watch-time:** approve conditional implementation once playback telemetry + threshold seal + appeal exist? Yes / No / Modify.
4. **P9 (c) same-identity click window:** approve conditional implementation once click events persist? Yes / No / Modify.
5. **P9 (d) trivial enquiry:** defer until Chat campaign attribution exists? Yes / No / Modify.
6. **P9 (e) uncompleted purchase:** defer until Shop transaction attribution exists? Yes / No / Modify.
7. **P9 (f) advertiser self-views:** approve conditional implementation with narrow "related accounts" definition? Yes / No / Modify.
8. **P9 (g) new-account rapid signals:** reject as proposed; rephrase to flag-for-review? Yes / No / Modify.
9. **P9 (h) pattern-matched inflation:** approve conditional implementation with strict pattern + audit + appeal? Yes / No / Modify.
10. **P10 r7-i** advertiser wording (§3.1): seal / amend / reject.
11. **P10 r7-ii** 7-day default + 1-day min + 30-day max per booking: seal / amend / reject.
12. **P10 r7-iii** four-case refund/settlement (§3.3): seal / amend / reject.
13. **P10 r7-iv** 12-month retention + per-party access (§3.4): seal / amend / reject.
14. **P10 r7-v** creator safety/legal removal protections (§3.5): seal / amend / reject.
15. **Event capability matrix (§4):** approve as the honest-disclosure basis for all advertiser-visible surfaces?
16. **Creator Services product recommendation** (separate pack, create-first-onboarding folder): acknowledge as noted / accept / reject.

End of r7 Evidence Return pack.
