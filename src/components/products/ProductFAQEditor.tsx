"use client";

/**
 * ProductFAQEditor — buyer-facing FAQ composer.
 *
 * Owner-sealed 2026-12-29 (world-class ecommerce product editor).
 *
 * Shape:
 *   • Up to 20 {question, answer} pairs.
 *   • Both fields free-text; question capped at 160 chars, answer at
 *     1200 chars.
 *   • Entries with empty question AND empty answer are stripped on
 *     submit by the parent — the editor itself keeps them so the
 *     seller can see the row while they compose.
 */

import * as React from 'react';
import type { ProductFAQ } from '@/lib/types';

const MAX_FAQS = 20;
const MAX_Q = 160;
const MAX_A = 1200;

export const EMPTY_FAQ: ProductFAQ = { question: '', answer: '' };

export interface ProductFAQEditorProps {
  value: readonly ProductFAQ[];
  onChange: (next: ProductFAQ[]) => void;
}

export function ProductFAQEditor({
  value,
  onChange,
}: ProductFAQEditorProps): React.JSX.Element {
  const add = () => {
    if (value.length >= MAX_FAQS) return;
    onChange([...value, { ...EMPTY_FAQ }]);
  };

  const remove = (idx: number) =>
    onChange(value.filter((_, i) => i !== idx));

  const patch = (idx: number, next: Partial<ProductFAQ>) => {
    const rows = value.slice();
    const row = rows[idx];
    if (!row) return;
    rows[idx] = { ...row, ...next };
    onChange(rows);
  };

  return (
    <div className="flex flex-col gap-3">
      {value.length === 0 ? (
        <p className="text-xs text-ink-400">
          Add common buyer questions (shipping, sizing, materials, care,
          warranty…) with your clearest answers.
        </p>
      ) : (
        value.map((faq, i) => (
          <div
            key={i}
            className="flex flex-col gap-2 rounded-md border border-ink-100 p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-700">
                FAQ {i + 1}
              </span>
              <button
                type="button"
                onClick={() => remove(i)}
                className="text-xs text-ink-400"
                aria-label={`Remove FAQ ${i + 1}`}
              >
                Remove
              </button>
            </div>
            <input
              type="text"
              value={faq.question}
              onChange={(e) => patch(i, { question: e.target.value })}
              maxLength={MAX_Q}
              placeholder="Question (e.g. Does it ship in 24 hours?)"
              className="rounded-md border border-ink-100 px-3 py-2 text-xs text-ink-700"
            />
            <textarea
              value={faq.answer}
              onChange={(e) => patch(i, { answer: e.target.value })}
              maxLength={MAX_A}
              rows={3}
              placeholder="Answer"
              className="rounded-md border border-ink-100 px-3 py-2 text-xs text-ink-700"
            />
          </div>
        ))
      )}
      <div className="flex items-center justify-between">
        <span className="text-xs text-ink-400">
          {value.length}/{MAX_FAQS} questions
        </span>
        <button
          type="button"
          onClick={add}
          disabled={value.length >= MAX_FAQS}
          className="rounded-md border border-ink-100 px-2 py-1 text-xs text-ink-700 disabled:opacity-50"
        >
          + Add FAQ
        </button>
      </div>
    </div>
  );
}
