# Creator Services — product recommendation (research only)

**Status:** Product recommendation, **not implementation approval.** Companion to `TWO-CARD-CREATE-AUDIT.md`. No source edits, no migrations, no commits, no deployment.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Date:** 2026-12-25.

---

## 1. Owner direction recorded

The owner directed that a creator's public presentation should unify Feed content and Hire offering under **one identity, one page, two distinct actions.** The container label is **"Creator Services"** (not "Creator Offer"). The product shape is a Shop product with up to 3 variants, each variant representing a service package. The engagement action opens NEX Chat with the service and variant attached. Hire is **not** routed through Shop checkout. NEX commission on Hire remains **0%** (sealed invariant, unchanged).

> Quoted from owner direction: "This is a product recommendation, not implementation approval."

Nothing in this file is sealed. The recommendation is written up so it can be reviewed and either approved for scoping or rejected without further loss of context.

---

## 2. Model summary

A **Creator Services container** on the creator's public page lists up to N service entries. Each service entry is backed by a **Shop product** in the creator's Shop with the `productKind: creatorService` (proposed name) marker. The product has up to **3 variants.** Each variant represents a distinct service package: e.g. short/standard/premium, or 30-min/60-min/90-min, or single-deliverable/reel/reel+revisions.

The **Hire action** on a service entry does not open Shop checkout. It opens NEX Chat with the service + the selected variant attached as a structured payload, so the owner (customer) and the creator can agree scope, delivery, and price **outside Shop payments.** This preserves the 0% commission invariant and keeps Hire a direct creator↔customer arrangement.

Shop checkout remains available for **non-service** Shop products (physical goods, digital goods). The variant structure for services reuses the Shop product schema; the engagement routing is where services diverge.

---

## 3. Why this model

- **Reuse over duplication.** The Shop product + variants schema already exists. A new Hire schema is not required. Audited existing primitives in `TWO-CARD-CREATE-AUDIT.md`.
- **One identity, one page.** Creator Feed posts + Creator Services container + Shop items all live on the same public creator page. Discovery is unified; the viewer does not have to understand which "tab" a creator lives in.
- **0% commission preserved.** Routing Hire to Chat (not to Shop checkout) means NEX does not touch the money. The sealed Creator Hire invariant is not threatened by this model.
- **Variant cap of 3 is honest.** A creator offering 12 bespoke variants is really offering bespoke work; that is better expressed as "message to discuss" than as a false menu.
- **Chat is already the engagement surface.** NEX Chat is where attachments, product snapshots, and conversations persist today (see Product Interest system memory). Attaching a service+variant to a Chat enquiry is a schema addition, not a new surface.

---

## 4. Container label

**Recommended label: "Creator Services."**

Rejected candidates:
- "Creator Offer" — ambiguous between promotional offer (discount) and a services menu. Owner explicitly rejected this label.
- "Hire me" — reads as a single call-to-action, not a container of distinct packages.
- "Services" alone — ambiguous on the creator's page (whose services?).

"Creator Services" names the container and the ownership (the creator's) and signals a list rather than a single action.

---

## 5. Required fields per service entry

Each service entry (Shop product, `productKind: creatorService`) carries:

- **Title.** The service name (e.g. "Short-form reel for brand launch").
- **Description.** What the service is. Plain language. Must be the creator's own words.
- **Up to 3 variants.** Each variant has:
  - **Variant title** (e.g. "60-second reel").
  - **Variant description** — must describe a genuinely different package, not a cosmetic relabel. Enforcement is editorial, not code-level, but a published guideline is recommended.
  - **Indicative price** or price range, or "message to agree." Price is **indicative** because the final price is agreed in Chat.
  - **Indicative turnaround** (e.g. "5-7 days from brief approval").
- **Media.** Reuse Shop product image. Creator may attach up to the Shop product image limit.
- **Hire action.** Button labelled "Hire" or "Enquire" (final label TBD). Tapping opens NEX Chat pre-loaded with service id + variant id as a structured attachment.

Fields that are **not** required and should **not** be imposed:
- No rating. Hire is not Fiverr. If a review system is introduced later, it is a separate design problem (see Creators spec memory).
- No delivery guarantee. The commitment is agreed in Chat between the two parties, not by NEX.
- No escrow or payment hold. NEX does not touch the money.

---

## 6. Chat attachment contract

When the Hire button is tapped, NEX Chat opens a conversation with the creator with a structured attachment payload:

```
{
  kind: "creatorServiceEnquiry",
  serviceProductId: <shop product id>,
  variantId: <variant id or null if "message to discuss">,
  serviceTitle: <snapshot>,
  variantTitle: <snapshot>,
  indicativePrice: <snapshot>,
  indicativeTurnaround: <snapshot>,
  openedAt: <timestamp>
}
```

The snapshot fields are preserved on the enquiry so that later price/variant edits by the creator do not retroactively change what the customer saw at enquiry time.

The attachment visually renders in Chat as a card. The customer can still type their own message. The creator sees the attachment at the top of the conversation.

---

## 7. Governance preserved

- **0% NEX commission on Hire** — preserved. No money flows through NEX on a Hire engagement.
- **Separation of products** — preserved. Live Sponsorship (advertiser-funded, 65/30/5 of B) and Creator Hire (direct, 0% commission) remain absolute. Creator Services sits inside Hire.
- **Honest disclosure** — the Hire action is explicit that final terms are agreed in Chat. No implied NEX guarantee of delivery, quality, or dispute resolution.
- **No source edits authorised** by this file. No migrations authorised. No commits. No deployment.

---

## 8. What is NOT in this recommendation

- No decision on whether a review system for completed Hire engagements exists in v1.
- No decision on NEX moderation of service descriptions beyond what the published guideline requires.
- No decision on whether a creator can mark a service as "paused" or "fully booked." Recommended but not sealed.
- No decision on how Creator Services interacts with Product Interest suppression. Since Hire does not render in advertiser-paid surfaces, suppression is less load-bearing; needs a separate check.
- No decision on how Creator Services surfaces on the Creators tab (filter? distinct view?). Covered in the Creators spec companion.

---

## 9. Owner decisions requested

1. Container label "Creator Services" — approve / amend / reject.
2. Shop product + up to 3 variants as the service shape — approve / amend / reject.
3. Hire opens Chat with structured attachment (not Shop checkout) — approve / amend / reject.
4. 0% NEX commission on Hire preserved — reconfirm sealed invariant.
5. Chat attachment contract fields (§6) — approve / amend / reject.
6. Published guideline that variant descriptions must describe genuinely different packages — approve / amend / reject.
7. Scope v1 to exclude review system, paused state, suppression wiring — approve / amend / reject.

End of recommendation.
