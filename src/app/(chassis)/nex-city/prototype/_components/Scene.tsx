'use client';

import { useMemo, useRef, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Sky, PointerLockControls, Text, Instances, Instance } from '@react-three/drei';
import * as THREE from 'three';
import {
  PROTOTYPE_SHOPS,
  SHOP_FOOTPRINT,
  BUILDING_CENTRE_Z,
  SHOPFRONT_Z,
  ROAD_HALF_WIDTH,
  PAVEMENT_HALF_WIDTH,
  type PrototypeShop,
} from './shops';
import {
  asphaltTexture,
  roadStripeTexture,
  pavementTexture,
  facadeTexture,
  shopfrontTexture,
  plainWallTexture,
} from './textures';

// ─────────────────────────────────────────────────────────────────────────────
// Ground: main road, perpendicular junction road, pavements both sides.
// ─────────────────────────────────────────────────────────────────────────────
function Ground() {
  const road = useMemo(() => asphaltTexture(), []);
  const stripes = useMemo(() => roadStripeTexture(), []);
  const pave = useMemo(() => pavementTexture(), []);

  // rotate road stripe tex so dashes run along X axis (road length direction)
  useEffect(() => {
    stripes.rotation = Math.PI / 2;
    stripes.center.set(0.5, 0.5);
    stripes.needsUpdate = true;
  }, [stripes]);

  return (
    <group>
      {/* Main road (X-axis) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <planeGeometry args={[400, ROAD_HALF_WIDTH * 2]} />
        <meshStandardMaterial map={road} roughness={0.95} metalness={0.02} />
      </mesh>
      {/* Centre-line dashes */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0]}>
        <planeGeometry args={[400, ROAD_HALF_WIDTH * 2]} />
        <meshBasicMaterial map={stripes} transparent />
      </mesh>
      {/* Perpendicular junction road (Z-axis, at X=0) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[ROAD_HALF_WIDTH * 2, 80]} />
        <meshStandardMaterial map={road} roughness={0.95} metalness={0.02} />
      </mesh>
      {/* Pavements (north and south): centred between kerb (|z|=ROAD_HALF_WIDTH) and outer edge (|z|=PAVEMENT_HALF_WIDTH) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -(ROAD_HALF_WIDTH + PAVEMENT_HALF_WIDTH) / 2]} receiveShadow>
        <planeGeometry args={[400, PAVEMENT_HALF_WIDTH - ROAD_HALF_WIDTH]} />
        <meshStandardMaterial map={pave} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, (ROAD_HALF_WIDTH + PAVEMENT_HALF_WIDTH) / 2]} receiveShadow>
        <planeGeometry args={[400, PAVEMENT_HALF_WIDTH - ROAD_HALF_WIDTH]} />
        <meshStandardMaterial map={pave} roughness={1} />
      </mesh>
      {/* Far ground plane (so view into distance isn't void) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[800, 800]} />
        <meshStandardMaterial color="#2c3a2a" roughness={1} />
      </mesh>
      {/* Kerb lines along pavement edges */}
      <mesh position={[0, 0.06, -ROAD_HALF_WIDTH]}>
        <boxGeometry args={[400, 0.12, 0.4]} />
        <meshStandardMaterial color="#c9c6c0" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.06, ROAD_HALF_WIDTH]}>
        <boxGeometry args={[400, 0.12, 0.4]} />
        <meshStandardMaterial color="#c9c6c0" roughness={0.9} />
      </mesh>
    </group>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Building (with shopfront on the street-facing side).
