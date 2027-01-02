"use client";

// src/components/products/ProductEditor.tsx
//
// Composer for the ported product-create flow. Owner-authorised
// 2026-12-22 (NEX Complete Product System Port mandate, Stage 2).
//
// Mounts the eight ported editor components agent-delivered under
// `src/components/products/*`, wires them into a single form value,
// and POSTs the assembled payload to `/api/products` on save. All
// seven reserved substrate keys (Stage-1 decision D5) are assembled
// here before the POST:
//   · __market, __delivery, __identity, __wholesale, __returns, __colors
//   · __cover_video is reserved-but-silent (D2 — video deferred).
//
// The composer deliberately performs ONLY light client-side validation
// (name present, images present if the caller elects publish). The
// server is the authoritative validator — it re-runs Zod schemas +
// the category-spec runtime schema + the free-5 cap + storage-boundary
// + CSRF + rate limit. A green client state never implies a green
// server state.
//
// Image shape mapping:
//   ProductImagesEditor stores a fixed 4-slot array of data-URLs (empty
//   strings for empty slots). The POST payload needs a compact array
//   of non-empty strings; conversion runs at submit time only.

import * as React from "react";
import { useRouter } from "next/navigation";
import { resolveCategorySpec } from "@/lib/products/catalogue/specs";
import type { DepartmentId } from "@/lib/products/catalogue/departments";
import {
  ProductImagesEditor,
  EMPTY_PRODUCT_IMAGES,
  type ProductImagesValue,
} from "./ProductImagesEditor";
import { SpecFormBuilder } from "./SpecFormBuilder";
import {
  MarketSelector,
  EMPTY_MARKET_VALUE,
  type MarketSelectorValue,
} from "./MarketSelector";
import {
  DeliveryEditor,
  EMPTY_DELIVERY,
  type DeliveryEditorValue,
} from "./DeliveryEditor";
import {
  IdentityWholesaleEditor,
  EMPTY_IDENTITY,
  EMPTY_WHOLESALE,
  type IdentityDraft,
  type WholesaleDraft,
} from "./IdentityWholesaleEditor";
import {
  ReturnsEditor,
  EMPTY_RETURNS,
  type ReturnsDraft,
} from "./ReturnsEditor";
import {
  ColorsEditor,
  EMPTY_COLORS,
  type ColorsEditorValue,
} from "./ColorsEditor";
import {
  VariantsBuilder,
  EMPTY_VARIANT,
  type VariantDraft,
} from "./VariantsBuilder";
import {
  SizeChartEditor,
  EMPTY_SIZE_CHART,
} from "./SizeChartEditor";
import { ProductFAQEditor } from "./ProductFAQEditor";
import type {
  ProductAudience,
  ProductFAQ,
  ProductSizeChart,
} from "@/lib/types";
import { NEX_FONT_SANS } from "@/lib/products/design-tokens";
import {
  classifyMismatch,
  formatMerchantCategoryLabel,
} from "@/lib/nex-city/category-mismatch";

