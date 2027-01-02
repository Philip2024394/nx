/**
 * NEX City — header country picker.
 *
 * Sealed 2027-01-02 (owner directive: "add country round small button
 * flag that user is viewing nex city country if user selects the
 * country flag it will drop down with small flags and country
 * initials").
 *
 * UX contract:
 *   • Renders a ~40×40 round button inside the NEX City header whose
 *     only content is the active country's flag emoji.
 *   • Tapping the button opens a vertical dropdown of every country in
 *     `COUNTRIES`; each row shows the flag + 2-letter ISO initials.
 *   • Picking a country:
 *       1. Writes the selection back to the server via
 *          `POST /api/nex-city/country` so the cookie persists.
 *       2. Updates the URL's `?country=XX` query param so the current
 *          server render re-filters the NEX City merchant list to that
 *          country without a full navigation.
 *       3. Calls `router.refresh()` so the page's server component
 *          re-reads the updated search params and re-runs its filter.
 *   • Outside click and Escape close the dropdown.
 *
 * Intentionally does NOT geolocate — the doctrine (§5) forbids
 * inventing location data. The initial flag shown is whatever the
 * server already resolved via query → cookie → default.
 */
'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { COUNTRIES, flagEmoji } from '@/lib/countries';
import { CITY_COUNTRY_QUERY_PARAM } from '@/lib/nex-city/country';

export interface CityCountryPickerProps {
  /** Currently active ISO-2 code, as resolved by the server. */
  current: string;
}

export default function CityCountryPicker({
  current,
}: CityCountryPickerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  // Sort COUNTRIES alphabetically by code so the dropdown is scannable.
  // The source array is in "product priority" order, which works for a
  // static <select>, but a flag grid reads better alphabetised.
  const rows = useMemo(() => {
    return [...COUNTRIES].sort((a, b) => a.code.localeCompare(b.code));
  }, []);

  // Close on outside click and Escape — one combined listener so both
  // paths share the same teardown semantics.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeFlag = flagEmoji(current) || '🏳';

  const pick = useCallback(
    async (code: string) => {
      if (code === current || pending) {
        setOpen(false);
        return;
      }
      setPending(code);
      try {
        // Persist the cookie first so a later reload remembers the
        // choice even if the URL is shared without the query param.
        // We do NOT block the URL update on success — if the cookie
        // write fails the UI still reflects the user's intent for
        // this session.
        void fetch('/api/nex-city/country', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ country: code }),
        }).catch(() => {
          /* cookie write is best-effort; UI still updates */
        });
        // Update the URL so the server component re-filters.
        const params = new URLSearchParams(searchParams?.toString() ?? '');
        params.set(CITY_COUNTRY_QUERY_PARAM, code);
        const qs = params.toString();
        router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
        router.refresh();
      } finally {
        setOpen(false);
        setPending(null);
      }
    },
    [current, pathname, pending, router, searchParams],
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`NEX City country: ${current}. Change.`}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={() => setOpen((v) => !v)}
        className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-black/55 text-[18px] leading-none ring-1 ring-inset ring-white/15 transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300/70"
      >
        <span aria-hidden="true">{activeFlag}</span>
      </button>
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Choose NEX City country"
          className="absolute right-0 top-full z-40 mt-2 max-h-80 w-40 overflow-y-auto rounded-2xl bg-black/90 py-1.5 text-white shadow-2xl ring-1 ring-inset ring-orange-400/40 backdrop-blur-md"
        >
          {rows.map((c) => {
            const selected = c.code === current;
            return (
              <li key={c.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={pending !== null}
                  onClick={() => pick(c.code)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] transition ${
                    selected
                      ? 'bg-orange-500/20 text-white'
                      : 'text-white/90 hover:bg-white/10'
                  } disabled:cursor-progress disabled:opacity-60`}
                >
                  <span aria-hidden="true" className="text-[16px] leading-none">
                    {flagEmoji(c.code) || '🏳'}
                  </span>
                  <span className="font-semibold tracking-wide">{c.code}</span>
                  <span className="truncate text-white/55">{c.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
