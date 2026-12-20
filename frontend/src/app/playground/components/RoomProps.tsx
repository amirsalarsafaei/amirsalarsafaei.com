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

// Room props are focused on the live infrastructure: the homelab racks that run
// the site and the floor data-bus linking every station to the wall trunks.
// Sourced from Sketchfab under CC Attribution — see public/models/sourced/CREDITS.md.
const MODELS = {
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

  const { object, clonedMaterials } = useMemo(() => {
    const clone = scene.clone(true);
    const mats: THREE.Material[] = [];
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
          mats.push(next);
          return next;
        };
        child.material = Array.isArray(child.material)
          ? child.material.map(recolour)
          : recolour(child.material);
      });
    }
    return { object: clone, clonedMaterials: mats };
  }, [scene, height, tint]);

  useEffect(() => {
    return () => {
      clonedMaterials.forEach((mat) => mat.dispose());
    };
  }, [clonedMaterials]);

  return (
    <group position={position} rotation={rotation}>
      <primitive object={object} />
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

type TraceChannel = "primary" | "secondary" | "bright";

// Every floor trace starts and ends cleanly tucked inside a physical device
// chassis or a wall patch box so no cable ever dangles in empty space.
const TRACE_PATHS: {
  points: [number, number, number][];
  channel: TraceChannel;
  speed: number;
  offset: number;
}[] = [
  // Laptop rear -> Homelab Rack 1
  {
    points: [
      [2.4, 0.12, -7.8],
      [2.4, 0.12, -26],
      [40, 0.12, -26],
      [40, 0.12, -52],
    ],
    channel: "primary",
    speed: 0.2,
    offset: 0,
  },
  // Laptop rear -> Homelab Rack 2
  {
    points: [
      [5.0, 0.12, -7.8],
      [5.0, 0.12, -23],
      [49, 0.12, -23],
      [49, 0.12, -51],
    ],
    channel: "secondary",
    speed: 0.16,
    offset: 0.42,
  },
  // Laptop rear -> Back-wall center fiber trunk
  {
    points: [
      [-2.4, 0.12, -7.8],
      [-2.4, 0.12, -69.5],
    ],
    channel: "primary",
    speed: 0.18,
    offset: 0.22,
  },
  // Laptop right ports -> MeshConsole
  {
    points: [
      [6.8, 0.12, -1.2],
      [15.4, 0.12, -1.2],
    ],
    channel: "bright",
    speed: 0.48,
    offset: 0.1,
  },
  // MeshConsole -> Homelab Rack 1 uplink (left bay)
  {
    points: [
      [15.4, 0.12, -1.2],
      [26, 0.12, -1.2],
      [26, 0.12, -40],
      [37.6, 0.12, -40],
      [37.6, 0.12, -52],
    ],
    channel: "bright",
    speed: 0.19,
    offset: 0.55,
  },
  // MeshConsole junction -> Right-wall power/telemetry conduit
  {
    points: [
      [26, 0.12, -1.2],
      [38, 0.12, -1.2],
      [38, 0.12, -14],
      [69.5, 0.12, -14],
    ],
    channel: "secondary",
    speed: 0.17,
    offset: 0.78,
  },
  // Laptop left ports -> Arcade Cabinet
  {
    points: [
      [-6.8, 0.12, -5.2],
      [-16.8, 0.12, -5.2],
    ],
    channel: "bright",
    speed: 0.44,
    offset: 0.3,
  },
  // Arcade Cabinet -> Left-wall power conduit
  {
    points: [
      [-16.8, 0.12, -5.2],
      [-40, 0.12, -5.2],
      [-40, 0.12, -18],
      [-69.5, 0.12, -18],
    ],
    channel: "secondary",
    speed: 0.18,
    offset: 0.64,
  },
  // Arcade Cabinet -> Back-left wall patch box
  {
    points: [
      [-16.8, 0.12, -5.2],
      [-16.8, 0.12, -34],
      [-42, 0.12, -34],
      [-42, 0.12, -69.5],
    ],
    channel: "primary",
    speed: 0.15,
    offset: 0.12,
  },
  // Cross-room floor bus linking Arcade branch to Homelab Rack 1
  {
    points: [
      [-16.8, 0.12, -34],
      [18, 0.12, -34],
      [18, 0.12, -52],
      [40, 0.12, -52],
    ],
    channel: "secondary",
    speed: 0.16,
    offset: 0.85,
  },
  // Laptop front-side under-floor return -> Front-left & Front-right wall conduits
  {
    points: [
      [-5.5, 0.12, 3.2],
      [-32, 0.12, 3.2],
      [-32, 0.12, 26],
      [-69.5, 0.12, 26],
    ],
    channel: "primary",
    speed: 0.15,
    offset: 0.36,
  },
  {
    points: [
      [5.5, 0.12, 3.2],
      [32, 0.12, 3.2],
      [32, 0.12, 26],
      [69.5, 0.12, 26],
    ],
    channel: "primary",
    speed: 0.15,
    offset: 0.72,
  },
  // Homelab Rack 1 -> Back-wall uplink
  {
    points: [
      [40, 0.12, -52],
      [40, 0.12, -69.5],
    ],
    channel: "bright",
    speed: 0.35,
    offset: 0.2,
  },
  // Homelab Rack 2 -> Back-wall uplink
  {
    points: [
      [49, 0.12, -51],
      [49, 0.12, -69.5],
    ],
    channel: "primary",
    speed: 0.32,
    offset: 0.5,
  },
  // Homelab Rack 2 -> Right-wall fiber trunk
  {
    points: [
      [49, 0.12, -51],
      [69.5, 0.12, -51],
    ],
    channel: "secondary",
    speed: 0.3,
    offset: 0.9,
  },
];

// Wall-mounted floor junction boxes at every wall cable entry point.
const WALL_JUNCTIONS: {
  pos: Vector3Tuple;
  rotY: number;
  channel: TraceChannel;
}[] = [
  { pos: [-42, 0.5, -69.55], rotY: 0, channel: "primary" },
  { pos: [-2.4, 0.5, -69.55], rotY: 0, channel: "primary" },
  { pos: [40, 0.5, -69.55], rotY: 0, channel: "bright" },
  { pos: [49, 0.5, -69.55], rotY: 0, channel: "primary" },
  { pos: [-69.55, 0.5, -18], rotY: Math.PI / 2, channel: "secondary" },
  { pos: [-69.55, 0.5, 26], rotY: Math.PI / 2, channel: "primary" },
  { pos: [69.55, 0.5, -14], rotY: -Math.PI / 2, channel: "secondary" },
  { pos: [69.55, 0.5, -51], rotY: -Math.PI / 2, channel: "secondary" },
  { pos: [69.55, 0.5, 26], rotY: -Math.PI / 2, channel: "primary" },
];

// Floor junction pads where multiple traces branch/intersect.
const FLOOR_NODES: { pos: Vector3Tuple; channel: TraceChannel }[] = [
  { pos: [26, 0.13, -1.2], channel: "bright" },
  { pos: [-16.8, 0.13, -34], channel: "bright" },
  { pos: [18, 0.13, -34], channel: "secondary" },
  { pos: [18, 0.13, -52], channel: "secondary" },
];

const PREPARED_TRACES = TRACE_PATHS.map((trace) => {
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < trace.points.length - 1; i++) {
    const [x1, y1, z1] = trace.points[i];
    const [x2, y2, z2] = trace.points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    segLengths.push(len);
    total += len;
  }
  return { ...trace, segLengths, total };
});

