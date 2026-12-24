"use client";

import { memo, useEffect, useMemo, useRef } from "react";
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

const DUMMY = new THREE.Object3D();
const SCRATCH_COLOR = new THREE.Color();

// Source models come in metres with arbitrary pivots. The room is not in
// metres, so each prop is scaled to a target height and re-pivoted on its own
// footprint, sitting at y=0.
function FittedModel({
  model,
  height,
  position,
  rotation = [0, 0, 0],
  tint,
  emissiveTint,
}: {
  model: ModelName;
  height: number;
  position: Vector3Tuple;
  rotation?: Vector3Tuple;
  tint?: string;
  emissiveTint?: string;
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

    if (tint || emissiveTint) {
      clone.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const recolour = (material: THREE.Material) => {
          const next = material.clone();
          if (next instanceof THREE.MeshStandardMaterial) {
            if (tint) next.color.multiply(new THREE.Color(tint));
            if (emissiveTint) {
              next.emissive.set(emissiveTint);
              next.emissiveIntensity = 0.42;
            }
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
  }, [scene, height, tint, emissiveTint]);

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

const RACK_INSTANCES: {
  pos: Vector3Tuple;
  rotY: number;
  phase: number;
}[] = [
  { pos: [40, 0, -52], rotY: 0.12, phase: 0 },
  { pos: [49, 0, -51], rotY: -0.08, phase: 2.3 },
];

const RACK_LEDS: { x: number; y: number; color: string; speed: number }[] = [
  { x: -1.4, y: 10.6, color: "#43d9ad", speed: 2.6 },
  { x: -1.4, y: 9.2, color: "#5ef2c2", speed: 4.1 },
  { x: -1.4, y: 7.8, color: "#4fc3f7", speed: 1.9 },
  { x: -1.4, y: 6.4, color: "#43d9ad", speed: 3.4 },
  { x: -1.4, y: 4.8, color: "#ffcc66", speed: 1.4 },
  { x: -1.4, y: 3.4, color: "#43d9ad", speed: 2.9 },
];

const TOTAL_RACK_LEDS = RACK_INSTANCES.length * RACK_LEDS.length;

function AllRackStatusLeds() {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const baseColors = useMemo(
    () => RACK_LEDS.map((led) => new THREE.Color(led.color)),
    [],
  );

  useEffect(() => {
    const mesh = instRef.current;
    if (!mesh) return;
    let idx = 0;
    for (const rack of RACK_INSTANCES) {
      const cos = Math.cos(rack.rotY);
      const sin = Math.sin(rack.rotY);
      for (let i = 0; i < RACK_LEDS.length; i++) {
        const led = RACK_LEDS[i];
        const lx = led.x;
        const lz = 2.75;
        DUMMY.position.set(
          rack.pos[0] + lx * cos + lz * sin,
          rack.pos[1] + led.y,
          rack.pos[2] - lx * sin + lz * cos,
        );
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(1, 1, 1);
        DUMMY.updateMatrix();
        mesh.setMatrixAt(idx, DUMMY.matrix);
        mesh.setColorAt(idx, baseColors[i]);
        idx++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [baseColors]);

  useFrame(({ clock }) => {
    const mesh = instRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    let idx = 0;
    for (const rack of RACK_INSTANCES) {
      for (let i = 0; i < RACK_LEDS.length; i++) {
        const led = RACK_LEDS[i];
        const brightness =
          0.3 +
          0.7 * (0.5 + 0.5 * Math.sin(t * led.speed + i * 1.7 + rack.phase));
        SCRATCH_COLOR.copy(baseColors[i]).multiplyScalar(brightness);
        mesh.setColorAt(idx, SCRATCH_COLOR);
        idx++;
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={instRef}
      args={[undefined, undefined, TOTAL_RACK_LEDS]}
      frustumCulled={false}
    >
      <sphereGeometry args={[0.11, 6, 6]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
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

const TRACE_SEGMENTS = PREPARED_TRACES.flatMap((trace) => {
  const list: {
    position: Vector3Tuple;
    scale: Vector3Tuple;
    channel: TraceChannel;
  }[] = [];
  for (let i = 0; i < trace.points.length - 1; i++) {
    const [x1, y1, z1] = trace.points[i];
    const [x2, , z2] = trace.points[i + 1];
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    list.push({
      position: [(x1 + x2) / 2, y1, (z1 + z2) / 2],
      scale: [Math.max(0.14, dx + 0.14), 0.024, Math.max(0.14, dz + 0.14)],
      channel: trace.channel,
    });
  }
  return list;
});

const CHASSIS_COUNT = FLOOR_NODES.length + WALL_JUNCTIONS.length * 2;
const ACCENT_COUNT = FLOOR_NODES.length + WALL_JUNCTIONS.length;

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
  const traceInstRef = useRef<THREE.InstancedMesh>(null);
  const packetInstRef = useRef<THREE.InstancedMesh>(null);
  const chassisInstRef = useRef<THREE.InstancedMesh>(null);
  const accentInstRef = useRef<THREE.InstancedMesh>(null);
  const scratch = useMemo(() => new THREE.Vector3(), []);

  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => () => unitBox.dispose(), [unitBox]);

  // Populate static instance matrices once on mount.
  useEffect(() => {
    const traceMesh = traceInstRef.current;
    if (traceMesh) {
      TRACE_SEGMENTS.forEach((seg, idx) => {
        DUMMY.position.set(...seg.position);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(...seg.scale);
        DUMMY.updateMatrix();
        traceMesh.setMatrixAt(idx, DUMMY.matrix);
      });
      traceMesh.instanceMatrix.needsUpdate = true;
    }

    const chassisMesh = chassisInstRef.current;
    if (chassisMesh) {
      let cIdx = 0;
      const bodyCol = new THREE.Color("#0f1815");
      const portCol = new THREE.Color("#070c0a");
      for (const node of FLOOR_NODES) {
        DUMMY.position.set(...node.pos);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(0.68, 0.04, 0.68);
        DUMMY.updateMatrix();
        chassisMesh.setMatrixAt(cIdx, DUMMY.matrix);
        chassisMesh.setColorAt(cIdx, bodyCol);
        cIdx++;
      }
      for (const box of WALL_JUNCTIONS) {
        const sin = Math.sin(box.rotY);
        const cos = Math.cos(box.rotY);
        DUMMY.position.set(...box.pos);
        DUMMY.rotation.set(0, box.rotY, 0);
        DUMMY.scale.set(1.6, 1.0, 0.5);
        DUMMY.updateMatrix();
        chassisMesh.setMatrixAt(cIdx, DUMMY.matrix);
        chassisMesh.setColorAt(cIdx, bodyCol);
        cIdx++;

        // Front recessed port plate offset by local (0, -0.22, 0.26)
        DUMMY.position.set(
          box.pos[0] + 0.26 * sin,
          box.pos[1] - 0.22,
          box.pos[2] + 0.26 * cos,
        );
        DUMMY.rotation.set(0, box.rotY, 0);
        DUMMY.scale.set(0.5, 0.28, 0.08);
        DUMMY.updateMatrix();
        chassisMesh.setMatrixAt(cIdx, DUMMY.matrix);
        chassisMesh.setColorAt(cIdx, portCol);
        cIdx++;
      }
      chassisMesh.instanceMatrix.needsUpdate = true;
      if (chassisMesh.instanceColor) chassisMesh.instanceColor.needsUpdate = true;
    }

    const accentMesh = accentInstRef.current;
    if (accentMesh) {
      let aIdx = 0;
      for (const node of FLOOR_NODES) {
        DUMMY.position.set(node.pos[0], node.pos[1] + 0.03, node.pos[2]);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(0.3, 0.03, 0.3);
        DUMMY.updateMatrix();
        accentMesh.setMatrixAt(aIdx++, DUMMY.matrix);
      }
      for (const box of WALL_JUNCTIONS) {
        const sin = Math.sin(box.rotY);
        const cos = Math.cos(box.rotY);
        DUMMY.position.set(
          box.pos[0] + 0.26 * sin,
          box.pos[1] + 0.24,
          box.pos[2] + 0.26 * cos,
        );
        DUMMY.rotation.set(0, box.rotY, 0);
        DUMMY.scale.set(1.1, 0.1, 0.04);
        DUMMY.updateMatrix();
        accentMesh.setMatrixAt(aIdx++, DUMMY.matrix);
      }
      accentMesh.instanceMatrix.needsUpdate = true;
    }
  }, []);

  // Re-tint instanced colors whenever the active studio theme changes.
  useEffect(() => {
    const channelColor = {
      primary: new THREE.Color(palette.primary),
      secondary: new THREE.Color(palette.secondary),
      bright: new THREE.Color(palette.bright),
    };

    const traceMesh = traceInstRef.current;
    if (traceMesh) {
      TRACE_SEGMENTS.forEach((seg, idx) => {
        traceMesh.setColorAt(idx, channelColor[seg.channel]);
      });
      if (traceMesh.instanceColor) traceMesh.instanceColor.needsUpdate = true;
    }

    const packetMesh = packetInstRef.current;
    if (packetMesh) {
      PREPARED_TRACES.forEach((trace, idx) => {
        packetMesh.setColorAt(idx, channelColor[trace.channel]);
      });
      if (packetMesh.instanceColor) packetMesh.instanceColor.needsUpdate = true;
    }

    const accentMesh = accentInstRef.current;
    if (accentMesh) {
      let aIdx = 0;
      for (const node of FLOOR_NODES) {
        accentMesh.setColorAt(aIdx++, channelColor[node.channel]);
      }
      for (const box of WALL_JUNCTIONS) {
        accentMesh.setColorAt(aIdx++, channelColor[box.channel]);
      }
      if (accentMesh.instanceColor) accentMesh.instanceColor.needsUpdate = true;
    }
  }, [palette.primary, palette.secondary, palette.bright]);

  useFrame(({ clock }) => {
    const mesh = packetInstRef.current;
    if (!mesh) return;
    const elapsed = clock.getElapsedTime();
    DUMMY.rotation.set(0, 0, 0);
    DUMMY.scale.set(0.38, 0.08, 0.38);
    for (let idx = 0; idx < PREPARED_TRACES.length; idx++) {
      const trace = PREPARED_TRACES[idx];
      const phase = (elapsed * trace.speed + trace.offset) % 1;
      samplePolyline(trace, phase, scratch);
      DUMMY.position.set(scratch.x, scratch.y + 0.05, scratch.z);
      DUMMY.updateMatrix();
      mesh.setMatrixAt(idx, DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        ref={traceInstRef}
        args={[unitBox, undefined, TRACE_SEGMENTS.length]}
        frustumCulled={false}
      >
        <meshBasicMaterial transparent opacity={0.26} depthWrite={false} />
      </instancedMesh>

      <instancedMesh
        ref={packetInstRef}
        args={[unitBox, undefined, PREPARED_TRACES.length]}
        frustumCulled={false}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      <instancedMesh
        ref={chassisInstRef}
        args={[unitBox, undefined, CHASSIS_COUNT]}
        frustumCulled={false}
      >
        <meshLambertMaterial />
      </instancedMesh>

      <instancedMesh
        ref={accentInstRef}
        args={[unitBox, undefined, ACCENT_COUNT]}
        frustumCulled={false}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function RoomProps({ theme = "emerald" }: { theme?: StudioThemeId }) {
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
          emissiveTint="#163242"
        />
        <FittedModel
          model="serverRack"
          height={13}
          position={[49, 0, -51]}
          rotation={[0, -0.08, 0]}
          tint="#a2adaa"
          emissiveTint="#163242"
        />
        <AllRackStatusLeds />
      </ClickableZone>
    </group>
  );
}

export default memo(RoomProps);

useGLTF.preload(MODELS.serverRack);