// ─────────────────────────────────────────────────────────────────────────────
function ShopBuilding({
  shop,
  onClick,
  hovered,
  selected,
}: {
  shop: PrototypeShop;
  onClick: (shopId: string) => void;
  hovered: boolean;
  selected: boolean;
}) {
  const facade = useMemo(
    () => facadeTexture(shop.facade, 2, 6),
    [shop.facade],
  );
  const shopfront = useMemo(
    () => shopfrontTexture({
      facade: shop.facade,
      accent: shop.accent,
      sign: shop.sign,
      signText: shop.signText,
    }),
    [shop.facade, shop.accent, shop.sign, shop.signText],
  );
  const side = useMemo(() => plainWallTexture(shop.facade), [shop.facade]);

  const { width: w, depth: d, height: h } = SHOP_FOOTPRINT;
  // centre position
  const cx = shop.x;
  const cy = h / 2;
  const cz = shop.side * BUILDING_CENTRE_Z;
  // rotation so shopfront faces the road: for side=-1 (north) it faces +Z (no rotation around Y);
  // for side=+1 (south) it faces -Z (Y rotate PI).
  const yRot = shop.side === 1 ? Math.PI : 0;

  return (
    <group position={[cx, cy, cz]} rotation={[0, yRot, 0]}>
      {/* Main box — we'll set materials per face via array on BoxGeometry */}
      <mesh
        castShadow
        receiveShadow
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onClick(shop.id);
        }}
      >
        <boxGeometry args={[w, h, d]} />
        {/* material order for BoxGeometry: +x, -x, +y, -y, +z, -z */}
        <meshStandardMaterial attach="material-0" map={side} roughness={0.95} />
        <meshStandardMaterial attach="material-1" map={side} roughness={0.95} />
        <meshStandardMaterial attach="material-2" color={shop.facade} roughness={0.9} />
        <meshStandardMaterial attach="material-3" color="#2a2a2a" roughness={1} />
        {/* +Z is the street-facing face when yRot=0 (north side). For south (yRot=PI), the rotated +Z points to -Z world → still faces road. */}
        <meshStandardMaterial
          attach="material-4"
          map={shopfront}
          roughness={0.65}
          metalness={0.05}
          emissive={selected ? new THREE.Color(shop.accent) : new THREE.Color('#000')}
          emissiveIntensity={selected ? 0.35 : hovered ? 0.15 : 0}
        />
        <meshStandardMaterial attach="material-5" map={facade} roughness={0.9} />
      </mesh>

      {/* Roof parapet */}
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow>
        <boxGeometry args={[w + 0.4, 0.8, d + 0.4]} />
        <meshStandardMaterial color="#3d3a36" roughness={1} />
      </mesh>

      {/* Awning over shopfront */}
      <mesh
        position={[0, -h / 2 + 4.8, d / 2 + 1.2]}
        rotation={[-Math.PI / 12, 0, 0]}
        castShadow
      >
        <boxGeometry args={[w - 1.2, 0.18, 2.4]} />
        <meshStandardMaterial color={shop.accent} roughness={0.7} />
      </mesh>

      {/* Sign box above shopfront (adds 3D thickness to the sign) */}
      <mesh position={[0, -h / 2 + 7.6, d / 2 + 0.06]} castShadow>
        <boxGeometry args={[w - 2.6, 1.4, 0.12]} />
        <meshStandardMaterial color={shop.sign} roughness={0.5} />
      </mesh>

      {/* Interactive approach ring (glows when hovered/selected) */}
      <mesh position={[0, 0.02, d / 2 + 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.5, 32]} />
        <meshBasicMaterial
          color={selected ? shop.accent : hovered ? '#ffffff' : '#ffc76a'}
          transparent
          opacity={selected ? 0.9 : hovered ? 0.7 : 0.35}
        />
      </mesh>
    </group>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Street furniture: lamp posts + trees along pavement edges.
// ─────────────────────────────────────────────────────────────────────────────
function StreetLamps() {
  const positions = useMemo(() => {
    const arr: [number, number, number][] = [];
    for (let x = -80; x <= 80; x += 16) {
      arr.push([x, 0, -(ROAD_HALF_WIDTH + 1)]);
      arr.push([x, 0, ROAD_HALF_WIDTH + 1]);
    }
    return arr;
  }, []);
  return (
    <group>
      {positions.map((p, i) => (
        <group key={`lamp-${i}`} position={p}>
          <mesh castShadow>
            <cylinderGeometry args={[0.12, 0.16, 5, 8]} />
            <meshStandardMaterial color="#2a2d32" roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[0, 2.5, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.08, 0.08, 0.8, 8]} />
            <meshStandardMaterial color="#2a2d32" metalness={0.5} roughness={0.5} />
          </mesh>
          <mesh position={[0.4, 2.4, 0]}>
            <sphereGeometry args={[0.22, 16, 16]} />
            <meshStandardMaterial
              color="#fff6d6"
              emissive={new THREE.Color('#ffd777')}
              emissiveIntensity={1.2}
            />
          </mesh>
          <pointLight position={[0.4, 2.4, 0]} intensity={4} distance={14} color="#ffd777" castShadow={false} />
        </group>
      ))}
    </group>
  );
}

