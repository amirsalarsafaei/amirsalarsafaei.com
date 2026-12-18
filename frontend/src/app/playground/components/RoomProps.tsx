"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  emitCameraView,
  popPointerCursor,
  pushPointerCursor,
  STUDIO_THEMES,
  type PlaygroundViewId,
  type StudioThemeId,
} from "./laptopInput";

// Room props are deliberately limited to what the room is about: the homelab
// rack that runs the site and a beige 90s workstation. Sourced from Sketchfab
// under CC Attribution — see public/models/sourced/CREDITS.md.
const MODELS = {
  retroPc: "/models/sourced/90sDesktopPCPSX/90sDesktopPCPSX.glb",
  serverRack: "/models/sourced/NetworkServerRack/NetworkServerRack.glb",
} as const;

type ModelName = keyof typeof MODELS;

type Vector3Tuple = [number, number, number];

// Source models come in metres with arbitrary pivots. The room is not in
// metres, so each prop is scaled to a target height and re-pivoted on its own
// footprint, sitting at y=0.
function FittedModel({
  model,
  height,
  position,
  rotation = [0, 0, 0],
  tint,
}: {
  model: ModelName;
  height: number;
  position: Vector3Tuple;
  rotation?: Vector3Tuple;
  tint?: string;
}) {
  const { scene } = useGLTF(MODELS[model]);

  const object = useMemo(() => {
    const clone = scene.clone(true);
    const bounds = new THREE.Box3().setFromObject(clone);
    const size = bounds.getSize(new THREE.Vector3());
    clone.scale.setScalar(height / size.y);

    const fitted = new THREE.Box3().setFromObject(clone);
    const centre = fitted.getCenter(new THREE.Vector3());
    clone.position.set(-centre.x, -fitted.min.y, -centre.z);

    // Materials are shared between clones of the same GLTF; clone them again
    // before tinting so one prop's tint does not repaint every other copy.
    if (tint) {
      clone.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const recolour = (material: THREE.Material) => {
          const next = material.clone();
          if (next instanceof THREE.MeshStandardMaterial) {
            next.color.multiply(new THREE.Color(tint));
          }
          return next;
        };
        child.material = Array.isArray(child.material)
          ? child.material.map(recolour)
          : recolour(child.material);
      });
    }
    return clone;
  }, [scene, height, tint]);

  return (
    <group position={position} rotation={rotation}>
      <primitive object={object} />
    </group>
  );
}

// Faint blue wash from the 90s monitor, so the workstation reads as switched
// on rather than as a silhouette in the dark. The gentle flicker keeps it from
// looking like a static light baked into the room.
function MonitorGlow({ position }: { position: Vector3Tuple }) {
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    const t = clock.getElapsedTime();
    lightRef.current.intensity =
      45 + Math.sin(t * 1.7) * 1.6 + Math.sin(t * 8.3) * 0.7;
  });

  return (
    <pointLight
      ref={lightRef}
      position={position}
      color="#7ec8ff"
      intensity={45}
      distance={26}
      decay={2}
    />
  );
}

const DESK_TOP = 4.2;

// A plain period desk, built rather than sourced so it stays subordinate to
// the PC on it. Panels instead of legs, plus a modesty board at the back: from
// an orbit the thin legs disappeared into the dark floor and the top read as
// floating.
function RetroDesk() {
  const panelMaterial = (
    <meshStandardMaterial color="#293630" roughness={0.84} metalness={0.1} />
  );

  return (
    <group>
      <mesh position={[0, DESK_TOP - 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[16, 0.7, 9]} />
        <meshStandardMaterial
          color="#3a4a43"
          roughness={0.78}
          metalness={0.06}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * 7.2, (DESK_TOP - 0.7) / 2, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.7, DESK_TOP - 0.7, 8.2]} />
          {panelMaterial}
        </mesh>
      ))}
      <mesh position={[0, (DESK_TOP - 0.7) / 2, -3.9]} castShadow receiveShadow>
        <boxGeometry args={[14, DESK_TOP - 0.7, 0.4]} />
        {panelMaterial}
      </mesh>
    </group>
  );
}

// Warm counterpoint to the monitor's blue: a small desk lamp gives the corner
// its own pool of light instead of leaving it as a dark shelf.
function DeskLamp({ position }: { position: Vector3Tuple }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[1.0, 1.25, 0.36, 20]} />
        <meshStandardMaterial
          color="#161d1a"
          metalness={0.55}
          roughness={0.45}
        />
      </mesh>
      <mesh position={[0, 2.4, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 4.4, 8]} />
        <meshStandardMaterial
          color="#161d1a"
          metalness={0.55}
          roughness={0.45}
        />
      </mesh>
      <mesh position={[0, 4.7, 0]}>
        <cylinderGeometry args={[0.85, 1.7, 1.7, 20, 1, true]} />
        <meshStandardMaterial
          color="#ffd7a0"
          emissive="#ff9d4d"
          emissiveIntensity={0.55}
          side={THREE.DoubleSide}
          roughness={0.7}
        />
      </mesh>
      <pointLight
        position={[0, 3.9, 0]}
        color="#ffb066"
        intensity={26}
        distance={22}
        decay={2}
      />
    </group>
  );
}

