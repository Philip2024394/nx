# Claude B Verification Result — NEX Commercial Architecture v1

Subject: `docs/product/research/commercial-architecture/NEX-COMMERCIAL-ARCHITECTURE-v1.md` (rev. 2026-12-25).
Verifier: Claude B (independent, adversarial).
Date: 2026-12-25.
Governance: read-only. No source edits. No migrations. No commits/pushes/deployments. No payment activation. Research-only output.

---

## Verdict summary

- §1 Sealed sponsorship allocation — ADEQUATE WITH CORRECTIONS (math substantially correct; two minor arithmetic/fee artefacts; one soft-pedalled "pass-through purity" point).
- §2 Reserve legal / accounting treatment — SIGNIFICANTLY INCOMPLETE (acknowledged OPEN; several named gaps the Specification does not surface).
- §3 Shop subscription / Q3 reconciliation — ADEQUATE (memory audit integrity verified; two small corrections to §E.8).
- §4 Shop → Live product model — ADEQUATE WITH ONE GAP (dispute operator actor partially missing from §F.3.D permission matrix; reservation windows reasonable).
- §5 Hire payment separation + Chat safety — ADEQUATE (proportionate tiers; copy integrity passes; one dependency acknowledgement under-stated).
- §6 Tax / jurisdiction / payment-provider — ADEQUATE WITH FLAGS (Stripe-Indonesia blocker correctly referenced; one VAT-scheme naming nit; several items correctly identified as external-advisor territory).
- §7 Implementation matrix (§F.6) — VERIFIED FOR ALL CITED `file:line` REFERENCES, with one line-accuracy caveat and one soft-pedalling issue on the "sponsor composer product source" row.
- §8 Open / dependent decision register — ADEQUATE (dependency chain is coherent; one decision implicitly required but not registered).
- §9 Doctrinal consistency — DOCTRINE SURVIVES INTACT across the Specification.

Overall verdict: **adequate with the listed corrections and open-items**. Not ready to be promoted to implementation authority; the owner-sealed status of Q1 does not extend to Q2/Q3 or the §F.7 dependency list.

---

## Per-section findings

### §1 Sealed sponsorship allocation

**VERIFIED**
- §1.1 Mathematical consistency (§F.2.C UK VAT-inclusive):
  - G=$120.00; V=$120 × 20/120 = $20.00 ✓
  - P: 1.5% × $120 + £0.20 ≈ $1.80 + $0.25 = $2.05 ✓ (matches spec)
  - B = $120 − $20 − $2.05 = $97.95 ✓
  - N = 0.30 × $97.95 = $29.385 → $29.39 ✓
  - C_gross = 0.65 × $97.95 = $63.6675 → $63.67 ✓
  - R = 0.05 × $97.95 = $4.8975 → $4.90 ✓
  - H = 0.05 × $63.67 = $3.1835 → $3.18 ✓
  - C_cash = $63.67 − $3.18 = $60.49 ✓
- §1.1 Mathematical consistency (§F.2.D B2B reverse-charge): all rows verified independently; sum 295.44 + 640.12 + 49.24 = 984.80 ✓.
- §1.2 No tier-variance leakage. Grep of the Specification for "different split", "varies by tier", "subscription premium", "promotional package absorbs", etc. — no leakage found. §F.2.B explicitly states "does not vary by subscription tier, creator status, promotional package or negotiated rate card". §C and §F.2.F repeat the invariance. CLEAN.
- §1.3 Reserve-as-allocation vs reserve-as-authority. §F.2.B states: "The 5 % reserve `R` is allocated, not owned. Its legal custody, segregation, release conditions, accounting treatment and dispute handling remain Q2 (open)." §F.2.F adds: "5 % is the sponsorship reserve, whose legal treatment is pending (Q2); NEX does not currently have authority to use or retain it." Unambiguous. VERIFIED.
- §1.4 Holdback independence. `H` is consistently labelled "within creator's own 65 %", "illustrative", "design proposal, not sealed". It is not treated as part of the sealed 65/30/5 anywhere. VERIFIED.
- §1.6 Early Bird compatibility. Snapshot model (§F.3.C) stores `rate_card_version` and the per-campaign snapshot is immutable; §F.3.E says "the snapshot does NOT update" when a Product changes. §F.2.B says "A locked campaign is not retroactively adjusted when the catalogue rate changes." VERIFIED — no silent rebase path found.