export interface ProductEditorProps {
  readonly departmentId: string;
  readonly categoryId: string;
  readonly businessId?: string | null;
  readonly sellerLocationLabel?: string;
  /**
   * API endpoint for the POST. Defaults to the seller flow `/api/products`.
   * HQ passes `/api/hq/shops/<userId>/products` to create on behalf of a
   * managed account.
   */
  readonly submitUrl?: string;
  /**
   * Path to navigate to after a successful save. Defaults to `/me/shop`
   * for the seller flow.
   */
  readonly redirectOnSuccess?: string;
  /**
   * Initial comma-separated tag/keyword list to seed the tags field.
   * Used by the HQ picker to pass through its optional 5-keyword
   * search input (seller flow leaves this undefined).
   */
  readonly initialTags?: string;
  /**
   * Shop-level basics subset (owner-sealed 2026-12-29, widened
   * 2026-12-29). When present, the editor seeds defaults for a
   * GENUINELY NEW product draft only.
   *
   * SIX-POINT INHERITANCE CONTRACT (locked by owner 2026-12-29):
   *   1. Only ever read on component mount, inside the initial
   *      useState() factory. NEVER in useEffect, event handlers, or
   *      any later re-render. This guarantees an owner edit to the
   *      shop profile can never silently rewrite an in-progress draft.
   *   2. Only applied to GENUINELY NEW drafts — if the host is editing
   *      an existing product (loaded by id), it must not pass this
   *      prop. Existing products NEVER load shop defaults.
   *   3. baseCurrency → Currency field. Fallback: "GBP".
   *   4. offersLocalDelivery / localFlat* / offersPickup remain on
   *      the prop so later product surfaces can opt-in to seed
   *      delivery rows without a signature change. Today's
   *      DeliveryEditor uses km/iso/days rather than city/days and
   *      is intentionally NOT auto-seeded — the seller fills it per
   *      product.
   *   5. The prop is `readonly` end-to-end: nothing here mutates the
   *      shop profile, and the ShopProfile is never written back by
   *      product save.
   *   6. Omitting the prop is fully supported — the editor falls back
   *      to its historical defaults (GBP, empty delivery, no pickup).
   *
   * Pass `null` or omit for existing-product edit surfaces.
   */
  readonly shopProfile?: {
    readonly baseCurrency?: Currency;
    readonly offersLocalDelivery?: boolean;
    readonly offersPickup?: boolean;
    readonly localFlatPriceMajor?: string | null;
    readonly localFlatDeliveryDaysMin?: number | null;
    readonly localFlatDeliveryDaysMax?: number | null;
  } | null;
  /**
   * v4 2027-01-02 — Option B soft classification warning.
   *
   * The merchant's approved primary `businessCategory` (sealed slug —
   * a departmentId or a sub-categoryId). When provided, the editor
   * surfaces a non-blocking banner if the route-selected department or
   * category diverges from this primary. The banner is observational
   * only — publication is NOT blocked. The merchant may confirm the
   * listing is intentional via a checkbox; repeated mismatches are
   * recorded for HQ review by the API. Pass null / omit when the
   * merchant has no sealed primary (any product is permissible).
   */
  readonly merchantBusinessCategory?: string | null;
}

type Currency = "GBP" | "USD" | "IDR" | "EUR";

function toMinor(majorString: string, currency: Currency): number {
  const n = Number(majorString);
  if (!Number.isFinite(n) || n < 0) return 0;
  // IDR has no fractional unit in practice; the store keeps minor=whole-idr.
  if (currency === "IDR") return Math.round(n);
  return Math.round(n * 100);
}

function compactImages(value: ProductImagesValue): string[] {
  return value.filter((s) => s.length > 0);
}

