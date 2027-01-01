'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { ShopInterior } from './ShopInterior';
import { AerialMap } from './AerialMap';
import { TouchControls } from './TouchControls';
import { PROTOTYPE_SHOPS } from './shops';
import PrototypeCompareDrawer, {
  type PrototypeCompareEntry,
} from './PrototypeCompareDrawer';

const PROTOTYPE_COMPARE_CAP = 4;

// Scene is heavy (three + drei) — lazy-load on the client only.
const Scene = dynamic(() => import('./Scene').then((m) => m.Scene), {
  ssr: false,
  loading: () => <LoadingScreen />,
});

type Mode = 'street' | 'shop' | 'map';

export type PlayerInput = { forward: number; strafe: number };
export type LookInput = { yaw: number; pitch: number };
export type TeleportTarget = { x: number; z: number; faceX: number; faceZ: number };

function LoadingScreen() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#0b1218] text-white">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        <p className="text-xs uppercase tracking-[0.3em] text-white/60">
          Building NEX City prototype street
        </p>
      </div>
    </div>
  );
}

function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#1a0a0a] text-white">
      <div className="max-w-md rounded-xl border border-red-500/30 bg-red-500/10 p-6">
        <h2 className="mb-2 text-lg font-bold">Prototype failed to load</h2>
        <p className="text-sm text-white/70">{message}</p>
        <p className="mt-4 text-xs text-white/50">
          Try refreshing, or check that your browser supports WebGL 2.
        </p>
      </div>
    </div>
  );
}

