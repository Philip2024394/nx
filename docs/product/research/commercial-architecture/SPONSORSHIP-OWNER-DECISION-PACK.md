# NEX Sponsorship — Owner Decision Pack

Companion to `NEX-COMMERCIAL-ARCHITECTURE-v1.md` (r2),
`SPONSORSHIP-PRICING-STUDY.md` (r3) and
`SPONSORSHIP-PRICING-STUDY-CHALLENGE.md` (r4).
Authored 2026-12-25 r5 as a research artefact for owner decision.
Revised 2026-12-25 r6 after owner directive on r5 review.
Revised 2026-12-25 r7 after owner directive on r6 review.

**r7 changes applied (owner directive 2026-12-25 r6 review):**

- P1 CONFIRMED SEALED.
- P5 CONFIRMED SEALED.
- P6 CONFIRMED SEALED.
- P7 FRAMEWORK CONFIRMED SEALED; numerical thresholds OPEN.
- P11 RESOLVED via R-A — subsumed into P1; no separate commercial
  seal. P11 removed from the owner-response template.
- P3 remains HOLD. £30 identified as the preferred candidate for
  further investigation; not sealed. Workload assumption (1.5 h)
  flagged as unverified and to be tested against realistic content-
  creation + revisions + campaign-administration time.
- P9 remains CONDITIONAL HOLD. Each of (a)–(h) documented in §3.P9
  under four facets; no rule is considered approved until individually
  reviewed.
- P10 AMENDED NOT YET SEALED. Five pre-approval items added before
  P10 can be sealed:
  (i) verify the Live footer rail placement exists and is
      operationally deliverable (see new §11);
  (ii) define the campaign-duration default;
  (iii) return exact refund and settlement rules for early removal;
  (iv) clarify evidence retention and audit access;
  (v) confirm legitimate creator safety and legal removal rights.
- New §11 "Live footer rail placement — delivery verification"
  added. Verdict: DELIVERABLE for rendering + booking flow;
  PARTIAL for commercial reporting (suppression, impression
  recording and category exclusion are Batch E scope and must not
  be promised to advertisers until shipped).
- §8 decision register updated with SEALED / FRAMEWORK SEALED /
  AMENDED NOT YET SEALED / CONDITIONAL HOLD / HOLD / HELD OPEN
  separately.
- §10 owner-response template updated to reflect r7 state.
- Permanent commercial invariants from §1 unchanged.
- Governance unchanged: no source edits, no implementation
  authority, Q2 / Q11 / Q22 / Q25 OPEN, all Claude B blockers
  B1–B15 preserved.

**r6 changes applied (owner directive 2026-12-25 r5 Review):**

- P1 SEALED as Option I; "saves excluded" now explicit.
- P3 HOLD — £25 floor withdrawn; £28 and £30 modelled with full processing-cost / allocation detail in §3.P3.
- P5 SEALED (mandatory cap, pre-auth, reject-on-cap, no silent raise).
- P6 SEALED (transparent overperformance, never bill above cap).
- P7 FRAMEWORK SEALED; numerical thresholds remain OPEN.
- P9 presented as CONDITIONAL HOLD with each of the eight rules
  expanded under four facets (implementation meaning, edge cases,
  false-positive risks, audit requirements) — rules now fit for
  separate per-rule owner review.
- P10 AMENDED AND AWAITING OWNER APPROVAL — unconditional
  no-delete rule removed; replaced with a documented content-
  retention and removal policy with reason categories, procedure,
  campaign-evidence preservation, and settlement adjustment.
- P11 HOLD pending explicit confirmation that it is a consequence
  of the sealed P1 and does not create a second or contradictory
  definition.
- §4.1 Living Wage reference reframed as a market benchmark only
  (not a creator entitlement).
- §8 and §10 response template updated to reflect r6 state.
- Permanent commercial invariants from the owner directive
  restated verbatim in §1.
- Governance unchanged: no source edits, no implementation
  authority, Q2 / Q11 / Q22 / Q25 OPEN.

**Governance envelope.** Research-only. No source edits, no
migrations, no commits, no pushes, no deployment, no payment
activation, no legal engagement, no accounting engagement. The
sealed 65 / 30 / 5 of `B = G − V − P` is treated as a fixed
invariant. Q2 reserve custody, Q11 tax posture, Q22 entity
jurisdiction and Q25 rounding method remain OPEN. Nothing in
this pack is sealed by authoring it — each decision below is
a proposal for explicit owner approval.

## 0. Document purpose

This pack is written to be signed off decision-by-decision. For
each decision:

- The exact wording for a seal, phrased as a yes/no owner action.
- Options with evidence.
- Financial consequence per option under the three sealed Stripe
  scenarios (S1 UK / S2 EEA / S3 Intl).
- My recommendation.
- The sealed-or-open status after this pack.

Where a figure appears, it is derived from the sealed
65 / 30 / 5 of `B` with Stripe-fee assumptions from spec §F.2.C
and one of the four rounding methods at §F.2.G (M1 residual-to-
reserve half-up unless stated). Figures are illustrative; the
rounding method is itself still open (Q25).

## 1. What is already sealed — do not reopen

| Decision | Source | Status |
|---|---|---|
| 65 / 30 / 5 allocation of `B = G − V − P` | Owner message 2026-12-25 r1 | **SEALED** (invariant across tier / status / promo / rate card) |
| Early-Bird 3-month rate-and-placement lock | Creator Sponsorship memory 2026-12-22 | **SEALED** |
| 0 % NEX commission on Hire engagements | Spec §A.1 invariant #7 (D9) | **SEALED** |
| Likes / shares / comments display-only; bands driven by five verifiable signals (unique viewers, watch time, Shop clicks, enquiries, verified purchases) | Creator Sponsorship memory 2026-12-22 | **SEALED** |
| Honest-disclosure rule: no fabricated metrics, no artificial scarcity, no countdown | Three-surface decision 2026-12-23 | **SEALED** |
| V (VAT / tax) and P (processing) are pass-throughs, never retained by NEX | Spec §F.2.A | **SEALED** |
| Three allocations separately recorded and auditable | Owner message 2026-12-25 r1 | **SEALED** |

Nothing in this pack asks the owner to change any of the above.

**Permanent commercial invariants — restated verbatim from the owner
r5 Review directive, 2026-12-25.** These bind every decision in this
pack and every revision hereafter:

- Creator share 65 % of the distributable base `B`.
- NEX share 30 % of `B`.
- Reserve share 5 % of `B`, held separately from NEX revenue.
- 0 % NEX commission on Hire engagements (permanent).
- Early-Bird 3-month rate-and-placement lock (no retrospective
  increase, no auto-renewal).
- Separate, auditable allocation records for creator, NEX and reserve.
- V (VAT / tax) and P (payment processing) are pass-throughs per the
  existing `B = G − V − P` definition and are never retained by NEX.

Any proposal in this pack that would vary any of the above would be
out of scope. None do.

## 2. What is still open — the dependency chain

