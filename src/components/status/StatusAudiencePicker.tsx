'use client';

/**
 * NEX Status — Selected-audience picker.
 *
 * Owner directive (2026-12-20): when the author chooses the "Selected"
 * audience on a Status, present the author's accepted contacts, let
 * them toggle individuals in or out, and collect the final userId list
 * to POST alongside the status. Must cover four UI states:
 *
 *   • loading   — contacts request in flight
 *   • error     — contacts request returned non-ok (with a retry)
 *   • empty     — author has zero accepted contacts
 *   • content   — at least one contact, with selection + deselection
 *
 * Server authority is NON-NEGOTIABLE. The picker shows only the viewer's
 * accepted contacts because `/api/contacts` (route.ts:40) runs through
 * `getOrCreateVisitor` and returns `listContacts(me.id)`, which is
 * mutual-accepted-only. However the Status CREATE endpoint
 * (src/app/api/statuses/route.ts:70) currently validates audienceUserIds
 * for SHAPE only (array of strings ≤256) and does NOT re-check that each
 * listed id is an accepted contact of the author. That is a Batch 1
 * server-side gap I am surfacing to Claude B (see BATCH-2-PROGRESS-REPORT
 * Section 5 — "Server authority — remaining gap"). The viewer-side READ
 * gate (`statusAccess` + `audienceUserIds.includes(actorUserId)`) still
 * prevents non-listed viewers from seeing the row, so the gap does not
 * leak data; it only widens who the author could technically list.
 *
 * This component intentionally does not call the Status API itself — it
 * is a controlled input. The parent (StatusCreator) owns the selected
 * array and passes it through on submit. This keeps the picker unit-
 * testable and decoupled from the status create lifecycle.
 */

import { useEffect, useMemo, useState } from 'react';
import { listStatusContacts, type StatusContactRow } from '@/lib/status/client';

type FetchState =
  | { phase: 'loading' }
  | { phase: 'error'; status: number; code: string }
  | { phase: 'ready'; contacts: StatusContactRow[] };

type Props = {
  /** Authoritative list of selected userIds (controlled). */
  selected: string[];
  /** Fired with the next list whenever the author toggles a row. */
  onChange: (next: string[]) => void;
  /**
   * Server-side cap. Matches MAX_SELECTED_AUDIENCE in
   * src/app/api/statuses/route.ts:40. Exposing it here lets the picker
   * prevent over-selection before the POST is attempted; the server
   * still rejects an oversize list as `invalid_body`.
   */
  maxSelection?: number;
};