function Trees() {
  // Sparse trees so they don't clutter the narrow pavement.
  const positions = useMemo(() => {
    const arr: [number, number, number][] = [];
    for (let x = -72; x <= 72; x += 22) {
      if (Math.abs(x) < 10) continue; // skip junction area
      arr.push([x + 4, 0, -(ROAD_HALF_WIDTH + 2.2)]);
      arr.push([x - 4, 0, ROAD_HALF_WIDTH + 2.2]);
    }
    return arr;
  }, []);
  return (
    <group>
      {positions.map((p, i) => (
        <group key={`tree-${i}`} position={p}>
          <mesh castShadow position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.18, 0.24, 2.4, 8]} />
            <meshStandardMaterial color="#4a3422" roughness={1} />
          </mesh>
          <mesh castShadow position={[0, 3.2, 0]}>
            <icosahedronGeometry args={[1.3, 0]} />
            <meshStandardMaterial color="#3a6b3a" roughness={1} flatShading />
          </mesh>
          <mesh castShadow position={[0.4, 3.8, 0.2]}>
            <icosahedronGeometry args={[0.9, 0]} />
            <meshStandardMaterial color="#446e42" roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// Distant buildings beyond the main 8 — adds depth into the fog.
function DistantCity() {
  const specs = useMemo(() => {
    const arr: { pos: [number, number, number]; size: [number, number, number]; color: string }[] = [];
    const palette = ['#5a5a5e', '#6a5e52', '#4d6068', '#705a48', '#5e6070', '#637268'];
    // far ends of the main street
    for (let x = 90; x <= 260; x += 22) {
      for (const side of [-1, 1] as const) {
        const h = 10 + Math.random() * 18;
        const w = 14 + Math.random() * 10;
        const d = 10 + Math.random() * 8;
        arr.push({
          pos: [x, h / 2, side * (BUILDING_CENTRE_Z + Math.random() * 6)],
          size: [w, h, d],
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
      }
    }
    for (let x = -260; x <= -90; x += 22) {
      for (const side of [-1, 1] as const) {
        const h = 10 + Math.random() * 18;
        const w = 14 + Math.random() * 10;
        const d = 10 + Math.random() * 8;
        arr.push({
          pos: [x, h / 2, side * (BUILDING_CENTRE_Z + Math.random() * 6)],
          size: [w, h, d],
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
      }
    }
    // perpendicular junction far ends
    for (let z = 50; z <= 180; z += 22) {
      for (const side of [-1, 1] as const) {
        const h = 10 + Math.random() * 16;
        arr.push({
          pos: [side * (15 + Math.random() * 6), h / 2, z],
          size: [14, h, 10],
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
        arr.push({
          pos: [side * (15 + Math.random() * 6), h / 2, -z],
          size: [14, h, 10],
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
      }
    }
    return arr;
  }, []);
  return (
    <Instances limit={specs.length} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.95} />
      {specs.map((s, i) => (
        <Instance
          key={`dc-${i}`}
          position={s.pos}
          scale={s.size}
          color={s.color}
        />
      ))}
    </Instances>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Player with keyboard controls + touch steering + building collision.
// Exposes nearest-shop detection via onApproach.
// ─────────────────────────────────────────────────────────────────────────────
type PlayerInput = {
  forward: number; // -1..1
  strafe: number; // -1..1
};

type LookInput = {
  yaw: number; // accumulated yaw to apply (radians)
  pitch: number; // absolute pitch target (radians, clamped ±0.9)
};

type TeleportTarget = { x: number; z: number; faceX: number; faceZ: number };

function Player({
  inputRef,
  lookRef,
  teleportRef,
  fovRef,
  onApproach,
}: {
  inputRef: React.MutableRefObject<PlayerInput>;
  lookRef: React.MutableRefObject<LookInput>;
  teleportRef: React.MutableRefObject<TeleportTarget | null>;
  fovRef: React.MutableRefObject<number>;
  onApproach: (shopId: string | null) => void;
}) {
  const { camera } = useThree();
  const approachedRef = useRef<string | null>(null);
  const speed = 6.5; // m/s
  // Movement clamped to walkable envelope: X ∈ [-110,110], Z ∈ [-PAVEMENT_HALF_WIDTH+0.3, +PAVEMENT_HALF_WIDTH-0.3]
  // plus the junction corridor (|X|<PAVEMENT_HALF_WIDTH, Z ∈ [-40,40]).
  const buildingBoxes = useMemo(() => {
    // AABBs for the 8 shop buildings to block walking through them.
    return PROTOTYPE_SHOPS.map((s) => {
      const halfW = SHOP_FOOTPRINT.width / 2;
      const halfD = SHOP_FOOTPRINT.depth / 2;
      const cz = s.side * BUILDING_CENTRE_Z;
      return {
        minX: s.x - halfW,
        maxX: s.x + halfW,
        minZ: cz - halfD,
        maxZ: cz + halfD,
      };
    });
  }, []);

  // Initial camera placement — start looking east down the street.
  useEffect(() => {
    camera.position.set(-75, 1.7, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, Math.PI / 2, 0); // face +X
  }, [camera]);

  useFrame((_, delta) => {
    const input = inputRef.current;
    const dt = Math.min(delta, 0.05);

    // Apply queued look deltas (touch / programmatic). PointerLockControls
    // manages mouse look itself on desktop when locked.
    if (lookRef.current.yaw !== 0) {
      camera.rotation.order = 'YXZ';
      camera.rotation.y += lookRef.current.yaw;
      lookRef.current.yaw = 0;
    }
    if (lookRef.current.pitch !== 0) {
      camera.rotation.order = 'YXZ';
      camera.rotation.x = Math.max(-0.9, Math.min(0.9, camera.rotation.x + lookRef.current.pitch));
      lookRef.current.pitch = 0;
    }

    // Teleport request from aerial map
    if (teleportRef.current) {
      const t = teleportRef.current;
      camera.position.set(t.x, 1.7, t.z);
      camera.rotation.order = 'YXZ';
      // face (faceX, faceZ) from current position
      const dx = t.faceX - t.x;
      const dz = t.faceZ - t.z;
      camera.rotation.y = Math.atan2(dx, dz) + Math.PI; // look AT target (z+ is backwards in camera space)
      camera.rotation.x = 0;
      teleportRef.current = null;
    }

    // FOV zoom
    if (
      (camera as THREE.PerspectiveCamera).isPerspectiveCamera &&
      Math.abs((camera as THREE.PerspectiveCamera).fov - fovRef.current) > 0.01
    ) {
      const pc = camera as THREE.PerspectiveCamera;
      pc.fov = fovRef.current;
      pc.updateProjectionMatrix();
    }

    // Direction vectors from camera yaw only (keep movement horizontal)
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    move.addScaledVector(forward, input.forward * speed * dt);
    move.addScaledVector(right, input.strafe * speed * dt);

    // Candidate next position
    const next = camera.position.clone().add(move);

    // Walkable envelope check
    const inMainCorridor =
      Math.abs(next.z) <= PAVEMENT_HALF_WIDTH - 0.3 &&
      next.x >= -110 &&
      next.x <= 110;
    const inJunction =
      Math.abs(next.x) <= PAVEMENT_HALF_WIDTH - 0.3 &&
      next.z >= -40 &&
      next.z <= 40;
    const envelopeOk = inMainCorridor || inJunction;

    // Building AABB check (padded)
    const pad = 0.4;
    const insideBuilding = buildingBoxes.some(
      (b) => next.x > b.minX - pad && next.x < b.maxX + pad && next.z > b.minZ - pad && next.z < b.maxZ + pad,
    );

    // Apply axis-separated movement so player slides along walls
    const tryAxis = (dx: number, dz: number) => {
      const cand = new THREE.Vector3(camera.position.x + dx, camera.position.y, camera.position.z + dz);
      const okMain =
        Math.abs(cand.z) <= PAVEMENT_HALF_WIDTH - 0.3 &&
        cand.x >= -110 &&
        cand.x <= 110;
      const okJunc =
        Math.abs(cand.x) <= PAVEMENT_HALF_WIDTH - 0.3 &&
        cand.z >= -40 &&
        cand.z <= 40;
      const env = okMain || okJunc;
      const hit = buildingBoxes.some(
        (b) => cand.x > b.minX - pad && cand.x < b.maxX + pad && cand.z > b.minZ - pad && cand.z < b.maxZ + pad,
      );
      return env && !hit;
    };

    if (envelopeOk && !insideBuilding) {
      camera.position.copy(next);
    } else {
      if (tryAxis(move.x, 0)) camera.position.x += move.x;
      if (tryAxis(0, move.z)) camera.position.z += move.z;
    }

    // Keep eye height
    camera.position.y = 1.7;

    // Nearest shop detection: within approach radius of entrance
    let nearestId: string | null = null;
    let nearestDist = Infinity;
    for (const s of PROTOTYPE_SHOPS) {
      const ex = s.x;
      const ez = s.side * SHOPFRONT_Z;
      const dx = camera.position.x - ex;
      const dz = camera.position.z - ez;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 6 && dist < nearestDist) {
        nearestDist = dist;
        nearestId = s.id;
      }
    }
    if (nearestId !== approachedRef.current) {
      approachedRef.current = nearestId;
      onApproach(nearestId);
    }
  });
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Top-level Scene composition.
// ─────────────────────────────────────────────────────────────────────────────
export type SceneHandle = {
  inputRef: React.MutableRefObject<PlayerInput>;
};

export function Scene({
  onApproach,
  onSelect,
  selectedShopId,
  inputRef,
  lookRef,
  teleportRef,
  fovRef,
  pointerLockLocked,
  onPointerLockChange,
  autoRequestLock,
}: {
  onApproach: (shopId: string | null) => void;
  onSelect: (shopId: string) => void;
  selectedShopId: string | null;
  inputRef: React.MutableRefObject<PlayerInput>;
  lookRef: React.MutableRefObject<LookInput>;
  teleportRef: React.MutableRefObject<TeleportTarget | null>;
  fovRef: React.MutableRefObject<number>;
  pointerLockLocked: boolean;
  onPointerLockChange: (locked: boolean) => void;
  autoRequestLock: boolean;
}) {
  void pointerLockLocked;
  void autoRequestLock;
  const [hovered, setHovered] = useState<string | null>(null);

  const handleClick = useCallback(
    (shopId: string) => {
      onSelect(shopId);
    },
    [onSelect],
  );

  return (
    <Canvas
      shadows
      camera={{ fov: 72, near: 0.1, far: 500, position: [-75, 1.7, 0] }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ background: '#a7c7e0' }}
    >
      {/* Atmosphere */}
      <fog attach="fog" args={['#bcd4e6', 60, 260]} />
      <Sky sunPosition={[80, 40, 30]} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <hemisphereLight args={['#dfe9f4', '#3a3a3a', 0.55]} />
      <directionalLight
        position={[80, 90, 40]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
        shadow-camera-near={1}
        shadow-camera-far={300}
        color="#fff4df"
      />

      <Ground />
      <StreetLamps />
      <Trees />
      <DistantCity />

      {PROTOTYPE_SHOPS.map((shop) => (
        <group
          key={shop.id}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHovered(shop.id);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHovered((h) => (h === shop.id ? null : h));
            document.body.style.cursor = 'default';
          }}
        >
          <ShopBuilding
            shop={shop}
            onClick={handleClick}
            hovered={hovered === shop.id}
            selected={selectedShopId === shop.id}
          />
          {/* Floating helper label above the shopfront */}
          <Text
            position={[shop.x, 9.5, shop.side * SHOPFRONT_Z]}
            rotation={[0, shop.side === 1 ? Math.PI : 0, 0]}
            fontSize={0.55}
            color="#f8f4e3"
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.02}
            outlineColor="#000"
          >
            {shop.name}
          </Text>
        </group>
      ))}

      <Player
        inputRef={inputRef}
        lookRef={lookRef}
        teleportRef={teleportRef}
        fovRef={fovRef}
        onApproach={onApproach}
      />

      <PointerLockControls
        makeDefault
        onLock={() => onPointerLockChange(true)}
        onUnlock={() => onPointerLockChange(false)}
      />
    </Canvas>
  );
}
