/**
 * Sample 2 — Hero airliner flyby.
 *
 * The plane enters off-screen on the RIGHT side, flies a natural flight
 * path across to the LEFT (gentle descent into the hero, slight banking,
 * climb-out before exiting), then fades off the left edge. The sprite
 * is authored facing right, so we flip it horizontally via `scaleX(-1)`
 * on the inner image wrapper so the nose points in the direction of
 * travel.
 *
 * Pure CSS animation with a fixed total duration; loops forever.
 * Absolute-positioned — the hero must be `position: relative`.
 */
import Image from 'next/image';

const AIRLINER_SRC = '/link-page/decor/sample-2-airliner.png';

export function Sample2AirlinerFlyby() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-16 -bottom-6 left-0 right-0 overflow-hidden"
    >
      <div className="sample2-airliner absolute">
        <div className="sample2-airliner-sprite">
          <Image
            src={AIRLINER_SRC}
            alt=""
            width={390}
            height={260}
            priority={false}
            className="h-auto w-full select-none drop-shadow-[0_18px_28px_rgba(0,0,0,0.55)]"
          />
        </div>
      </div>

      <style>{`
        .sample2-airliner {
          /* Wrapper is pinned to the right edge of the hero so right-to-left
             motion reads naturally. The plane enters small at the far right
             (distance), grows in size as it approaches the viewer, reaches
             its largest as it passes close by on the left, then continues
             off-screen left while still large (flying past rather than
             shrinking away in the distance). */
          top: 30%;
          right: 0;
          width: 70px;
          will-change: transform;
          opacity: 1;
          transform: translate3d(10%, 0, 0) scale(0.35) rotate(2deg);
          animation: sample2-airliner-flyby 12s cubic-bezier(0.55, 0, 0.4, 1) infinite;
        }
        /* Sprite faces right in the artwork; flip horizontally so the nose
           points in the direction of travel (now leftwards). */
        .sample2-airliner-sprite {
          transform: scaleX(-1);
        }

        @keyframes sample2-airliner-flyby {
          0% {
            /* Far right, small and high — distant speck entering frame. */
            transform: translate3d(10%, 0, 0) scale(0.35) rotate(2deg);
          }
          25% {
            /* Approaching, mid-size, gentle descent toward the camera. */
            transform: translate3d(-80%, 6%, 0) scale(0.75) rotate(-1deg);
          }
          55% {
            /* Nearest pass — largest, slight right-wing-down bank as it
               tilts across the viewer's field. */
            transform: translate3d(-200%, 14%, 0) scale(1.6) rotate(-4deg);
          }
          80% {
            /* Past the camera on the left — still large, still visible,
               wing levelling out. */
            transform: translate3d(-310%, 18%, 0) scale(1.9) rotate(-2deg);
          }
          100% {
            /* Off-screen left, size held — the plane has flown past, not
               shrunk away. No fade. */
            transform: translate3d(-400%, 20%, 0) scale(2) rotate(-1deg);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .sample2-airliner {
            animation: none;
            transform: translate3d(-200%, 14%, 0) scale(1.6) rotate(-4deg);
          }
        }
      `}</style>
    </div>
  );
}
