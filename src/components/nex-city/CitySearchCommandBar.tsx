'use client';

/**
 * NEX City — product/category search command bar.
 *
 * Owner directives:
 *   • 2027-01-01 — replace message-composer shape with this bar.
 *   • 2027-01-02 — "search bar for products must be connected fully
 *     with users products that they upload to their shops". The
 *     autosuggest corpus is no longer a static district-keyword table;
 *     it comes from `/api/nex-city/search/suggest`, which ranks real
 *     product names + business names first and falls back to the
 *     district keyword table only when no real hit exists.
 *
 * UX contract (unchanged):
 *   • Submitting navigates to /nex-city/search?q=…
 *   • As the user types, a suggestion popover renders only when real
 *     hits exist. No fabricated suggestions.
 *   • Keyboard: ArrowUp/ArrowDown navigates, Enter fills the input with
 *     the highlighted suggestion (does NOT auto-submit), Escape closes.
 *   • Clicking a suggestion fills the input — the visitor still has to
 *     press the search button to go. Preserves the "pick then refine"
 *     pattern the owner sealed in 2027-01-01.
 *
 * Networking:
 *   • Debounced 180 ms — one fetch per typing pause, not per keystroke.
 *   • AbortController cancels in-flight fetches when the query changes,
 *     so late responses never overwrite a newer result.
 *   • On network failure the popover simply shows [] — we never surface
 *     invented suggestions. The "press search to see results" path is
 *     always available.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { startCityScan } from './useCitySearchScanner';

interface Suggestion {
  label: string;
  kind: 'product' | 'business' | 'keyword' | 'district';
  hint: string | null;
}

export interface CitySearchCommandBarProps {
  /**
   * Pre-fills the input — used by `/nex-city/search?q=…` so returning
   * visitors see their current query in the field and can refine it.
   */
  initialQuery?: string;
  /**
   * Channel lock — when set, both the autosuggest fetch and the form
   * submission include `?channel=<value>`. Used by the three channel
   * homepages (`/nex-city/retail`, `/wholesale`, `/source`) and the
   * docked command bars on district/street/mall pages so the visitor
   * stays inside the same commercial channel while switching between
   * the product grid and the shop-front experience.
   *
   * Passing the literal 'search' (default) means "no channel filter".
   */
  channel?: 'retail' | 'wholesale' | 'source' | null;
  /**
   * Placeholder override. Defaults to "Search products"; channel-scoped
   * command bars pass a channel-specific prompt (e.g. "Search wholesale
   * products"). Keeps the doctrine "one data layer, many prompts".
   */
  placeholder?: string;
  /**
   * When true, submitting the query triggers the shared NEX City
   * scanner animation (overlaid on the Explore Nearby button by
   * ExploreNearbyLauncher) and delays the navigation by
   * SCAN_DURATION_MS so the visitor sees ~3 seconds of "scanning NEX
   * City" feedback before the product gallery opens. Only the NEX
   * City home enables this — channel pages route immediately so the
   * visitor can refine their filter without re-watching the animation
   * on every keystroke-driven submit.
   */
  showScanOverlay?: boolean;
}

const DEBOUNCE_MS = 180;
const SCAN_DURATION_MS = 3000;