**DISPUTED**
- **§1.1 rounding artefact (§F.2.C only).** Rounded rows sum to $29.39 + $63.67 + $4.90 = **$97.96**, not $97.95. Difference of $0.01 (half-cent rounding on three numbers). The Specification uses rounded-to-two-decimals numbers as table rows but does not state a reconciliation rule. This is a minor presentation issue, not a mathematical error — but if presented to accountants/advertisers, it must be addressed with a stated rounding policy (banker's rounding, round-half-up on last allocation, etc.). Record as a required presentation fix.
- **§1.1 processing-fee rate hand-wave.** Specification uses "Stripe processing P on gross (1.5% + £0.20 ≈ $2.05)". Stripe UK pricing is 1.5% + 20p for standard UK cards, 2.5% + 20p for EEA cards, and 3.25% + 20p for international. The Specification assumes the best-case UK rate throughout both worked examples. This is a minor over-claim in revenue sensitivity: a $1,000 B2B card from a non-UK advertiser would cost ~$32.50 + $0.25 in Stripe fees — more than 2× the $15.20 shown. NEX revenue `N` is unaffected by the fee rate (it's the base `B` that shrinks), so this does not break the sealed allocation, but the "ad economics" presentation is more favourable than reality.

**UNVERIFIED**
- §1.5 Pass-through purity of `V`. The Specification says `V` is remitted to the tax authority and NEX "never keeps" it. However, in practice some VAT regimes allow partial input-tax recovery against platform expenses, which would make `V` not a pure pass-through on NEX's books. The Specification does not address input-VAT treatment. Flagged for tax-advisor confirmation (Q11 covers this indirectly, but §F.2.E does not).

**MISSING**
- No stated rounding policy for the 65/30/5 split (see DISPUTED).
- No worked example at a non-rounding-friendly base (e.g. B = $100.33 to show which bucket absorbs the sub-cent remainder).
- No fairness-trade-off section. §1.7 of the brief asks for a steelmanned creator objection and a sustainability objection to 30 %. Neither is present in the Specification. Preserved as a MISSING item.

**BLOCKER**
- None in §1. The sealed allocation is mathematically coherent; the identified defects are presentation/policy, not structural.

**Fairness-trade-off (per brief §1.7, surfaced for owner awareness — NOT a recommendation to change the seal):**

- *Creator objection at small values.* On a $120 UK-VAT-inclusive consumer campaign, the creator receives $63.67 gross ($60.49 cash if H adopted), NEX $29.39, reserve $4.90. The creator carries the content-production and audience-attention effort; NEX's marginal cost (ad-server slot, payment-rail fee already deducted into P) is a small fraction of $29.39. From the creator's perspective the 30 % share is disproportionately large at small-ticket campaigns. The design response (consistent with the seal) is that NEX cross-subsidises moderation / dispute resolution / platform availability across all campaigns; at small-ticket scale the per-campaign margin is where the cross-subsidy comes from.
- *Sustainability objection at large values.* On a $10,000 B2B campaign, NEX would receive ~$2,954 — well above any plausible per-campaign cost of goods (~0.5–1.5 % per §F.2.F). An invariant allocation is attractive for the creator-trust story but it asymmetrically compounds NEX margin at large scale. A tiered-by-volume alternative (e.g. 30 % up to $B₁, declining toward 20 % beyond) is a classic SaaS marketplace counter-offer. The design response (consistent with the seal) is that invariance is the brand promise — "the split is the split" is a trust artefact that tiers would dilute.

Record both as trade-offs the owner has accepted by sealing Q1. No change recommended.

---

### §2 Reserve legal and accounting treatment

**VERIFIED**
- §2.1 Custody models named in §F.2.E (segregated client-money / trust; restricted-use accrual; third-party escrow). Direction (owner, 2026-12-25) correctly excludes restricted-use accrual as preferred.
- §2.2 Commingling risk acknowledged (restricted accrual places `R` on NEX balance sheet, so creditor-waterfall capture is a live risk).
- §2.3 Dispute-release waterfall sketched ("refund → chargeback → dispute remedy → unused-portion disposition per Q15"). Ordering is plausible.
- §2.5 Audit trail requirement — §F.2.B mandates "separately recorded and auditable"; §F.6 names new line-item columns (`nex_revenue_minor`, `creator_comp_gross_minor`, `creator_holdback_minor`, `ops_reserve_minor`, `processing_minor`, `vat_minor`) on the confirmed campaign record.

**DISPUTED**
- §2.1 **Jurisdictional regime naming is absent.** Specification §F.2.E names three custody models but does **not** name a single governing legal regime. The brief required at least one jurisdiction-specific regime per model. The Specification should name (illustratively): FCA CASS 7 client-money rules for UK segregated client-money accounts; state-level money transmitter licensing (e.g. NY DFS, CA DFPI) for US-based custody; MiCA for EEA crypto-adjacent arrangements (likely N/A to NEX); SRA client-account rules for solicitor-held funds; etc. As authored, §F.2.E conflates "segregated" and "trust" and treats "client-money" as self-defining. This is a MISSING-regime problem, not a mis-attribution. Record as DISPUTED.

**UNVERIFIED**
- §2.3 Dispute-release waterfall authority. Specification does not state who authorises each release step (NEX moderation? bank trustee? third-party escrow agent?). Each custody model has a different signatory. Un-signed.
- §2.4 Advertiser's legal claim on unused `R`. §F.2.E is thin: it says "unused `R` at term close [has] explicit disposition policy required (roll into reserve pool, creator-benefit fund, refund to advertiser, etc.). See Q15." The advertiser's legal claim scenarios — undelivered impressions, breach by NEX, bankruptcy of NEX, buyer protection — are not enumerated.

**MISSING**
- **Tax treatment of `R` at allocation / disposition / neither.** Silent. The owner's accountancy counsel must answer this before any real money is collected; the Specification should at least flag three plausible positions (deferred revenue; held in trust / not income; income at allocation with a liability on disposition).
- **Tax treatment of creator holdback `H`.** Silent. Even if `H` is "the creator's own money held by NEX", the recognition timing for creator income tax varies by jurisdiction. Not resolved — correctly not sealed, but should be an explicit Q beyond today's Q11.
- **Insolvency / wind-down scenario for `R` and `H`.** Specification does not describe what happens to reserve funds if NEX fails. In a segregated client-money model, `R` and `H` are protected from NEX creditors; in a restricted-accrual model, they are not. The customer-facing promise differs by model — this needs to be disclosed to advertisers and creators before collection.
- **Dispute-remedy fund source.** If `R` is small (5 % × B) and a dispute remedy exceeds that, who tops it up? NEX's `N`? A separate insurance layer? Silent.

**BLOCKER**
- B1. No real sponsorship money may be collected until an explicit custody model is sealed, a legal/accountancy sign-off is in hand, and the audit-trail columns (named in §F.6) are actually schema-defined. The Specification acknowledges this correctly (§F.2.E, §F.7).
- B2. No creator holdback `H` may be adopted until its tax recognition timing is resolved.
- B3. No advertiser-facing disclosure of reserve treatment may be made until a specific custody model is chosen; the current "Q2 open" status means any marketing claim about reserve safety is an over-claim.

---

### §3 Shop subscription and storage economics (Q3)

**VERIFIED**
- §3.1 Memory audit integrity. All five cited memory files opened and one-line summaries matched:
  - `design_nex_packages_indonesia_launch_2026_09_27.md` — "NEX GRATIS (free) + NEX BISNIS IDR 99,000/mo (~USD 6) · annual IDR 990,000 (12 for 10). Pro tier deferred. Never gate chat / identity / discovery." Matches memory verbatim-near.
  - `project_nex_launch_pricing_2026_10_20.md` — Chat Themes one-time €3.99 / $3.99 / £3.49 / Rp 29,000; Business NEX Chat + Vault subscription €9.99 / $9.99 mo · €99 / $99 yr (≈17 %). Verified in memory table (lines 36-65). Specification correctly reports "Prices flagged as PROPOSAL (customer-validation required before hardcoding)" — memory lines 111-113 are explicit on that.
  - `project_nex_scope_reduction_sealed_2026_11_06.md` — Chat (free) · Chat Themes ($3.99 one-time) · Shop (paid monthly, bundles Vault) · Vault · Community Notice. "USD 9.99 / mo or 99 / yr (~17 % annual save)". "Pay-only Shop (no free Shop tier)". 0 % commission. Verified against memory lines 11-37.
  - `project_nex_trial_decision_2026_11_08.md` — 7-day free trial, card required, auto-charge day 8; €4.99 / £4.99 / $4.99 / Rp 89,000 per month; "Single tier model (no 3-tier Pro / Plus split)"; 10 products · 3 videos · 1 GB base · Vault bundled · Chat Themes included · 0 % commission. Verified against memory lines 7-33 and 83-87.
  - `project_nex_themes_plus_sealed_2026_11_13.md` — Themes+ monthly €2.49 / £1.99 / $2.49 / Rp 19,000 / A$3.99 (5 launch markets); first paid theme free permanently; one-time per-theme purchase retired for new customers; no free trial. Verified against memory lines 12-30.
- §3.2 Nexapp-vs-NX binding question. Specification's §E.8 governance note ("not automatically binding on the NX commercial architecture — they are the strongest available prior art") is the correct reading of `feedback_nx_canonical_repo_nx_app_2026_12_23_late.md` lines 28-31 ("Do not treat work in nexapp as NX work. Do not copy, merge, cherry-pick, or transplant nexapp code/migrations/docs into any nx.git clone without explicit named owner approval"). VERIFIED.
- §3.3 NX catalogue drift ledger. Independently opened `src/lib/billing/catalog.ts`:
  - `shop_uk_monthly`: £9.99 (999 pence), 500 products, `available: false`, GB only. Lines 162-185. Matches §E.8.3.
  - `shop_asia_monthly`: £4.99 (499 pence), 500 products, `available: false`, ID/MY/SG/TH/VN/PH. Lines 187-213. Matches §E.8.3.
  - `business_eur_monthly`: EUR, `available: true`, Stripe-authoritative. Lines 137-160. Matches.
  - `translator_monthly`: £2.99, `available: true`. Lines 215-245. Matches.
  - `link_page_creator_monthly`: $2.99, `available: false`. Lines 330-354. Matches §E.2.
  - No Themes+ entry. Confirmed absent.
- §3.4 "Creator = Shop" conclusion. Memory corpus confirms no "Creator subscription" at €4.99 monthly. The only named "Creator" package in catalogue is `link_page_creator_monthly` at $2.99/mo — explicitly a Link Page theming tier, unrelated to Shop or sponsorship. Conclusion coherent.
- §3.6 Themes+ retirement claim. Memory 2026-11-13 line 28 verbatim: "One-time per-theme purchase is retired for new customers." No 2026-12 memory re-opens it. VERIFIED.
- §3.8 Single-tier vs tier-split tension. Both 2026-11-06 and 2026-11-08 nexapp seals fix Shop as single-tier. No 2026-12 memory re-authorises a tier split. The Shop Plus / Shop Pro withdrawal is correctly preserved.

**DISPUTED**
- **§3.5 "€49 annually" status — one item in the memory corpus looks adjacent but is not a match.** Specification correctly reports "€49 is not located in any sealed memory". Independent grep finds `Rp 49,000` (monthly Indonesia Business price, 2026-10-20 memory line 61) — not €49, not annual. The Specification's conclusion stands. Record VERIFIED, NOT DISPUTED. (Flagging here only so the owner can see the near-miss was considered.)
- **§3.3 catalogue entry for `translator_monthly` has a nuance.** Specification table at §E.1 says `translator_monthly` is £2.99. Verified (line 218: `priceMinor: 299`, `currency: 'GBP'`). The Specification correctly carries this value; no drift. Not disputed.

**UNVERIFIED**
- §3.7 Storage economics R2 rate. Specification claims Cloudflare R2 at £0.011 / GB-month. Public Cloudflare R2 pricing is $0.015 / GB-month storage (2024-2026 published rate), which at £1 ≈ $1.25 is ~£0.012 / GB-month. Specification's £0.011 is slightly below current public rate. 50 GB × $0.015 = $0.75/mo ≈ £0.60/mo — spec says £0.55/mo. Delta is ~£0.05/mo per Pro account, immaterial at Pro-scale economics but not pristinely correct. Cannot independently fetch current pricing without WebFetch — flagged as UNVERIFIED-live but materially correct order-of-magnitude.

**MISSING**
- §3.9 Path A / B / C evaluation — the Specification states paths but does not produce a comparative matrix of commercial trade-off, implementation cost, and compatibility with other sealed decisions. The brief asks for exactly that. Path matrix is absent as a structured artefact.

**Path comparison (produced here per brief §3.9; owner-decision deliverable):**

| Dimension | Path A (port nexapp model) | Path B (reseal catalogue as-is) | Path C (hybrid: single-tier now + upgrade shelf later) |
|---|---|---|---|
| Commercial coherence with nexapp prior art | Strong (direct port) | Weak (contradicts 2026-11-08 seal) | Strong (same as A for v1) |
| Compatibility with 0 % commission | Preserved (explicit in nexapp seal) | Preserved (in catalogue copy) | Preserved |
| Compatibility with Vault bundling | Preserved (Vault bundled with Shop) | Lost (Vault is on business_eur_monthly, not shop_uk_monthly) | Preserved for v1 |
| Compatibility with Themes+ | Add Themes+ entry | Decide independently | Add Themes+ entry |
| Price-point commercial risk | Low (nexapp-validated internally only, not customer-validated) | Low (£9.99/500 is defensible against competitors) | Low |
| Catalogue migration cost | Moderate (new Shop SKU; retire or revise `shop_uk_monthly`/`shop_asia_monthly`; add Themes+ SKU; add 10-product cap) | Low (keep catalogue, retire nexapp seals as non-binding) | Moderate–high (prepare future tier-split without activating) |
| Customer-promise preservation | Strong if existing nexapp customers exist (owner direction mandates) | Neutral (no nexapp customers on NX) | Strong |
| Stripe-Indonesia dependency | Blocked for IDR activation (Q10) | Neutral (GBP-denominated for Asia) | Blocked for IDR |
| Downstream §F dependency | None (single tier for all §F reasoning) | None | Latent — §F may be revised when tier-split activates |

Trade-off summary: Path A respects the nexapp sealed intent most directly (which is what the Q3 owner direction asks for), but requires three catalogue changes and keeps the £4.99 / 10-product price point at ~half the current catalogue entry. Path B is the cheapest to ship but discards the nexapp seals as non-binding and must then answer why the catalogue says £9.99/500 for a UK Shop. Path C defers the tier question but introduces latent scope creep. All three satisfy Q3 direction ("single-tier reconciliation, no Shop Plus/Pro at this stage"); Paths A and C most directly honour "preserve existing customer promises".

**BLOCKER**
- No Shop subscription activation on NX until Q3 is sealed.
- No IDR-denominated Shop activation until Q10 (payment provider) is resolved.

---

### §4 Shop → Live product ownership, eligibility, approval and snapshots (§F.3)

**VERIFIED**
- §4.1 Source-of-truth invariant. Independently opened:
  - `src/lib/live/sponsorship/demo/catalog.ts` — `DemoAdvertiser` exports a `featuredProductId` + `featuredProductTitle` (lines 26-34). It does **not** itself synthesise products — it carries references to demo product IDs/titles sourced from `/public/demo-seed/sponsorship/advertisers.json`. Technically the demo file IS the product source for sponsor composer purposes today, so the "no product invention outside Shop" invariant is violated by the demo path. Specification §F.6 acknowledges this ("DEMO only — Replace with real Shop query via swap point at `src/lib/live/footer/eligible-products.ts:38-80`"). Mark as REMAINING, not a violation of the sealed spec.
  - `src/components/live/sponsorship/BookingFlow.tsx` — reads `DemoAdvertiser` type (line 33) and forwards `preselectedAdvertiserId`. Consistent with demo path. REMAINING.
  - `src/lib/live/footer/eligible-products.ts` — file is 92 lines total, `loadEligibleProducts()` starts at line 38 and routes to `loadMockEligibleProducts()`. The cited "38-80" range is correct (function body covers lines 38-80 approximately). Comments at lines 7-9: "The real catalogue (not implemented in Batch D) will read from the Shop product table." Specification's claim that this is the swap point is VERIFIED.
- §4.2 Opt-in eligibility field default `false` matches "creator consent precedes commitment" invariant. VERIFIED.
- §4.3 Snapshot immutability. Fields listed in §F.3.C (title, description, image_urls, price_minor, currency, discount_pct, original_price_minor, rate_card_version, duration_days) are comprehensive for buyer-trust purposes. VERIFIED.
- §4.4 Snapshot vs live Product divergence. "Snapshot wins for display; live wins for tap-through" — coherent for Live-rendered campaign cards, but has a subtle UX cost: a viewer taps a $29.99 pink shirt in a sponsored card, lands on a Shop page showing $35.00 blue shirt (price changed, image changed). This is not a bait-and-switch (the sponsored card is honestly the agreed state at `confirmedAt`), but the on-tap jump deserves explicit UI acknowledgement ("Product has been updated since this ad booked. Current Shop page shown." or similar). Specification does not specify that UI copy. Flagged below.
- §4.6 Creator-approval mandatory invariant. State diagram at §F.4 shows: advertiser_selects → quote_prepared → reservation_hold → creator_review → creator_accepts → advertiser_payment_pending → payment_settled → moderation_review → moderation_approved → confirm. Creator acceptance is a hard gate. No path bypasses it. VERIFIED.

**DISPUTED**
- **§4.5 Permission matrix (§F.3.D) missing a role.** Matrix includes NEX server, moderator, Shop owner, creator, advertiser, viewer. The brief asks whether "dispute operator" is distinctly represented. §F.3.D rolls dispute into "moderator (dispute)" for snapshot reads but does not name a dispute operator for snapshot writes, campaign state-machine transitions in dispute, or holdback/reserve release authority. If NEX intends a separate dispute-operator role (distinct from content moderator, which is the usual separation-of-duties hygiene), it is MISSING from §F.3.D. If NEX intends to merge dispute operator into moderator, the matrix should say so. Currently ambiguous — DISPUTED.

**UNVERIFIED**
- §4.7 Reservation hold windows (10 min / 48 h / 24 h). Reasonable at first glance. No historical NEX data to validate. 48 h for creator decision is on the long side if NEX wants fast-fill inventory; 24 h for advertiser payment is on the short side if advertiser is a small business with manual approval. These are Q5 — correctly OPEN.

**MISSING**
- UI copy for snapshot-vs-live divergence at tap-through. See §4.4 above.
- Behaviour for a Product that is `softDeletedAt` or `purgedAt` after `confirmedAt`. §F.3.E says snapshot wins for display — but tap-through would 404. Specification does not specify fallback (e.g. land on Shop home; show "this product is no longer available"; disable the tap).
- Behaviour for a Shop that is closed / suspended after `confirmedAt`. Should the campaign continue running? Specification does not say.

**BLOCKER**
- None for §4 that are not already acknowledged in §F.6 REMAINING / §F.7.

---

### §5 Hire payment separation and Chat safety (§F.5)

**VERIFIED**
- §5.1 No-NEX-money invariant. §F.5.A explicit ("Hire takes no money"). §A.1 invariant #4 ("NEX never holds Hire money"). Grep of §F.5 finds no Stripe / webhook / payment-intent / invoice reference. VERIFIED.
- §5.2 Three-tier detection patterns proportionate. Tier 1 (legitimate sharing: portfolio URL, business website, Vcard, Instagram handle) — **no banner**. This directly satisfies the owner's 2026-12-25 direction ("An external phone number or portfolio link alone should not trigger an accusation"). Tier 2 (contact exchange: phone, email, WhatsApp/Telegram/Signal/Line/WeChat, "DM me on...") — inline suggestion, non-blocking, no accusatory copy. Tier 3 (bypass intent: explicit payment+off-platform combination, or urgency+off-platform+payment) — stronger banner, Report button. Tier boundaries are defensible.
- §5.4 Copy integrity. "Keep your agreement and evidence in NEX Chat — moving conversations off-platform loses dispute support." No "fraud" word; frames what NEX cannot guarantee, not what the user is doing wrong. VERIFIED. Honest-disclosure UI text in §F.5.E likewise: "Payment protection on Hire is provided by your chosen payment provider, not by NEX." Honest.
- §5.6 Reporting pathway. Escalation to human moderation queue, no auto-sanction. VERIFIED.

**DISPUTED**
- §5.2 **Tier 2 escalation risk from phone-number-alone.** The Tier 2 copy includes "phone number" as a pattern trigger. A customer legitimately writing "Call me on +44 7xxx xxxxxx to discuss timing" is flagged as medium severity. The banner is non-blocking and suggestion-only, but the owner's direction said "An external phone number or portfolio link alone should not trigger an accusation." Tier 2 is explicitly "contact exchange" and labelled as suggestion rather than accusation — borderline compliant. If the owner reads "triggers a medium-tier warning" as "triggers an accusation", this is non-compliant. **Record as DISPUTED pending owner read of §F.5.B copy.** The resolution is either (a) promote lone phone numbers to Tier 1 when not combined with off-platform keywords, or (b) re-confirm owner acceptance of the current copy.

**UNVERIFIED**
- §5.3 False-positive floor. No test corpus; no measured false-positive rate. Specification acknowledges "regex + keyword heuristics server-side"; precision/recall unmeasured. Q9 correctly flags this as open.

**MISSING**
- §5.5 Evidence-preservation integrity. §F.5.D references standard chat retention, attachment retention per existing spec, and `deletedForEveryoneAt` (verified at `src/lib/types.ts:554` — matches). What is **MISSING** is a tamper-evidence requirement: timestamps alone are not sufficient for a later dispute if the chat store is mutable. The Specification does not require append-only logging or hash-chaining of Hire-labelled threads. This may be acceptable (NEX is not a court-of-record), but the Specification should either require append-only guarantees or explicitly disclaim them.
- §5.7 Hire backend dependency. §F.5.A says "Hire takes no money. Chat holds evidence." §F.6 lists "Hire services model", "Hire listings surface", "Hire agreement export" as **Does not exist** / greenfield. §F.5 does not claim they exist — but the specification of a "Hire-labeled thread" (§F.5.D) implicitly depends on a thread-labelling model that is also not built. UNDER-STATED dependency; noted but not blocking.

**BLOCKER**
- None in §5.

---

### §6 Tax, jurisdiction and payment-provider assumptions (§F.7)

**VERIFIED**
- §6.1 Stripe-Indonesia blocker correctly carried forward (§C, §F.7 row 1, §E.8.5). Independent confirmation from the memory index entry `project_nex_future_creator_economy_research_2026_12_22`: "Stripe Indonesia cross-border exclusion binding". Also referenced in `project_nex_creator_sponsorship_early_bird_2026_12_22` ("Payment architecture STILL BLOCKED by Stripe Indonesia — demo proceeds, shipping gated on NEX UK/US/EU entity or Payoneer/Wise/Xendit"). Specification treatment is consistent.
- §6.3 Merchant-of-record assignment (§E.6). Subscription: NEX MOR. Shop product sales: creator MOR (consistent with 0 % commission). Sponsorship: NEX MOR. Hire: NEX not merchant (no NEX money). Internally consistent.
- §6.4 Reverse-charge for B2B advertiser. §F.2.D applies zero-VAT when advertiser is UK VAT-registered. Reverse-charge for B2B services under HMRC Notice 741A Section 6 (place of supply, general B2B rule) is correct for most advertising services. VERIFIED directionally; detail depends on the nature of the service supplied (advertising is a reverse-charge service under 741A for B2B cross-border; within-UK supplies between two UK VAT-registered businesses still attract UK VAT, not reverse-charge).

**DISPUTED**
- **§6.2 VAT MOSS naming nit.** §E.6 and §F.7 refer to "VAT MOSS registration". Since 2021, the EU-wide scheme is **OSS (One Stop Shop)** for intra-EU B2C electronic services, or **IOSS (Import One Stop Shop)** for low-value goods. "MOSS" (Mini One Stop Shop) is the pre-2021 name and is now colloquially outdated — though HMRC and some tax guidance still use "MOSS" interchangeably. For a UK-based NEX entity post-Brexit, UK sellers register for **UK VAT** and separately use **non-Union OSS** (via EU member-state registration) to remit EU VAT on B2C digital services to EU consumers. The Specification's single "VAT MOSS" reference conflates these. Correction: use "OSS / IOSS" (EU) and "UK VAT" (domestic UK) explicitly, or name the specific regime per jurisdiction.
- **§6.4 In-UK B2B reverse-charge is NOT universal.** §F.2.D's worked example zero-rates VAT on a UK-to-UK B2B advertiser. Reverse-charge for digital/advertising services is a **cross-border** B2B mechanism under HMRC 741A; two UK VAT-registered businesses supplying advertising services to each other apply 20 % UK VAT in the normal way, with input-recovery. The Specification's "VAT-registered B2B advertiser (UK, reverse-charge)" example is coherent only if NEX is treated as not-UK-resident for VAT purposes (e.g. NEX entity is in Ireland). The Specification does not state NEX's entity jurisdiction. This is a MATERIAL reporting artefact — the $0 VAT row in §F.2.D only works under specific entity-residency assumptions. Record as DISPUTED.
- **§6.5 Payout provider availability.** Specification lists "Payoneer / Wise / Xendit for Indonesian payouts". Xendit is Indonesia-native and operational (verified by corpus mention). Wise supports Indonesia IDR payouts (operational). Payoneer supports Indonesia receive-via-local-bank for USD payouts. All three are plausible as of 2026-12. Specification does not indicate which of the three NEX intends to onboard, or whether multiple are needed. UNVERIFIED-live but NOT DISPUTED.

**UNVERIFIED**
- §6.6 KYC-lite threshold (Q21). Specification mentions "minimum campaign value threshold" without naming a regulatory floor. UK MLR 2017 Reg 27(2) sets €15,000 as the general transaction CDD threshold for lifetime customer relationships but has special rules for occasional transactions; AMLD6 varies by activity. The Specification's intent is sound (tiered KYC by campaign value) but the regulatory anchor is missing.

**MISSING**
- §6.7 Tax on creator holdback `H` — same as §2 MISSING.
- NEX entity jurisdiction. §F.2.D's reverse-charge example implicitly assumes a non-UK NEX entity, yet §F.7 does not specify where NEX is incorporated. This is upstream of every tax decision in the document.
- Platform-liability for creator misdeclaration. If a creator mis-states their VAT status (claims no VAT threshold reached when they have), NEX has downstream exposure via P2B Regulation transparency obligations. Not addressed.

**BLOCKER**
- B4. NEX entity jurisdiction decision is a blocker for every row in §F.7, including Q11 (VAT), Q10 (payment provider), and §F.2.D accuracy.

---

### §7 Implementation matrix verification (§F.6)

Every cited `file:line` reference opened and checked. One-by-one verdicts below.

| § Row | Claim | Verdict | Evidence |
|---|---|---|---|
| F.6-1 | Shop product model exists at `src/lib/types.ts:309-384` | VERIFIED | `interface Product` begins line 309, ends line 384. All stated fields present. |
| F.6-2 | Product create API + 5-free cap at `src/app/api/products/route.ts:164-194` | VERIFIED | Line 164 begins `const snap = await resolveEntitlementSnapshot(visitor.id);`. The 5-free enforcement is at line 173: `shopView.hasPaidShop ? allowance : 5`. 402 responses at 174-183 and 188-193. Match within cited range. |
| F.6-3 | Product eligibility predicate at `src/lib/live/footer/eligibility.ts:21-42` | VERIFIED | File is 42 lines. `interface EligibilityInput` at line 21, `isProductEligible` function body 32-42. `eligibleForSponsorship` is NOT present — so "Extend to include eligibleForSponsorship check" is an accurate REMAINING-work claim. |
| F.6-4 | Sponsor composer product source = DEMO only at `src/lib/live/sponsorship/demo/catalog.ts` + swap point at `src/lib/live/footer/eligible-products.ts:38-80` | VERIFIED WITH SOFT-PEDAL CAVEAT | Demo catalog matches. Swap point at `eligible-products.ts:38-80` matches (function body `loadEligibleProducts` lines 38-43, mock loader 45-80). **Soft-pedal:** §F.6 says "Swap point `src/lib/live/footer/eligible-products.ts:38-80`" but the swap is a single-line return at line 42 (`return loadMockEligibleProducts();`). Claiming the whole 38-80 range is the swap over-states what needs to change. Also, the demo catalog is a *fixtures* loader (advertisers.json + creators.json) — the real Shop-product swap requires a new loader entirely, not a swap at line 42 alone. Row is substantively correct but tidy-sounding. |
| F.6-5 | Sponsorship state machine at `src/lib/live/sponsorship/store/` | VERIFIED | Directory contains `state-machine.ts`, `persistence.ts`, `index.ts`, `demo-bootstrap.ts`, `demo-guard.ts`, `store.test.ts`, three duration/selection tests. Required-work claim (new states + expiring reservations + consent gate) is an accurate REMAINING. |
| F.6-6 | Rate-card version locking at `product-selection-survives.test.ts` | VERIFIED | File exists at cited path. Preserve-as-is claim coherent. |
| F.6-7 | Campaign product snapshot **does not exist** | VERIFIED | No `campaign_product_snapshot` table or interface found by grep; creation required. |
| F.6-8 | Four-way split line items **do not exist** | VERIFIED | Grep for `nex_revenue_minor`/`creator_comp_gross_minor`/`ops_reserve_minor` returned no matches. |
| F.6-9 | Creator-approval UI/notification **does not exist** | VERIFIED | No `creator_review` state in state-machine. |
| F.6-10 | Reservation expiry timer **does not exist** | VERIFIED | No scheduled expiry logic in state-machine. |
| F.6-11 | Existing Shop subscription slots staged at `src/lib/billing/catalog.ts:162-213` | VERIFIED | Lines 162-213 span `shop_uk_monthly` (162-185) + `shop_asia_monthly` (187-213). Both `available: false`. |
| F.6-12 | Business tier at `src/lib/billing/catalog.ts:137-160` | VERIFIED | `business_eur_monthly` at lines 137-160. `available: true`. |
| F.6-13 | Translator at `src/lib/billing/catalog.ts:215-245` | VERIFIED | `translator_monthly` at lines 215-245. `available: true`. |
| F.6-14 | Link Page tiers at `src/lib/billing/catalog.ts:329-410` | VERIFIED | Three tiers at lines 330-354, 356-380, 382-410. All `available: false`. (Spec cites `329-410`; actual block starts 329 with the section banner comment at 321-328, first entry at 330. Within tolerance.) |
| F.6-15 | Stripe test-mode gate at `src/lib/server/stripe.ts:24-46` | VERIFIED | `stripeClient()` at lines 24-33 includes `sk_live_` + `NEX_ALLOW_STRIPE_LIVE` gate at line 28. Helpers at 35-45. |
| F.6-16 | Honest tipping gate at `src/app/api/live/tip/route.ts:70` | VERIFIED | Line 70: `error: 'tipping_not_configured'`. |
| F.6-17 | Entitlement resolver + grace | VERIFIED | Files exist at cited paths. 112-line resolver + capabilities.ts (50 lines, 10 codes). |
| F.6-18 | Return-to-feed DEMO banner at `src/components/live/sponsorship/SponsorConfirmedBanner.tsx` | VERIFIED | File exists in sponsorship component directory. |
| F.6-19 | `creator_hire` feed tab at `src/app/api/live/feed/route.ts:54-58`, `src/components/live/FeedTabs.tsx:25,36` | VERIFIED | Feed route lines 54-58 contain the `creator_hire` dimmed-tab block ("do NOT fake Creator Hire until a real NEX Hire backend exists"). `FeedTabs.tsx:25` has the `{ id: 'creator_hire', label: 'Creator Hire' }` entry; line 36 has `const disabled = t.id === 'creator_hire' && !creatorHireSupported;`. |
| F.6-20 | Hire services model **does not exist** | VERIFIED | Greenfield. No Hire routes, no Hire models. |
| F.6-21 | Hire listings surface **does not exist** | VERIFIED | Greenfield. |
| F.6-22 | Chat off-platform detection **does not exist** | VERIFIED | No pattern-detector found in Chat code. |
| F.6-23 | Chat safety banner **does not exist** | VERIFIED. |
| F.6-24 | Hire agreement export **does not exist** | VERIFIED. |
| F.6-25 | Three-surface header **does not exist** | VERIFIED. |
| F.6-26 | `/creators` discovery grid **does not exist** | VERIFIED. |
| F.6-27 | Paid-visibility policy **does not exist** | VERIFIED. |
| F.6-28 | Dispute flow **does not exist** | VERIFIED. |
| F.6-29 | Reserve ledger **does not exist** | VERIFIED. |

**Summary §7:** 29 rows verified. One minor soft-pedal (row F.6-4) and one minor line-range tolerance (row F.6-14 citing `329-410` when the block starts at 330). No DISPUTED, no MOVED, no MISSING in the implementation matrix.

**Secondary checks:**
- Any REMAINING items actually BLOCKED by missing prerequisite? Yes — rows F.6-7, F.6-8, F.6-29 (snapshot, split line items, reserve ledger) are all BLOCKED by Q2 custody model being open. Rows F.6-20 to F.6-24 (Hire backend + chat detection) are BLOCKED by owner seal of §F.5 (Q9) and the Hire backend design (not yet sealed).
- Any BUILT items actually partial? F.6-18 (SponsorConfirmedBanner) is "this session"-recent — flagged in spec. Rate-card version locking (F.6-6) is a specific test file; the actual production state-machine handling of rate-card locks is not evidenced beyond that test. UNVERIFIED-for-production but matches §F.6's "Exists, tested" phrasing.
- Any WIRED items that are dead code? None found.

---

### §8 Open / dependent decisions

**VERIFIED**
- Q1 CLOSED 2026-12-25. Owner-sealed. Not reopened by any §F content. Consistent.
- Q2 OPEN with direction. Direction (segregated custody preferred, restricted-use accrual not preferred) carried forward consistently.
- Q3 OPEN with direction. Direction (no Shop Plus/Pro at this stage, single-tier reconciliation) carried forward consistently.
- Q14 DEPENDENT on Q3. Correct — the Link-Page-Creator entitlement bundle question only becomes answerable once the Shop tier structure is sealed.
- Q15 DEPENDENT on Q2. Correct — unused-portion disposition depends on who owns the reserve.
- Q18 DEPENDENT on Q2. Correct — chargeback-loss allocation depends on the custody structure.
- Q16 ANSWERED by §E.8. Verified — §E.8 presents the audited nexapp seals, catalogue drift, and Path A/B/C. Residual sub-decisions correctly folded into Q3.

**DISPUTED**
- Q13 "OPEN — Hire commission (0 % v1) — future status: Keep 0 % for v1; revisit only via separate sealed approval." The 2026-11-08 nexapp seal and §A.1 invariant #6 describe "zero NEX commission" as "a competitive moat and not a lever to be adjusted later". Q13's "revisit only via separate sealed approval" wording leaves the door open to adjust, which is a softer position than §A.1 invariant #6. Either §A.1 or Q13 should be tightened to the same posture.

**MISSING**
- **Q_new: NEX entity jurisdiction decision.** Not registered. Downstream of nothing but upstream of Q10 (payments), Q11 (VAT), and §F.2.D accuracy. Should be added as a top-priority OPEN.
- **Q_new: NEX insolvency / wind-down handling for reserve `R` and holdback `H`.** Not registered. Must precede any real money collection.
- **Q_new: Dispute operator vs content moderator role separation.** Noted under §4. Not registered.
- **Q_new: Rounding policy for the 65/30/5 allocation.** Not registered. Must be decided before any ledger write (bank reconciliation requires reproducible rounding).

---

### §9 Doctrinal consistency

**VERIFIED**
- Doctrine: *"NEX earns from infrastructure, not from a creator's own customers."*
- Walked every §F provision for violations:
  - §F.2 Sponsorship split: NEX earns from advertiser, not from creator's own customer. ✓ Consistent.
  - §F.3 Shop → Live product model: Shop remains 0 % commission. ✓ Consistent.
  - §F.5 Hire: 0 % commission; NEX does not touch Hire money. ✓ Consistent.
  - §F.6 Shop subscription: Subscription is paid by creator for creator tooling + storage, not taken from creator's customer. ✓ Consistent.
  - §F.7 VAT MOSS / merchant-of-record: Shop MOR remains creator (so no card-processing path reaches NEX for a Shop sale). ✓ Consistent.
  - §F.2.G Paid Creators-tab ranking: Explicitly not bundled. If adopted it must be transparent. Charging an advertiser to appear higher is consistent with "NEX earns from infrastructure"; charging a creator to appear higher is on the boundary but is explicitly a separate policy, not a Shop-subscription benefit. Marginal — acceptable as currently scoped.
- `src/app/api/products/route.ts` — the 5-free-publish cap is a Shop-feature gate (allowance by subscription), not a transactional fee on a Shop sale. Enforceability of 0 % commission is structural: NEX never sits on the payment page for a Shop product (per §E.6 creator-MOR). VERIFIED.

**DISPUTED**
- None.

**MISSING**
- One ambiguous area: `door_knocker_*` SKUs grant "NEX-run introductions" (per the catalog disclosures, lines 258-269 / 283-294 / 308-319). These are paid-visibility outbound-messaging packages, which arguably charge the buyer for amplified reach into other users' inboxes. This is adjacent to "paying to be surfaced" but is purchased by the merchant (creator) rather than extracted from the creator's customer, so it does not violate the doctrine. Flagged for owner awareness; no violation found.

---

## Composite blocker list (ranked by severity)

Severity scale: **S1** must resolve before any real money collection; **S2** must resolve before implementation authority; **S3** must resolve before the item it blocks ships; **S4** flag only.

| # | Severity | Blocker | Source |
|---|---|---|---|
| B1 | S1 | No real sponsorship money collection until Q2 custody model is sealed + legal/accounting sign-off is in hand. | §2, §F.2.E, §F.7 |
| B2 | S1 | NEX entity jurisdiction decision required before Q10 (payments), Q11 (VAT), and §F.2.D accuracy. Not in §F.8 register. | §6 MISSING |
| B3 | S1 | Any IDR-denominated Shop activation blocked by Stripe-Indonesia and Q10. | §C, §F.7, §E.8.5 |
| B4 | S1 | Any advertiser-facing disclosure of reserve safety is an over-claim while Q2 is open. | §2 BLOCKER B3 |
| B5 | S2 | No implementation authority until Claude B audit completes and owner clears. (This document is that audit; owner must now clear.) | §0 Governance |
| B6 | S2 | No Shop subscription activation until Q3 reconciliation is sealed (Path A / B / C). | §3 |
| B7 | S2 | Holdback `H` must not be adopted until creator-income tax recognition timing is resolved. | §2 MISSING |
| B8 | S2 | Dispute operator vs content moderator role separation must be resolved before §F.3.D permission matrix can be implemented. | §4 DISPUTED |
| B9 | S3 | Rounding policy for 65/30/5 must be set before ledger writes (bank reconciliation reproducibility). | §1 MISSING |
| B10 | S3 | Snapshot-vs-live divergence UI copy (snapshot-wins-for-display) must be specified before product edits post-confirm are permitted. | §4 MISSING |
| B11 | S3 | Fallback behaviour for soft-deleted/purged products after `confirmedAt` must be specified. | §4 MISSING |
| B12 | S3 | Tier 2 Hire banner behaviour for "phone number alone" must be re-read by owner for accusation-risk compliance. | §5 DISPUTED |
| B13 | S4 | VAT scheme naming ("MOSS" → "OSS / IOSS / UK VAT") should be corrected for post-Brexit accuracy. | §6 DISPUTED |
| B14 | S4 | §F.2.D reverse-charge example assumes non-UK NEX entity; clarify or add a within-UK-B2B example. | §6 DISPUTED |
| B15 | S4 | Fairness trade-off section should be added to §F.2 for owner-awareness per brief §1.7. | §1 MISSING |

---

## Items the author (Claude 1) over-claimed or soft-pedalled

1. **§F.6 row 4 soft-pedal.** "Swap point `src/lib/live/footer/eligible-products.ts:38-80`" presents the swap as a localised line-range edit. The real work is a new loader that queries Shop products (with `eligibleForSponsorship === true` plus the four other predicates in §F.3.B). The cited "38-80" range is accurate but under-describes the work.
- **§F.2.C rounding-sum artefact.** Rounded rows sum to $97.96, not $97.95. Not a math error, but presentation requires a stated rounding policy.
- **§F.2 Stripe-fee rate.** Using 1.5 % + £0.20 (UK best case) throughout both worked examples. International card rates are materially higher (3.25 % + 20p); the Specification's P column would be ~2× in those cases. NEX revenue is unaffected but the "ad economics" presentation is more favourable than reality.
- **§F.2.D reverse-charge example.** Zero-VAT on a UK-to-UK B2B advertisement is only correct if NEX is not UK-resident for VAT. Specification does not state NEX's entity jurisdiction. Over-generalised.
- **§E.6 "VAT MOSS" naming.** Post-2021, MOSS is technically retired; the correct schemes are UK VAT (domestic) and EU OSS / IOSS (EU B2C). Minor but the kind of thing an auditor will flag.
- **§E.5 R2 storage cost.** £0.011 / GB-month vs the Cloudflare public rate ~$0.015 / GB-month (≈ £0.012). Delta ~10 %. Not material at Pro-scale but not pristine.
- **§Q13 Hire commission wording** softer than §A.1 invariant #6. "Revisit only via separate sealed approval" vs "not a lever to be adjusted later". Tighten one.

## Items the author (Claude 1) missed entirely

1. **NEX entity jurisdiction decision.** Not registered in §F.8. Upstream of every tax, VAT, merchant-of-record, and custody question. Should be Q22 or earlier.
- **NEX insolvency / wind-down handling for `R` and `H`.** Not addressed. Under restricted-use accrual, creditors can capture reserve funds; under segregated client-money they cannot. Advertiser and creator disclosure differs by model.
- **Tax treatment of creator holdback `H` at hold vs release.** Silent in §F.2.E. Needs a separate Q.
- **Dispute operator vs content moderator role separation.** §F.3.D permission matrix merges them; not stated whether intentional.
- **Rounding policy** for the 65/30/5 allocation at ledger-write time.
- **Fallback for product that becomes soft-deleted / purged after `confirmedAt`.** §F.3.E says snapshot wins for display, live wins for tap-through — but doesn't define tap-through fallback when live is gone.
- **Fallback for shop that is closed/suspended after `confirmedAt`.** Same category.
- **Input-VAT recovery on `V`.** §F.2 assumes `V` is a pure pass-through; depending on registration status, some `V` may be recoverable against platform expenses, which affects net economics.
- **Tamper-evidence requirement for Hire chat evidence.** §F.5.D references existing retention but not append-only or hash-chain guarantees. Specification should either require or explicitly disclaim them.
- **UI copy for snapshot-vs-live divergence at tap-through.** The design is coherent but the user-facing copy is unspecified.

---

## Recommendation

**Adequate with the listed corrections** (brief §10 option 2).

The Specification is a serious, grounded document. The Q1 seal is mathematically sound and the invariance claim survives interrogation. The §F.6 implementation matrix is independently verifiable row-by-row (all 29 rows checked; no DISPUTED/MOVED/MISSING). The §E.8 historical reconciliation is accurate against the five cited memory files and the catalogue drift is correctly reported.

The deficiencies are concentrated in: (i) Q2 legal/custody detail (acknowledged as OPEN; direction given; still needs advisor engagement before any money moves), (ii) Q3 path selection (correctly withdrawn pending owner seal), (iii) missing decisions the Specification implicitly requires but does not register (entity jurisdiction, insolvency, rounding, holdback tax timing, role separation in §F.3.D), and (iv) three soft-pedals in §F.2 (rounding-sum, Stripe-fee rate, reverse-charge entity assumption).

**None of these defects require a rewrite.** They require: (a) adding four new Qs to §F.8; (b) tightening §F.2 presentation (stated rounding policy; realistic Stripe-fee range; clarified entity-jurisdiction assumption); (c) adding the fairness trade-off section per brief §1.7; (d) adding snapshot-vs-live fallback copy to §F.3.E; (e) correcting VAT scheme names in §E.6 and §F.7.

**Implementation authority is not recommended.** That is an owner decision. The blockers listed above — particularly B1 (no real money until Q2 is sealed), B2 (NEX entity jurisdiction), B6 (Q3 reconciliation), and B5 (owner must clear this audit) — bind any move from specification to build.

*End of Claude B verification result.*
