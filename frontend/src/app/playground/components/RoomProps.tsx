"use client";

import { useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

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

export default function RoomProps() {
  return (
    <group>
      {/* Back-left corner: the old workstation, angled in toward the room so
          it is not a flat slab against the wall. */}
      <RetroWorkstation position={[-31, 0, -34]} rotation={[0, 0.65, 0]} />

      {/* Homelab wall at the back right — the same rack that runs the site. */}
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