export function ProductEditor(props: ProductEditorProps): React.JSX.Element {
  const router = useRouter();

  // Re-resolve the CategorySpec on the client side. The server page has
  // already 404'd on unknown (dept, cat) pairs before we get here, so a
  // null result would indicate a static-import drift, not user input.
  // The spec registry is pure TypeScript and bundled on both sides, so
  // this import is cheap and avoids serialising a Zod schema across the
  // server→client boundary (Next.js 15 rejects non-plain objects).
  const categorySpec = React.useMemo(
    () => resolveCategorySpec(props.departmentId as DepartmentId, props.categoryId),
    [props.departmentId, props.categoryId],
  );

  // v4 2027-01-02 — Option B soft classification check. Pure read of
  // props; never fetches, never blocks. When `merchantBusinessCategory`
  // is provided, compare against the route-selected department/category
  // so the merchant sees the mismatch BEFORE hitting save. The API will
  // record the mismatch to HQ's review queue regardless of whether the
  // merchant acknowledges the banner — the checkbox is a UX nudge, not
  // a gate; persistence is never conditional on it.
  const mismatchLevel = React.useMemo(
    () =>
      classifyMismatch({
        merchantBusinessCategory: props.merchantBusinessCategory ?? null,
        productDepartmentId: props.departmentId,
        productCategoryId: props.categoryId,
      }),
    [props.merchantBusinessCategory, props.departmentId, props.categoryId],
  );
  const merchantCategoryLabel = React.useMemo(
    () => formatMerchantCategoryLabel(props.merchantBusinessCategory ?? null),
    [props.merchantBusinessCategory],
  );
  const [mismatchAcknowledged, setMismatchAcknowledged] =
    React.useState(false);

  // ─── Form state ─────────────────────────────────────────────────────
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priceMajor, setPriceMajor] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>(
    props.shopProfile?.baseCurrency ?? "GBP",
  );
  const [stockStatus, setStockStatus] = React.useState<
    "in_stock" | "low_stock" | "made_to_order" | "sold_out"
  >("in_stock");
  const [dispatchTime, setDispatchTime] = React.useState("");
  const [sampleRequestTime, setSampleRequestTime] = React.useState("");
  const [tagsText, setTagsText] = React.useState(props.initialTags ?? "");

  // Universal product basics (owner-sealed 2026-12-29). Live at the
  // Product root rather than in the per-category spec so every seller
  // sees them regardless of department.
  const [productRef, setProductRef] = React.useState(""); // persisted as `sku`
  const [condition, setCondition] = React.useState<"" | "new" | "used" | "refurbished">("");
  const [audience, setAudience] = React.useState<"" | ProductAudience>("");
  const [packageSize, setPackageSize] = React.useState("");
  const [packageWeightKg, setPackageWeightKg] = React.useState("");
  const [faqs, setFaqs] = React.useState<readonly ProductFAQ[]>([]);

  const [images, setImages] = React.useState<ProductImagesValue>(EMPTY_PRODUCT_IMAGES);
  const [spec, setSpec] = React.useState<Record<string, unknown>>({});
  const [market, setMarket] = React.useState<MarketSelectorValue>(EMPTY_MARKET_VALUE);
  const [delivery, setDelivery] = React.useState<DeliveryEditorValue>(EMPTY_DELIVERY);
  const [identity, setIdentity] = React.useState<IdentityDraft>(EMPTY_IDENTITY);
  const [wholesale, setWholesale] = React.useState<WholesaleDraft>(EMPTY_WHOLESALE);
  const [returns, setReturns] = React.useState<ReturnsDraft>(EMPTY_RETURNS);
  const [colors, setColors] = React.useState<ColorsEditorValue>(EMPTY_COLORS);
  const [variants, setVariants] = React.useState<readonly VariantDraft[]>([EMPTY_VARIANT]);
  const [sizeChart, setSizeChart] = React.useState<ProductSizeChart>(EMPTY_SIZE_CHART);

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // ─── Submit helpers ─────────────────────────────────────────────────
  async function submit(statusValue: "draft" | "published") {
    setError(null);
    if (!name.trim()) {
      setError("Please give your product a name.");
      return;
    }
    const compactImgs = compactImages(images);
    if (statusValue === "published" && compactImgs.length === 0) {
      setError("At least one image is required to publish.");
      return;
    }
    setSubmitting(true);
    try {
      // Assemble the typed spec payload. CategorySpec `fields` drive the
      // top-level keys; the seven reserved substrates are stored under
      // their canonical `__*` keys. `__cover_video` is intentionally
      // omitted (D2 — video deferred).
      const assembledSpec: Record<string, unknown> = {
        ...spec,
        __market: market,
        __delivery: delivery,
        __identity: identity,
        __wholesale: wholesale,
        __returns: returns,
        __colors: colors,
      };

      // Variants: strip entries without a selected axis or a name, map to
      // the server contract. Agent 3's draft shape stores a single `name`
      // + axis + optional priceMajor + optional stock status (no explicit
      // stock-count). The server contract keeps `label` and `value`
      // separate for future divergence; we populate both from `name`.
      const variantPayload = variants
        .filter((v) => v.axis !== "" && v.name.trim().length > 0)
        .map((v) => ({
          axis: v.axis as Exclude<typeof v.axis, "">,
          label: v.name.trim(),
          value: v.name.trim(),
          priceMinorOverride:
            v.priceMajor && v.priceMajor.trim()
              ? toMinor(v.priceMajor, currency)
              : null,
          stockOverride: null,
          stockStatusOverride: v.stock === "" ? null : v.stock,
        }));

      const tags = tagsText
        .split(/[,\n]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
        .slice(0, 20);

      const body = {
        name: name.trim(),
        description: description.trim(),
        priceMinor: toMinor(priceMajor || "0", currency),
        currency,
        status: statusValue,
        images: compactImgs,
        departmentId: props.departmentId,
        categoryId: props.categoryId,
        spec: assembledSpec,
        stockStatus,
        dispatchTime: dispatchTime.trim() || undefined,
        sampleRequestTime: sampleRequestTime.trim() || undefined,
        tags: tags.length > 0 ? tags : undefined,
        variants: variantPayload.length > 0 ? variantPayload : undefined,
        sizeChart:
          sizeChart.columns.length > 0 && sizeChart.rows.length > 0
            ? sizeChart
            : undefined,
        // Universal product basics
        sku: productRef.trim() || undefined,
        condition: condition || undefined,
        audience: audience || undefined,
        packageSize: packageSize.trim() || undefined,
        packageWeightKg: (() => {
          const n = Number(packageWeightKg);
          return packageWeightKg.trim() && Number.isFinite(n) && n > 0
            ? n
            : undefined;
        })(),
        // FAQs: strip blank rows at submit time; keep the row in local
        // state so the seller doesn't lose a half-written entry.
        faqs: (() => {
          const cleaned = faqs
            .map((f) => ({
              question: f.question.trim(),
              answer: f.answer.trim(),
            }))
            .filter((f) => f.question.length > 0 || f.answer.length > 0);
          return cleaned.length > 0 ? cleaned : undefined;
        })(),
      };

      const res = await fetch(props.submitUrl ?? "/api/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const payload = (await res.json()) as { error?: string; issues?: unknown };
          if (payload?.error) detail = payload.error;
        } catch {
          /* fall through */
        }
        setError(detail);
        setSubmitting(false);
        return;
      }

      // Successful create → return to the caller's post-success path.
      router.push(props.redirectOnSuccess ?? "/me/shop");
      router.refresh();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "unknown_error";
      setError(msg);
      setSubmitting(false);
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const textStyle: React.CSSProperties = { fontFamily: NEX_FONT_SANS };

  return (
    <div className="flex flex-col gap-6" style={textStyle}>
      {/*
        v4 2027-01-02 — Option B soft classification banner.
        Renders ONLY when the classifier flags a mismatch. Never blocks
        save — the acknowledgement checkbox is observational UX only;
        the API records the mismatch regardless so HQ can review.
        We intentionally do NOT display any "HQ approved" claim here —
        only the neutral "HQ may review this listing" hint.
      */}
      {mismatchLevel !== "none" ? (
        <section
          className="rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-amber-900"
          role="note"
          aria-label="Classification check"
        >
          <p className="text-sm font-semibold">
            This listing is outside your primary category
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900/85">
            {merchantCategoryLabel
              ? `Your approved primary category is ${merchantCategoryLabel}. `
              : "Your approved primary category does not match this listing. "}
            You can still publish — multi-line merchants are common and
            legitimate — but listings outside your primary category may
            not appear in NEX City themed-street browsing, and repeated
            mismatches are logged for HQ review.
          </p>
          <label className="mt-3 flex items-start gap-2 text-xs text-amber-900/90">
            <input
              type="checkbox"
              checked={mismatchAcknowledged}
              onChange={(e) => setMismatchAcknowledged(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I understand this product is outside my approved primary
              category and I am listing it intentionally.
            </span>
          </label>
        </section>
      ) : null}
      {/* Product basics — universal fields that apply to every category */}
      <section className="rounded-xl border border-ink-100 p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink-700">Product basics</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Product reference (SKU)
            <input
              type="text"
              value={productRef}
              onChange={(e) => setProductRef(e.target.value)}
              maxLength={80}
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
              placeholder="e.g. TB-SCAF-001"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Condition
            <select
              value={condition}
              onChange={(e) =>
                setCondition(e.target.value as typeof condition)
              }
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            >
              <option value="">— Select —</option>
              <option value="new">New</option>
              <option value="used">Used</option>
              <option value="refurbished">Refurbished</option>
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-700">
          Audience
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as typeof audience)}
            className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
          >
            <option value="">— Not specified —</option>
            <option value="mens">Men&apos;s</option>
            <option value="womens">Women&apos;s</option>
            <option value="children">Children</option>
            <option value="unisex">Unisex</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Package size
            <input
              type="text"
              value={packageSize}
              onChange={(e) => setPackageSize(e.target.value)}
              maxLength={80}
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
              placeholder="e.g. 40 × 30 × 10 cm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Package weight (kg)
            <input
              type="number"
              inputMode="decimal"
              value={packageWeightKg}
              onChange={(e) => setPackageWeightKg(e.target.value)}
              min={0}
              step="0.01"
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
              placeholder="0.00"
            />
          </label>
        </div>
      </section>

      {/* Basic info */}
      <section className="rounded-xl border border-ink-100 p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink-700">About the product</h2>
        <label className="flex flex-col gap-1 text-xs text-ink-700">
          Name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            placeholder="e.g. Wireless ANC headphones · model X7"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-700">
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={4000}
            rows={4}
            className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            placeholder="What makes this product worth buying?"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Price
            <input
              type="number"
              inputMode="decimal"
              value={priceMajor}
              onChange={(e) => setPriceMajor(e.target.value)}
              min={0}
              step="0.01"
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
              placeholder="0.00"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Currency
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            >
              <option value="GBP">GBP · £</option>
              <option value="USD">USD · $</option>
              <option value="EUR">EUR · €</option>
              <option value="IDR">IDR · Rp</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Stock status
            <select
              value={stockStatus}
              onChange={(e) =>
                setStockStatus(
                  e.target.value as "in_stock" | "low_stock" | "made_to_order" | "sold_out",
                )
              }
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            >
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="made_to_order">Made to order</option>
              <option value="sold_out">Sold out</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-700">
            Dispatch time
            <input
              type="text"
              value={dispatchTime}
              onChange={(e) => setDispatchTime(e.target.value)}
              maxLength={80}
              className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
              placeholder="e.g. 1–2 business days"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-700">
          Sample request lead time (optional · B2B)
          <input
            type="text"
            value={sampleRequestTime}
            onChange={(e) => setSampleRequestTime(e.target.value)}
            maxLength={80}
            className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            placeholder="e.g. 7–10 working days"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-700">
          Tags (comma-separated · up to 20)
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700"
            placeholder="e.g. wireless, bluetooth, noise-cancelling"
          />
        </label>
      </section>

      {/* Images */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Images</h2>
        <ProductImagesEditor
          value={images}
          onChange={setImages}
          businessId={props.businessId ?? null}
        />
      </section>

      {/* Category-specific spec fields */}
      {categorySpec && categorySpec.fields.length > 0 ? (
        <section className="rounded-xl border border-ink-100 p-4">
          <h2 className="font-semibold text-sm text-ink-700 mb-2">
            {categorySpec.label} details
          </h2>
          <SpecFormBuilder
            fields={categorySpec.fields}
            value={spec}
            onChange={setSpec}
          />
        </section>
      ) : null}

      {/* Market scope */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Market</h2>
        <MarketSelector value={market} onChange={setMarket} />
      </section>

      {/* Delivery */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Delivery</h2>
        <DeliveryEditor
          scope={market.scope}
          value={delivery}
          onChange={setDelivery}
          productCurrency={currency}
          sellerLocationLabel={props.sellerLocationLabel}
        />
      </section>

      {/* Identity + wholesale */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">
          Identity &amp; wholesale
        </h2>
        <IdentityWholesaleEditor
          identity={identity}
          wholesale={wholesale}
          onIdentityChange={setIdentity}
          onWholesaleChange={setWholesale}
        />
      </section>

      {/* Returns */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Returns</h2>
        <ReturnsEditor value={returns} onChange={setReturns} />
      </section>

      {/* Colours */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Colours</h2>
        <ColorsEditor value={colors} onChange={setColors} />
      </section>

      {/* Variants */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Variants</h2>
        <VariantsBuilder value={variants} onChange={setVariants} />
      </section>

      {/* Size chart (optional — rendered for every category; omitted on
          product page when columns or rows are empty) */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">Size chart</h2>
        <SizeChartEditor value={sizeChart} onChange={setSizeChart} />
      </section>

      {/* FAQs */}
      <section className="rounded-xl border border-ink-100 p-4">
        <h2 className="font-semibold text-sm text-ink-700 mb-2">FAQ</h2>
        <ProductFAQEditor
          value={faqs}
          onChange={(next) => setFaqs(next)}
        />
      </section>

      {/* Error + actions */}
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </div>
      ) : null}

      <div className="flex items-center gap-2 pb-6">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit("draft")}
          className="rounded-md border border-ink-100 px-3 py-2 text-sm text-ink-700 disabled:opacity-60"
        >
          Save draft
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            // Soft Option B nudge — publication is NOT blocked. When
            // the classifier flagged a mismatch AND the merchant has
            // not ticked the acknowledgement, we surface a confirm()
            // so the decision is deliberate. Saying "OK" publishes;
            // "Cancel" returns to the editor. Drafts skip the nudge
            // because they are not yet live on discovery surfaces.
            if (mismatchLevel !== "none" && !mismatchAcknowledged) {
              const ok = window.confirm(
                merchantCategoryLabel
                  ? `This listing is outside your primary category (${merchantCategoryLabel}). It will still publish — but it may not appear in NEX City themed-street browsing, and repeated mismatches are logged for HQ review. Publish anyway?`
                  : "This listing is outside your approved primary category. It will still publish — but repeated mismatches are logged for HQ review. Publish anyway?",
              );
              if (!ok) return;
            }
            void submit("published");
          }}
          className="rounded-md bg-brand-500 px-3 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] disabled:opacity-60"
        >
          Publish
        </button>
      </div>
    </div>
  );
}
