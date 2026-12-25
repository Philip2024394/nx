'use client';

/**
 * NEX Live — sponsor pitch traffic graph.
 *
 * Hand-rolled SVG — no charting library, no runtime dependency.
 *
 * Owner-sealed 2026-12-24:
 *   - ONLY the red historical line is drawn.
 *   - NO projected line (projection = fabrication; the owner rule
 *     is "do not invent missing historical data").
 *   - NO sponsor-impressions line (that is a separate metric scoped to
 *     campaign-window page-views, not post views). Mixing the two would
 *     mislead advertisers.
 *   - Zero-filled quiet days display as a flat red line at the x-axis,
 *     not as a dotted "forecast". The honest zero rule is visible.
 *   - When every point is zero, the empty-state is explicit — not a
 *     deceptive "nothing is happening yet" implication that traffic
 *     will arrive.
 *
 * The component accepts an array of `DailyViewPoint` and renders a
 * labelled plot with:
 *   - y-axis scale from 0 → max(5, maxViews) so a flat-zero graph still
 *     renders with a sensible axis.
 *   - x-axis date ticks at start, middle, and end of the window.
 */
import type { DailyViewPoint } from '@/lib/live/sponsorship/aggregator/daily-views';

export interface TrafficGraphProps {
  /** Ordered daily points from the aggregator. Zero-filled quiet days
   *  are expected to already be present. */
  points: readonly DailyViewPoint[];
  /** Human-readable window label (e.g. "Last 30 days"). Optional. */
  windowLabel?: string;
  /** Accessible title read by screen readers. */
  title?: string;
}

const VB_W = 600;
const VB_H = 220;
const PAD_LEFT = 44;
const PAD_RIGHT = 12;
const PAD_TOP = 18;
const PAD_BOTTOM = 36;

export function TrafficGraph({
  points,
  windowLabel,
  title = 'Historical daily unique viewers',
}: TrafficGraphProps) {
  if (points.length === 0) {
    return (
      <div
        role="img"
        aria-label="Traffic graph (no window)"
        className="flex h-[220px] items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500"
        data-testid="traffic-graph-empty"
      >
        No data window supplied.
      </div>
    );
  }

  const allZero = points.every((p) => p.uniqueViews === 0);
  const maxY = Math.max(5, ...points.map((p) => p.uniqueViews));
  const plotW = VB_W - PAD_LEFT - PAD_RIGHT;
  const plotH = VB_H - PAD_TOP - PAD_BOTTOM;

  // x-position for a given index — evenly spaced across the plot.
  const xFor = (i: number) => {
    if (points.length === 1) return PAD_LEFT + plotW / 2;
    return PAD_LEFT + (i * plotW) / (points.length - 1);
  };
  const yFor = (v: number) => PAD_TOP + plotH - (v / maxY) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.uniqueViews).toFixed(1)}`)
    .join(' ');

  // Y-axis grid lines: 0, 25%, 50%, 75%, 100%.
  const yGrid = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    y: PAD_TOP + plotH - f * plotH,
    label: Math.round(f * maxY).toString(),
  }));

  // X-axis ticks at start / middle / end.
  const tickIndices =
    points.length <= 2
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <figure
      className="w-full"
      data-testid="traffic-graph"
      aria-labelledby="traffic-graph-title"
    >
      <figcaption id="traffic-graph-title" className="mb-1 text-xs font-medium text-gray-700">
        {title}
        {windowLabel ? ` — ${windowLabel}` : ''}
        {allZero && (
          <span className="ml-2 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700" data-testid="traffic-graph-empty-badge">
            No views yet in window
          </span>
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${title}${windowLabel ? `, ${windowLabel}` : ''}`}
        className="h-[220px] w-full rounded-lg border border-gray-200 bg-white"
      >
        {/* Y grid */}
        {yGrid.map((g, i) => (
          <g key={`y-${i}`}>
            <line
              x1={PAD_LEFT}
              x2={VB_W - PAD_RIGHT}
              y1={g.y}
              y2={g.y}
              stroke="#E5E7EB"
              strokeWidth={1}
            />
            <text
              x={PAD_LEFT - 6}
              y={g.y + 3}
              textAnchor="end"
              fontSize={10}
              fill="#6B7280"
              fontFamily="system-ui, sans-serif"
            >
              {g.label}
            </text>
          </g>
        ))}

        {/* Red historical line — the ONLY line. */}
        <path
          d={linePath}
          fill="none"
          stroke="#DC2626"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          data-testid="traffic-graph-line-historical"
        />

        {/* Dots on each data point — gives a visual anchor when the line
            is flat at zero (otherwise the viewer sees nothing). */}
        {points.map((p, i) => (
          <circle
            key={`pt-${i}`}
            cx={xFor(i)}
            cy={yFor(p.uniqueViews)}
            r={2.5}
            fill="#DC2626"
          />
        ))}

        {/* X ticks — date labels at start / middle / end. */}
        {tickIndices.map((i) => (
          <text
            key={`x-${i}`}
            x={xFor(i)}
            y={VB_H - 10}
            textAnchor="middle"
            fontSize={10}
            fill="#6B7280"
            fontFamily="system-ui, sans-serif"
          >
            {points[i]?.date ?? ''}
          </text>
        ))}
      </svg>

      {/* Legend — single series. The explicit single-series legend
          reinforces "we are not showing a projected or sponsor-impression
          overlay". */}
      <div className="mt-1 flex items-center gap-2 text-[11px] text-gray-600">
        <span className="inline-block h-0.5 w-6 bg-[#DC2626]" aria-hidden />
        <span>Daily unique viewers — real data from the Live feed. No projections.</span>
      </div>
    </figure>
  );
}