| ID | Decision | Depends on | Blocks |
|---|---|---|---|
| Q2 | Reserve custody structure | Legal + accounting engagement | Any real sponsorship money collection |
| Q11 | Tax posture (UK VAT / OSS / IOSS registrations) | Q22 + tax advisor engagement | Advertiser invoicing |
| Q22 | NEX entity jurisdiction | Owner decision | Q2, Q11, P8 regional pricing, currency |
| Q25 | Deterministic rounding method M1 / M2 / M3 / M4 | Owner decision | Any ledger writer; exact creator payout figures |
| Q13 | 0 % Hire commission permanence | ANSWERED by §A.1 invariant #7 | — |

The two chains that can be worked today without unblocking Q22:
P1, P5, P6, P9, P10 (operational rules). Everything else is
Q22-gated or needs new evidence.

## 3. Decisions P1 – P11 — decision-by-decision pack

Each decision is prefaced by the **exact wording** an owner seal
would need to contain. Reply "seal", "reject", or "amend"
decision-by-decision. Where a decision is marked "hold open",
no action is needed yet.

### P1 — Interaction definition — **CONFIRMED SEALED r7**

**Sealed wording (per owner r5 Review directive).**
*"Band advancement counts exactly the five sealed verifiable
signals: unique viewer (deduped per §P9), watch-time threshold
crossed, Shop click, enquiry via NEX Chat, verified purchase.
Each signal contributes a flat 1.0 to the tier score. Likes,
shares, comments and saves are display-only and never contribute
to tier advancement. This preserves the 2026-12-22 Creator
Sponsorship Early-Bird seal without amendment."*

**Options.**

| Option | What counts | Weighting | Seal effect |
|---|---|---|---|
| **I** | Five sealed signals | Flat 1.0 | Preserves 2026-12-22 seal exactly |
| II′ | Five sealed signals | Weighted (P2) | Preserves list; proposes weights |
| III | Shop click + enquiry + verified purchase only | Flat 1.0 | Amendment — removes viewers and watch time |
| IV | Five sealed signals + save | Weighted (P2) | Amendment — adds save |

**Financial consequence of choice.** Small for the launch
product; Option I places the median nano creator in the
200–299 band in persona modelling (§6.2 of r4 challenge), which
is the central-case outcome. Options II′ / III / IV all require
further sealing and move individual personas to different bands.

**My recommendation.** **Option I for launch.** It is the only
option that preserves the existing seal without a second seal.
Revisit after real campaign data is available.

**Status after seal.** SEALED. Weight table (P2) does not need
to be sealed if Option I is chosen.

### P2 — Weight table

**Proposed seal wording.** *"Weight table is HELD OPEN. No
weighted scoring may be deployed until (a) industry benchmark
evidence for weight ratios is documented, AND (b) demo-shadow
runs over at least 50 synthetic campaigns are available, AND
(c) a specific weight set is sealed by a separate owner
decision."*

**Options.** Four candidate weight sets modelled in r4 §3.1:
- W-A flat 1,1,1,1,1
- W-B ordinal 1,2,3,4,5
- W-C intuition 0.1,0.3,1,2,5
- W-D conversion-centric 0,0,1,2,5

**Financial consequence of choice.** r4 §3.1 shows the same
campaign tiers anywhere from 0–99 to 1,000+ depending on weight
set. The weight choice dominates the pricing curve.

**My recommendation.** **HOLD OPEN per owner instruction.** No
weights sealed without evidence. If Option I is sealed at P1,
P2 is deferred indefinitely.

**Status after seal.** OPEN.

### P3 — Pricing model — **HOLD (r7); £30 preferred candidate for further investigation**

**Status change r7.** The owner has identified £30 as the preferred
candidate for further investigation, *not yet a sealed floor price*.
The 1.5 h workload assumption used in per-hour illustrations is
flagged as unverified; content creation, revisions and campaign
administration may take longer. Testing is required against:
(a) realistic creator workloads (not a single-point 1.5 h
assumption), (b) advertiser affordability, (c) all three Stripe
processing scenarios, (d) the complete 65 / 30 / 5 allocation.

**Status change r6 (retained).** The £25 floor tabled in r5 is
WITHDRAWN. Hybrid Model A as the *mechanism* continues as the
proposed approach. The *floor amount* is re-modelled below at £28
and £30. No floor is sealed in r7.

**Mechanism (unchanged from r5).** Hybrid Model A: campaign bills
at the engagement-reached tier under a mandatory advertiser cap
(P5), with a guaranteed 0–99 floor billed at the *next tier price*.
Sealed 65 / 30 / 5 of `B` applies to the final campaign total in
all cases.

**r6 floor alternatives — exact processing-cost and allocation
detail.**

Computed under spec §F.2.C Stripe scenarios S1 (UK 1.5 % + £0.20),
S2 (EEA 2.5 % + £0.20), S3 (Intl 3.25 % + £0.20). V = 0 modelled
here (the sponsorship fee shown is the ex-VAT G; any applicable
VAT is a pass-through on top per the sealed invariant). Rounding
method M1 residual-to-reserve half-up, pending Q25.

Floor = **£28** per campaign:

| Scenario | G (ex-VAT) | Stripe P | Distributable B | Creator 65 % | NEX 30 % | Reserve 5 % | Creator £/h at 1.5 h |
|---|---|---|---|---|---|---|---|
| S1 UK  | £28.00 | £0.62 | £27.38 | £17.80 | £8.21 | £1.37 | £11.87 |
| S2 EEA | £28.00 | £0.90 | £27.10 | £17.62 | £8.13 | £1.35 | £11.75 |
| S3 Intl | £28.00 | £1.11 | £26.89 | £17.48 | £8.07 | £1.34 | £11.65 |

Floor = **£30** per campaign:

| Scenario | G (ex-VAT) | Stripe P | Distributable B | Creator 65 % | NEX 30 % | Reserve 5 % | Creator £/h at 1.5 h |
|---|---|---|---|---|---|---|---|
| S1 UK  | £30.00 | £0.65 | £29.35 | £19.08 | £8.81 | £1.47 | £12.72 |
| S2 EEA | £30.00 | £0.95 | £29.05 | £18.88 | £8.72 | £1.45 | £12.59 |
| S3 Intl | £30.00 | £1.18 | £28.82 | £18.73 | £8.65 | £1.44 | £12.49 |

**Reading the tables.** Columns Creator + NEX + Reserve = B per row
to ±£0.01 under M1 rounding. Creator £/h is the creator-share
divided by the illustrative 1.5 h workload only — it is not a
guaranteed hourly rate; the sealed invariant is the *share of B*,
not an hourly rate.

**Advertiser-affordability note.** Nano IG benchmarks 2026 are
indicatively $20–$100 (Meltwater) and ~$40 median (HypeAuditor);
TikTok $5–$50 and ~$35 median. £28 ≈ $35; £30 ≈ $37. Both sit
within range and above the TikTok median. No advertiser affordability
evidence is sealed here; owner may still request further modelling.

**Owner comment captured.** Owner prefers £30 as the proposed
minimum campaign price subject to advertiser affordability and
exact payout calculation. The £30 row above provides the exact
payout calculation under all three Stripe scenarios.

**Recommendation.** Hold Hybrid Model A *mechanism*; owner selects
the floor value from {£28, £30, other}. No floor is sealed in r6.

**Status after seal.** MECHANISM proposed (Hybrid Model A); FLOOR
AMOUNT held open awaiting owner selection.

