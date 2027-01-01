'use client';

import {
  PROTOTYPE_SHOPS,
  SHOP_FOOTPRINT,
  BUILDING_CENTRE_Z,
  ROAD_HALF_WIDTH,
  PAVEMENT_HALF_WIDTH,
  type PrototypeShop,
} from './shops';

// Pure SVG aerial. Coordinate convention: map +X world → SVG +x, +Z world → SVG +y.
// World extents: X ∈ [-110, 110], Z ∈ [-40, 40] (main corridor + junction).
// Map the wider X axis to the wider SVG dimension for clarity.

const VIEW_W = 1100;
const VIEW_H = 420;
const WORLD_X = 220; // -110 to +110
const WORLD_Z = 84; // -42 to +42

function wx(x: number) {
  return ((x + 110) / WORLD_X) * VIEW_W;
}
function wz(z: number) {
  return ((z + 42) / WORLD_Z) * VIEW_H;
}

function ShopPin({
  shop,
  onSelect,
}: {
  shop: PrototypeShop;
  onSelect: (id: string) => void;
}) {
  const cx = wx(shop.x);
  const cy = wz(shop.side * BUILDING_CENTRE_Z);
  const w = (SHOP_FOOTPRINT.width / WORLD_X) * VIEW_W;
  const h = (SHOP_FOOTPRINT.depth / WORLD_Z) * VIEW_H;
  return (
    <g
      className="cursor-pointer"
      onClick={() => onSelect(shop.id)}
    >
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        fill={shop.facade}
        stroke={shop.accent}
        strokeWidth={2}
        rx={3}
      />
      <rect
        x={cx - w / 2}
        y={shop.side === -1 ? cy + h / 2 - 5 : cy - h / 2}
        width={w}
        height={5}
        fill={shop.accent}
      />
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={11}
        fontWeight="700"
        fill={shop.sign}
      >
        {shop.signText.length > 14 ? shop.signText.slice(0, 12) + '…' : shop.signText}
      </text>
    </g>
  );
}

export function AerialMap({
  onReturn,
  onSelect,
}: {
  onReturn: () => void;
  onSelect: (shopId: string) => void;
}) {
  // Road rectangles
  const roadX = wx(-110);
  const roadY = wz(-ROAD_HALF_WIDTH);
  const roadW = VIEW_W;
  const roadH = wz(ROAD_HALF_WIDTH) - wz(-ROAD_HALF_WIDTH);
  const junctionX = wx(-ROAD_HALF_WIDTH);
  const junctionY = wz(-42);
  const junctionW = wx(ROAD_HALF_WIDTH) - wx(-ROAD_HALF_WIDTH);
  const junctionH = VIEW_H;
  const paveNorthY = wz(-PAVEMENT_HALF_WIDTH);
  const paveNorthH = wz(-ROAD_HALF_WIDTH) - wz(-PAVEMENT_HALF_WIDTH);
  const paveSouthY = wz(ROAD_HALF_WIDTH);
  const paveSouthH = wz(PAVEMENT_HALF_WIDTH) - wz(ROAD_HALF_WIDTH);

  return (
    <div className="fixed inset-0 z-[10000] flex flex-col bg-[#0b0d12] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
        <div>
          <h1 className="text-lg font-bold">NEX City — Prototype Aerial Map</h1>
          <p className="text-xs uppercase tracking-widest text-white/50">
            Virtual prototype map · not a real geographical location
          </p>
        </div>
        <button
          type="button"
          onClick={onReturn}
          className="rounded-md border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold hover:bg-white/10"
        >
          ← RETURN TO STREET
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-hidden p-6">
        <div className="w-full max-w-6xl">
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="h-auto w-full rounded-xl border border-white/10 bg-[#2a3a29] shadow-2xl"
            role="img"
            aria-label="Aerial map of prototype street"
          >
            {/* distant ground */}
            <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="#2c3a2a" />

            {/* pavements */}
            <rect x={roadX} y={paveNorthY} width={roadW} height={paveNorthH} fill="#8c8a86" />
            <rect x={roadX} y={paveSouthY} width={roadW} height={paveSouthH} fill="#8c8a86" />
            {/* junction pavements (north+south extensions) */}
            <rect x={wx(-PAVEMENT_HALF_WIDTH)} y={junctionY} width={wx(-ROAD_HALF_WIDTH) - wx(-PAVEMENT_HALF_WIDTH)} height={junctionH} fill="#8c8a86" />
            <rect x={wx(ROAD_HALF_WIDTH)} y={junctionY} width={wx(PAVEMENT_HALF_WIDTH) - wx(ROAD_HALF_WIDTH)} height={junctionH} fill="#8c8a86" />

            {/* main road */}
            <rect x={roadX} y={roadY} width={roadW} height={roadH} fill="#2b2d30" />
            {/* centre dashes */}
            {Array.from({ length: 40 }).map((_, i) => (
              <rect
                key={i}
                x={roadX + i * (roadW / 40) + roadW / 80}
                y={roadY + roadH / 2 - 1.5}
                width={roadW / 80}
                height={3}
                fill="#e8d07a"
              />
            ))}
            {/* junction road */}
            <rect x={junctionX} y={junctionY} width={junctionW} height={junctionH} fill="#2b2d30" />
            {Array.from({ length: 16 }).map((_, i) => (
              <rect
                key={`jd${i}`}
                x={junctionX + junctionW / 2 - 1.5}
                y={junctionY + i * (junctionH / 16) + junctionH / 32}
                width={3}
                height={junctionH / 32}
                fill="#e8d07a"
              />
            ))}

            {/* kerbs */}
            <line x1={roadX} y1={roadY} x2={roadX + roadW} y2={roadY} stroke="#c9c6c0" strokeWidth={1.2} />
            <line x1={roadX} y1={roadY + roadH} x2={roadX + roadW} y2={roadY + roadH} stroke="#c9c6c0" strokeWidth={1.2} />

            {/* shops */}
            {PROTOTYPE_SHOPS.map((s) => (
              <ShopPin key={s.id} shop={s} onSelect={onSelect} />
            ))}

            {/* cardinal marker */}
            <g transform={`translate(${VIEW_W - 60}, 40)`}>
              <circle cx={0} cy={0} r={22} fill="#0b0d12" stroke="#fff" strokeWidth={1} />
              <text x={0} y={-6} textAnchor="middle" fill="#fff" fontSize={10}>N</text>
              <text x={0} y={14} textAnchor="middle" fill="#fff" fontSize={10}>S</text>
              <path d="M 0,-14 L -6,0 L 6,0 Z" fill="#c94a2b" />
            </g>
          </svg>
          <p className="mt-4 text-center text-xs text-white/50">
            Click any storefront to teleport there and enter. All eight demonstration
            businesses are clearly labelled <strong>PROTOTYPE</strong> in-scene.
          </p>
        </div>
      </div>
    </div>
  );
}