// The beige 90s workstation — the same era as the hi-fi on the other side.
// No chair on purpose: the modern mesh office chair read as an anachronism.
function RetroWorkstation({
  position,
  rotation,
}: {
  position: Vector3Tuple;
  rotation: Vector3Tuple;
}) {
  return (
    <group position={position} rotation={rotation}>
      <RetroDesk />
      <FittedModel
        model="retroPc"
        height={5.2}
        position={[0.4, DESK_TOP, 0.4]}
        rotation={[0, -0.12, 0]}
      />
      <MonitorGlow position={[0.4, DESK_TOP + 3.4, 2.6]} />
      <DeskLamp position={[-5.6, DESK_TOP, -2.1]} />
    </group>
  );
}

const RACK_LEDS: { x: number; y: number; color: string; speed: number }[] = [
  { x: -1.4, y: 10.6, color: "#43d9ad", speed: 2.6 },
  { x: -1.4, y: 9.2, color: "#5ef2c2", speed: 4.1 },
  { x: -1.4, y: 7.8, color: "#4fc3f7", speed: 1.9 },
  { x: -1.4, y: 6.4, color: "#43d9ad", speed: 3.4 },
  { x: -1.4, y: 4.8, color: "#ffcc66", speed: 1.4 },
  { x: -1.4, y: 3.4, color: "#43d9ad", speed: 2.9 },
];

function RackStatusLeds({
  position,
  rotation,
  phase = 0,
}: {
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  phase?: number;
}) {
  const matRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    RACK_LEDS.forEach((led, idx) => {
      const mat = matRefs.current[idx];
      if (!mat) return;
      mat.opacity =
        0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * led.speed + idx * 1.7 + phase));
    });
  });

  return (
    <group position={position} rotation={rotation}>
      {RACK_LEDS.map((led, idx) => (
        <mesh key={led.y} position={[led.x, led.y, 2.75]}>
          <sphereGeometry args={[0.11, 8, 8]} />
          <meshBasicMaterial
            ref={(el) => {
              matRefs.current[idx] = el;
            }}
            color={led.color}
            transparent
            opacity={0.85}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function ClickableZone({
  view,
  children,
}: {
  view: PlaygroundViewId;
  children: React.ReactNode;
}) {
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(false);

  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        popPointerCursor();
      }
    };
  }, []);

  return (
    <group
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (!hoveredRef.current) {
          hoveredRef.current = true;
          pushPointerCursor();
        }
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (hoveredRef.current) {
          hoveredRef.current = false;
          popPointerCursor();
        }
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        pointerStart.current = {
          x: e.nativeEvent.clientX,
          y: e.nativeEvent.clientY,
        };
      }}
      onPointerUp={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        const start = pointerStart.current;
        pointerStart.current = null;
        if (!start) return;
        if (
          Math.hypot(
            e.nativeEvent.clientX - start.x,
            e.nativeEvent.clientY - start.y,
          ) < 6
        ) {
          emitCameraView(view);
        }
      }}
    >
      {children}
    </group>
  );
}

// Low-profile glowing floor traces linking the hero laptop workspace back to
// the homelab server racks and retro workstation, with light packets pulsing
// along the path so the whole room reads as one live connected system.
const TRACE_PATHS: {
  points: [number, number, number][];
  channel: "primary" | "secondary" | "bright";
  speed: number;
  offset: number;
}[] = [
  {
    points: [
      [4, 0.12, -14.4],
      [4, 0.12, -28],
      [40, 0.12, -28],
      [40, 0.12, -50],
    ],
    channel: "primary",
    speed: 0.22,
    offset: 0,
  },
  {
    points: [
      [8, 0.12, -14.4],
      [8, 0.12, -25.5],
      [49, 0.12, -25.5],
      [49, 0.12, -49],
    ],
    channel: "secondary",
    speed: 0.17,
    offset: 0.45,
  },
  {
    points: [
      [-6, 0.12, -14.4],
      [-6, 0.12, -24],
      [-31, 0.12, -24],
      [-31, 0.12, -31],
    ],
    channel: "bright",
    speed: 0.19,
    offset: 0.25,
  },
  {
    // Tuck start cleanly beneath the laptop's right chassis edge (x = 7.775)
    // so the link emerges directly out of the side ports into MeshConsole.
    points: [
      [6.2, 0.12, -1.2],
      [15.4, 0.12, -1.2],
    ],
    channel: "bright",
    speed: 0.48,
    offset: 0.1,
  },
  {
    // Link the left side of the workspace mat to the Snake arcade cabinet.
    points: [
      [-15.6, 0.12, -11.5],
      [-20.5, 0.12, -11.5],
      [-20.5, 0.12, -14.5],
    ],
    channel: "secondary",
    speed: 0.34,
    offset: 0.6,
  },
];

