"use client";

/**
 * SizeChartEditor — table-style size-chart composer.
 *
 * Owner-sealed 2026-12-29 (world-class ecommerce product editor).
 *
 * Shape:
 *   • unit — display hint (cm / in / blank).
 *   • columns[] — measurement headers (free-text, max 20 chars).
 *   • rows[]   — { label: "S" | "M" | "EU 38" | …, values: [per-column cells] }.
 *
 * UX principles:
 *   • Start empty; an "Add size row" button creates a new row with
 *     empty cells aligned to current column count.
 *   • Adding a column re-aligns every row to the new length (push '').
 *   • Removing a column pops the same index from every row so the
 *     table stays rectangular.
 *   • No field is required — the seller may publish without a chart;
 *     the product page simply omits the section when there are no
 *     rows or no columns.
 */

import * as React from 'react';
import type { ProductSizeChart } from '@/lib/types';

export const EMPTY_SIZE_CHART: ProductSizeChart = {
  unit: 'cm',
  columns: [],
  rows: [],
};

export interface SizeChartEditorProps {
  value: ProductSizeChart;
  onChange: (next: ProductSizeChart) => void;
}

export function SizeChartEditor({ value, onChange }: SizeChartEditorProps): React.JSX.Element {
  const setUnit = (unit: ProductSizeChart['unit']) =>
    onChange({ ...value, unit });

  const addColumn = () =>
    onChange({
      ...value,
      columns: [...value.columns, ''],
      rows: value.rows.map((r) => ({ ...r, values: [...r.values, ''] })),
    });

  const setColumn = (idx: number, text: string) => {
    const columns = value.columns.slice();
    columns[idx] = text;
    onChange({ ...value, columns });
  };

  const removeColumn = (idx: number) =>
    onChange({
      ...value,
      columns: value.columns.filter((_, i) => i !== idx),
      rows: value.rows.map((r) => ({
        ...r,
        values: r.values.filter((_, i) => i !== idx),
      })),
    });

  const addRow = () =>
    onChange({
      ...value,
      rows: [
        ...value.rows,
        { label: '', values: value.columns.map(() => '') },
      ],
    });

  const setRowLabel = (idx: number, label: string) => {
    const rows = value.rows.slice();
    const row = rows[idx];
    if (!row) return;
    rows[idx] = { ...row, label };
    onChange({ ...value, rows });
  };

  const setCell = (rowIdx: number, colIdx: number, text: string) => {
    const rows = value.rows.slice();
    const row = rows[rowIdx];
    if (!row) return;
    const values = row.values.slice();
    values[colIdx] = text;
    rows[rowIdx] = { ...row, values };
    onChange({ ...value, rows });
  };

  const removeRow = (idx: number) =>
    onChange({
      ...value,
      rows: value.rows.filter((_, i) => i !== idx),
    });

  const hasColumns = value.columns.length > 0;
  const hasRows = value.rows.length > 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Unit picker */}
      <div className="flex items-center gap-3 text-xs text-ink-700">
        <span>Unit</span>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={value.unit === 'cm'}
            onChange={() => setUnit('cm')}
          />
          cm
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={value.unit === 'in'}
            onChange={() => setUnit('in')}
          />
          in
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={!value.unit}
            onChange={() => setUnit('')}
          />
          (none)
        </label>
      </div>

      {/* Column header editor */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ink-700">Measurements</span>
          <button
            type="button"
            onClick={addColumn}
            className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700"
          >
            + Add measurement
          </button>
        </div>
        {hasColumns ? (
          <div className="flex flex-wrap gap-2">
            {value.columns.map((c, i) => (
              <div key={i} className="flex items-center gap-1">
                <input
                  type="text"
                  value={c}
                  onChange={(e) => setColumn(i, e.target.value)}
                  maxLength={20}
                  placeholder={`Column ${i + 1}`}
                  className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700"
                  style={{ width: 110 }}
                />
                <button
                  type="button"
                  onClick={() => removeColumn(i)}
                  className="text-xs text-ink-400"
                  aria-label={`Remove column ${i + 1}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-400">
            Add measurements like &ldquo;Chest&rdquo;, &ldquo;Waist&rdquo;, &ldquo;Length&rdquo; to build the chart header.
          </p>
        )}
      </div>

      {/* Rows editor */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ink-700">Size rows</span>
          <button
            type="button"
            onClick={addRow}
            disabled={!hasColumns}
            className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700 disabled:opacity-50"
          >
            + Add size row
          </button>
        </div>
        {hasColumns && hasRows ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-ink-400">
                  <th className="py-1 text-left font-medium">Size</th>
                  {value.columns.map((c, i) => (
                    <th key={i} className="py-1 text-left font-medium">
                      {c || `Column ${i + 1}`}
                      {value.unit ? ` (${value.unit})` : ''}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {value.rows.map((row, r) => (
                  <tr key={r}>
                    <td className="py-1 pr-2">
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) => setRowLabel(r, e.target.value)}
                        maxLength={12}
                        placeholder="S / M / 38"
                        className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700"
                        style={{ width: 64 }}
                      />
                    </td>
                    {value.columns.map((_, c) => (
                      <td key={c} className="py-1 pr-2">
                        <input
                          type="text"
                          value={row.values[c] ?? ''}
                          onChange={(e) => setCell(r, c, e.target.value)}
                          maxLength={16}
                          className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700"
                          style={{ width: 80 }}
                        />
                      </td>
                    ))}
                    <td className="py-1">
                      <button
                        type="button"
                        onClick={() => removeRow(r)}
                        className="text-xs text-ink-400"
                        aria-label={`Remove row ${r + 1}`}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !hasColumns ? null : (
          <p className="text-xs text-ink-400">
            Add a size row (e.g. &ldquo;S&rdquo;) to start filling in measurements.
          </p>
        )}
      </div>
    </div>
  );
}
