'use client';

/**
 * NEX Live footer — permanent landscape placement rail.
 *
 * Mounted as a sibling of the feed scroller inside `FeedViewer`, always
 * present on every Live tab (owner-sealed 2026-12-23: the rail is part
 * of the Live chassis, NOT an advertisement component that only mounts
 * when a campaign exists).
 *
 * On mount it fetches `/api/live/footer/placements` which returns the
 * composed slot list (paid first, organic next, discovery sentinel if
 * both pools are empty). The rail re-fetches every 60 seconds so the
 * owner can observe expiries + rotations without a hard refresh.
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

const POLL_INTERVAL_MS = 60_000;

export function FooterPlacementRail() {
  const [slots, setSlots] = useState<readonly FooterSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function pull(): Promise<void> {
      try {
        const r = await fetch('/api/live/footer/placements', {
          cache: 'no-store',
        });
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
  }, []);

  if (!slots) {
    // Render a stable-size placeholder so the feed layout doesn't jump.
    return (
      <div
        data-testid="footer-rail"
        data-state="loading"
        className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-[88px] bg-gradient-to-t from-black/70 to-transparent"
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
      className="absolute bottom-0 left-0 right-0 z-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2 pb-2 pt-4"
      aria-label="NEX Live footer — eligible Shop products and sponsors"
    >
      <div
        className="flex gap-2 overflow-x-auto overflow-y-hidden snap-x snap-mandatory pb-1"
        role="list"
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