function samplePolyline(
  points: [number, number, number][],
  t: number,
  out: THREE.Vector3,
) {
  let total = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1, z1] = points[i];
    const [x2, y2, z2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    segLengths.push(len);
    total += len;
  }
  let target = t * total;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (target <= len || i === segLengths.length - 1) {
      const f = len > 0 ? target / len : 0;
      const [x1, y1, z1] = points[i];
      const [x2, y2, z2] = points[i + 1];
      out.set(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, z1 + (z2 - z1) * f);
      return;
    }
    target -= len;
  }
}

function DataBusTraces({ theme }: { theme: StudioThemeId }) {
  const palette = STUDIO_THEMES[theme];
  const packetRefs = useRef<(THREE.Mesh | null)[]>([]);
  const scratch = useMemo(() => new THREE.Vector3(), []);

  const colorFor = (ch: "primary" | "secondary" | "bright") => palette[ch];

  const segments = useMemo(() => {
    return TRACE_PATHS.flatMap((trace, traceIdx) => {
      const list: {
        key: string;
        position: [number, number, number];
        args: [number, number, number];
        channel: "primary" | "secondary" | "bright";
      }[] = [];
      for (let i = 0; i < trace.points.length - 1; i++) {
        const [x1, y1, z1] = trace.points[i];
        const [x2, , z2] = trace.points[i + 1];
        const dx = Math.abs(x2 - x1);
        const dz = Math.abs(z2 - z1);
        list.push({
          key: `${traceIdx}-${i}`,
          position: [(x1 + x2) / 2, y1, (z1 + z2) / 2],
          args: [Math.max(0.11, dx + 0.11), 0.02, Math.max(0.11, dz + 0.11)],
          channel: trace.channel,
        });
      }
      return list;
    });
  }, []);

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime();
    TRACE_PATHS.forEach((trace, idx) => {
      const mesh = packetRefs.current[idx];
      if (!mesh) return;
      const phase = (elapsed * trace.speed + trace.offset) % 1;
      samplePolyline(trace.points, phase, scratch);
      mesh.position.set(scratch.x, scratch.y + 0.05, scratch.z);
    });
  });

  return (
    <group>
      {segments.map((seg) => (
        <mesh key={seg.key} position={seg.position}>
          <boxGeometry args={seg.args} />
          <meshBasicMaterial
            color={colorFor(seg.channel)}
            transparent
            opacity={0.22}
            depthWrite={false}
          />
        </mesh>
      ))}
      {TRACE_PATHS.map((trace, idx) => (
        <mesh
          key={`pkt-${idx}`}
          ref={(el) => {
            packetRefs.current[idx] = el;
          }}
        >
          <boxGeometry args={[0.36, 0.08, 0.36]} />
          <meshBasicMaterial color={colorFor(trace.channel)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function RoomProps({
  theme = "emerald",
}: {
  theme?: StudioThemeId;
}) {
  return (
    <group>
      <DataBusTraces theme={theme} />

      {/* Back-left corner: the old workstation, angled in toward the room so
          it is not a flat slab against the wall. */}
      <ClickableZone view="retro">
        <RetroWorkstation position={[-31, 0, -34]} rotation={[0, 0.65, 0]} />
      </ClickableZone>

      {/* Homelab wall at the back right — the same rack that runs the site. */}
      <ClickableZone view="homelab">
        <FittedModel
          model="serverRack"
          height={13}
          position={[40, 0, -52]}
          rotation={[0, 0.12, 0]}
          tint="#a2adaa"
        />
        <RackStatusLeds
          position={[40, 0, -52]}
          rotation={[0, 0.12, 0]}
          phase={0}
        />
        <FittedModel
          model="serverRack"
          height={13}
          position={[49, 0, -51]}
          rotation={[0, -0.08, 0]}
          tint="#a2adaa"
        />
        <RackStatusLeds
          position={[49, 0, -51]}
          rotation={[0, -0.08, 0]}
          phase={2.3}
        />
      </ClickableZone>
      {/* Cool kicker so the rack fronts read instead of going to silhouette.
          Set well in front of the racks: close up it burns a hotspot into the
          nearest panel instead of grazing the row. */}
      <pointLight
        position={[44, 8, -33]}
        color="#5aa9d6"
        intensity={26}
        distance={34}
        decay={2}
      />
    </group>
  );
}