export function PrototypeApp() {
  const [mode, setMode] = useState<Mode>('street');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [approachedShopId, setApproachedShopId] = useState<string | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prototype-only compare state. In-memory ONLY — never persisted and never
  // shares the real `nex-city:compare:v1` localStorage key, so fictional demo
  // prices cannot leak into real product comparisons.
  const [compareEntries, setCompareEntries] = useState<PrototypeCompareEntry[]>(
    [],
  );
  const [compareOpen, setCompareOpen] = useState(false);

  const inputRef = useRef<PlayerInput>({ forward: 0, strafe: 0 });
  const lookRef = useRef<LookInput>({ yaw: 0, pitch: 0 });
  const teleportRef = useRef<TeleportTarget | null>(null);

  // Touch capability detection (client-only)
  useEffect(() => {
    setIsTouch(
      typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0),
    );
  }, []);

  // Global error boundary via window error listener (R3F throws land here).
  useEffect(() => {
    const onErr = (e: ErrorEvent) => {
      if (e.message && /webgl|three/i.test(e.message)) {
        setError(e.message);
      }
    };
    window.addEventListener('error', onErr);
    return () => window.removeEventListener('error', onErr);
  }, []);

  // Keyboard handlers
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      const fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) + (keys.has('s') || keys.has('arrowdown') ? -1 : 0);
      const str = (keys.has('d') ? 1 : 0) + (keys.has('a') ? -1 : 0);
      inputRef.current.forward = fwd;
      inputRef.current.strafe = str;
    };
    const onDown = (e: KeyboardEvent) => {
      if (mode !== 'street') return;
      const k = e.key.toLowerCase();
      keys.add(k);
      update();
      if (k === 'm') setMode('map');
      if (k === 'e' && approachedShopId) {
        setSelectedShopId(approachedShopId);
        setMode('shop');
      }
      if (k === 'escape') {
        // allow escape to release pointer lock (handled by PointerLockControls)
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.delete(k);
      update();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      inputRef.current.forward = 0;
      inputRef.current.strafe = 0;
    };
  }, [mode, approachedShopId]);

  // Stop player movement when not in street mode
  useEffect(() => {
    if (mode !== 'street') {
      inputRef.current.forward = 0;
      inputRef.current.strafe = 0;
    }
  }, [mode]);

  // Mouse-wheel zoom via camera FOV adjust — posted to lookRef.fov, applied in Scene.
  const fovRef = useRef<number>(72);
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (mode !== 'street') return;
      fovRef.current = Math.max(35, Math.min(90, fovRef.current + (e.deltaY > 0 ? 3 : -3)));
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, [mode]);

  const handleTouchLook = useCallback((dYaw: number, dPitch: number) => {
    lookRef.current.yaw += dYaw;
    lookRef.current.pitch = Math.max(-0.9, Math.min(0.9, lookRef.current.pitch + dPitch));
  }, []);

  const selectedShop = useMemo(
    () => (selectedShopId ? PROTOTYPE_SHOPS.find((s) => s.id === selectedShopId) ?? null : null),
    [selectedShopId],
  );

  const approachedShop = useMemo(
    () => (approachedShopId ? PROTOTYPE_SHOPS.find((s) => s.id === approachedShopId) ?? null : null),
    [approachedShopId],
  );

  const handleToggleCompare = useCallback(
    (productId: string) => {
      const shop = selectedShop;
      if (!shop) return;
      const product = shop.products.find((p) => p.id === productId);
      if (!product) return;
      setCompareEntries((prev) => {
        const existing = prev.findIndex((e) => e.productId === productId);
        if (existing >= 0) {
          // Toggle off — remove.
          return prev.filter((e) => e.productId !== productId);
        }
        const entry: PrototypeCompareEntry = {
          productId: product.id,
          productName: product.name,
          shopId: shop.id,
          shopName: shop.name,
          shopAccent: shop.accent,
          shopSign: shop.sign,
          sampleGbp: product.sampleGbp,
          swatch: product.swatch,
        };
        // Cap at 4 — evict oldest FIFO, mirroring the real drawer's UX contract.
        const next =
          prev.length >= PROTOTYPE_COMPARE_CAP
            ? [...prev.slice(prev.length - (PROTOTYPE_COMPARE_CAP - 1)), entry]
            : [...prev, entry];
        return next;
      });
      setCompareOpen(true);
    },
    [selectedShop],
  );

  const handleRemoveCompare = useCallback((productId: string) => {
    setCompareEntries((prev) => prev.filter((e) => e.productId !== productId));
  }, []);

  const handleClearCompare = useCallback(() => {
    setCompareEntries([]);
    setCompareOpen(false);
  }, []);

  const handleVisitCompareShop = useCallback((shopId: string) => {
    setSelectedShopId(shopId);
    setMode('shop');
    setCompareOpen(false);
  }, []);

  const compareProductIds = useMemo(
    () => new Set(compareEntries.map((e) => e.productId)),
    [compareEntries],
  );

  const handleMapShopSelect = useCallback((shopId: string) => {
    const shop = PROTOTYPE_SHOPS.find((s) => s.id === shopId);
    if (!shop) return;
    // Teleport to a viewing spot in front of the shop, looking at it.
    const targetX = shop.x;
    const targetZ = shop.side * 4; // stand on the road-side edge of the pavement
    teleportRef.current = {
      x: targetX,
      z: targetZ,
      faceX: shop.x,
      faceZ: shop.side * 10,
    };
    setMode('street');
  }, []);

  if (error) {
    return <ErrorScreen message={error} />;
  }

  return (
    <div className="fixed inset-0 z-[9999] h-screen w-screen overflow-hidden bg-black">
      <Scene
        onApproach={setApproachedShopId}
        onSelect={(shopId) => {
          setSelectedShopId(shopId);
          setMode('shop');
        }}
        selectedShopId={selectedShopId}
        inputRef={inputRef}
        lookRef={lookRef}
        teleportRef={teleportRef}
        fovRef={fovRef}
        pointerLockLocked={pointerLocked}
        onPointerLockChange={setPointerLocked}
        autoRequestLock={!isTouch}
      />

      {/* Mobile touch controls */}
      <TouchControls inputRef={inputRef} onLookDelta={handleTouchLook} enabled={isTouch && mode === 'street'} />

      {/* ─── Desktop welcome / click-to-play ─── */}
      {!isTouch && mode === 'street' && !pointerLocked && !welcomeDismissed && (
        <div className="pointer-events-none fixed inset-0 z-[300] flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="pointer-events-auto max-w-md rounded-2xl border border-white/10 bg-[#0b1218]/90 p-8 text-white shadow-2xl">
            <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.3em] text-amber-300">
              NEX City · Prototype
            </div>
            <h1 className="mb-2 text-2xl font-bold">Welcome to the shopping street</h1>
            <p className="mb-5 text-sm text-white/70">
              Walk the street, approach a shopfront, and enter to browse sample
              products. Eight demonstration scaffolding-belt businesses are
              arranged along a single block with a junction at the centre.
            </p>
            <ul className="mb-6 space-y-1 text-xs text-white/80">
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">W</kbd> <kbd className="rounded bg-white/10 px-1.5 py-0.5">A</kbd> <kbd className="rounded bg-white/10 px-1.5 py-0.5">S</kbd> <kbd className="rounded bg-white/10 px-1.5 py-0.5">D</kbd> · Move</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">Mouse</kbd> · Look around</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">Wheel</kbd> · Zoom</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">Click</kbd> a shopfront · Select</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">E</kbd> · Enter the nearest shop</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">M</kbd> · Open aerial map</li>
              <li><kbd className="rounded bg-white/10 px-1.5 py-0.5">Esc</kbd> · Release mouse</li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setWelcomeDismissed(true);
                // Request pointer lock on the canvas
                const canvas = document.querySelector('canvas');
                canvas?.requestPointerLock?.();
              }}
              className="w-full rounded-lg bg-amber-400 px-4 py-3 text-sm font-bold uppercase tracking-widest text-black transition hover:bg-amber-300"
            >
              Click to enter street
            </button>
          </div>
        </div>
      )}

      {/* ─── HUD: brand pill top-left, map button top-right, approach prompt bottom-centre ─── */}
      {mode === 'street' && (
        <>
          <div className="pointer-events-none fixed left-4 top-4 z-[100] flex items-center gap-2 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-white shadow-lg backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-amber-300" />
            <span className="text-xs font-bold tracking-widest">NEX CITY</span>
            <span className="text-[10px] uppercase tracking-widest text-white/60">Prototype</span>
          </div>

          <button
            type="button"
            onClick={() => setMode('map')}
            className="pointer-events-auto fixed right-4 top-4 z-[100] rounded-full border border-white/20 bg-black/40 px-4 py-2 text-xs font-bold uppercase tracking-widest text-white shadow-lg backdrop-blur-sm transition hover:bg-black/60"
          >
            View City Map
          </button>

          {/* Approach prompt */}
          {approachedShop && (
            <div className="pointer-events-auto fixed bottom-10 left-1/2 z-[150] -translate-x-1/2">
              <div
                className="flex items-center gap-4 rounded-2xl border-2 px-5 py-3 text-white shadow-2xl backdrop-blur-sm"
                style={{ borderColor: approachedShop.accent, background: `${approachedShop.sign}ee` }}
              >
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-lg font-black"
                  style={{ background: approachedShop.accent, color: approachedShop.sign }}
                >
                  {approachedShop.name.charAt(0)}
                </div>
                <div className="pr-2">
                  <div className="text-[10px] uppercase tracking-widest text-white/60">
                    You are near
                  </div>
                  <div className="text-base font-bold">{approachedShop.name}</div>
                  <div className="text-[10px] text-white/50">{approachedShop.tagline}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShopId(approachedShop.id);
                    setMode('shop');
                  }}
                  className="rounded-lg px-4 py-3 text-sm font-bold uppercase tracking-widest transition"
                  style={{ background: approachedShop.accent, color: approachedShop.sign }}
                >
                  Enter Shop {!isTouch && <span className="ml-1 text-[10px] opacity-60">[E]</span>}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* ─── Shop interior overlay ─── */}
      {mode === 'shop' && selectedShop && (
        <ShopInterior
          shop={selectedShop}
          onReturn={() => setMode('street')}
          onContact={() => {
            // Prototype: no real contact flow — just acknowledge.
            window.alert(
              `PROTOTYPE\n\nIn the real NEX City this would open a chat with ${selectedShop.name}.\nNo message is being sent.`,
            );
          }}
          onToggleCompare={handleToggleCompare}
          compareProductIds={compareProductIds}
          compareCap={PROTOTYPE_COMPARE_CAP}
          compareCount={compareEntries.length}
        />
      )}

      {/* ─── Aerial map overlay ─── */}
      {mode === 'map' && (
        <AerialMap
          onReturn={() => setMode('street')}
          onSelect={handleMapShopSelect}
        />
      )}

      {/* ─── Prototype compare: collapsed pill + drawer ─── */}
      {compareEntries.length > 0 && !compareOpen && (
        <button
          type="button"
          onClick={() => setCompareOpen(true)}
          className="pointer-events-auto fixed bottom-4 right-4 z-[10001] inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-black/80 px-4 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur hover:bg-black/90"
          aria-label={`Open prototype comparison (${compareEntries.length} of ${PROTOTYPE_COMPARE_CAP})`}
        >
          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200">
            Prototype
          </span>
          Compare
          <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black">
            {compareEntries.length}
          </span>
        </button>
      )}
      {compareOpen && compareEntries.length > 0 && (
        <PrototypeCompareDrawer
          entries={compareEntries}
          onRemove={handleRemoveCompare}
          onClear={handleClearCompare}
          onClose={() => setCompareOpen(false)}
          onVisitShop={handleVisitCompareShop}
          cap={PROTOTYPE_COMPARE_CAP}
        />
      )}
    </div>
  );
}