export default function CitySearchCommandBar({
  initialQuery = '',
  channel = null,
  placeholder = 'Search products',
  showScanOverlay = false,
}: CitySearchCommandBarProps = {}) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  // Clean up any pending navigation timer if we unmount mid-scan.
  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
    };
  }, []);

  // Debounced fetch on every `q` change. We intentionally don't gate on
  // `open` — the request kicks off before the popover opens so the
  // first keystroke in a focused input can render a popover instantly.
  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      abortRef.current = null;
      setSuggestions([]);
      return;
    }
    debounceRef.current = window.setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const params = new URLSearchParams({ q: trimmed });
      if (channel) params.set('channel', channel);
      const url = `/api/nex-city/search/suggest?${params.toString()}`;
      fetch(url, { signal: ctrl.signal, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((j: { suggestions?: Suggestion[] }) => {
          // Guard: if the in-flight controller was replaced while JSON
          // parsing was running, drop this result.
          if (ctrl.signal.aborted) return;
          setSuggestions(
            Array.isArray(j.suggestions) ? j.suggestions : [],
          );
        })
        .catch(() => {
          // Network / abort → empty. Honest — no fabricated suggestions.
          if (!ctrl.signal.aborted) setSuggestions([]);
        });
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [q, channel]);

  // Clamp the highlighted index when the suggestion list changes.
  useEffect(() => {
    setActive(0);
  }, [suggestions.length]);

  const canShowPopover = open && suggestions.length > 0;

  const submitQuery = useCallback(
    (value: string) => {
      const v = value.trim();
      if (!v) return;
      if (submitting) return; // Prevent double-submit while scanning.
      const params = new URLSearchParams({ q: v });
      if (channel) params.set('channel', channel);
      const target = `/nex-city/search?${params.toString()}`;

      if (!showScanOverlay) {
        router.push(target);
        return;
      }

      // Scan-then-route path (NEX City home only). Trigger the shared
      // scanner flag so ExploreNearbyLauncher renders its radar
      // overlay, keep the input disabled for the duration, then
      // navigate. The scanner hook's internal safety timeout clears
      // the flag even if navigation is delayed by slow hydration.
      setSubmitting(true);
      setOpen(false);
      startCityScan(SCAN_DURATION_MS);
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
      navTimerRef.current = window.setTimeout(() => {
        navTimerRef.current = null;
        router.push(target);
      }, SCAN_DURATION_MS);
    },
    [router, channel, showScanOverlay, submitting],
  );

  /**
   * Picking a suggestion FILLS the input and closes the popover — it
   * does NOT navigate. Submission happens only when the visitor presses
   * the search button (or hits Enter while no suggestion is highlighted
   * and the popover is shut).
   */
  const pickSuggestion = useCallback((s: Suggestion) => {
    setQ(s.label);
    setOpen(false);
  }, []);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (canShowPopover) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(
          (i) => (i - 1 + suggestions.length) % suggestions.length,
        );
        return;
      }
      if (e.key === 'Enter') {
        const pick = suggestions[active];
        if (pick) {
          e.preventDefault();
          pickSuggestion(pick);
          return;
        }
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
  }

  return (
    <div className="relative">
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          submitQuery(q);
        }}
        role="search"
        className="flex items-center gap-2"
      >
        <label className="flex flex-1 items-center gap-2 rounded-full bg-black/55 px-4 py-2.5 ring-1 ring-inset ring-orange-400/40 focus-within:ring-orange-300/70">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 text-white/70"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <input
            type="search"
            name="q"
            value={q}
            disabled={submitting}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              // Delay so a mousedown on a suggestion can fire first.
              window.setTimeout(() => setOpen(false), 120);
            }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-autocomplete="list"
            aria-expanded={canShowPopover}
            autoComplete="off"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-white/55 outline-none disabled:opacity-70"
          />
        </label>
        {/* Round orange submit button (sealed 2027-01-02 — restored per
            owner directive). Submits the form; Enter-to-submit still
            works for keyboard users, but mobile visitors have a clear
            tappable target to fire the query. Disabled while the scan
            overlay is running so repeated taps do not stack timers. */}
        <button
          type="submit"
          disabled={submitting || q.trim().length === 0}
          aria-label="Search NEX City"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-orange-500 to-orange-400 text-white shadow-[0_6px_18px_rgba(255,120,30,0.45)] ring-1 ring-white/20 transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
        </button>
      </form>

      {/* ─── Suggestion popover ─────────────────────────────────────
          Only renders when a real match exists. No empty-state — an
          empty dropdown would be dishonest about what's in the city. */}
      {canShowPopover && (
        <ul
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl bg-black/85 py-1.5 text-white shadow-2xl ring-1 ring-inset ring-orange-400/40 backdrop-blur-md"
        >
          {suggestions.map((s, i) => (
            <li key={`${s.kind}:${s.label}`}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                // Use onMouseDown so the click fires before the input's
                // onBlur hides the popover. Fills the input only — the
                // visitor then presses the search button to go.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickSuggestion(s);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm transition-colors ${
                  i === active
                    ? 'bg-orange-500/20 text-white'
                    : 'text-white/85 hover:bg-white/5'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <SuggestionKindIcon kind={s.kind} />
                  <span className="truncate">{s.label}</span>
                </span>
                {s.hint && (
                  <span className="shrink-0 text-[10px] uppercase tracking-wide text-white/55">
                    {s.hint}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SuggestionKindIcon({ kind }: { kind: Suggestion['kind'] }) {
  // Product = tag, business = storefront, keyword/district = search glass.
  if (kind === 'product') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3.5 w-3.5 shrink-0 text-orange-300"
        aria-hidden="true"
      >
        <path d="M20.6 13.4L13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
        <circle cx="7.5" cy="7.5" r="1.2" />
      </svg>
    );
  }
  if (kind === 'business') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3.5 w-3.5 shrink-0 text-orange-300"
        aria-hidden="true"
      >
        <path d="M3 9l1-4h16l1 4" />
        <path d="M4 9v11h16V9" />
        <path d="M9 20v-6h6v6" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-orange-300"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}