function samplePolyline(
  trace: (typeof PREPARED_TRACES)[number],
  t: number,
  out: THREE.Vector3,
) {
  const { points, segLengths, total } = trace;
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

  const colorFor = (ch: TraceChannel) => palette[ch];

  const segments = useMemo(() => {
    return PREPARED_TRACES.flatMap((trace, traceIdx) => {
      const list: {
        key: string;
        position: [number, number, number];
        args: [number, number, number];
        channel: TraceChannel;
      }[] = [];
      for (let i = 0; i < trace.points.length - 1; i++) {
        const [x1, y1, z1] = trace.points[i];
        const [x2, , z2] = trace.points[i + 1];
        const dx = Math.abs(x2 - x1);
        const dz = Math.abs(z2 - z1);
        list.push({
          key: `${traceIdx}-${i}`,
          position: [(x1 + x2) / 2, y1, (z1 + z2) / 2],
          args: [Math.max(0.14, dx + 0.14), 0.024, Math.max(0.14, dz + 0.14)],
          channel: trace.channel,
        });
      }
      return list;
    });
  }, []);

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime();
    PREPARED_TRACES.forEach((trace, idx) => {
      const mesh = packetRefs.current[idx];
      if (!mesh) return;
      const phase = (elapsed * trace.speed + trace.offset) % 1;
      samplePolyline(trace, phase, scratch);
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
            opacity={0.26}
            depthWrite={false}
          />
        </mesh>
      ))}
      {PREPARED_TRACES.map((trace, idx) => (
        <mesh
          key={`pkt-${idx}`}
          ref={(el) => {
            packetRefs.current[idx] = el;
          }}
        >
          <boxGeometry args={[0.38, 0.08, 0.38]} />
          <meshBasicMaterial color={colorFor(trace.channel)} toneMapped={false} />
        </mesh>
      ))}
      {FLOOR_NODES.map((node, idx) => (
        <group key={`node-${idx}`} position={node.pos}>
          <mesh>
            <boxGeometry args={[0.68, 0.04, 0.68]} />
            <meshStandardMaterial color="#0d1714" roughness={0.6} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[0.3, 0.03, 0.3]} />
            <meshBasicMaterial color={colorFor(node.channel)} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {WALL_JUNCTIONS.map((box, idx) => (
        <group key={`wall-box-${idx}`} position={box.pos} rotation={[0, box.rotY, 0]}>
          <mesh>
            <boxGeometry args={[1.6, 1.0, 0.5]} />
            <meshStandardMaterial color="#0f1815" roughness={0.6} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.24, 0.26]}>
            <boxGeometry args={[1.1, 0.1, 0.04]} />
            <meshBasicMaterial color={colorFor(box.channel)} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.22, 0.26]}>
            <boxGeometry args={[0.5, 0.28, 0.08]} />
            <meshStandardMaterial color="#070c0a" roughness={0.8} metalness={0.2} />
          </mesh>
        </group>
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
