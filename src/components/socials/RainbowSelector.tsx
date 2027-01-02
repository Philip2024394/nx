"use client";

// NEX Socials — RainbowSelector.
//
// Three gender circles on a rainbow arc: Woman (left) · Mixed (centre
// top) · Man (right). The centre button sits higher than the outer
// two so the three taken together trace a shallow rainbow curve;
// behind them, an SVG arc stroked with a five-stop rainbow gradient
// ties the whole control together.
//
// Single source of truth for two surfaces:
//   1. /socials/discover — picks which profile pool to see.
//   2. Dating onboarding — owner-sealed requirement: the new user
//      picks which one they are during account setup.
//
// Exports the shared `DiscoveryCategory` type from _types so both
// call sites stay aligned with the existing data model (no parallel
// enum drift).

import type { DiscoveryCategory } from "./_types";

const OPTIONS: Array<{
  value: DiscoveryCategory;
  label: string;
  symbol: string;
}> = [
  { value: "female",   label: "Woman", symbol: "\u2640" },          // ♀
  { value: "everyone", label: "Mixed", symbol: "\u2640\u2642" },    // ♀♂
  { value: "male",     label: "Man",   symbol: "\u2642" },          // ♂
];

export function RainbowSelector({
  value,
  onChange,
  ariaLabel = "Show profiles",
}: {
  value: DiscoveryCategory;
  onChange: (v: DiscoveryCategory) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="relative mx-auto h-[118px] w-full max-w-[300px]"
    >
      {/* Rainbow arc — five-stop gradient stroke tracing the curve
          the three buttons sit on. Purely decorative. */}
      <svg
        viewBox="0 0 300 118"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden
      >
        <defs>
          <linearGradient id="rainbow-arc" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0"    stopColor="#FF1B6B" />
            <stop offset="0.25" stopColor="#FF8A2A" />
            <stop offset="0.5"  stopColor="#FFD54A" />
            <stop offset="0.75" stopColor="#4ADE80" />
            <stop offset="1"    stopColor="#3B82F6" />
          </linearGradient>
          <filter id="rainbow-arc-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        {/* Soft halo pass so the arc glows over the cityscape */}
        <path
          d="M 30 92 Q 150 -8 270 92"
          stroke="url(#rainbow-arc)"
          strokeWidth="14"
          strokeOpacity="0.35"
          fill="none"
          strokeLinecap="round"
          filter="url(#rainbow-arc-glow)"
        />
        {/* Crisp stroke */}
        <path
          d="M 30 92 Q 150 -8 270 92"
          stroke="url(#rainbow-arc)"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Three circle buttons anchored on the arc. Positions are
          %-relative to the 300×118 viewBox so the layout scales
          with the container. */}
      {OPTIONS.map((opt, i) => {
        const pos = POSITIONS[i]!;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.label}
            onClick={() => onChange(opt.value)}
            className="absolute grid place-items-center rounded-full transition-transform active:scale-[0.94]"
            style={{
              left: pos.left,
              top: pos.top,
              width: 64,
              height: 64,
              transform: "translate(-50%, -50%)",
              background: active
                ? "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)"
                : "rgba(10,14,32,0.70)",
              border: active
                ? "2px solid #FFFFFF"
                : "2px solid rgba(255,255,255,0.70)",
              boxShadow: active
                ? "0 12px 28px -8px rgba(255,90,0,0.75), 0 0 0 4px rgba(255,138,42,0.22)"
                : "0 10px 22px -10px rgba(0,0,0,0.70), inset 0 1px 0 rgba(255,255,255,0.08)",
              color: "#FFFFFF",
            }}
          >
            <span
              aria-hidden
              className="font-black leading-none"
              style={{
                fontSize: opt.value === "everyone" ? 20 : 26,
                letterSpacing: opt.value === "everyone" ? "-0.05em" : undefined,
              }}
            >
              {opt.symbol}
            </span>
            <span
              className="absolute -bottom-5 whitespace-nowrap text-[11px] font-black tracking-tight"
              style={{
                color: active ? "#FFFFFF" : "rgba(255,255,255,0.88)",
                textShadow: "0 1px 4px rgba(0,0,0,0.75)",
              }}
            >
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// Percent positions on the arc path. Matches the quadratic curve
// above (M 30 92 Q 150 -8 270 92) at t=0, 0.5, 1 with a small lift
// applied to the centre circle so it clearly reads as the apex.
const POSITIONS: Array<{ left: string; top: string }> = [
  { left: "12%",  top: "76%" },   // Woman — lower left
  { left: "50%",  top: "30%" },   // Mixed — apex
  { left: "88%",  top: "76%" },   // Man   — lower right
];
