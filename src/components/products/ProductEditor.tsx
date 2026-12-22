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
import type { CategorySpec } from "@/lib/products/catalogue/specs/types";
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
import { NEX_FONT_SANS } from "@/lib/products/design-tokens";

export interface ProductEditorProps {
  readonly departmentId: string;
  readonly categoryId: string;
  readonly categorySpec: CategorySpec;
  readonly businessId?: string | null;
  readonly sellerLocationLabel?: string;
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

  // ─── Form state ─────────────────────────────────────────────────────
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priceMajor, setPriceMajor] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("GBP");
  const [stockStatus, setStockStatus] = React.useState<
    "in_stock" | "low_stock" | "made_to_order" | "sold_out"
  >("in_stock");
  const [dispatchTime, setDispatchTime] = React.useState("");
  const [sampleRequestTime, setSampleRequestTime] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");

  const [images, setImages] = React.useState<ProductImagesValue>(EMPTY_PRODUCT_IMAGES);
  const [spec, setSpec] = React.useState<Record<string, unknown>>({});
  const [market, setMarket] = React.useState<MarketSelectorValue>(EMPTY_MARKET_VALUE);
  const [delivery, setDelivery] = React.useState<DeliveryEditorValue>(EMPTY_DELIVERY);
  const [identity, setIdentity] = React.useState<IdentityDraft>(EMPTY_IDENTITY);
  const [wholesale, setWholesale] = React.useState<WholesaleDraft>(EMPTY_WHOLESALE);
  const [returns, setReturns] = React.useState<ReturnsDraft>(EMPTY_RETURNS);
  const [colors, setColors] = React.useState<ColorsEditorValue>(EMPTY_COLORS);
  const [variants, setVariants] = React.useState<readonly VariantDraft[]>([EMPTY_VARIANT]);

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
      };

      const res = await fetch("/api/products", {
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

      // Successful create → return to the seller's shop dashboard.
      router.push("/me/shop");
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
      {props.categorySpec.fields.length > 0 ? (
        <section className="rounded-xl border border-ink-100 p-4">
          <h2 className="font-semibold text-sm text-ink-700 mb-2">
            {props.categorySpec.label} details
          </h2>
          <SpecFormBuilder
            fields={props.categorySpec.fields}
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
          onClick={() => void submit("published")}
          className="rounded-md bg-brand-500 px-3 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] disabled:opacity-60"
        >
          Publish
        </button>
      </div>
    </div>
  );
}