export function StatusAudiencePicker({ selected, onChange, maxSelection = 256 }: Props) {
  const [state, setState] = useState<FetchState>({ phase: 'loading' });
  const [query, setQuery] = useState<string>('');

  async function load() {
    setState({ phase: 'loading' });
    const res = await listStatusContacts();
    if (!res.ok) {
      setState({ phase: 'error', status: res.status, code: res.code });
      return;
    }
    // Stable sort by displayName (case-insensitive) so the list doesn't
    // reshuffle between renders.
    const sorted = [...res.data.contacts].sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }),
    );
    setState({ phase: 'ready', contacts: sorted });
  }

  useEffect(() => {
    void load();
  }, []);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  function toggle(userId: string) {
    if (selectedSet.has(userId)) {
      onChange(selected.filter((id) => id !== userId));
      return;
    }
    if (selected.length >= maxSelection) return;
    onChange([...selected, userId]);
  }

  function clearAll() {
    if (selected.length === 0) return;
    onChange([]);
  }

  // ─────────────────────────────── Loading ───────────────────────────────
  if (state.phase === 'loading') {
    return (
      <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-3">
        <div className="flex items-center gap-2 text-sm text-white/70">
          <span
            aria-hidden
            className="inline-block w-3 h-3 rounded-full border-2 border-white/30 border-t-white/80 animate-spin"
          />
          <span>Loading your contacts…</span>
        </div>
        {/* Skeleton rows so the picker holds its vertical space during load. */}
        <div className="mt-2 space-y-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center gap-2 px-2 py-1.5 rounded bg-white/5 animate-pulse"
            >
              <div className="w-7 h-7 rounded-full bg-white/10" />
              <div className="flex-1 h-3 rounded bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ─────────────────────────────── Error ─────────────────────────────────
  if (state.phase === 'error') {
    return (
      <div
        role="alert"
        className="rounded-lg bg-red-500/15 border border-red-500/30 px-3 py-2 text-sm text-red-200"
      >
        <div className="font-semibold">Couldn&apos;t load contacts</div>
        <div className="text-xs text-red-200/80 mt-0.5">
          Server returned {state.status} ({state.code}).
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 text-xs underline underline-offset-2 hover:text-red-100"
        >
          Retry
        </button>
      </div>
    );
  }

  // ─────────────────────────────── Empty ─────────────────────────────────
  if (state.contacts.length === 0) {
    return (
      <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-3 text-sm text-white/70">
        <div className="font-medium text-white/80">No contacts yet</div>
        <div className="text-xs text-white/50 mt-1 leading-snug">
          To share a Status with specific people you must first add them as
          contacts. Add someone by their NEX ID, then come back here.
        </div>
      </div>
    );
  }

  // ─────────────────────────────── Content ───────────────────────────────
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? state.contacts.filter(
        (c) =>
          c.displayName.toLowerCase().includes(normalized) ||
          c.nexId.toLowerCase().includes(normalized),
      )
    : state.contacts;

  const atCap = selected.length >= maxSelection;

  return (
    <div className="rounded-lg bg-white/5 border border-white/10">
      {/* Header row: count + clear-all deselection affordance. */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
        <div className="text-xs text-white/70">
          {selected.length} selected
          {atCap && (
            <span className="text-amber-300/90 ml-1.5">· cap reached</span>
          )}
        </div>
        <button
          type="button"
          onClick={clearAll}
          disabled={selected.length === 0}
          className="text-xs text-white/60 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed underline-offset-2 hover:underline"
        >
          Clear all
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pt-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or NEX ID"
          aria-label="Search contacts"
          className="w-full rounded bg-white/5 border border-white/10 px-2 py-1.5 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
        />
      </div>

      {/* Scrollable list. Capped to ~5 rows so the picker doesn't push the
          rest of the StatusCreator form off the frame. */}
      <ul
        className="px-1.5 py-1.5 max-h-[220px] overflow-y-auto"
        role="listbox"
        aria-multiselectable="true"
        aria-label="Select contacts to share with"
      >
        {filtered.length === 0 ? (
          <li className="px-2 py-2 text-xs text-white/40 italic">
            No contacts match “{query}”.
          </li>
        ) : (
          filtered.map((c) => {
            const isSelected = selectedSet.has(c.userId);
            const disabledByCap = !isSelected && atCap;
            return (
              <li key={c.userId}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={disabledByCap}
                  onClick={() => toggle(c.userId)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition ${
                    isSelected
                      ? 'bg-brand-500/20 hover:bg-brand-500/30'
                      : disabledByCap
                        ? 'opacity-40 cursor-not-allowed'
                        : 'hover:bg-white/5'
                  }`}
                >
                  {/* Avatar */}
                  <span
                    aria-hidden
                    className="w-7 h-7 rounded-full bg-white/10 grid place-items-center text-[10px] text-white/70 overflow-hidden flex-shrink-0"
                  >
                    {c.profileImage ? (
                      // Next/Image not used here: avatars can be data: URIs or
                      // external; the Status strip uses plain <img> too.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.profileImage}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      c.displayName.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  {/* Name + NEX ID */}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-white truncate">
                      {c.displayName}
                    </span>
                    <span className="block text-[10px] text-white/40 truncate">
                      {c.nexId}
                    </span>
                  </span>
                  {/* Checkbox */}
                  <span
                    aria-hidden
                    className={`w-4 h-4 rounded border transition grid place-items-center flex-shrink-0 ${
                      isSelected
                        ? 'bg-brand-500 border-brand-500'
                        : 'bg-transparent border-white/30'
                    }`}
                  >
                    {isSelected && (
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="white"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