### P4 — Band curve shape

**Proposed seal wording.** *"Band curve shape is HELD OPEN.
Final-approved curve to be modelled against small / medium /
large creator personas and regional price anchors before
sealing."*

**Options.**

| Shape | 0–99 | 100–199 | 200–299 | 300–399 | 400–499 | 500–599 | … | 1,000+ |
|---|---|---|---|---|---|---|---|---|
| Linear +£5 (owner's baseline) | 20 | 25 | 30 | 35 | 40 | 45 | … | 70 |
| Front-loaded | 25 | 30 | 36 | 42 | 47 | 51 | … | 70 |
| Flatter mid | 20 | 25 | 28 | 32 | 36 | 40 | … | 60 |

Hybrid Model A (P3) implies the 0–99 row equals the
100–199 row as the floor, which collapses the first two bands
of the linear curve.

**Financial consequence.** r4 §4.2 persona modelling used the
linear curve; nano reaches 200–299 at £30 (creator £19.08 S1).
Front-loading raises the nano floor to the equivalent of today's
200–299 band.

**My recommendation.** **HOLD OPEN per owner instruction** until
small / medium / large modelling under hybrid Model A is
re-run against the sealed shape candidates.

**Status after seal.** OPEN.

### P5 — Advertiser cap — **CONFIRMED SEALED r7**

**Sealed wording (per owner r5 Review directive).**
*"Every sponsorship campaign carries a mandatory advertiser max
cap specified at booking. Cap is pre-authorised via Stripe at
booking. Final capture ≤ pre-auth. Cap may be raised mid-
campaign only by explicit advertiser action with re-confirmation;
cap raise is never automatic. Cap may be lowered mid-campaign
only if the resulting lower tier has not already been reached.
Uncapped campaigns are not permitted in the entry product."*

**Financial consequence.** Pre-auth makes payment activation
dependent on the Stripe-Indonesia blocker; design is ready, real
charges are not.

**My recommendation.** **Mandatory.** Per owner guidance.

**Status after seal.** SEALED.

### P6 — Overperformance treatment — **CONFIRMED SEALED r7**

**Sealed wording (per owner r5 Review directive).**
*"When verified engagement exceeds the capped tier, the campaign
dashboard displays the uncharged overperformance to both
advertiser and creator. The advertiser is never billed beyond
the agreed cap. The creator is never paid for engagement above
the cap under this campaign; renegotiation for the next
campaign is permitted."*

**Financial consequence.** Preserves the honest-display rule.
Creator incentive at scale remains bounded by the cap, which is
why P4 band curve shape and the large-creator ceiling (§4.2
below) matter.

**My recommendation.** **Seal as proposed per owner guidance.**

**Status after seal.** SEALED.

### P7 — Fraud ceilings — **FRAMEWORK CONFIRMED SEALED r7; parameters OPEN**

**Sealed wording (per owner r5 Review directive).**
*"Pre-launch fraud controls are sealed at the operational level
specified in SPONSORSHIP-PRICING-STUDY-CHALLENGE.md §2.1–§2.2.
Specific per-parameter thresholds (rate windows, bot-score
cutoffs, repeat-purchase caps) are HELD OPEN pending evidence
from demo-shadow runs and / or industry benchmarks. No campaign
may bill a tier until dedup rules (P9) are in force."*

**Financial consequence.** Operational, not pricing.

**My recommendation.** **Seal the framework now; hold parameter
values open.**

**Status after seal.** Framework SEALED, parameters OPEN.

### P8 — Regional pricing structure

**Proposed seal wording.**
*"Regional pricing follows the sealed nexapp Shop pattern: per-
region price anchors, each denominated in that region's own
currency, not FX-converted from a single base. Anchors for £,
€, $ and Rp to be sealed after Q22 (NEX entity jurisdiction) is
settled. Indonesia activation remains blocked by Stripe-
Indonesia; Rp anchor is designed but not activated. See §5
below for anchor candidates that are NOT yet sealed."*

**Options.**

| Approach | Example 100–199 anchor |
|---|---|
| **R-1 regional anchors** (nexapp pattern) | £25 · €29 · $31 · Rp 399,000 (not FX-convertible) |
| R-2 single base + FX conversion | $31 base, shown as ≈ £24.60 / €29.40 / Rp 480,000 at display time |
| R-3 Stripe-locale based | Each advertiser billed in their Stripe-account currency at the nearest regional anchor |

**Financial consequence.** R-2 creates weekly price drift that
is hard to explain to small advertisers. R-1 is operationally
simplest and matches sealed precedent. R-3 is implementation-
heavy.

**My recommendation.** **R-1 as preferred direction, sealed only
after Q22.**

**Status after seal.** HOLD; direction R-1 preferred.

### P9 — Deduplication and anti-abuse rules — **CONDITIONAL HOLD (r7 confirmed)**

**Status r7 (unchanged).** The framework is NOT approved merely
because it is documented. The owner has restated that each rule
must be checked against real examples — legitimate repeat viewers,
shared devices, refunded purchases, fraudulent traffic — before
individual approval, because a false positive could unfairly reduce
a creator's earnings. P9 remains CONDITIONAL HOLD until all eight
rules have passed individual review.

Each of the eight rules is presented below with four facets:
implementation meaning, edge cases, false-positive risks, and audit
requirements. A sealed line for owner response appears at the end.

**Rule (a) — Unique viewer.**
Proposed text: *"1 per (viewer_account, campaign) for campaign
lifetime; keyed on NEX account id, not device."*

- **Implementation meaning.** The unique-viewer signal increments
  only once for each distinct `viewer_account` within one
  `campaign` row. Second and subsequent views by the same account
  on any device do not advance the band.
- **Edge cases.** (i) A viewer who signs out and continues as a
  guest — guest views keyed on `visitor_id` must either be counted
  separately under a tightly bounded rate limit or dropped from the
  signal; owner to pick. (ii) Account merge or account deletion
  mid-campaign — merged accounts must dedupe to one; deleted
  accounts' prior contribution remains at the already-counted
  value. (iii) Shared household account — single account = single
  signal by definition; if two humans use one account, it still
  counts as one.
- **False-positive risks.** Multi-account creation to inflate
  viewer count (sybil). Mitigated by (f) + (g) + account-age /
  device-reputation heuristics flagged under P7 parameters.
- **Audit requirements.** Per-campaign unique-viewer counts must
  be reproducible from an append-only view-event log. Every
  increment traceable to a signed `view` event with timestamp,
  viewer_account_id, campaign_id, and device_fingerprint hash.

**Rule (b) — Watch-time threshold crossed.**
Proposed text: *"1 per (viewer_account, campaign); threshold =
min(50 % of clip duration, 5 s)."*

- **Implementation meaning.** For a clip of duration D seconds, the
  threshold is 0.5 × D or 5 s, whichever is smaller. First crossing
  per account per campaign increments the signal.
- **Edge cases.** (i) Clips shorter than 10 s — threshold defaults
  to 5 s *or* 50 % of the clip, which could be less than 5 s; needs
  explicit wording. Owner may prefer *at least* 3 s absolute floor.
  (ii) Re-watches — count once ever, not once per session. (iii)
  Background playback with audio off — still counts as "watched"
  under current spec; owner may want to require visible viewport.
  (iv) Network stalls — if the player reports a watch gap, do not
  credit the threshold crossing.
- **False-positive risks.** Automated playback farms. Mitigated by
  (f) + (g) and by requiring the event to come from a verified NEX
  session.
- **Audit requirements.** Per-campaign watch-time crossings
  reproducible from a `watch_progress` event log. Each crossing
  carries the clip duration and the computed threshold used.

**Rule (c) — Shop click.**
Proposed text: *"1 per (viewer_account, campaign)."*

- **Implementation meaning.** A Shop-click is a verified transition
  from the sponsored post / footer to the advertiser's NEX Shop
  surface, dedup to first-such-click per account per campaign.
- **Edge cases.** (i) Click happens, user comes back later and
  clicks again — only the first click counts for tier advancement
  (the subsequent clicks remain visible in analytics but do not
  increment). (ii) Advertiser also runs organic listings — clicks
  on organic listings outside the campaign surface are NOT counted
  for this campaign. (iii) Deep-link to a product page vs Shop
  homepage — both count as a Shop click when they originate from
  the sponsored surface.
- **False-positive risks.** Click farms, ad-network bots.
  Mitigated by HTTP-signed intent events, origin check, and
  (f) + (g).
- **Audit requirements.** Click events are first-party, originate
  from NEX surfaces, and carry campaign_id attribution in the
  signed payload — not reconstructable from referrer headers alone.

**Rule (d) — Enquiry via NEX Chat.**
Proposed text: *"1 per (viewer_account, campaign); must be a NEX
Chat enquiry attached to the sponsored product."*

- **Implementation meaning.** The enquiry must be an actual NEX
  Chat message that carries the sponsored product's canonical
  product_id as its attached-product reference. Enquiries without
  this attachment do not count.
- **Edge cases.** (i) Viewer enquires about a *different* product
  from the same advertiser — not counted for this campaign.
  (ii) Viewer enquires, then withdraws per the Product Interest
  lifecycle — enquiry stays counted (the signal is "they asked",
  not "they still want it"); if owner prefers withdrawal to decrement,
  that would need an explicit rule amendment. (iii) Auto-acks from
  advertiser side do not count as enquiries; sender must be the
  viewer.
- **False-positive risks.** Scripted enquiry spam. Mitigated by
  the per-account dedup, by Chat rate limits, by the required
  product attachment, and by (g).
- **Audit requirements.** Enquiry events traceable to a NEX Chat
  message id carrying the sponsored product_id attachment at
  send-time; attachment must be immutable after send.

**Rule (e) — Verified purchase.**
Proposed text: *"Counted per distinct purchase, capped at a
configurable N per (viewer_account, campaign) default 3."*

- **Implementation meaning.** Each distinct completed purchase of
  the sponsored product by one `viewer_account` within one
  campaign increments the signal, up to a configurable ceiling N
  (default 3). Purchases above the cap remain visible as revenue
  attribution but do not advance the tier.
- **Edge cases.** (i) Bulk purchase (one order, quantity 5) — this
  is *one* purchase for signal purposes, not five. (ii) Split
  payment / layaway / partial capture — count the signal at
  *final-capture*, not at order-placed. (iii) Purchase during a
  3-month-locked campaign extension — credits against the campaign
  the purchase is attributed to at checkout, not to any other
  concurrent campaign. (iv) Pre-order purchases that have not
  captured payment — do not count until capture.
- **False-positive risks.** Buy-and-refund gaming; sybil purchases.
  Mitigated by rule (h) rollback-on-refund, by N-cap, and by
  (f) + (g).
- **Audit requirements.** Purchase signal increments trace to a
  final-capture event id; each increment carries campaign_id,
  viewer_account_id, order_id, capture_timestamp, amount, and the
  N-cap position used.

**Rule (f) — Creator self-engagement contributes 0.**

- **Implementation meaning.** Any engagement event whose
  viewer_account_id matches the sponsored-post's creator_account_id
  is dropped from all signals (a)–(e).
- **Edge cases.** (i) Creator's own secondary account — must be
  excluded via creator-linked-account registry, not just by primary
  id match. (ii) Creator-managed business account — same. (iii)
  Creator's household — not covered by this rule; owner may want
  a separate rule for "immediate family" but that is both
  underenforceable and privacy-sensitive.
- **False-positive risks.** Not the main concern; bigger risk is
  false *negatives* if creator uses an unlinked second account to
  inflate signals.
- **Audit requirements.** Exclusion events are logged (count per
  campaign of creator-self exclusions) for post-hoc review without
  exposing viewer identity.

**Rule (g) — Risk-flagged accounts contribute 0; flag remains
private.**

- **Implementation meaning.** Accounts flagged by NEX's risk
  system (bot, sybil, abuse, chargeback-fraud) do not contribute
  to any signal. The flag is not visible to the viewer, the
  creator, or the advertiser.
- **Edge cases.** (i) False-positive flag — flagged account's
  legitimate engagement is dropped silently; needs an unflagging
  path. (ii) Account flagged *after* contributing — retroactive
  removal rolls back the signal; must be an auditable transaction.
  (iii) Appeals process — owner must decide whether appeals are
  supported at launch or deferred.
- **False-positive risks.** Legitimate users silently losing
  engagement voice. This is the most serious false-positive risk
  in P9; mitigated only by flag quality and a review pathway.
- **Audit requirements.** Every zero-contribution-due-to-flag
  event is logged with the flag reason code (not the flagged
  account identity in advertiser-visible reports). A separate
  moderation audit can reconcile flagged accounts if investigated.

**Rule (h) — Chargeback or refund rolls back verified-purchase
contribution.**

- **Implementation meaning.** If a purchase that contributed to
  rule (e) is refunded or charged back within the campaign
  settlement window, the contribution is rolled back and the
  campaign tier re-evaluated against the reduced count. If the
  tier reduces, the settlement adjusts.
- **Edge cases.** (i) Refund after campaign settlement is final —
  needs a clawback rule or a tolerance window; owner decides.
  (ii) Partial refund — pro-rata or binary; owner decides.
  (iii) Chargeback outcome reversed after dispute — contribution
  is re-added; this is a two-way adjustment.
- **False-positive risks.** None directly; this rule is a safety
  rule *against* false positives in rule (e).
- **Audit requirements.** Each rollback is a signed transaction
  linked to the original purchase signal event, the refund /
  chargeback event id, and the recomputed tier delta.

**Sealed-line response template for P9 (owner reply format).**
```
P9(a) unique viewer: seal / amend / reject
P9(b) watch-time threshold: seal / amend / reject
P9(c) Shop click: seal / amend / reject
P9(d) enquiry: seal / amend / reject
P9(e) verified purchase: seal / amend / reject
P9(f) creator self-engagement: seal / amend / reject
P9(g) risk-flagged accounts: seal / amend / reject
P9(h) chargeback rollback: seal / amend / reject
```

**Status after seal.** CONDITIONAL HOLD. Framework is SEALED as
the approach (eight rules, dedup-before-billing, append-only
logs). Each rule awaits per-rule owner response.

### P10 — Creator deliverables definition — **AMENDED, NOT YET SEALED (r7)**

**Status change r7.** Per owner r6 review, the amended content-
retention and removal framework is retained for further review but
NOT sealed. Five pre-approval items must be resolved first:

- **(r7-i) Verify the Live footer rail placement exists and is
  operationally deliverable.** Owner rule: do not promise unverified
  placement functionality to advertisers. Verification outcome is
  captured in the new §11 below — placement is DELIVERABLE for
  rendering + booking but PARTIAL for commercial reporting
  (suppression, impression recording and category exclusion are
  Batch E scope). P10 wording below is carried pending §11-driven
  amendment to the deliverables list.
- **(r7-ii) Define the campaign-duration default.** Proposed 7 days,
  but not sealed. Requires an explicit value.
- **(r7-iii) Return exact refund and settlement rules for early
  removal.** Required before campaigns can be sold under the
  retention+removal policy. Current P10(g) describes the shape of
  the rule; the exact rule is unsealed.
- **(r7-iv) Clarify evidence retention and audit access.** Who can
  access the preserved campaign evidence, under what circumstances,
  for how long, and what role access controls apply.
- **(r7-v) Confirm legitimate creator safety and legal removal
  rights.** The five reason categories (e.i–e.v) must preserve the
  creator's right to remove content that creates a genuine safety
  risk and the platform's obligation to honour legal takedowns;
  settlement adjustment on safety/legal removal must not penalise
  the creator unfairly.

**Status change r6 (retained).** Per owner r5 Review directive,
the deliverables framework retains (a)–(d) and (h), the
unconditional no-delete rule in r5 (e) is removed, and (e)–(g)
below document the content-retention and removal policy. Returned
to the owner for approval of the amended wording *and* resolution
of the r7 pre-approval items above.

**Amended proposed seal wording.**
*"Every entry sponsorship campaign sold under the Hybrid Model A
rate card specifies the following deliverables; the advertiser
is contracting for these specifically, not for engagement
numbers:
(a) One creator-authored sponsored post on NEX Live.
(b) One sponsored product placement in the Live footer rail for
    the campaign duration.
(c) Campaign duration — proposed default 7 days, subject to
    separate owner seal.
(d) Disclosure — the post carries the sealed 'Paid partnership'
    badge; no 'organic recommendation' positioning permitted.
(e) Content retention and removal policy — the sponsored post
    is expected to remain live for the full campaign duration.
    Removal of the sponsored post before the campaign ends is
    permitted only for one of the following documented reasons:
      (e.i)   Safety — personal safety of the creator, viewers
              or any identified third party.
      (e.ii)  Legal — takedown required by applicable law,
              court order, or regulator direction.
      (e.iii) Privacy — the post contains personal data that
              must be removed under applicable privacy law or
              a verified data-subject request.
      (e.iv)  Platform policy — the post is found to breach NEX
              content policy or the honest-disclosure rule.
      (e.v)   Owner-approved other — a documented, auditable
              exceptional reason approved by NEX operations.
    Removal for commercial-change reasons (advertiser remorse,
    creator preference, price renegotiation) is explicitly NOT
    a legitimate removal reason under this policy.
(f) Removal procedure — when a post is removed under (e.i)–
    (e.v): (1) removal is logged in an immutable audit record
    with timestamp, reason code, actor, and link to the original
    post evidence; (2) campaign evidence (the post content and
    the engagement signals already counted) is preserved in the
    campaign record for the applicable retention period, even
    though the post is no longer publicly visible; (3) the
    advertiser is notified of the removal and the reason
    category (not necessarily the private detail) before
    settlement; (4) the campaign engagement signals continue
    to be counted up to the moment of removal; subsequent
    engagement is not counted.
(g) Settlement adjustment on removal — if a post is removed
    before campaign end, the campaign settles on the signals
    collected up to the removal moment under P3 / P5 / P6.
    The sealed 65 / 30 / 5 of the final `B` applies to the
    settled amount. Reason category (e.i)–(e.v) does not alter
    the allocation percentages; it may alter whether the
    advertiser is refunded the unused portion of a pre-authorised
    cap under a separate refund rule that owner will seal
    separately.
(h) Verified engagement reporting — unique viewers, watch-time
    crossings, Shop clicks, enquiries, verified purchases
    delivered to advertiser dashboard throughout and at
    settlement."*

**Why this amendment.** An unconditional no-delete rule exposes
NEX, the creator and viewers to unmanageable safety, legal,
privacy and policy risk. A documented retention and removal
policy preserves the advertiser protection the original rule
was intended to give (campaign evidence is not destroyed; the
advertiser is not left with no record of what they paid for)
while allowing NEX to meet its safety, legal, privacy and
platform-policy obligations.

**Audit preservation guarantee.** Post removal under (e)
preserves the campaign record, the engagement evidence to the
removal moment, and the audit log. The advertiser's engagement
dashboard retains the signal history. "Removed" is a public
visibility state; it is not a deletion of the commercial
record.

**Financial consequence.** Grounds the advertiser story: the
tier triggers *price*; the deliverables are what the advertiser
is *buying*. Removal cases settle against signals collected to
the removal moment, not against a hypothetical full-run.

**Status r7.** AMENDED, NOT YET SEALED. Five pre-approval items
(r7-i through r7-v) above must be resolved. Campaign duration
default and refund-rule-on-removal are two of those items.
Additionally, (b) above refers to the "Live footer rail
placement" — the deliverable wording may need to be narrowed
or qualified based on the §11 delivery-verification outcome,
so that the pack never promises unverified functionality to
advertisers.

### P11 — Flat weighting at launch — **RESOLVED r7: R-A selected; subsumed into P1**

**Status r7.** Owner has selected R-A. P11 is subsumed into the
sealed P1 (Option I, flat 1.0 per signal) and is NOT a separate
commercial seal. Creating a parallel seal for the same principle
would risk future contradictions.

**Consequence.** There is no P11 commercial decision. Any future
proposal to change flat weighting must do so by proposing an
amendment to P1 (and producing the P2 weight-evidence the owner
has held open). P11 is removed from the owner-response template
in §10.

**Financial consequence.** None.

**Status.** RESOLVED — not a separate seal.

## 4. The three deep-dive issues the owner flagged

### 4.1 Floor-price affordability check (£25 / £28 / £30)

**Framing note (r6).** The UK National Living Wage is a statutory
*employment* benchmark for employees in the UK. It is **not** a
legal entitlement for independent creators engaged on a
campaign-by-campaign sponsorship basis, and NEX does not
represent it as one. It is referenced here only as a widely-
recognised *market benchmark* against which the per-hour
illustrative creator share can be compared, in order to help
the owner reason about whether a given floor price is
commercially presentable to creators. It is not a floor that
NEX is contractually obligated to meet.

For the advertiser.

Benchmarks (2026):
- Meltwater nano IG indicative $20–$100; TikTok $5–$50.
- HypeAuditor nano IG sample ~$40; TikTok ~$35.

Approximate FX-indicative placement (not an FX-conversion rule):
£25 ≈ $31, £28 ≈ $35, £30 ≈ $37. All three sit within the nano
IG range; £28 and £30 sit above the HypeAuditor TikTok nano
median of ~$35.

For the creator, under sealed 65 / 30 / 5 of `B = G − V − P`:

| Floor G | Scenario | Stripe P | B | Creator (65 %) | NEX (30 %) | Reserve (5 %) | Creator £/h at 1.5 h |
|---|---|---|---|---|---|---|---|
| £25 | S1 UK | £0.58 | £24.43 | £15.88 | £7.33 | £1.22 | £10.59 |
| £28 | S1 UK | £0.62 | £27.38 | £17.80 | £8.21 | £1.37 | £11.87 |
| £30 | S1 UK | £0.65 | £29.35 | £19.08 | £8.81 | £1.47 | £12.72 |

Market-benchmark reference: UK National Living Wage 2026
≈ £11.44/h. At an illustrative 1.5 h creator workload, £25 sits
below that benchmark at £10.59/h; £28 sits just above at
£11.87/h; £30 sits above at £12.72/h. S2 / S3 scenarios shift
the £/h by a few pence (see §3.P3 full matrix).

Illustrative only. Actual workload per campaign is not sealed;
if the workload is lower, the £/h proxy rises; if higher, it
falls. The sealed invariant is 65 % of `B`, not a per-hour rate.

Verdict (r6 vs r5). r5 proposed £25 and flagged it as "on the
edge"; owner has withdrawn £25. r6 models £28 and £30; both
present better on the market-benchmark proxy. The sealed
invariant is unchanged; the owner selects the floor amount
under P3.

### 4.2 The 1,000+ ceiling

Problem. Under the linear curve (owner's baseline), the top
band is £70 and creator earns £44.69 S1. A large creator who
delivers 10× the engagement of a medium creator earns the same
£44.69 — because both hit the cap. r4 §4.2 verified this on
personas.

Owner's guidance: investigate higher-value campaign packages
without automatically raising the engagement-based price or
changing the sealed allocation.

Three candidate expansions, all preserving 65 / 30 / 5.

**Expansion A — Multi-post packages.** Advertiser books N posts
over M weeks at a flat per-post rate. Each post is its own
engagement-band campaign under hybrid Model A. Total cap is
`sum(per-post caps)`. Package itself does not change per-post
pricing; it changes *volume*. Creator earns across N posts.

Example: 4-post package over 4 weeks at £45 cap each → total
advertiser cap £180; creator earns up to 4 × £29.25 = £117.

**Expansion B — Extended placement duration.** Standard 7-day
placement extended to 14 or 28 days at a multiplier. Not
engagement-driven; duration-driven. Multiplier (e.g. 14-day =
1.8× base, 28-day = 3.0× base) is a scope lever, not a tier.
Creator earns the multiplier × band.

**Expansion C — Premium slot features.** First-position shelf
guarantee, first-impression guarantee (first viewer of a page
sees this sponsor), custom disclosure copy within the sealed
badge — surcharged line items. Each surcharge is itself
sponsorship revenue and is allocated 65 / 30 / 5.

All three expansions share two properties:

- They are negotiated at booking, not engagement-driven.
- The 65 / 30 / 5 allocation applies to each line item.

**My recommendation.** Investigate Expansion A (multi-post
packages) as the primary vehicle for scaling creator earnings
above the £70 band. Treat Expansion B and C as later add-ons.
No sealing today.

### 4.3 Deliverables — what exactly does a creator provide?

Owner's examples above, phrased as P10 seal language. Specific
decisions that follow P10:

- **Campaign duration default.** Recommend 7 days (matches
  sealed Free Shop Discovery window and existing sponsorship
  memory). Owner may prefer 14 days; needs seal.
- **Minimum content spec per sponsored post.** Minimum caption
  length? Minimum media quality? Should be documented and
  linked from advertiser booking UI.
- **Disclosure mechanism.** Sealed 'Paid partnership' badge
  on the post; no additional disclosure negotiable. Owner may
  want to codify badge wording and position.
- **Reporting cadence.** Real-time dashboard throughout; final
  report at settlement. Owner-sealed figures only — no
  fabricated metrics (honest-disclosure rule).
- **Deletion / edit rules.** Post must stay live for campaign
  duration; edits to caption or media after publish require
  advertiser acknowledgement (new consent prompt) or terminate
  the campaign.

## 5. Advertiser cost and creator earnings — side by side

Hybrid Model A, flat weighting (P1 Option I), linear baseline
curve, S1 UK processing, UK 20 % VAT illustrative. Figures in
GBP; see §6 for regional equivalents.

| Verified interactions | Advertiser ex-VAT `G` | Advertiser inc-VAT | Stripe P | Distributable `B` | Creator 65 % | NEX 30 % | Reserve 5 % | Creator £/h (1.5 h) |
|---|---|---|---|---|---|---|---|---|
| 0–99 (floor at band 2) | £25 | £30.00 | £0.58 | £24.43 | £15.88 | £7.33 | £1.22 | £10.59 |
| 100–199 | £25 | £30.00 | £0.58 | £24.43 | £15.88 | £7.33 | £1.22 | £10.59 |
| 200–299 | £30 | £36.00 | £0.65 | £29.35 | £19.08 | £8.81 | £1.47 | £12.72 |
| 300–399 | £35 | £42.00 | £0.73 | £34.28 | £22.28 | £10.28 | £1.71 | £14.85 |
| 400–499 | £40 | £48.00 | £0.80 | £39.20 | £25.48 | £11.76 | £1.96 | £16.99 |
| 500–599 | £45 | £54.00 | £0.88 | £44.13 | £28.68 | £13.24 | £2.21 | £19.12 |
| 600–699 | £50 | £60.00 | £0.95 | £49.05 | £31.88 | £14.72 | £2.45 | £21.25 |
| 700–799 | £55 | £66.00 | £1.03 | £53.98 | £35.08 | £16.19 | £2.70 | £23.39 |
| 800–899 | £60 | £72.00 | £1.10 | £58.90 | £38.29 | £17.67 | £2.95 | £25.52 |
| 900–999 | £65 | £78.00 | £1.18 | £63.83 | £41.49 | £19.15 | £3.19 | £27.66 |
| 1,000+ | £70 | £84.00 | £1.25 | £68.75 | £44.69 | £20.63 | £3.44 | £29.79 |

Rounding method M1 residual-to-reserve half-up; may change
under Q25.

**Column sanity-check.** Creator + NEX + Reserve ≈ `B` per row;
±£0.01 residual per spec §F.2.C. VAT row is a pass-through;
creator economics do not depend on VAT.

Persona cross-check (from r4 §4.2, flat weighting, same table):

| Persona | Flat score | Band reached | Creator £ S1 |
|---|---|---|---|
| Small (500 followers nano) | 237 | 200–299 | 19.08 |
| Medium (5,000 followers micro) | 1,536 | 1,000+ cap | 44.69 |
| Large (50,000 followers) | 11,630 | 1,000+ cap | 44.69 |

## 6. Regional pricing examples — not FX-equivalent

Following the sealed nexapp Shop precedent of **regional
anchors in each currency**, not FX conversion. These are
*illustrative* anchor candidates only, offered so the owner can
see roughly how a rate card looks in each region. They are NOT
sealed. Final anchors depend on Q22 and P8.

| Band | GB (£) | EU (€) | US ($) | ID (Rp) |
|---|---|---|---|---|
| 0–99 floor | £25 | €29 | $31 | Rp 399,000 |
| 100–199 | £25 | €29 | $31 | Rp 399,000 |
| 200–299 | £30 | €34 | $37 | Rp 475,000 |
| 300–399 | £35 | €40 | $43 | Rp 549,000 |
| 400–499 | £40 | €45 | $49 | Rp 625,000 |
| 500–599 | £45 | €51 | $55 | Rp 699,000 |
| 600–699 | £50 | €57 | $61 | Rp 775,000 |
| 700–799 | £55 | €63 | $67 | Rp 849,000 |
| 800–899 | £60 | €68 | $73 | Rp 925,000 |
| 900–999 | £65 | €74 | $79 | Rp 999,000 |
| 1,000+ | £70 | €80 | $85 | Rp 1,075,000 |

These anchors use purchasing-power adjusted intuition, not
exchange-rate conversion. £25 ≠ $31 at any FX rate; the anchors
are chosen to feel approximately locally equivalent.

**Rp activation is blocked by Stripe-Indonesia** regardless of
anchor choice. Indonesia anchor is designed, not activated.

## 7. Dependencies and blockers remaining open

Preserved from r2 Claude B audit and r4 challenge:

**S1 — Real money cannot be collected (unchanged).**
- B1 reserve custody structure (Q2)
- B2 tax registration posture (Q11 + Q22 + Q24)
- B3 NEX entity jurisdiction (Q22)
- B4 Stripe-Indonesia restriction

**S2 — Implementation authority not granted (unchanged).**
- B5 Path A entitlement sub-items §E.8.4.a–.h
- B6 rounding method (Q25)
- B7 holdback H policy details
- B8 snapshot-vs-live Product divergence UI (§F.3.E.1 draft
  only)

**S3 — Ship-readiness gaps (unchanged).**
- B9 reconciliation evidence (N + C_gross + R = B exactly
  under chosen rounding)
- B10 insolvency / wind-down disclosure copy
- B11 Hire safety tier UI (§F.5.B)
- B12 §F.6 implementation matrix drift tests

**S4 — Flags (unchanged).**
- B13 no legal engagement authorised
- B14 no accountancy engagement authorised
- B15 Claude B DISPUTED + UNVERIFIED + MISSING items awaiting
  owner directive

**New from this pack.**
- Weight evidence (P2) — HELD
- Band curve shape (P4) — HELD
- Regional price anchors (P8) — HELD on Q22
- Campaign duration default under P10

## 8. Decision register r7 — SEALED / FRAMEWORK SEALED / AMENDED NOT YET SEALED / CONDITIONAL HOLD / HOLD / HELD OPEN / BLOCKED

### 8.A PRE-EXISTING SEALED (do not re-vote)
- 65 / 30 / 5 of `B` (full permanent commercial invariants
  restated verbatim in §1).
- Early-Bird 3-month rate-and-placement lock.
- 0 % Hire commission.
- Five verifiable signals as band drivers; likes / shares /
  comments display-only.
- Honest-disclosure rule, no fabricated metrics.
- V and P pass-throughs.
- Three allocations separately recorded and auditable.

### 8.B CONFIRMED SEALED in r7
- **P1 interaction definition** — Option I, flat 1.0, saves
  explicitly excluded.
- **P5 advertiser cap** — mandatory, pre-auth, reject-on-cap,
  no silent raise.
- **P6 overperformance** — displayed transparently, never
  billed above cap.

### 8.C FRAMEWORK CONFIRMED SEALED in r7
- **P7 fraud framework** — operational framework sealed; numerical
  thresholds remain OPEN.

### 8.D RESOLVED in r7 (not a separate seal)
- **P11** — subsumed into P1 via R-A. No separate commercial seal
  exists for P11; any future change proceeds as an amendment to P1.

### 8.E AMENDED, NOT YET SEALED in r7
- **P10 deliverables** — amended content-retention and removal
  framework retained for review. Five pre-approval items
  (§3.P10, r7-i through r7-v) must be resolved before seal.
  One of these (r7-i) is the Live footer rail placement
  deliverability verification covered in new §11.

### 8.F CONDITIONAL HOLD in r7 (per-rule review required)
- **P9 dedup rules** — framework documented; no rule is approved
  on summary. Each of (a)–(h) requires individual per-rule
  owner seal / amend / reject against legitimate-repeat-viewer,
  shared-device, refunded-purchase and fraudulent-traffic
  examples.

### 8.G HOLD in r7
- **P3 pricing model** — Hybrid Model A *mechanism* proposed;
  floor amount OPEN. £30 is the preferred candidate for further
  investigation; £28 fully modelled; £25 withdrawn. 1.5 h
  workload assumption flagged for testing against realistic
  content-creation + revisions + campaign-administration time.

### 8.H HELD OPEN (unchanged)
- P2 weights (await evidence).
- P4 band curve (await re-modelling against regional anchors and
  realistic personas).
- P8 regional pricing (await Q22; no FX-equivalent).
- Q2 reserve custody (await legal + accounting).
- Q11 tax posture (await tax advisor + Q22).
- Q22 entity jurisdiction (owner decision).
- Q25 rounding method (owner decision).

### 8.I BLOCKED (unchanged — from Claude B audit)
All 15 Claude B blockers B1–B15 preserved (S1 money × 4,
S2 implementation authority × 4, S3 ship × 4, S4 flags × 3).
Stripe-Indonesia blocker continues to bind any IDR activation.
No legal / accounting engagement authorised. No source edits,
no migrations, no commits, no pushes, no deployment, no payment
activation, no implementation authority.

### 8.J Separation-of-products invariant restated (r7)
Live Sponsorship is an *advertiser-funded commercial
arrangement*. Creator Hire is a *separate direct creator-to-
customer arrangement with zero NEX commission*. Neither system
may inherit the other's pricing, allocation, cap, overperformance,
dedup or deliverables rules. All seals in this pack apply **only**
to Live Sponsorship.

## 9. Side-by-side: if owner seals everything I recommend

**What the sponsorship product looks like after seal.**

- Rate card: hybrid Model A, flat Option I scoring, mandatory
  cap, linear baseline curve kept open for front-loading.
- Floor: 0–99 band billed at 100–199 tier price (£25 UK,
  regional equivalents per P8 later).
- Overperformance displayed but never billed above cap.
- Dedup rules operational; fraud-framework sealed; specific
  parameter values awaiting demo-shadow evidence.
- Deliverables documented: 1 post, 1 sponsored product
  placement, 7-day duration (recommended), disclosure badge,
  no-delete rule, engagement-reporting dashboard.
- No weights, no save-counting, no conversion-only mode. All
  three remain possible future amendments subject to separate
  owner seals with evidence.

**What is still blocked.**

- Q22 → regional anchors (P8) → finalised rate card.
- Q25 → deterministic rounding → ledger writer authoring.
- Q2 → custody structure → real-money collection.
- Q11 → VAT / OSS / IOSS registrations → advertiser invoicing.
- B4 Stripe-Indonesia → IDR activation.
- All 15 Claude B blockers B1-B15.

## 10. What a sealed owner response to r7 looks like

P1 / P5 / P6 CONFIRMED SEALED; P7 framework CONFIRMED SEALED;
P11 RESOLVED (R-A; subsumed into P1). The lines below cover what
still needs an owner line in a reply:

```
# Pricing-model (P3) — owner preference is £30; not yet sealed
P3 floor amount for further investigation: £30 / £28 / other = ____
P3 mechanism (Hybrid Model A): confirm / amend / reject
P3 workload-assumption test (replace 1.5 h fixed): commission /
    defer

# P9 — per-rule owner review required (not approvable on summary)
P9(a) unique viewer: seal / amend / reject
P9(b) watch-time threshold: seal / amend / reject
P9(c) Shop click: seal / amend / reject
P9(d) enquiry: seal / amend / reject
P9(e) verified purchase: seal / amend / reject
P9(f) creator self-engagement: seal / amend / reject
P9(g) risk-flagged accounts: seal / amend / reject
P9(h) chargeback rollback: seal / amend / reject

# P10 — amended but NOT sealed; five pre-approval items remain
P10(r7-i) Live footer rail placement verified deliverable:
    approve / require-narrow-wording / hold (see §11)
P10(r7-ii) campaign-duration default: 7 / 14 / other = ____
P10(r7-iii) exact refund + settlement rules on early removal:
    sealed wording = ____
P10(r7-iv) evidence retention and audit access: sealed policy = ____
P10(r7-v) creator safety / legal removal rights confirmed:
    yes / amend wording = ____

# Holds unchanged
P2 weights: hold
P4 band curve: hold (re-model vs realistic personas + anchors)
P8 regional pricing: hold (Q22-dependent)
Q2, Q11, Q22, Q25: unchanged (OPEN)
```

Each line is a decision for the record. No implementation
authority is requested. No real money moves on any seal in
this pack. The next milestone remains a demo-shadow run to
collect the evidence that P2 (weights), P4 (curve shape) and
P7 (parameter thresholds) need before their own future seal.

## 11. Live footer rail placement — delivery verification (r7)

Owner r6 review explicitly required: *"Verify that the Live
footer rail placement exists and is operationally deliverable
before promising it to advertisers."* The verification result,
based on a read-only audit of `D:/nx` code, is:

**Verdict: DELIVERABLE for rendering + booking flow; PARTIAL for
commercial reporting.** Do NOT promise unverified functionality
to advertisers.

### 11.1 What EXISTS and works today
- `FooterPlacementRail` component is permanently mounted on every
  Live feed view at `src/components/live/FeedViewer.tsx:221–224`.
- The rail is implemented at `src/components/live/footer/FooterPlacementRail.tsx`
  (1–165) with a fixed-height landscape layout.
- **Page-based binding is live.** The rail accepts `pageKey` and
  `pageCreatorUserId` props; `useEffect` dependency array at
  line 100 of `FooterPlacementRail.tsx` re-fetches on page swipe.
  `/api/live/footer/placements` deterministically hashes the page
  key to select ONE product per page at
  `src/app/api/live/footer/placements/route.ts:111–133`, so the
  same page shows the same product across reloads. 5-second
  rotation is retired; `ROTATION_INTERVAL_SECONDS` is no longer
  referenced anywhere; `FOOTER_MAX_SLOTS = 1` at
  `src/lib/live/footer/config.ts:29` codifies the single-product
  rule.
- **Shop product card rendering is complete.** `FooterCard.tsx`
  renders image, name, shop display name, formatted price, and a
  deep link to the product page with
  `source=live_footer_organic` or `source=live_footer_paid`
  tagging on the URL.
- **Sponsorship store is wired to the placement.** Only campaigns
  with `status === 'confirmed'` enter the paid slot
  (`route.ts:71–76`), ordered by `confirmedAt` ASC. The booking
  flow transitions `payment_settled → moderation_approved →
  confirm` and the next placements call surfaces the campaign.
  End-to-end tested in `e2e/footer-placement.spec.ts` lines
  143–210.
- **Organic fallback.** `FooterDiscoveryState` renders when no
  paid campaign is eligible; this is the "New on NEX" organic
  variant, not labelled Sponsored.
- **Creator identity z-order.** `PostCard.tsx:92–96` places the
  creator identity at `z-20`; the footer rail is at `z-10`.
  Positioning clearance is 8px at the smallest tested viewport.

### 11.2 What is PARTIAL and must NOT be promised to advertisers today
- **Product Interest suppression at render.** Required by the
  2026-12-23 memory ("payment cannot override suppression"), but
  not implemented. `isProductEligible` in
  `src/lib/live/footer/eligibility.ts` only validates publish /
  not-soft-deleted / not-purged / has-image. The placements API
  does not receive a viewer id; it cannot filter by viewer's
  suppression list. Comment at `src/lib/live/footer/config.ts:26–27`
  explicitly defers to "Batch E".
- **Impression recording.** There is no `/api/live/footer/*/impression`
  endpoint, no `recordImpression` function, and no analytics
  table schema. Click-through source tags exist
  (`FOOTER_SOURCE_ORGANIC`, `FOOTER_SOURCE_PAID`), but page-view
  impression counting is absent. Advertisers cannot be promised
  per-page impression reporting until this is built.
- **Category exclusion.** Config comment confirms this is Batch E
  scope. Category-aware rotation (not showing same category twice
  on consecutive pages) is not implemented.
- **Visual-regression test.** No Playwright visual snapshot at
  390×844 or 360×780 asserting creator avatar is unobscured; the
  layout CSS is present but the regression test is absent.

### 11.3 Implications for P10 deliverables wording
The (b) deliverable in the proposed P10 wording reads:
*"One sponsored product placement in the Live footer rail for the
campaign duration."* Based on §11.2, this wording is DEFENSIBLE
for *placement visibility* (the campaign WILL appear in the rail
for the duration, deterministically bound to pages, ordered
behind the confirm gate). It is NOT defensible for:

- Per-impression reporting to advertisers (not yet built).
- Viewer-suppression guarantees (not yet enforced).
- Category-aware placement rotation (not yet built).

Three mitigation paths for P10(b) wording:

- **M-1 Narrow the deliverable** to describe exactly what is
  shipped today: duration-of-campaign visibility + page-based
  binding + organic fallback when ineligible + creator-identity
  foregrounding. Explicitly exclude impression reporting,
  suppression guarantees and category-aware rotation from the
  advertiser contract until Batch E lands.
- **M-2 Qualify the deliverable** with a "Batch E coming soon"
  footnote. Risk: creates a soft-promise liability and may be
  read as implied commitment. Not recommended under the owner's
  honest-disclosure rule.
- **M-3 Defer selling placements** until Batch E ships. Safest
  for honesty; longest runway to revenue.

The decision between M-1, M-2 and M-3 is an owner call. P10 cannot
be sealed until this is made.

### 11.4 Standing instruction
Any commercial material (advertiser-facing booking UI copy, rate-
card marketing, sponsorship landing page) MUST reflect the
narrower deliverable scope chosen here. The honest-disclosure rule
forbids promising per-impression reporting, category-aware
rotation or per-viewer suppression guarantees to advertisers until
those capabilities have shipped and been verified.

End of decision pack (r7).
