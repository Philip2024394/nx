"use client";

/**
 * HqCategoryPicker — client-side dropdown form.
 *
 * Owner-sealed 2026-12-29 (world-class ecommerce HQ picker UX):
 *   · Department dropdown (gated to departments that have at least one
 *     registered CategorySpec).
 *   · Subcategory dropdown (cascades from department; only registered
 *     categories offered).
 *   · Optional keywords: up to 5, comma-separated, pre-fills the tags
 *     field on the editor via a `kw` query param.
 *
 * Continue routes to:
 *   /hq/accounts/<id>/shop/new/<dept>/<cat>?kw=<keywords>
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { DEPARTMENTS } from "@/lib/products/catalogue/departments";
import { isCategorySpecRegistered } from "@/lib/products/catalogue/specs";

const MAX_KEYWORDS = 5;

export interface HqCategoryPickerProps {
  readonly accountId: string;
  readonly ownerLabel: string;
}

export function HqCategoryPicker({
  accountId,
  ownerLabel,
}: HqCategoryPickerProps): React.JSX.Element {
  const router = useRouter();
  const [deptId, setDeptId] = React.useState("");
  const [catId, setCatId] = React.useState("");
  const [keywords, setKeywords] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  // Only offer departments that have at least one registered category.
  const availableDepartments = React.useMemo(
    () =>
      DEPARTMENTS.filter((d) =>
        d.categories.some((c) => isCategorySpecRegistered(d.id, c.id)),
      ),
    [],
  );

  // Cascading subcategory list for the currently selected department.
  const availableCategories = React.useMemo(() => {
    if (!deptId) return [] as { id: string; label: string }[];
    const dept = DEPARTMENTS.find((d) => d.id === deptId);
    if (!dept) return [];
    return dept.categories
      .filter((c) => isCategorySpecRegistered(dept.id, c.id))
      .map((c) => ({ id: c.id, label: c.label }));
  }, [deptId]);

  // Normalise keywords: split on commas, trim, drop empties, cap at 5,
  // cap individual length. Shown live as parsed chips so the HQ user
  // can see exactly what will be saved.
  const parsedKeywords = React.useMemo(() => {
    return keywords
      .split(/[,\n]/)
      .map((k) => k.trim())
      .filter((k) => k.length > 0)
      .slice(0, MAX_KEYWORDS)
      .map((k) => k.slice(0, 40));
  }, [keywords]);

  const keywordCount = parsedKeywords.length;
  const keywordOverflow =
    keywords.split(/[,\n]/).filter((k) => k.trim().length > 0).length >
    MAX_KEYWORDS;

  const canContinue = deptId.length > 0 && catId.length > 0 && !submitting;

  function onContinue() {
    if (!canContinue) return;
    setSubmitting(true);
    const base =
      `/hq/accounts/${accountId}/shop/new/` +
      `${encodeURIComponent(deptId)}/${encodeURIComponent(catId)}`;
    const qs =
      parsedKeywords.length > 0
        ? `?kw=${encodeURIComponent(parsedKeywords.join(","))}`
        : "";
    router.push(base + qs);
  }

  return (
    <div style={cardStyle}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6 }}>
          Creating on behalf of
        </div>
        <div style={{ fontSize: 14, color: "#0f172a", fontWeight: 600 }}>
          {ownerLabel}
        </div>
      </div>

      <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: "16px 0" }} />

      <label style={labelStyle}>
        <span style={labelTextStyle}>Department</span>
        <select
          value={deptId}
          onChange={(e) => {
            setDeptId(e.target.value);
            setCatId("");
          }}
          style={selectStyle}
        >
          <option value="">— Select a department —</option>
          {availableDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>

      <label style={labelStyle}>
        <span style={labelTextStyle}>Subcategory</span>
        <select
          value={catId}
          onChange={(e) => setCatId(e.target.value)}
          disabled={!deptId}
          style={{ ...selectStyle, opacity: deptId ? 1 : 0.6 }}
        >
          <option value="">
            {deptId ? "— Select a subcategory —" : "Pick a department first"}
          </option>
          {availableCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>

      <label style={labelStyle}>
        <span style={labelTextStyle}>
          Search keywords{" "}
          <span style={{ color: "#94a3b8", fontWeight: 400 }}>
            (optional · up to {MAX_KEYWORDS}, comma-separated)
          </span>
        </span>
        <input
          type="text"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          placeholder="e.g. wireless, bluetooth, noise-cancelling, over-ear, anc"
          style={inputStyle}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 6,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {parsedKeywords.map((kw, i) => (
              <span key={i} style={chipStyle}>
                {kw}
              </span>
            ))}
          </div>
          <div
            style={{
              fontSize: 11,
              color: keywordOverflow ? "#dc2626" : "#64748b",
            }}
          >
            {keywordCount}/{MAX_KEYWORDS}
            {keywordOverflow ? " · extras will be dropped" : ""}
          </div>
        </div>
      </label>

      <div
        style={{
          display: "flex",
          gap: 10,
          marginTop: 24,
          alignItems: "center",
        }}
      >
        <Link
          href={`/hq/accounts/${accountId}`}
          style={{
            padding: "9px 16px",
            borderRadius: 8,
            border: "1px solid #e5e7eb",
            background: "#ffffff",
            color: "#334155",
            fontSize: 13,
            fontWeight: 500,
            textDecoration: "none",
          }}
        >
          Cancel
        </Link>
        <button
          type="button"
          disabled={!canContinue}
          onClick={onContinue}
          style={{
            padding: "9px 18px",
            borderRadius: 8,
            border: "none",
            background: canContinue ? "#f97316" : "#fed7aa",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 600,
            cursor: canContinue ? "pointer" : "not-allowed",
            boxShadow: canContinue ? "0 1px 3px rgba(249,115,22,0.3)" : "none",
          }}
        >
          Continue to editor →
        </button>
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: 12,
  padding: 24,
  boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
  maxWidth: 640,
};
const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  marginBottom: 16,
};
const labelTextStyle: React.CSSProperties = {
  fontSize: 12,
  color: "#0f172a",
  fontWeight: 600,
};
const selectStyle: React.CSSProperties = {
  padding: "9px 12px",
  borderRadius: 8,
  border: "1px solid #e5e7eb",
  background: "#ffffff",
  color: "#0f172a",
  fontSize: 14,
};
const inputStyle: React.CSSProperties = {
  padding: "9px 12px",
  borderRadius: 8,
  border: "1px solid #e5e7eb",
  background: "#ffffff",
  color: "#0f172a",
  fontSize: 14,
};
const chipStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "3px 10px",
  borderRadius: 999,
  background: "#f1f5f9",
  color: "#334155",
  fontSize: 11,
  fontWeight: 500,
};
