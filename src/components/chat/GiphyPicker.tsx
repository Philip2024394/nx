'use client';

/**
 * GiphyPicker — env-guarded Giphy search UI.
 *
 * All upstream Giphy calls go through `/api/giphy/search`, which refuses
 * to contact Giphy at all when `GIPHY_API_KEY` is not set — in that case
 * we render an honest fallback explaining the state to the user, rather
 * than falling back to a public/demo key (per owner directive 2026-12-22:
 * "Do not invent API credentials.").
 *
 * Trending is loaded on mount (empty query). Debounced search fires on
 * input. Clicking a result passes the chosen GIF to the parent via
 * `onPick`, which is expected to render it in the compose/preview area
 * or append a `[GIF]` message directly.
 *
 * Deliberate restraint: the preview grid is small (24 tiles max) and
 * uses `fixed_height_small` thumbnails to keep bandwidth polite on
 * mobile.
 */

import { useEffect, useRef, useState } from 'react';
import { searchGiphy, type GiphyResult } from '@/lib/chat/client';

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; results: GiphyResult[] }
  | { kind: 'unconfigured' }
  | { kind: 'error'; message: string };

export default function GiphyPicker({ onPick, onClose }: { onPick: (gif: GiphyResult) => void; onClose?: () => void }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Initial trending load. We intentionally kick this off once and then
    // react to query changes below — otherwise mount + first keystroke
    // both race and paint results out of order.
    let cancelled = false;
    (async () => {
      setState({ kind: 'loading' });
      const res = await searchGiphy('');
      if (cancelled) return;
      if (res.ok) {
        setState({ kind: 'ready', results: res.data.results });
      } else if (res.code === 'giphy_unconfigured') {
        setState({ kind: 'unconfigured' });
      } else {
        setState({ kind: 'error', message: res.detail ?? res.code });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    debounceRef.current = setTimeout(async () => {
      setState({ kind: 'loading' });
      const res = await searchGiphy(q);
      if (res.ok) setState({ kind: 'ready', results: res.data.results });
      else if (res.code === 'giphy_unconfigured') setState({ kind: 'unconfigured' });
      else setState({ kind: 'error', message: res.detail ?? res.code });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  return (
    <div
      role="dialog"
      aria-label="Giphy picker"
      className="w-full max-w-[340px] max-h-[380px] bg-white border border-ink-200 rounded-lg shadow-lg flex flex-col overflow-hidden"
    >
      <div className="flex items-center gap-2 p-2 border-b border-ink-100">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search GIFs"
          aria-label="Search GIFs"
          className="flex-1 min-w-0 px-2 py-1 text-sm border border-ink-200 rounded focus:outline-none focus:ring-2 focus:ring-brand-500"
          disabled={state.kind === 'unconfigured'}
        />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GIF picker"
            className="shrink-0 text-xs px-2 py-1 rounded text-ink-600 hover:bg-ink-100"
          >
            Close
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {state.kind === 'loading' && (
          <div className="p-4 text-sm text-ink-500 text-center" role="status" aria-live="polite">Loading GIFs…</div>
        )}
        {state.kind === 'unconfigured' && (
          <div className="p-4 text-sm text-ink-700 bg-yellow-50 border border-yellow-200 rounded">
            <div className="font-semibold mb-1">Giphy unavailable</div>
            <div className="text-[13px] text-ink-700">
              The owner has not configured <code className="px-1 py-0.5 bg-white border border-ink-200 rounded">GIPHY_API_KEY</code> in
              the server environment. GIF search is disabled until it&apos;s set.
            </div>
          </div>
        )}
        {state.kind === 'error' && (
          <div className="p-4 text-sm text-red-700" role="status" aria-live="polite">
            Giphy request failed: {state.message}
          </div>
        )}
        {state.kind === 'ready' && state.results.length === 0 && (
          <div className="p-4 text-sm text-ink-500 text-center">No GIFs found.</div>
        )}
        {state.kind === 'ready' && state.results.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {state.results.map((gif) => (
              <button
                key={gif.id}
                type="button"
                onClick={() => onPick(gif)}
                aria-label={gif.title || 'GIF'}
                className="relative aspect-square overflow-hidden rounded bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gif.previewUrl || gif.url}
                  alt={gif.title || 'GIF preview'}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
