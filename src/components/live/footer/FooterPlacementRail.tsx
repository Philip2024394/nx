'use client';

/**
 * NEX Live footer — permanent landscape placement rail.
 *
 * Mounted as a sibling of the feed scroller inside `FeedViewer`, always
 * present on every Live tab (owner-sealed 2026-12-23: the rail is part
 * of the Live chassis, NOT an advertisement component that only mounts
 * when a campaign exists).
 *
 * Owner-sealed 2026-12-23 page-binding: ONE product per feed page. The
 * product stays fixed while the viewer is on that page and swaps only
 * on swipe to the next page. The rail receives `pageKey` (the active
 * post id) and `pageCreatorUserId` from the parent `FeedViewer` and
 * re-fetches `/api/live/footer/placements` whenever those change, so
 * each page shows a different product from a (preferably) different
 * seller. The query string carries the current-page context so the
 * server can honour the "different-product + different-category"
 * exclusion when Batch E lands the full assignment pipeline.
 *
 * Height is fixed → feed overlays respect `h-[100dvh]` minus the rail's
 * `bottom: 0` presence. D6: footer is stable; feed adapts by placing
 * content inside the scroller which continues to snap full-height but
 * the rail overlays its bottom 88px.
 */
import { useEffect, useState } from 'react';
import { FooterCard } from './FooterCard';
import { FooterDiscoveryState } from './FooterDiscoveryState';
import type { FooterSlot } from '@/lib/live/footer/types';

interface PlacementResponse {
  readonly ok: boolean;
  readonly slots: readonly FooterSlot[];
  readonly config?: {
    readonly maxSlots: number;
    readonly visibleAtRestMobile: number;
    readonly visibleAtRestDesktop: number;
  };
}

interface Props {
  /** Stable id of the currently-active feed page (post id). The rail
   *  re-fetches whenever this changes — one product per page. */
  readonly pageKey: string | null;
  /** The creator of the active page, forwarded to the placements API so
   *  the server can bias away from the creator's own catalogue / the
   *  same seller twice in a row when the Batch E assignment pipeline
   *  arrives. */
  readonly pageCreatorUserId: string | null;
}

const POLL_INTERVAL_MS = 60_000;

export function FooterPlacementRail({ pageKey, pageCreatorUserId }: Props) {
  const [slots, setSlots] = useState<readonly FooterSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fadeKey, setFadeKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function pull(): Promise<void> {
      try {
        const params = new URLSearchParams();
        if (pageKey) params.set('pageKey', pageKey);
        if (pageCreatorUserId) params.set('pageCreatorUserId', pageCreatorUserId);
        const qs = params.toString();
        const r = await fetch(
          `/api/live/footer/placements${qs ? `?${qs}` : ''}`,
          { cache: 'no-store' },
        );
        if (!r.ok) {
          // 403 (demo mode off) collapses the rail to the discovery state.
          if (cancelled) return;
          setSlots([{ kind: 'discovery' }]);
          setError(null);
          return;
        }
        const body = (await r.json()) as PlacementResponse;
        if (cancelled) return;
        setSlots(body.slots ?? [{ kind: 'discovery' }]);
        setFadeKey((k) => k + 1);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(String((e as Error).message));
        // On transient network failure, render discovery state rather
        // than a blank rail — owner-binding rule 7.
        setSlots((prev) => prev ?? [{ kind: 'discovery' }]);
      }
    }

    void pull();
    const timer = setInterval(() => void pull(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // Re-run on page change: each feed page shows its own assigned product.
  }, [pageKey, pageCreatorUserId]);

  if (!slots) {
    // Render a stable-size placeholder so the feed layout doesn't jump.
    return (
      <div
        data-testid="footer-rail"
        data-state="loading"
        className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-[88px]"
        aria-hidden="true"
      />
    );
  }

  const onlyDiscovery = slots.length === 1 && slots[0]?.kind === 'discovery';

  return (
    <div
      data-testid="footer-rail"
      data-state={onlyDiscovery ? 'discovery' : 'cards'}
      data-slot-count={slots.length}
      // Owner directive 2027-01-01 — the footer rail no longer paints a
      // container panel or orange rim. Cards sit flush over the feed so
      // the rail reads as floating placements, not a chrome strip.
      className="absolute bottom-0 left-0 right-0 z-10 px-2 pb-2 pt-3"
      aria-label="NEX Live footer — eligible Shop products and sponsors"
    >
      <div
        key={fadeKey}
        className="flex gap-2 pb-1 animate-[fadeIn_200ms_ease-out]"
        role="list"
        style={{ animation: 'nex-footer-fade 200ms ease-out' }}
      >
        {slots.map((slot, i) => {
          if (slot.kind === 'discovery') {
            return <FooterDiscoveryState key="discovery" />;
          }
          return (
            <div key={`${slot.kind}-${i}`} role="listitem" className="contents">
              <FooterCard
                card={slot.card}
                variant={slot.kind}
                testId={
                  slot.kind === 'paid' ? 'footer-card-paid' : 'footer-card'
                }
              />
            </div>
          );
        })}
      </div>
      <style jsx global>{`
        @keyframes nex-footer-fade {
          from { opacity: 0; transform: translateY(2px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      {error && (
        <div
          data-testid="footer-rail-error"
          className="mt-1 text-[10px] text-red-200/80"
          role="alert"
        >
          Footer feed unavailable — showing fallback.
        </div>
      )}
    </div>
  );
}
